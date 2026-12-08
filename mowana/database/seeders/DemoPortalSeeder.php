<?php

namespace Database\Seeders;

use App\Models\AppSetting;
use App\Models\CustomerAccount;
use App\Models\Role;
use App\Models\Tenancy;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Test logins for the customer portal on this pre-production site: a landlord with two properties (one let),
 * the tenant, and the Leeroy Systems business account. Created once; changes made afterwards are kept.
 * Only password hashes are stored here; the passwords were handed to the site owner.
 */
class DemoPortalSeeder extends Seeder
{
    public function run(): void
    {
        $customer = Role::where('is_customer', true)->value('id');
        $login = function (CustomerAccount $a, string $name, string $email, string $hash, string $title) use ($customer) {
            if (! User::where('email', $email)->exists()) {
                (new User)->forceFill(['name' => $name, 'email' => $email, 'password' => $hash, 'role_id' => $customer, 'status' => 'active',
                    'title' => $title, 'scope' => $a->account_no, 'customer_account_id' => $a->id])->save();
            }
        };

        $landlord = CustomerAccount::firstOrCreate(['account_no' => 'DEMO-LL-001'], ['name' => 'Demo Landlord', 'kind' => 'domestic', 'relationship' => 'landlord',
            'phone' => '+26771000001', 'email' => 'landlord.demo@mowana.test', 'id_type' => 'omang', 'id_number' => '100000001', 'physical_address' => 'Plot 1, Block 8, Gaborone',
            'kyc_status' => 'verified', 'kyc_verified_at' => now()]);
        $landlord->meters()->firstOrCreate(['dev_eui' => '8695311001828500'], ['sts_no' => '04100000001', 'label' => 'Honeywell 869531', 'plot' => 'House, Plot 1, Block 8', 'link' => 'owner', 'can_vend' => true]);
        $flat = $landlord->meters()->firstOrCreate(['dev_eui' => '9cd9cb00000344b0'], ['sts_no' => '04100000002', 'label' => 'Lesira SPMC', 'plot' => 'Flat A, Plot 2, Block 8', 'link' => 'owner', 'can_vend' => true]);
        $login($landlord, 'Demo Landlord', 'landlord.demo@mowana.test', '$2y$12$6UCV8/S7MlfDlRvLu9yCDuLkWCMGpfmcHHCJ44KttP/nyFwnsmdnG', 'Landlord');

        $tenant = CustomerAccount::firstOrCreate(['account_no' => 'DEMO-LL-001-T1'], ['name' => 'Demo Tenant', 'kind' => 'domestic', 'relationship' => 'tenant',
            'phone' => '+26771000002', 'email' => 'tenant.demo@mowana.test']);
        if (! Tenancy::where('tenant_account_id', $tenant->id)->exists()) {
            $tenant->meters()->firstOrCreate(['dev_eui' => $flat->dev_eui], ['sts_no' => $flat->sts_no, 'label' => $flat->label, 'plot' => $flat->plot, 'link' => 'occupant', 'can_vend' => true]);
            $flat->forceFill(['can_vend' => false])->save();
            Tenancy::create(['landlord_account_id' => $landlord->id, 'tenant_account_id' => $tenant->id, 'dev_eui' => $flat->dev_eui, 'plot' => $flat->plot,
                'starts_on' => now()->startOfMonth()->toDateString(), 'ends_on' => now()->addYear()->endOfMonth()->toDateString()]);
        }
        $login($tenant, 'Demo Tenant', 'tenant.demo@mowana.test', '$2y$12$wEm4Rgvb9qWDHTDCJ42eQe8WUmm6ekoNPdozZ1CyL10gljYo1u/9q', 'Tenant');

        $leeroy = CustomerAccount::where('account_no', 'BUS-000013')->first();
        if ($leeroy) {
            $leeroy->meters()->where('dev_eui', '004a7701240c2033')->whereNull('sts_no')->update(['sts_no' => '04100000003']);
            $login($leeroy, 'Leeroy Systems (test)', 'business.demo@mowana.test', '$2y$12$gO2UC76Wf3WaSjLEFAKIDe5xOrF0xSgQ2DIAcmrCSd7ALAtV25q.a', 'Customer');
        }

        // Purchases can be tried straight away: test mode, unless integrations were already set in Settings.
        if (! AppSetting::find('integrations')) {
            AppSetting::put('integrations', ['sms' => ['mode' => 'test'], 'vending' => ['mode' => 'test'], 'payment' => ['mode' => 'test'], 'crm' => ['mode' => 'off']]);
        }
    }
}
