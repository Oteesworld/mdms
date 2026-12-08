<?php

namespace App\Http\Controllers;

use App\Models\Meter;
use App\Support\Bootstrap;
use App\Support\ChirpStack\Registrar;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Assets > Meters > Add meter: the meter goes into Mowana's register and, as a device, into ChirpStack. */
class MeterController extends Controller
{
    public function store(Request $request, Registrar $reg)
    {
        foreach (['dev_eui', 'join_eui', 'app_key'] as $k) {
            if ($request->filled($k)) {
                $request->merge([$k => strtolower(preg_replace('/[\s:\-]/', '', $request->input($k)))]);
            }
        }
        $data = $request->validate([
            'serial' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9\-]+$/', Rule::unique('meters', 'serial')],
            'sts_no' => ['required', 'regex:/^\d{11}$/'],
            'meter_class' => ['required', Rule::in(['Domestic', 'Bulk'])],
            'size' => ['required', Rule::in(['DN15', 'DN20', 'DN25', 'DN40', 'DN50', 'DN80', 'DN100', 'DN150', 'DN200'])],
            'model' => ['nullable', 'string', 'max:80'],
            'tariff' => ['required', 'string', 'max:60'],
            'dev_eui' => ['required', 'regex:/^[0-9a-f]{16}$/', Rule::unique('meters', 'dev_eui'), Rule::unique('bulk_meters', 'dev_eui')],
            'join_eui' => ['required', 'regex:/^[0-9a-f]{16}$/'],
            'app_key' => ['required', 'regex:/^[0-9a-f]{32}$/'],
            'device_class' => ['required', Rule::in(['A', 'C'])],
            'cs_application_id' => ['required', 'uuid'],
            'cs_device_profile_id' => ['required', 'uuid'],
            'customer_account_id' => ['nullable', 'exists:customer_accounts,id'],
            'suburb' => ['nullable', 'string', 'max:120'],
            'gateway_id' => ['nullable', 'regex:/^[0-9a-fA-F]{16}$/'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'technician' => ['nullable', 'string', 'max:120'],
            'installed_on' => ['nullable', 'date', 'before_or_equal:today'],
        ], [
            'serial.unique' => 'This serial is already registered.', 'sts_no.regex' => 'The STS meter number is 11 digits.',
            'dev_eui.regex' => 'A DevEUI is 16 hexadecimal characters.', 'dev_eui.unique' => 'A meter with this DevEUI is already registered in Mowana.',
            'join_eui.regex' => 'A JoinEUI is 16 hexadecimal characters.', 'app_key.regex' => 'An AppKey is 32 hexadecimal characters.',
            'cs_device_profile_id.required' => 'Choose a device profile.', 'cs_application_id.required' => 'Choose a ChirpStack application.',
        ]);
        $profile = $reg->checkDevice($data);
        $user = $request->user();
        $meter = DB::transaction(function () use ($data, $profile, $reg, $user) {
            $m = Meter::create(collect($data)->except('app_key')->all() + ['cs_device_profile' => $profile['name'].' · '.$profile['region'].' · '.$profile['mac'], 'created_by' => $user->id]);
            if ($m->customer_account_id) {
                $m->customerAccount->meters()->firstOrCreate(['dev_eui' => $m->dev_eui],
                    ['label' => $m->serial, 'plot' => $m->suburb, 'link' => 'owner', 'can_vend' => true]);
            }
            // last, so a refusal from ChirpStack rolls the whole meter back
            $reg->createDevice($user, $data, $profile, $m->serial, trim($m->meter_class.' '.$m->size.' meter, STS '.$m->sts_no.'. Added from Mowana by '.$user->name.'.'));

            return $m;
        });

        return response()->json(Bootstrap::meter($meter->load('customerAccount')), 201);
    }
}
