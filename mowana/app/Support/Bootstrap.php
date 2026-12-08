<?php

namespace App\Support;

use App\Models\BulkMeter;
use App\Models\CustomerAccount;
use App\Models\KycRequest;
use App\Support\Portal\Host;
use App\Support\Portal\Integrations;
use App\Models\Meter;
use App\Support\ChirpStack\Client as ChirpStack;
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
            'portalHost' => config('mowana.portal_host'),
            'onPortalHost' => Host::isPortal(),
        ];
        if (($levels['users.manage'] ?? 0) > 0) {
            $out['users'] = User::with('role')->orderBy('name')->get()->map(fn ($u) => self::user($u))->all();
            $out['roles'] = Role::with('permissions')->withCount('users')->orderBy('sort')->orderBy('id')->get()->map(fn ($r) => self::role($r))->all();
            $out['permissions'] = Permission::orderBy('sort')->get(['key', 'label', 'group'])->all();
            $out['mail'] = MailSettings::public();
            $out['chirpstack'] = ChirpStack::public();
            $out['integrations'] = Integrations::public();
        }
        if (($levels['customers.manage'] ?? 0) > 0) {
            $out['accounts'] = CustomerAccount::with(['meters', 'users'])->orderBy('name')->get()->map(fn ($a) => self::account($a, true))->all();
            $out['kycPending'] = KycRequest::where('status', 'pending')->count();
            $out['roles'] ??= Role::orderBy('sort')->get()->map(fn ($r) => ['id' => $r->id, 'name' => $r->name, 'slug' => $r->slug, 'isCustomer' => $r->is_customer])->all();
        }

        // Clients > Domestic / Business / Government: the registered accounts of each type the user can open
        $kinds = array_keys(array_filter(['domestic' => 'domestic', 'business' => 'business', 'government' => 'gov'], fn ($s) => ($levels['screen.'.$s] ?? 0) > 0));
        if ($kinds && ! $user->isCustomer()) {
            $withLogins = ($levels['customers.manage'] ?? 0) > 0;
            $out['clients'] = CustomerAccount::with(['meters', 'users'])->whereIn('kind', $kinds)->orderBy('name')->get()->map(fn ($a) => self::account($a, $withLogins))->all();
        }
        // meters added in Mowana: staff who can open a meter or map screen see them (they are also live ChirpStack devices)
        if (! $user->isCustomer() && collect(['meters', 'mdm', 'map', 'dash'])->contains(fn ($s) => ($levels['screen.'.$s] ?? 0) > 0)) {
            $out['meters'] = Meter::with('customerAccount')->latest()->get()->map(fn ($m) => self::meter($m))->all();
        }
        $out['csReady'] = ChirpStack::configured();
        if (($levels['screen.bulk'] ?? 0) > 0) {
            $out['bulkMeters'] = BulkMeter::with('customerAccount')->orderBy('meter_no')->get()->map(fn ($m) => self::bulkMeter($m))->all();
            $out['bulkOptions'] = ['roles' => BulkMeter::ROLES, 'sizes' => BulkMeter::SIZES, 'types' => BulkMeter::TYPES, 'statuses' => BulkMeter::STATUSES,
                'accounts' => CustomerAccount::orderBy('name')->get(['id', 'name', 'account_no', 'kind'])->map(fn ($a) => ['id' => $a->id, 'name' => $a->name, 'accountNo' => $a->account_no, 'kind' => $a->kind])->all()];
        }

        return $out;
    }

    public static function meter(Meter $m): array
    {
        return [
            'id' => $m->id, 'serial' => $m->serial, 'stsNo' => $m->sts_no, 'meterClass' => $m->meter_class, 'size' => $m->size, 'model' => $m->model,
            'tariff' => $m->tariff, 'devEui' => $m->dev_eui, 'deviceClass' => $m->device_class, 'profile' => $m->cs_device_profile,
            'account' => $m->customerAccount ? $m->customerAccount->name.' · '.$m->customerAccount->account_no : null,
            'suburb' => $m->suburb, 'gatewayId' => $m->gateway_id, 'lat' => $m->latitude, 'lng' => $m->longitude,
            'technician' => $m->technician, 'installedOn' => optional($m->installed_on)->toDateString(), 'addedAt' => $m->created_at->toIso8601String(),
        ];
    }

    public static function bulkMeter(BulkMeter $m): array
    {
        return [
            'id' => $m->id, 'meterNo' => $m->meter_no, 'name' => $m->name, 'devEui' => $m->dev_eui, 'role' => $m->role,
            'roleLabel' => BulkMeter::ROLES[$m->role] ?? $m->role, 'dma' => $m->dma, 'suburb' => $m->suburb, 'size' => $m->size,
            'meterType' => $m->meter_type, 'lat' => $m->latitude, 'lng' => $m->longitude, 'installedOn' => optional($m->installed_on)->toDateString(),
            'accountId' => $m->customer_account_id, 'account' => $m->customerAccount ? $m->customerAccount->name.' · '.$m->customerAccount->account_no : null,
            'status' => $m->status, 'notes' => $m->notes, 'profile' => $m->cs_device_profile,
        ];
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
            'relationship' => $a->relationship, 'phone' => $a->phone, 'portalLogins' => $a->users->count(),
            'email' => $a->email, 'kycStatus' => $a->kyc_status,
            'meters' => $a->meters->map(fn ($m) => ['id' => $m->id, 'devEui' => $m->dev_eui, 'stsNo' => $m->sts_no, 'label' => $m->label, 'plot' => $m->plot, 'link' => $m->link, 'canVend' => $m->can_vend])->values()->all(),
        ];
        if ($withLogins) { // staff who manage customer accounts: KYC details too
            $out += ['idType' => $a->id_type, 'idNumber' => $a->id_number, 'physicalAddress' => $a->physical_address, 'postalAddress' => $a->postal_address];
            $out['logins'] = $a->users->map(fn ($u) => ['id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'status' => $u->status])->values()->all();
        }

        return $out;
    }
}
