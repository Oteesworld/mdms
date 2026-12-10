<?php

namespace App\Http\Controllers;

use App\Models\CustomerMeter;
use App\Support\LiveApi;
use App\Support\Meters\LesiraMeters;
use Illuminate\Http\Request;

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

        // Lesira meters: the live API cannot decode their frames, so Mowana decodes them and serves their consumption
        if (($part === null || $part === 'consumption') && LesiraMeters::isLesira($eui)) {
            if ($part === 'consumption') {
                $unit = $request->query('unit') === 'day' ? 'day' : 'interval';
                $count = (int) $request->query('count', $unit === 'day' ? 30 : 72);

                return response()->json(LesiraMeters::consumption($eui, $unit, $count ?: 30))->header('Cache-Control', 'no-store');
            }
            [$status, $body] = LiveApi::get('/api/devices/'.$eui);
            if ($status === 200) {
                $body = LesiraMeters::enrich($eui, $body);
            }

            return response()->json($body, $status)->header('Cache-Control', 'no-store');
        }

        return $this->forward('/api/devices/'.$eui.($part ? '/'.$part : ''), $request);
    }

    private function forward(string $path, Request $request)
    {
        $query = array_filter($request->only(self::QUERY), fn ($v) => is_scalar($v) && preg_match('/^[a-z0-9]{1,12}$/i', (string) $v));
        [$status, $body] = LiveApi::get($path, $query);

        return response()->json($body, $status)->header('Cache-Control', 'no-store');
    }
}
