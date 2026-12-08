<?php

namespace App\Http\Controllers;

use App\Models\CustomerMeter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Read-only pass-through to the live MDMS API (ChirpStack gateways and devices, stored meter history).
 * Only GET requests to a fixed list of paths are forwarded, so Mowana can never change live data.
 * Customers may only read their own meters; gateway data is for staff.
 */
class LiveController extends Controller
{
    private const QUERY = ['unit', 'count', 'days'];

    public function gateways(Request $request, ?string $id = null)
    {
        $user = $request->user();
        if ($user->isCustomer() || ! collect(['gateways', 'network', 'map', 'meters', 'dash'])->contains(fn ($s) => $user->level('screen.'.$s) > 0)) {
            return response()->json(['error' => 'You do not have access to gateway data.'], 403);
        }

        return $this->forward('/api/gateways'.($id ? '/'.strtolower($id) : ''), $request);
    }

    public function device(Request $request, string $eui, ?string $part = null)
    {
        $user = $request->user();
        $eui = strtolower($eui);
        if ($user->isCustomer()) {
            $owns = CustomerMeter::where('customer_account_id', $user->customer_account_id)->where('dev_eui', $eui)->exists();
            if (! $user->customer_account_id || ! $owns) {
                return response()->json(['error' => 'This meter is not on your account.'], 403);
            }
        } elseif (! collect(['meters', 'mdm', 'bulk', 'domestic', 'business', 'gov', 'portal', 'dash', 'map'])->contains(fn ($s) => $user->level('screen.'.$s) > 0)) {
            return response()->json(['error' => 'You do not have access to meter data.'], 403);
        }

        return $this->forward('/api/devices/'.$eui.($part ? '/'.$part : ''), $request);
    }

    private function forward(string $path, Request $request)
    {
        $query = array_filter($request->only(self::QUERY), fn ($v) => is_scalar($v) && preg_match('/^[a-z0-9]{1,12}$/i', (string) $v));
        ksort($query);
        $url = config('mowana.live_api').$path.($query ? '?'.http_build_query($query) : '');
        $ttl = max(0, config('mowana.live_cache_seconds'));
        $fetch = function () use ($url) {
            try {
                $r = Http::timeout(config('mowana.live_timeout'))->acceptJson()->withHeaders(['User-Agent' => 'Mowana-MDMS/1.0'])->get($url);
                $json = $r->json();

                return [$r->status(), is_array($json) ? $json : ['error' => 'The live API returned an unexpected answer (HTTP '.$r->status().').']];
            } catch (\Throwable $e) {
                Log::warning('live API '.$url.': '.$e->getMessage());

                return [502, ['error' => 'Could not reach the live MDMS API.']];
            }
        };
        $key = 'live:'.sha1($url);
        $hit = $ttl ? Cache::get($key) : null;
        [$status, $body] = $hit ?? $fetch();
        if ($ttl && ! $hit && $status === 200) {
            Cache::put($key, [$status, $body], $ttl);
        }

        return response()->json($body, $status)->header('Cache-Control', 'no-store');
    }
}
