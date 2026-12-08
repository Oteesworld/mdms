<?php

namespace App\Support\Portal;

use App\Models\AppSetting;

/**
 * Connections the customer portal depends on, set in Settings > Integrations: SMS, vending, payment gateway, CRM.
 * Each is "off" or "test" until its real API is supplied; "test" runs the whole flow without contacting anyone
 * (no SMS is delivered, no money moves, tokens are marked TEST and do not load on a meter).
 */
final class Integrations
{
    public const NAMES = ['sms' => 'SMS', 'vending' => 'Vending system', 'payment' => 'Payment gateway', 'crm' => 'CRM (support tickets)'];

    public const MODES = ['off', 'test'];

    private const DEFAULTS = [
        'sms' => ['mode' => 'off', 'sender' => 'LEEROY'],
        'vending' => ['mode' => 'off', 'tariff' => 15.0, 'min' => 10, 'max' => 2000],
        'payment' => ['mode' => 'off'],
        'crm' => ['mode' => 'off'],
    ];

    public static function all(): array
    {
        $saved = AppSetting::get('integrations');
        $out = [];
        foreach (self::DEFAULTS as $k => $d) {
            $out[$k] = array_merge($d, $saved[$k] ?? []);
        }

        return $out;
    }

    public static function get(string $name): array
    {
        return self::all()[$name];
    }

    public static function mode(string $name): string
    {
        return self::get($name)['mode'];
    }

    public static function on(string $name): bool
    {
        return self::mode($name) !== 'off';
    }

    public static function put(string $name, array $values): void
    {
        $all = AppSetting::get('integrations');
        $all[$name] = array_merge(self::get($name), $values);
        AppSetting::put('integrations', $all);
    }

    /** Buying water needs both the payment gateway and the vending system. */
    public static function canBuy(): bool
    {
        return self::on('vending') && self::on('payment');
    }

    public static function public(): array
    {
        $a = self::all();

        return [
            'sms' => ['mode' => $a['sms']['mode'], 'sender' => $a['sms']['sender']],
            'vending' => ['mode' => $a['vending']['mode'], 'tariff' => (float) $a['vending']['tariff'], 'min' => (int) $a['vending']['min'], 'max' => (int) $a['vending']['max']],
            'payment' => ['mode' => $a['payment']['mode']],
            'crm' => ['mode' => $a['crm']['mode']],
            'canBuy' => self::canBuy(),
        ];
    }
}
