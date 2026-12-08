<?php

namespace Database\Seeders;

use App\Models\CustomerAccount;
use App\Models\Module;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Support\Catalog;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Loads the live app's roles, staff, modules and live client into Mowana. Safe to run again:
 * existing rows (and any edits made in Settings) are kept; only missing rows are added.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $sort = 0;
        $added = []; // permissions new in this release: built-in roles get their default level for them
        foreach (Catalog::SCREENS as $key => $label) {
            $p = Permission::firstOrCreate(['key' => 'screen.'.$key], ['label' => $label, 'group' => 'screens', 'sort' => $sort]);
            $p->wasRecentlyCreated ? $added[] = $p->key : $p->update(['sort' => $sort]);
            $sort++;
        }
        foreach (Catalog::CAPABILITIES as $key => $label) {
            $p = Permission::firstOrCreate(['key' => $key], ['label' => $label, 'group' => 'capabilities', 'sort' => $sort]);
            $p->wasRecentlyCreated ? $added[] = $p->key : $p->update(['sort' => $sort]);
            $sort++;
        }

        $caps = array_keys(Catalog::CAPABILITIES);
        $sort = 0;
        foreach (Catalog::roles() as $slug => [$name, $desc, $levels, $screens]) {
            $role = Role::firstOrNew(['slug' => $slug]);
            if (! $role->exists) {
                $role->fill(['name' => $name, 'description' => $desc, 'is_system' => in_array($slug, ['admin', 'customer']), 'is_customer' => $slug === 'customer', 'sort' => $sort])->save();
                $grant = [];
                foreach ($levels as $i => $lv) {
                    if ($lv > 0) {
                        $grant[Permission::where('key', $caps[$i])->value('id')] = ['level' => $lv];
                    }
                }
                foreach ($screens as $s) {
                    $grant[Permission::where('key', 'screen.'.$s)->value('id')] = ['level' => 2];
                }
                $role->permissions()->sync($grant);
            } elseif ($added) {
                foreach ($added as $key) {
                    $i = array_search($key, $caps, true);
                    $lv = $i !== false ? $levels[$i] : (in_array(substr($key, 7), $screens, true) ? 2 : 0);
                    if ($lv > 0) {
                        $role->permissions()->syncWithoutDetaching([Permission::where('key', $key)->value('id') => ['level' => $lv]]);
                    }
                }
            }
            $sort++;
        }

        $sort = 0;
        foreach (Catalog::MODULES as $key => [$name, $desc, $meta, $enabled, $screens, $perms]) {
            Module::firstOrCreate(['key' => $key], ['name' => $name, 'description' => $desc, 'meta' => $meta, 'enabled' => $enabled, 'screens' => $screens, 'permissions' => $perms, 'sort' => $sort++]);
        }

        foreach (Catalog::STAFF as [$name, $email, $title, $role, $scope, $status]) {
            User::firstOrCreate(['email' => $email], [
                'name' => $name, 'title' => $title, 'scope' => $scope, 'status' => $status,
                'role_id' => Role::where('slug', $role)->value('id'),
                'password' => Str::random(40), // no known password until an admin sets one
            ]);
        }

        $admin = config('mowana.admin');
        if ($admin['email'] && $admin['password']) {
            User::firstOrCreate(['email' => $admin['email']], [
                'name' => $admin['name'], 'title' => 'System Administrator', 'scope' => 'All zones', 'status' => 'active',
                'role_id' => Role::where('slug', 'admin')->value('id'), 'password' => $admin['password'],
            ]);
        } elseif (! User::whereHas('role', fn ($q) => $q->where('slug', 'admin'))->where('status', 'active')->whereNotIn('email', array_column(Catalog::STAFF, 1))->exists()) {
            $this->command?->warn('No sign-in admin: set MOWANA_ADMIN_EMAIL and MOWANA_ADMIN_PASSWORD, then run php artisan db:seed again.');
        }

        // The live business client and its live meter (LIVE_ASSIGN in the live app).
        $leeroy = CustomerAccount::firstOrCreate(['account_no' => 'BUS-000013'], [
            'name' => 'Leeroy Systems', 'kind' => 'business', 'relationship' => 'owner_occupier', 'phone' => '+267 72 266 469',
        ]);
        $leeroy->meters()->firstOrCreate(['dev_eui' => '004a7701240c2033'], ['label' => 'Office meter 1 · 0026230012', 'plot' => 'Gaborone office', 'link' => 'owner', 'can_vend' => true]);

        // customer portal test logins (not in automated tests)
        if (! app()->runningUnitTests()) {
            $this->call(DemoPortalSeeder::class);
        }
    }
}
