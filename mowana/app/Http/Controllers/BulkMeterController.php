<?php

namespace App\Http\Controllers;

use App\Models\BulkMeter;
use App\Support\Bootstrap;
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

    public function store(Request $request)
    {
        $data = $this->validated($request, null);
        $m = BulkMeter::create($data + ['created_by' => $request->user()->id]);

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
                $out[] = BulkMeter::create($data + ['created_by' => $request->user()->id]);
            }

            return $out;
        });

        return response()->json(['created' => count($made)], 201);
    }

    public function update(Request $request, BulkMeter $bulkMeter)
    {
        $bulkMeter->update($this->validated($request, $bulkMeter));

        return response()->json(Bootstrap::bulkMeter($bulkMeter->load('customerAccount')));
    }

    public function destroy(BulkMeter $bulkMeter)
    {
        $bulkMeter->delete();

        return response()->json(['deleted' => true]);
    }

    private function validated(Request $request, ?BulkMeter $m): array
    {
        if ($request->filled('dev_eui')) {
            $request->merge(['dev_eui' => strtolower(trim($request->input('dev_eui')))]);
        }
        $data = $request->validate([
            'meter_no' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9._\-\/]+$/', Rule::unique('bulk_meters', 'meter_no')->ignore($m?->id)],
            'name' => ['required', 'string', 'max:160'],
            'dev_eui' => ['nullable', 'regex:/^[0-9a-f]{16}$/', Rule::unique('bulk_meters', 'dev_eui')->ignore($m?->id)],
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
