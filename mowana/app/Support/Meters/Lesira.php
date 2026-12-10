<?php

namespace App\Support\Meters;

/**
 * Lesira SPMC prepaid water meter frames. The ChirpStack device profile for these meters has no working codec
 * (every uplink arrives as "decoded: false"), so Mowana decodes them here.
 *
 * Layout worked out from meter SPMC270002141927 (DevEUI 9CD9CB00000344B0), December 2026:
 *   fPort 60 "Midnight data" and fPort 61 "Live data", 27 bytes, first byte 0x06:
 *     [5..8]   meter clock, little-endian Unix seconds in local time (Africa/Gaborone): 23:59:59 on midnight frames
 *     [9..12]  total register, little-endian, litres (441 -> 537 -> 796 -> 994 L over 7-9 Dec)
 *     [13..24] status bytes, meaning not known yet (kept raw)
 *     [25]     battery, percent (0x64 = 100)
 *     [26]     temperature, °C (22-30)
 *   fPort 59: daily usage profile (not decoded), fPort 119: encrypted/token frame, fPort 225: "come back" acknowledgement.
 */
final class Lesira
{
    public const TZ = 'Africa/Gaborone';

    public const PORTS = [59 => 'Daily profile', 60 => 'Midnight data', 61 => 'Live data', 119 => 'Token / encrypted frame', 225 => 'Come back (acknowledgement)'];

    /** Is this live-API device record a Lesira meter? */
    public static function is(array $device): bool
    {
        $txt = ($device['deviceProfile']['name'] ?? '').' '.($device['tags']['model'] ?? '').' '.($device['tags']['serial'] ?? '').' '.($device['name'] ?? '');

        return (bool) preg_match('/lesira|\bSPMC/i', $txt);
    }

    /** Decode one frame. Returns the fields Mowana understands, or only the frame label when the layout is unknown. */
    public static function decode(int $fPort, string $hex): array
    {
        $hex = strtolower(preg_replace('/[^0-9a-f]/i', '', $hex));
        $b = $hex === '' ? '' : (string) hex2bin(strlen($hex) % 2 ? '0'.$hex : $hex);
        $out = ['frame' => self::PORTS[$fPort] ?? 'Port '.$fPort, 'fPort' => $fPort];
        if (in_array($fPort, [60, 61], true) && strlen($b) === 27 && ord($b[0]) === 0x06) {
            $local = unpack('V', substr($b, 5, 4))[1];
            $utc = (new \DateTimeImmutable('@'.$local))->setTimezone(new \DateTimeZone('UTC'));
            // the clock counts local time: subtract the local offset to get the real instant
            $offset = (new \DateTimeZone(self::TZ))->getOffset($utc);
            $litres = unpack('V', substr($b, 9, 4))[1];
            $out += [
                'decoded' => true,
                'kind' => $fPort === 60 ? 'midnight' : 'live',
                'meterTime' => $utc->modify('-'.$offset.' seconds')->format('Y-m-d\TH:i:s\Z'),
                'meterTimeLocal' => $utc->format('Y-m-d H:i:s'),
                'reading_l' => $litres,
                'reading_m3' => round($litres / 1000, 3),
                'battery_pct' => ord($b[25]),
                'temperature_c' => ord($b[26]),
                'status_hex' => bin2hex(substr($b, 13, 12)),
                'message_label' => self::PORTS[$fPort].' · '.number_format($litres).' L',
            ];
        } else {
            $out['decoded'] = false;
            $out['message_label'] = $out['frame'];
        }

        return $out;
    }
}
