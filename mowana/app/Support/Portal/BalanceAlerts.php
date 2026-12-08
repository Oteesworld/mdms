<?php

namespace App\Support\Portal;

use App\Models\CustomerAccount;
use App\Models\PortalAlert;
use App\Support\LiveApi;
use App\Support\MailSettings;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/**
 * Low balance and leak alerts. For each meter a customer buys water for, the water left (purchased minus used,
 * from the meter's latest data report) is compared with the customer's own threshold. One alert per meter per
 * day at most, as a portal alert and, if the customer allows it, an SMS (and email when email is set up).
 */
final class BalanceAlerts
{
    public static function run(): array
    {
        $out = ['checked' => 0, 'low' => 0, 'leak' => 0];
        CustomerAccount::with('meters')->whereHas('meters', fn ($q) => $q->where('can_vend', true))->each(function (CustomerAccount $a) use (&$out) {
            foreach ($a->meters->where('can_vend', true) as $m) {
                $s = LiveApi::summary($m->dev_eui);
                if (! $s) {
                    continue;
                }
                $out['checked']++;
                $name = $m->label ?: ($m->plot ?: strtoupper($m->dev_eui));
                if ($s['creditL'] !== null && $a->low_balance_l > 0 && $s['creditL'] < $a->low_balance_l
                    && self::fresh($a, $m->dev_eui, 'low_balance')) {
                    $left = number_format(max(0, $s['creditL']));
                    self::raise($a, $m->dev_eui, 'low_balance', 'warn', 'Low water balance on '.$name,
                        'About '.$left.' L of water is left on meter '.$name.'. Buy water soon so the supply is not cut off.',
                        'Leeroy water: about '.$left.' L left on meter '.$name.'. Buy water at '.Tenancies::portalUrl());
                    $out['low']++;
                }
                if (($s['leak'] || $s['burst']) && self::fresh($a, $m->dev_eui, 'leak')) {
                    self::raise($a, $m->dev_eui, 'leak', 'bad', ($s['burst'] ? 'Possible burst pipe' : 'Possible leak').' at '.$name,
                        'The meter reports water flowing when it should not. Check taps, toilets, geysers and pipes, or report it in Support.',
                        'Leeroy water: the meter at '.$name.' reports a possible '.($s['burst'] ? 'burst pipe' : 'leak').'. Check your taps and pipes.');
                    $out['leak']++;
                }
            }
        });

        return $out;
    }

    /** No alert of this kind for this meter in the last 24 hours. */
    private static function fresh(CustomerAccount $a, string $eui, string $kind): bool
    {
        return ! PortalAlert::where('customer_account_id', $a->id)->where('dev_eui', $eui)->where('kind', $kind)->where('created_at', '>', now()->subDay())->exists();
    }

    private static function raise(CustomerAccount $a, string $eui, string $kind, string $level, string $title, string $body, string $sms): void
    {
        PortalAlert::create(['customer_account_id' => $a->id, 'dev_eui' => $eui, 'kind' => $kind, 'level' => $level, 'title' => $title, 'body' => $body]);
        if ($a->alert_sms) {
            Sms::send($a->id, $a->phone, $sms, $kind);
        }
        if ($a->alert_email && $a->email && MailSettings::configured()) {
            try {
                MailSettings::apply();
                Mail::raw($body."\n\n".Tenancies::portalUrl(), fn ($m) => $m->to($a->email)->subject($title));
            } catch (\Throwable $e) {
                Log::warning('alert email to account '.$a->id.': '.$e->getMessage());
            }
        }
    }
}
