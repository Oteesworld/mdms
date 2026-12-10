<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** GET-only client for the live MDMS API, with a short cache. Mowana never writes to it. */
final class LiveApi
{
    /** @return array{0:int,1:array} HTTP status and JSON body */
    public static function get(string $path, array $query = []): array
    {
        ksort($query);
        $url = config('mowana.live_api').$path.($query ? '?'.http_build_query($query) : '');
        $ttl = max(0, config('mowana.live_cache_seconds'));
        $key = 'live:'.sha1($url);
        if ($ttl && ($hit = Cache::get($key))) {
            return $hit;
        }
        try {
            $r = Http::timeout(config('mowana.live_timeout'))->acceptJson()->withHeaders(['User-Agent' => 'Mowana-MDMS/1.0'])->get($url);
            $json = $r->json();
            $out = [$r->status(), is_array($json) ? $json : ['error' => 'The live API returned an unexpected answer (HTTP '.$r->status().').']];
        } catch (\Throwable $e) {
            Log::warning('live API '.$url.': '.$e->getMessage());
            $out = [502, ['error' => 'Could not reach the live MDMS API.']];
        }
        if ($ttl && $out[0] === 200) {
            Cache::put($key, $out, $ttl);
        }

        return $out;
    }

    /**
     * What a customer needs to know about a meter, from its latest stored data report:
     * water left (purchased minus consumed), meter reading, valve, battery, last contact and alarms.
     */
    public static function summary(string $eui): ?array
    {
        [$status, $d] = self::get('/api/devices/'.strtolower($eui));
        if ($status !== 200) {
            return null;
        }
        if (Meters\Lesira::is($d['device'] ?? [])) {
            Meters\LesiraMeters::collect($eui, $d);
            $p = Meters\LesiraMeters::profile($eui);

            return [
                'devEui' => strtolower($eui), 'name' => $d['device']['name'] ?? null, 'lastSeen' => $d['device']['lastSeenAt'] ?? null,
                'creditL' => null, 'creditAt' => null, // the Lesira frames decoded so far carry no credit
                'readingM3' => $p['reading']['m3'] ?? null, 'readingAt' => $p['reading']['meterTime'] ?? null,
                'purchasedM3' => null, 'lastRechargeM3' => null, 'batteryV' => null, 'batteryPct' => $p['batteryPct'],
                'temperatureC' => $p['temperatureC'], 'todayL' => $p['todayL'], 'yesterdayL' => $p['yesterdayL'],
                'valve' => null, 'leak' => false, 'burst' => false, 'lowVoltage' => false, 'model' => 'lesira',
            ];
        }
        $lk = $d['lastKnown'] ?? [];
        $v = fn ($k) => isset($lk[$k]['v']) && is_numeric($lk[$k]['v']) ? (float) $lk[$k]['v'] : null;
        $t = fn ($k) => $lk[$k]['time'] ?? null;
        $left = $v('totalPurchase') !== null && $v('totalConsumption') !== null ? (int) round(($v('totalPurchase') - $v('totalConsumption')) * 1000) : null;
        $rep = $d['storedDataReport']['object'] ?? [];
        $flag = fn ($k) => isset($rep[$k]) && (int) $rep[$k] === 1;

        return [
            'devEui' => strtolower($eui),
            'name' => $d['device']['name'] ?? null,
            'lastSeen' => $d['device']['lastSeenAt'] ?? null,
            'creditL' => $left,
            'creditAt' => $t('totalConsumption'),
            'readingM3' => $v('totalFlow'),
            'readingAt' => $t('totalFlow'),
            'purchasedM3' => $v('totalPurchase'),
            'lastRechargeM3' => $v('latestRecharge'),
            'batteryV' => $v('voltageRtu'),
            'valve' => isset($lk['valveState']['v']) ? (in_array($lk['valveState']['v'], [0, '0', 'open', 'Open'], true) ? 'open' : (string) $lk['valveState']['v']) : null,
            'leak' => $flag('leakageStatus'),
            'burst' => $flag('burstAnalysis'),
            'lowVoltage' => $flag('voltageStatus'),
        ];
    }
}
