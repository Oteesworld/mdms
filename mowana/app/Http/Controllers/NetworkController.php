<?php

namespace App\Http\Controllers;

use App\Models\AppSetting;
use App\Models\NetworkChange;
use App\Support\ChirpStack\ChirpStackException;
use App\Support\ChirpStack\Client;
use App\Support\ChirpStack\Registrar;
use Illuminate\Http\Request;

/** ChirpStack from Mowana: connection settings, form options, and adding gateways. */
class NetworkController extends Controller
{
    /** GET /api/chirpstack/options: device profiles, applications and gateways for the add forms. */
    public function options(Registrar $reg)
    {
        try {
            return response()->json($reg->options() + ['configured' => true]);
        } catch (ChirpStackException $e) {
            return response()->json(['configured' => Client::configured(), 'error' => $e->friendly()], Client::configured() ? 502 : 409);
        }
    }

    /** POST /api/gateways: add a gateway to ChirpStack. */
    public function storeGateway(Request $request, Registrar $reg)
    {
        if ($request->filled('gateway_id')) {
            $request->merge(['gateway_id' => strtolower(preg_replace('/[\s:\-]/', '', $request->input('gateway_id')))]);
        }
        $g = $request->validate([
            'gateway_id' => ['required', 'regex:/^[0-9a-f]{16}$/'],
            'name' => ['required', 'string', 'max:100', 'regex:/^[\w .\-()#\/]+$/u'],
            'description' => ['nullable', 'string', 'max:500'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'altitude' => ['nullable', 'numeric', 'between:-500,9000'],
            'stats_interval' => ['required', 'integer', 'between:5,3600'],
            'site' => ['nullable', 'string', 'max:100'],
        ], ['gateway_id.regex' => 'A gateway ID (EUI-64) is 16 hexadecimal characters.', 'name.regex' => 'Use letters, numbers, spaces and . - ( ) # / in the name.']);
        $g['tags'] = array_filter(['site' => $g['site'] ?? null, 'source' => 'mowana']);
        $reg->createGateway($request->user(), $g);
        \Illuminate\Support\Facades\Cache::forget('live:'.sha1(config('mowana.live_api').'/api/gateways')); // show it in the list sooner

        return response()->json(['created' => $g['gateway_id']], 201);
    }

    public function changes()
    {
        return response()->json(NetworkChange::with('user:id,name')->latest()->limit(100)->get()->map(fn ($c) => [
            'at' => $c->created_at->toIso8601String(), 'action' => $c->action, 'id' => $c->object_id, 'name' => $c->name, 'by' => optional($c->user)->name, 'detail' => $c->detail,
        ]));
    }

    /** PUT /api/admin/chirpstack: connection settings. The API key is stored encrypted and never sent back. */
    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'url' => ['required', 'url:https', 'max:190'],
            'token' => ['nullable', 'string', 'max:2000'],
            'tenant_id' => ['nullable', 'uuid'],
            'application_id' => ['nullable', 'uuid'],
        ], ['url.url' => 'Use the https:// address of the ChirpStack server.']);
        $old = Client::settings();
        $data['url'] = rtrim($data['url'], '/');
        $data['token'] = ($data['token'] ?? '') !== '' ? trim($data['token']) : ($old['token'] ?? null);
        if (empty($data['tenant_id']) && $data['token']) {
            try {
                $data['tenant_id'] = (new Client($data))->findTenant();
            } catch (\Throwable) {
                // a tenant key cannot list tenants: the administrator types the tenant ID
            }
        }
        Registrar::forget();
        AppSetting::put('chirpstack', $data);
        Registrar::forget();

        return response()->json(Client::public());
    }

    /** POST /api/admin/chirpstack/test */
    public function test(Registrar $reg)
    {
        try {
            $o = $reg->options();
        } catch (ChirpStackException $e) {
            return response()->json(['error' => $e->friendly()], 422);
        }

        return response()->json(['profiles' => count($o['profiles']), 'applications' => count($o['applications']), 'gateways' => count($o['gateways'])]);
    }
}
