<?php

namespace App\Http\Controllers\Portal;

use App\Models\Tenancy;
use App\Support\Portal\PortalData;
use App\Support\Portal\Sms;
use App\Support\Portal\Tenancies;
use Illuminate\Http\Request;

/** Landlords manage the tenants of their properties. */
class TenancyController extends Base
{
    public function store(Request $request)
    {
        $a = $this->landlord($request);
        $data = $request->validate([
            'dev_eui' => ['required', 'regex:/^[0-9a-fA-F]{16}$/'],
            'name' => ['required', 'string', 'max:160'],
            'phone' => ['required', 'string', 'max:40', function ($k, $v, $fail) { if (! Sms::normalise($v)) { $fail('Enter the tenant\'s mobile number, for example 71 234 567.'); } }],
            'email' => ['nullable', 'email', 'max:190'],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['nullable', 'date', 'after:starts_on'],
        ], ['ends_on.after' => 'The lease must end after it starts.']);
        Tenancies::start($a, $data, $request->user()->id);

        return response()->json(PortalData::for($a), 201);
    }

    /** Change the lease end date (extend or shorten). */
    public function update(Request $request, Tenancy $tenancy)
    {
        $a = $this->landlord($request);
        abort_unless($tenancy->landlord_account_id === $a->id && $tenancy->active(), 404);
        $data = $request->validate(['ends_on' => ['nullable', 'date', 'after_or_equal:today']], ['ends_on.after_or_equal' => 'Choose today or a later date.']);
        $tenancy->forceFill(['ends_on' => $data['ends_on'] ?? null])->save();

        return response()->json(PortalData::for($a));
    }

    public function end(Request $request, Tenancy $tenancy)
    {
        $a = $this->landlord($request);
        abort_unless($tenancy->landlord_account_id === $a->id && $tenancy->active(), 404);
        $reason = $request->validate(['reason' => ['nullable', 'string', 'max:160']])['reason'] ?? null;
        Tenancies::end($tenancy, $reason ?: 'Ended by the landlord');

        return response()->json(PortalData::for($a));
    }

    private function landlord(Request $request)
    {
        $a = $this->account($request, true);
        abort_unless($a->isLandlord(), 403, 'Only landlord accounts manage tenants.');

        return $a;
    }
}
