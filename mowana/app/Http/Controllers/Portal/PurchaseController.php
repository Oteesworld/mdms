<?php

namespace App\Http\Controllers\Portal;

use App\Models\CustomerAccount;
use App\Models\PortalAlert;
use App\Models\Purchase;
use App\Support\Portal\IntegrationOff;
use App\Support\Portal\Integrations;
use App\Support\Portal\MeterDirectory;
use App\Support\Portal\Payments;
use App\Support\Portal\PortalData;
use App\Support\Portal\Sms;
use App\Support\Portal\Vending;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Buying water: the meter is validated against Assets and the client accounts, then paid for and vended. */
class PurchaseController extends Base
{
    public function validateMeter(Request $request)
    {
        $a = $this->account($request, true);
        $q = $request->validate(['meter' => ['required', 'string', 'max:40']])['meter'];

        return response()->json($this->check($a, $q));
    }

    public function store(Request $request)
    {
        $a = $this->account($request, true);
        $v = Integrations::get('vending');
        $data = $request->validate([
            'meter' => ['required', 'string', 'max:40'],
            'amount' => ['required', 'numeric', 'min:'.$v['min'], 'max:'.$v['max']],
            'method' => ['required', Rule::in(array_keys(Payments::METHODS))],
            'phone' => ['nullable', 'string', 'max:40', 'required_unless:method,card'],
        ], ['amount.min' => 'The smallest purchase is P '.$v['min'].'.', 'amount.max' => 'The largest purchase is P '.number_format($v['max']).'.',
            'phone.required_unless' => 'Enter the mobile money number to pay from.']);
        if (! Integrations::canBuy()) {
            return response()->json(['error' => 'Buying water online opens once the payment gateway and vending system are connected.'], 409);
        }
        $m = $this->check($a, $data['meter']);
        $p = Purchase::create([
            'reference' => 'MW'.now()->format('ymd').strtoupper(Str::random(6)), 'customer_account_id' => $a->id, 'user_id' => $request->user()->id,
            'dev_eui' => $m['devEui'], 'meter_no' => $m['meterNo'], 'sts_no' => $m['stsNo'], 'amount' => round((float) $data['amount'], 2),
            'channel' => 'Portal · '.Payments::METHODS[$data['method']], 'status' => 'pending',
        ]);
        try {
            Payments::charge($p, $data['method'], $data['phone'] ?? null);
            Vending::vend($p);
        } catch (IntegrationOff $e) {
            $p->fill(['status' => 'failed', 'failure' => $e->getMessage()])->save();

            return response()->json(['error' => $e->getMessage()], 409);
        } catch (\Throwable $e) {
            report($e);
            $p->fill(['status' => 'failed', 'failure' => 'The purchase could not be completed.'])->save();

            return response()->json(['error' => 'The purchase could not be completed. You have not been charged twice; reference '.$p->reference.'.'], 502);
        }
        $msg = ($p->test ? 'TEST ' : '').'Leeroy water token for meter '.$p->meter_no.': '.$p->token.' ('.number_format($p->units_l).' L, P '.number_format((float) $p->amount, 2).'). Ref '.$p->reference;
        Sms::send($a->id, $a->phone, $msg, 'token');
        PortalAlert::create(['customer_account_id' => $a->id, 'dev_eui' => $p->dev_eui, 'kind' => 'token', 'level' => 'info',
            'title' => 'Token issued for '.$p->meter_no, 'body' => 'P '.number_format((float) $p->amount, 2).' · '.number_format($p->units_l).' L. Token '.$p->token.'.']);

        return response()->json(['purchase' => PortalData::purchase($p), 'portal' => PortalData::for($a)], 201);
    }

    /** Statement of all purchases, as CSV. */
    public function statement(Request $request)
    {
        $a = $this->account($request);
        $rows = Purchase::where('customer_account_id', $a->id)->latest()->get();
        $csv = fopen('php://temp', 'r+');
        fputcsv($csv, ['Date', 'Reference', 'Meter', 'STS number', 'Channel', 'Amount (P)', 'Litres', 'Token', 'Status']);
        foreach ($rows as $p) {
            fputcsv($csv, [$p->created_at->format('Y-m-d H:i'), $p->reference, $p->meter_no, $p->sts_no, $p->channel, number_format((float) $p->amount, 2, '.', ''),
                $p->units_l, $p->token, $p->status.($p->test ? ' (test)' : '')]);
        }
        rewind($csv);

        return response(stream_get_contents($csv))->header('Content-Type', 'text/csv')
            ->header('Content-Disposition', 'attachment; filename="statement-'.$a->account_no.'.csv"');
    }

    private function check(CustomerAccount $a, string $q): array
    {
        $m = MeterDirectory::find($q);
        if (! $m) {
            throw ValidationException::withMessages(['meter' => 'No meter with that number was found. Check the meter or STS number on the meter.']);
        }
        if ($why = MeterDirectory::refusal($m, $a)) {
            throw ValidationException::withMessages(['meter' => $why]);
        }
        try {
            Vending::validate($m['stsNo']);
        } catch (IntegrationOff $e) {
            // the meter is valid; buying itself is refused later with this message
            $m['notice'] = $e->getMessage();
        }
        $own = $a->meters()->where('dev_eui', $m['devEui'])->exists();

        return ['devEui' => $m['devEui'], 'meterNo' => $m['meterNo'], 'stsNo' => $m['stsNo'], 'plot' => $own ? $m['plot'] : null,
            'own' => $own, 'holder' => $own ? null : $m['holder'], 'notice' => $m['notice'] ?? null, 'tariff' => (float) Integrations::get('vending')['tariff']];
    }
}
