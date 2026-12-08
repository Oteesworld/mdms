<?php

namespace App\Support;

use App\Models\CustomerAccount;
use App\Models\Module;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;

/** The data the front end needs at start-up, limited to what the signed-in user may see. */
final class Bootstrap
{
    public static function for(User $user): array
    {
        $user->loadMissing('role', 'customerAccount.meters');
        $levels = Access::for($user);
        $out = [
            'user' => [
                'id' => $user->id, 'name' => $user->name, 'email' => $user->email, 'title' => $user->title,
                'role' => optional($user->role)->name, 'isCustomer' => $user->isCustomer(),
            ],
            'perms' => $levels,
            'screens' => Access::screens($user),
            'modules' => Module::orderBy('sort')->get()->map(fn ($m) => self::module($m))->all(),
            'account' => $user->isCustomer() && $user->customerAccount ? self::account($user->customerAccount) : null,
            'liveApi' => config('mowana.live_api'),
        ];
        if (($levels['users.manage'] ?? 0) > 0) {
            $out['users'] = User::with('role')->orderBy('name')->get()->map(fn ($u) => self::user($u))->all();
            $out['roles'] = Role::with('permissions')->withCount('users')->orderBy('sort')->orderBy('id')->get()->map(fn ($r) => self::role($r))->all();
            $out['permissions'] = Permission::orderBy('sort')->get(['key', 'label', 'group'])->all();
        }
        if (($levels['customers.manage'] ?? 0) > 0) {
            $out['accounts'] = CustomerAccount::with(['meters', 'users'])->orderBy('name')->get()->map(fn ($a) => self::account($a, true))->all();
            $out['roles'] ??= Role::orderBy('sort')->get()->map(fn ($r) => ['id' => $r->id, 'name' => $r->name, 'slug' => $r->slug, 'isCustomer' => $r->is_customer])->all();
        }

        return $out;
    }

    public static function user(User $u): array
    {
        return [
            'id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'title' => $u->title, 'scope' => $u->scope,
            'status' => $u->status, 'roleId' => $u->role_id, 'role' => optional($u->role)->name,
            'isCustomer' => $u->isCustomer(), 'accountId' => $u->customer_account_id,
            'lastSeen' => optional($u->last_seen_at)->toIso8601String(),
        ];
    }

    public static function role(Role $r): array
    {
        return [
            'id' => $r->id, 'name' => $r->name, 'slug' => $r->slug, 'description' => $r->description,
            'isSystem' => $r->is_system, 'isCustomer' => $r->is_customer, 'locked' => $r->slug === 'admin',
            'users' => $r->users_count ?? $r->users()->count(), 'levels' => (object) $r->levels(),
        ];
    }

    public static function module(Module $m): array
    {
        return ['key' => $m->key, 'name' => $m->name, 'description' => $m->description, 'meta' => $m->meta, 'enabled' => $m->enabled, 'screens' => $m->screens];
    }

    public static function account(CustomerAccount $a, bool $withLogins = false): array
    {
        $out = [
            'id' => $a->id, 'accountNo' => $a->account_no, 'name' => $a->name, 'kind' => $a->kind,
            'relationship' => $a->relationship, 'phone' => $a->phone,
            'meters' => $a->meters->map(fn ($m) => ['id' => $m->id, 'devEui' => $m->dev_eui, 'label' => $m->label, 'plot' => $m->plot, 'link' => $m->link, 'canVend' => $m->can_vend])->values()->all(),
        ];
        if ($withLogins) {
            $out['logins'] = $a->users->map(fn ($u) => ['id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'status' => $u->status])->values()->all();
        }

        return $out;
    }
}
