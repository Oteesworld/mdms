<?php

namespace App\Support\Portal;

use App\Models\Purchase;

/** The vending system: confirms a meter can be vended and issues its STS token. Test mode issues TEST tokens. */
final class Vending
{
    /** Litres for an amount at the configured tariff (P per 1,000 L). */
    public static function litres(float $amount): int
    {
        $tariff = max(0.01, (float) Integrations::get('vending')['tariff']);

        return (int) floor($amount / $tariff * 1000);
    }

    /** @return array{ok:bool, message:?string} */
    public static function validate(string $stsNo): array
    {
        if (! Integrations::on('vending')) {
            throw new IntegrationOff('Buying water online opens once the vending system is connected.');
        }

        // test mode: the meter checks done by Mowana are the whole validation
        return ['ok' => true, 'message' => null];
    }

    public static function vend(Purchase $p): Purchase
    {
        if (! Integrations::on('vending')) {
            throw new IntegrationOff('The vending system is not connected.');
        }
        $digits = '';
        for ($i = 0; $i < 20; $i++) {
            $digits .= random_int(0, 9);
        }
        $p->fill([
            'token' => trim(chunk_split($digits, 4, ' ')), 'units_l' => self::litres((float) $p->amount),
            'vending_ref' => 'TEST-V'.strtoupper(bin2hex(random_bytes(4))), 'status' => 'issued', 'issued_at' => now(), 'test' => true,
        ])->save();

        return $p;
    }
}
