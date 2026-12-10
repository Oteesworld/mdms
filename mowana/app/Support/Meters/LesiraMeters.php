<?php

namespace App\Support\Meters;

use App\Models\DeviceFrame;
use App\Support\LiveApi;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Log;

/**
 * Readings and consumption for Lesira meters, from frames Mowana stores itself (the live API keeps only the
 * device's last ~10 uplinks and has no decoder for them). Answers in the same shape as the live API's
 * /consumption so the existing meter profile, usage charts and customer portal work unchanged.
 */
final class LesiraMeters
{
    private const TOL = 90 * 60; // a reading within 90 minutes of midnight counts as the midnight reading

    /** Lesira meters Mowana collects on its schedule (more are picked up when their profile is opened). */
    public static function known(): array
    {
        $cfg = array_filter(array_map('trim', explode(',', strtolower((string) config('mowana.lesira_meters')))));

        return array_values(array_unique(array_merge($cfg, DeviceFrame::query()->distinct()->pluck('dev_eui')->all())));
    }

    public static function isLesira(string $eui): bool
    {
        $eui = strtolower($eui);
        if (in_array($eui, self::known(), true)) {
            return true;
        }
        [$status, $d] = LiveApi::get('/api/devices/'.$eui);

        return $status === 200 && Lesira::is($d['device'] ?? []);
    }

    /** Store new uplinks from a live-API device record. Returns how many were new. */
    public static function collect(string $eui, array $d): int
    {
        $eui = strtolower($eui);
        $new = 0;
        foreach ($d['events'] ?? [] as $ev) {
            if (($ev['type'] ?? '') !== 'up' || empty($ev['dataHex']) || empty($ev['time']) || ! isset($ev['fPort'])) {
                continue;
            }
            $f = Lesira::decode((int) $ev['fPort'], (string) $ev['dataHex']);
            $at = CarbonImmutable::parse($ev['time'])->utc();
            $rx = $ev['rx'][0] ?? [];
            $frame = DeviceFrame::firstOrCreate(['dev_eui' => $eui, 'received_at' => $at, 'f_port' => (int) $ev['fPort']], [
                'f_cnt' => $ev['fCnt'] ?? null,
                'payload_hex' => substr(strtolower((string) $ev['dataHex']), 0, 512),
                'meter_time' => isset($f['meterTime']) ? CarbonImmutable::parse($f['meterTime']) : null,
                'reading_l' => $f['reading_l'] ?? null,
                'data' => $f,
                'rssi' => isset($rx['rssi']) ? (int) $rx['rssi'] : null,
                'snr' => isset($rx['snr']) ? (float) $rx['snr'] : null,
            ]);
            $new += $frame->wasRecentlyCreated ? 1 : 0;
        }

        return $new;
    }

    /** Scheduled: fetch and store the latest uplinks of every known Lesira meter. */
    public static function collectAll(): array
    {
        $out = [];
        foreach (self::known() as $eui) {
            [$status, $d] = LiveApi::get('/api/devices/'.$eui);
            if ($status === 200) {
                $out[$eui] = self::collect($eui, $d);
            } else {
                Log::warning("Lesira collect {$eui}: live API answered {$status}");
                $out[$eui] = null;
            }
        }

        return $out;
    }

    /** Readings in time order: [t (unix, UTC), litres, kind]. Same meter time = one reading. */
    public static function readings(string $eui): array
    {
        $rows = DeviceFrame::where('dev_eui', strtolower($eui))->whereNotNull('reading_l')->whereNotNull('meter_time')
            ->orderBy('meter_time')->get(['meter_time', 'reading_l', 'f_port']);
        $out = [];
        foreach ($rows as $r) {
            $t = $r->meter_time->getTimestamp();
            $last = end($out);
            if ($last && $last[0] === $t) {
                continue;
            }
            $out[] = [$t, (int) $r->reading_l, $r->f_port === 60 ? 'midnight' : 'live'];
        }
        // drop a single reading that jumps far from both neighbours (a corrupt frame)
        return array_values(array_filter($out, function ($r, $i) use ($out) {
            $a = $out[$i - 1] ?? null;
            $b = $out[$i + 1] ?? null;

            return ! ($a && abs($r[1] - $a[1]) > 1_000_000 && (! $b || abs($r[1] - $b[1]) > 1_000_000));
        }, ARRAY_FILTER_USE_BOTH));
    }

    /** Same answer as the live API's GET /api/devices/{eui}/consumption. */
    public static function consumption(string $eui, string $unit, int $count): array
    {
        $rd = self::readings($eui);
        $iso = fn (int $t) => gmdate('Y-m-d\TH:i:s.000\Z', $t);
        $first = DeviceFrame::where('dev_eui', strtolower($eui))->min('received_at');
        $base = ['enabled' => true, 'timeZone' => Lesira::TZ, 'unit' => $unit, 'since' => $rd ? $iso($rd[0][0]) : ($first ? CarbonImmutable::parse($first)->toIso8601ZuluString() : null),
            'lastReading' => $rd ? $iso(end($rd)[0]) : null, 'readings' => count($rd), 'hourlyRecords' => false, 'source' => 'mowana-lesira'];
        $now = time();
        if ($unit !== 'day') {
            $from = $now - max(1, min($count, 24 * 400)) * 3600;
            $iv = [];
            for ($i = 1; $i < count($rd); $i++) {
                if ($rd[$i][0] > $from) {
                    $iv[] = ['from' => $iso($rd[$i - 1][0]), 'to' => $iso($rd[$i][0]), 'minutes' => (int) round(($rd[$i][0] - $rd[$i - 1][0]) / 60),
                        'used_l' => max(0, $rd[$i][1] - $rd[$i - 1][1]), 'reading_m3' => round($rd[$i][1] / 1000, 3), 'source' => $rd[$i][2]];
                }
            }

            return $base + ['intervals' => $iv];
        }
        $count = max(1, min($count, 400));
        $tz = new \DateTimeZone(Lesira::TZ);
        $today = CarbonImmutable::now($tz)->startOfDay();
        $near = function (int $t) use ($rd) {
            $best = null;
            foreach ($rd as $r) {
                $d = abs($r[0] - $t);
                if ($d <= self::TOL && (! $best || $d < abs($best[0] - $t))) {
                    $best = $r;
                }
            }

            return $best;
        };
        $buckets = [];
        for ($k = $count - 1; $k >= 0; $k--) {
            $a = $today->subDays($k)->getTimestamp();
            $b = $today->subDays($k - 1)->getTimestamp();
            $day = $today->subDays($k)->format('Y-m-d');
            $ra = $near($a);
            $rb = $k === 0 ? null : $near($b);
            $inside = array_values(array_filter($rd, fn ($r) => $r[0] >= $a - self::TOL && $r[0] <= min($b + self::TOL, $now)));
            if ($ra && $rb) {
                $buckets[] = ['start' => $day, 'used_l' => max(0, $rb[1] - $ra[1]), 'state' => 'exact', 'from' => $iso($ra[0]), 'to' => $iso($rb[0])];
            } elseif ($k === 0 && $ra && $inside) {
                $l = end($inside);
                $buckets[] = ['start' => $day, 'used_l' => max(0, $l[1] - $ra[1]), 'state' => 'so-far', 'from' => $iso($ra[0]), 'to' => $iso($l[0])];
            } elseif (count($inside) >= 2) {
                $f = $inside[0];
                $l = end($inside);
                $buckets[] = ['start' => $day, 'used_l' => max(0, $l[1] - $f[1]), 'state' => 'partial', 'from' => $iso($f[0]), 'to' => $iso($l[0])];
            } else {
                $buckets[] = ['start' => $day, 'used_l' => null, 'state' => 'no-data'];
            }
        }

        return $base + ['buckets' => $buckets];
    }

    /** What the meter profile shows: latest reading, usage today / yesterday / 7 days, battery, temperature, frames. */
    public static function profile(string $eui): array
    {
        $eui = strtolower($eui);
        $last = DeviceFrame::where('dev_eui', $eui)->whereNotNull('reading_l')->orderByDesc('meter_time')->first();
        $days = self::consumption($eui, 'day', 31)['buckets'];
        $today = end($days);
        $exact = array_values(array_filter($days, fn ($b) => $b['state'] === 'exact'));
        $yest = $days[count($days) - 2] ?? null;
        $week = array_slice($days, -8, 7);
        $weekKnown = array_filter($week, fn ($b) => $b['used_l'] !== null);
        $ports = [];
        foreach (DeviceFrame::where('dev_eui', $eui)->selectRaw('f_port, count(*) as n, max(received_at) as last')->groupBy('f_port')->get() as $p) {
            $ports[] = ['fPort' => (int) $p->f_port, 'label' => Lesira::PORTS[$p->f_port] ?? 'Port '.$p->f_port, 'count' => (int) $p->n, 'last' => CarbonImmutable::parse($p->last)->toIso8601ZuluString()];
        }
        $d = $last?->data ?? [];

        return [
            'model' => 'Lesira SPMC prepaid',
            'decoder' => 'Mowana (ChirpStack codec does not decode this meter)',
            'reading' => $last ? ['litres' => $last->reading_l, 'm3' => round($last->reading_l / 1000, 3), 'meterTime' => $last->meter_time->toIso8601ZuluString(),
                'meterTimeLocal' => $d['meterTimeLocal'] ?? null, 'receivedAt' => $last->received_at->toIso8601ZuluString(), 'kind' => $d['kind'] ?? null] : null,
            'batteryPct' => $d['battery_pct'] ?? null,
            'temperatureC' => $d['temperature_c'] ?? null,
            'statusHex' => $d['status_hex'] ?? null,
            // no reading after midnight yet: today's usage is not known (the meter reads at midnight)
            'todayL' => $today && $today['used_l'] !== null && ($today['from'] ?? null) !== ($today['to'] ?? null) ? $today['used_l'] : null,
            'todayState' => $today && $today['state'] === 'so-far' && $today['from'] === $today['to'] ? 'waiting' : ($today['state'] ?? null),
            'yesterdayL' => $yest['used_l'] ?? null,
            'yesterdayState' => $yest['state'] ?? null,
            'last7L' => $weekKnown ? array_sum(array_column($weekKnown, 'used_l')) : null,
            'last7Days' => count($weekKnown),
            'avgDayL' => $exact ? (int) round(array_sum(array_column($exact, 'used_l')) / count($exact)) : null,
            'fullDays' => count($exact),
            'framesStored' => DeviceFrame::where('dev_eui', $eui)->count(),
            'since' => optional(DeviceFrame::where('dev_eui', $eui)->min('received_at'), fn ($v) => CarbonImmutable::parse($v)->toIso8601ZuluString()),
            'ports' => $ports,
        ];
    }

    /** Live-API device record with Lesira frames decoded and Mowana's profile attached. */
    public static function enrich(string $eui, array $d): array
    {
        self::collect($eui, $d);
        foreach ($d['events'] ?? [] as $i => $ev) {
            if (($ev['type'] ?? '') === 'up' && ! empty($ev['dataHex']) && isset($ev['fPort'])) {
                $dec = Lesira::decode((int) $ev['fPort'], (string) $ev['dataHex']);
                $d['events'][$i]['object'] = $dec + ['rawHex' => strtolower($ev['dataHex'])];
            }
        }
        $d['lesira'] = self::profile($eui);

        return $d;
    }
}
