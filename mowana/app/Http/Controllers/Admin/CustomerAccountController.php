<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CustomerAccount;
use App\Models\Role;
use App\Models\User;
use App\Support\Bootstrap;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Customer portal accounts: who the customer is, which live meters they see, and their portal logins. */
class CustomerAccountController extends Controller
{
    public function index()
    {
        return response()->json(CustomerAccount::with(['meters', 'users'])->orderBy('name')->get()->map(fn ($a) => Bootstrap::account($a, true)));
    }

    public function store(Request $request)
    {
        return $this->save($request, new CustomerAccount, 201);
    }

    public function update(Request $request, CustomerAccount $account)
    {
        return $this->save($request, $account, 200);
    }

    public function destroy(CustomerAccount $account)
    {
        DB::transaction(function () use ($account) {
            $account->users()->delete(); // portal logins only exist for this account
            $account->delete();
        });

        return response()->json(['deleted' => true]);
    }

    private function save(Request $request, CustomerAccount $account, int $status)
    {
        $data = $request->validate([
            'account_no' => ['required', 'string', 'max:40', Rule::unique('customer_accounts', 'account_no')->ignore($account->id)],
            'name' => ['required', 'string', 'max:160'],
            'kind' => ['required', Rule::in(['domestic', 'business', 'government'])],
            'relationship' => ['required', Rule::in(['tenant', 'landlord', 'owner_occupier', 'property_owner'])],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:190'],
            'id_type' => ['nullable', Rule::in(array_keys(CustomerAccount::ID_TYPES))],
            'id_number' => ['nullable', 'string', 'max:40'],
            'physical_address' => ['nullable', 'string', 'max:255'],
            'postal_address' => ['nullable', 'string', 'max:255'],
            'kyc_status' => ['nullable', Rule::in(['pending', 'verified'])],
            'meters' => ['array', 'max:200'],
            'meters.*.sts_no' => ['nullable', 'regex:/^\d{11,20}$/'],
            'meters.*.dev_eui' => ['required', 'regex:/^[0-9a-fA-F]{16}$/', 'distinct:ignore_case'],
            'meters.*.label' => ['nullable', 'string', 'max:120'],
            'meters.*.plot' => ['nullable', 'string', 'max:160'],
            'meters.*.link' => ['required', Rule::in(['owner', 'occupant'])],
            'meters.*.can_vend' => ['boolean'],
            'login' => ['nullable', 'array'],
            'login.name' => ['required_with:login', 'string', 'max:120'],
            'login.email' => ['required_with:login', 'email', 'max:190', 'unique:users,email'],
            'login.password' => ['required_with:login', 'string', 'min:10', 'max:200'],
        ], ['meters.*.dev_eui.regex' => 'A DevEUI is 16 hexadecimal characters.', 'meters.*.sts_no.regex' => 'An STS number is 11 to 20 digits.']);

        DB::transaction(function () use ($account, $data) {
            $account->fill(collect($data)->only(['account_no', 'name', 'kind', 'relationship', 'phone', 'email', 'id_type', 'id_number', 'physical_address', 'postal_address'])->all());
            if (! empty($data['kyc_status']) && $data['kyc_status'] !== $account->kyc_status) {
                $account->fill(['kyc_status' => $data['kyc_status'], 'kyc_verified_at' => $data['kyc_status'] === 'verified' ? now() : null]);
            }
            $account->save();
            if (array_key_exists('meters', $data)) {
                $keep = [];
                foreach ($data['meters'] as $m) {
                    $eui = strtolower($m['dev_eui']);
                    $account->meters()->updateOrCreate(['dev_eui' => $eui], [
                        'sts_no' => $m['sts_no'] ?? null, 'label' => $m['label'] ?? null, 'plot' => $m['plot'] ?? null, 'link' => $m['link'], 'can_vend' => $m['can_vend'] ?? true,
                    ]);
                    $keep[] = $eui;
                }
                $account->meters()->whereNotIn('dev_eui', $keep)->delete();
            }
            if (! empty($data['login'])) {
                User::create([
                    'name' => $data['login']['name'], 'email' => strtolower($data['login']['email']), 'password' => $data['login']['password'],
                    'role_id' => Role::where('is_customer', true)->value('id'), 'status' => 'active',
                    'title' => 'Customer', 'scope' => $account->account_no, 'customer_account_id' => $account->id,
                ]);
            }
        });

        return response()->json(Bootstrap::account($account->fresh(['meters', 'users']), true), $status);
    }
}
