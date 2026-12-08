<?php

namespace App\Support\Portal;

use App\Models\BulkMeter;
use App\Models\CustomerAccount;
use App\Models\CustomerMeter;
use App\Models\Meter;
use App\Models\Tenancy;

/**
 * One view of a meter for the portal, from Assets (meters and bulk meters) and the client accounts it is linked to.
 * Used to validate a meter before water is bought for it.
 */
final class MeterDirectory
{
    /** Find a meter by STS number, meter number/serial or DevEUI. */
    public static function find(string $q): ?array
    {
        $q = trim($q);
        $digits = preg_replace('/\s+/', '', $q);
        $eui = preg_match('/^[0-9a-fA-F]{16}$/', $digits) ? strtolower($digits) : null;
        $m = Meter::where('sts_no', $digits)->orWhere('serial', $q)->when($eui, fn ($w) => $w->orWhere('dev_eui', $eui))->first();
        if ($m) {
            return self::describe($m->dev_eui);
        }
        $cm = CustomerMeter::where('sts_no', $digits)->orWhere('label', $q)->when($eui, fn ($w) => $w->orWhere('dev_eui', $eui))->first();
        if ($cm) {
            return self::describe($cm->dev_eui);
        }
        $b = BulkMeter::where('meter_no', $q)->when($eui, fn ($w) => $w->orWhere('dev_eui', $eui))->first();

        return $b && $b->dev_eui ? self::describe($b->dev_eui) : null;
    }

    public static function describe(string $eui): array
    {
        $eui = strtolower($eui);
        $m = Meter::where('dev_eui', $eui)->first();
        $b = $m ? null : BulkMeter::where('dev_eui', $eui)->first();
        $links = CustomerMeter::with('account')->where('dev_eui', $eui)->get();
        $sts = $m?->sts_no ?: $links->pluck('sts_no')->filter()->first();
        $plot = $links->pluck('plot')->filter()->first() ?: $m?->suburb ?: $b?->suburb;
        $buyer = $links->firstWhere('can_vend', true);

        return [
            'devEui' => $eui,
            'meterNo' => $m?->serial ?: $b?->meter_no ?: $links->pluck('label')->filter()->first() ?: strtoupper($eui),
            'stsNo' => $sts,
            'plot' => $plot,
            'kind' => $m ? 'meter' : ($b ? 'bulk' : 'linked'),
            'bulk' => (bool) $b,
            'buyerAccountId' => $buyer?->customer_account_id,
            'holder' => $buyer?->account ? self::mask($buyer->account->name) : null,
        ];
    }

    /** Can this account buy water for the meter? Returns null when it can, or the reason it cannot. */
    public static function refusal(array $meter, CustomerAccount $buyer): ?string
    {
        if ($meter['bulk']) {
            return 'Bulk meters are not prepaid and cannot be vended.';
        }
        if (! $meter['stsNo']) {
            return 'This meter has no STS number on record yet, so a token cannot be issued. Please contact Leeroy Systems.';
        }
        $own = CustomerMeter::where('customer_account_id', $buyer->id)->where('dev_eui', $meter['devEui'])->first();
        if ($own && ! $own->can_vend) {
            $t = Tenancy::with('tenant')->where('dev_eui', $meter['devEui'])->whereNull('ended_at')->first();

            return $t ? 'Your tenant '.$t->tenant->name.' buys water for this property while their lease runs.' : 'Water for this meter is bought by the property owner.';
        }

        return null;
    }

    private static function mask(string $name): string
    {
        return collect(preg_split('/\s+/', trim($name)))->map(fn ($w, $i) => $i === 0 ? $w : mb_substr($w, 0, 1).'.')->implode(' ');
    }
}
