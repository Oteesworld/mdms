<?php

namespace App\Http\Controllers\Portal;

use App\Models\CustomerMeter;
use App\Models\PortalAlert;
use App\Support\LiveApi;
use App\Support\Portal\PortalData;
use App\Support\Portal\Sms;
use Illuminate\Http\Request;

class AccountController extends Base
{
    public function show(Request $request)
    {
        return response()->json(PortalData::for($this->account($request)));
    }

    /** Water left, reading and alarms of one of the account's meters, from the live data. */
    public function summary(Request $request, string $eui)
    {
        $a = $this->account($request);
        abort_unless(CustomerMeter::where('customer_account_id', $a->id)->where('dev_eui', strtolower($eui))->exists(), 403, 'This meter is not on your account.');
        $s = LiveApi::summary($eui);

        return $s ? response()->json($s) : response()->json(['error' => 'Live meter data is not available right now.'], 502);
    }

    /** Contact details used for SMS and email (not KYC). */
    public function contact(Request $request)
    {
        $a = $this->account($request, true);
        $data = $request->validate([
            'phone' => ['required', 'string', 'max:40', function ($k, $v, $fail) { if (! Sms::normalise($v)) { $fail('Enter a mobile number, for example 71 234 567.'); } }],
            'email' => ['nullable', 'email', 'max:190'],
        ]);
        $a->fill(['phone' => Sms::normalise($data['phone']), 'email' => $data['email'] ? strtolower($data['email']) : null])->save();

        return response()->json(PortalData::for($a));
    }

    public function alertSettings(Request $request)
    {
        $a = $this->account($request, true);
        $data = $request->validate(['sms' => ['required', 'boolean'], 'email' => ['required', 'boolean'], 'low_balance_l' => ['required', 'integer', 'min:0', 'max:100000']]);
        $a->fill(['alert_sms' => $data['sms'], 'alert_email' => $data['email'], 'low_balance_l' => $data['low_balance_l']])->save();

        return response()->json(PortalData::for($a));
    }

    public function readAlerts(Request $request)
    {
        $a = $this->account($request, true);
        $ids = $request->validate(['ids' => ['nullable', 'array'], 'ids.*' => ['integer']])['ids'] ?? null;
        PortalAlert::where('customer_account_id', $a->id)->whereNull('read_at')->when($ids, fn ($q) => $q->whereIn('id', $ids))->update(['read_at' => now()]);

        return response()->json(['ok' => true]);
    }
}
