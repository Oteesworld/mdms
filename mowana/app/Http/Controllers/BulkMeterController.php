<?php

namespace App\Http\Controllers;

use App\Models\BulkMeter;
use App\Support\Bootstrap;
use App\Support\ChirpStack\Registrar;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Assets > Bulk meters: zone, district and source meters registered in Mowana. */
class BulkMeterController extends Controller
{
    public function index()
    {
        return response()->json(BulkMeter::with('customerAccount')->orderBy('meter_no')->get()->map(fn ($m) => Bootstrap::bulkMeter($m)));
    }

    public function store(Request $request, Registrar $reg)
    {
        $data = $this->validated($request, null);
        $m = $this->saveWithNetwork($request, $reg, $data, null);

        return response()->json(Bootstrap::bulkMeter($m->load('customerAccount')), 201);
    }

    /** POST /api/bulk-meters/import: several meters at once, all or nothing. */
    public function import(Request $request)
    {
        $request->validate(['meters' => ['required', 'array', 'min:1', 'max:500']]);
        $made = DB::transaction(function () use ($request) {
            $out = [];
            foreach ($request->input('meters') as $i => $row) {
                $sub = new Request(is_array($row) ? $row : []);
                try {
                    $data = $this->validated($sub, null);
                } catch (\Illuminate\Validation\ValidationException $e) {
                    throw \Illuminate\Validation\ValidationException::withMessages(['meters' => 'Line '.($i + 1).': '.collect($e->errors())->flatten()->first()]);
                }
                if (collect($out)->contains(fn ($m) => strcasecmp($m->meter_no, $data['meter_no']) === 0 || ($data['dev_eui'] && $m->dev_eui === $data['dev_eui']))) {
                    throw \Illuminate\Validation\ValidationException::withMessages(['meters' => 'Line '.($i + 1).': this meter number or DevEUI appears twice in the list.']);
                }
                if ($data['dev_eui']) {
                    try {
                        app(Registrar::class)->requireExisting($data['dev_eui']);
                    } catch (\Illuminate\Validation\ValidationException $e) {
                        throw \Illuminate\Validation\ValidationException::withMessages(['meters' => 'Line '.($i + 1).': '.collect($e->errors())->flatten()->first()]);
                    }
                }
                $out[] = BulkMeter::create($data + ['created_by' => $request->user()->id]);
            }

            return $out;
        });

        return response()->json(['created' => count($made)], 201);
    }

    public function update(Request $request, BulkMeter $bulkMeter, Registrar $reg)
    {
        $this->saveWithNetwork($request, $reg, $this->validated($request, $bulkMeter), $bulkMeter);

        return response()->json(Bootstrap::bulkMeter($bulkMeter->load('customerAccount')));
    }

    public function destroy(BulkMeter $bulkMeter)
    {
        $bulkMeter->delete();

        return response()->json(['deleted' => true]);
    }

    /**
     * A DevEUI on a bulk meter is either a device already in ChirpStack ("existing", checked) or a new one that is
     * registered there now ("register", with a device profile, application, JoinEUI and AppKey).
     */
    private function saveWithNetwork(Request $request, Registrar $reg, array $data, ?BulkMeter $m): BulkMeter
    {
        $mode = $request->input('cs_mode', $data['dev_eui'] ? 'existing' : 'none');
        $changed = $data['dev_eui'] && (! $m || $m->dev_eui !== $data['dev_eui']);
        $cs = [];
        if ($changed && $mode === 'register') {
            foreach (['join_eui', 'app_key'] as $k) {
                if ($request->filled($k)) {
                    $request->merge([$k => strtolower(preg_replace('/[\s:\-]/', '', $request->input($k)))]);
                }
            }
            $cs = $request->validate([
                'cs_device_profile_id' => ['required', 'uuid'], 'cs_application_id' => ['required', 'uuid'],
                'join_eui' => ['required', 'regex:/^[0-9a-f]{16}$/'], 'app_key' => ['required', 'regex:/^[0-9a-f]{32}$/'],
            ], ['cs_device_profile_id.required' => 'Choose a device profile.', 'cs_application_id.required' => 'Choose a ChirpStack application.',
                'join_eui.regex' => 'A JoinEUI is 16 hexadecimal characters.', 'app_key.regex' => 'An AppKey is 32 hexadecimal characters.']);
            $cs['dev_eui'] = $data['dev_eui'];
            $profile = $reg->checkDevice($cs);
            $data['cs_device_profile_id'] = $profile['id'];
            $data['cs_device_profile'] = $profile['name'].' · '.$profile['region'].' · '.$profile['mac'];
        } elseif ($changed) {
            $dev = $reg->requireExisting($data['dev_eui']);
            $data['cs_device_profile_id'] = $dev['deviceProfileId'];
            $data['cs_device_profile'] = null;
        } elseif (! $data['dev_eui']) {
            $data['cs_device_profile_id'] = $data['cs_device_profile'] = null;
        }

        return DB::transaction(function () use ($m, $data, $cs, $reg, $request, $changed, $mode) {
            $saved = $m ? tap($m)->update($data) : BulkMeter::create($data + ['created_by' => $request->user()->id]);
            if ($changed && $mode === 'register') {
                $reg->createDevice($request->user(), $cs, ['id' => $data['cs_device_profile_id'], 'name' => $data['cs_device_profile'], 'region' => ''], $saved->meter_no,
                    'Bulk meter: '.$saved->name.'. Added from Mowana by '.$request->user()->name.'.');
            }

            return $saved;
        });
    }

    private function validated(Request $request, ?BulkMeter $m): array
    {
        if ($request->filled('dev_eui')) {
            $request->merge(['dev_eui' => strtolower(trim($request->input('dev_eui')))]);
        }
        $data = $request->validate([
            'meter_no' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9._\-\/]+$/', Rule::unique('bulk_meters', 'meter_no')->ignore($m?->id)],
            'name' => ['required', 'string', 'max:160'],
            'dev_eui' => ['nullable', 'regex:/^[0-9a-f]{16}$/', Rule::unique('bulk_meters', 'dev_eui')->ignore($m?->id), Rule::unique('meters', 'dev_eui')],
            'role' => ['required', Rule::in(array_keys(BulkMeter::ROLES))],
            'dma' => ['nullable', 'string', 'max:120'],
            'suburb' => ['nullable', 'string', 'max:120'],
            'size' => ['required', Rule::in(BulkMeter::SIZES)],
            'meter_type' => ['required', Rule::in(BulkMeter::TYPES)],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'installed_on' => ['nullable', 'date', 'before_or_equal:today'],
            'customer_account_id' => ['nullable', 'exists:customer_accounts,id'],
            'status' => ['required', Rule::in(BulkMeter::STATUSES)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ], [
            'meter_no.regex' => 'The meter number may only use letters, numbers and . _ - /',
            'meter_no.unique' => 'A bulk meter with this number is already registered.',
            'dev_eui.regex' => 'A DevEUI is 16 hexadecimal characters.',
            'dev_eui.unique' => 'Another bulk meter already uses this DevEUI.',
        ]);
        $data['dev_eui'] = $data['dev_eui'] ?? null;

        return $data;
    }
}
