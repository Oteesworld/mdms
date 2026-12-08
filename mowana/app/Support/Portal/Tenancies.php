<?php

namespace App\Support\Portal;

use App\Models\CustomerAccount;
use App\Models\CustomerMeter;
use App\Models\PortalAlert;
use App\Models\Role;
use App\Models\Tenancy;
use App\Models\User;
use App\Support\MailSettings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Landlords let their metered properties to tenants. While a lease runs the tenant sees the meter and buys its
 * water in their own name; when it ends (by the landlord, or on the lease end date) the tenant loses the meter
 * and the landlord buys again. The tenant keeps their login and purchase history.
 */
final class Tenancies
{
    public static function start(CustomerAccount $landlord, array $d, ?int $by): Tenancy
    {
        $eui = strtolower($d['dev_eui']);
        $own = CustomerMeter::where('customer_account_id', $landlord->id)->where('dev_eui', $eui)->where('link', 'owner')->first();
        if (! $own) {
            throw ValidationException::withMessages(['dev_eui' => 'Choose one of the properties you own.']);
        }
        if (Tenancy::where('dev_eui', $eui)->whereNull('ended_at')->exists()) {
            throw ValidationException::withMessages(['dev_eui' => 'This property already has a tenant. End that lease first.']);
        }
        $email = ! empty($d['email']) ? strtolower($d['email']) : null;
        $existing = $email ? User::with('role')->where('email', $email)->first() : null;
        if ($existing && ! $existing->isCustomer()) {
            throw ValidationException::withMessages(['email' => 'This email belongs to a Leeroy staff login. Use the tenant\'s own email.']);
        }

        $t = DB::transaction(function () use ($landlord, $d, $by, $eui, $own, $email, $existing) {
            // a returning tenant keeps their account and history
            $tenant = $existing?->customerAccount ?? CustomerAccount::create([
                'account_no' => self::nextAccountNo($landlord), 'name' => trim($d['name']), 'kind' => $landlord->kind, 'relationship' => 'tenant',
                'phone' => Sms::normalise($d['phone'] ?? null), 'email' => $email,
            ]);
            $tenant->meters()->updateOrCreate(['dev_eui' => $eui], ['sts_no' => $own->sts_no, 'label' => $own->label, 'plot' => $own->plot, 'link' => 'occupant', 'can_vend' => true]);
            $own->forceFill(['can_vend' => false])->save();
            if ($email && ! $existing) {
                User::create(['name' => trim($d['name']), 'email' => $email, 'password' => Str::random(40),
                    'role_id' => Role::where('is_customer', true)->value('id'), 'status' => 'active', 'title' => 'Tenant',
                    'scope' => $tenant->account_no, 'customer_account_id' => $tenant->id]);
            }

            return Tenancy::create(['landlord_account_id' => $landlord->id, 'tenant_account_id' => $tenant->id, 'dev_eui' => $eui,
                'plot' => $own->plot ?: $own->label, 'starts_on' => $d['starts_on'], 'ends_on' => $d['ends_on'] ?? null, 'created_by' => $by]);
        });
        $t->load('tenant.users');
        $where = $t->plot ?: 'your new home';
        $login = $t->tenant->users->first();
        $link = $login && ! $existing ? self::inviteLink($login) : null;
        Sms::send($t->tenant_account_id, $t->tenant->phone, 'Welcome to Leeroy water at '.$where.'. Buy water and see your usage at '.self::portalUrl()
            .($link ? '. Set your password: '.$link : ($login ? '. Sign in with '.$login->email : '')), 'tenancy');
        PortalAlert::create(['customer_account_id' => $t->tenant_account_id, 'dev_eui' => $t->dev_eui, 'kind' => 'tenancy', 'level' => 'info',
            'title' => 'Welcome to '.$where, 'body' => 'You can now buy water for this property in your own name and follow your usage here.']);

        return $t;
    }

    public static function end(Tenancy $t, string $reason): Tenancy
    {
        if ($t->ended_at) {
            return $t;
        }
        DB::transaction(function () use ($t, $reason) {
            $t->forceFill(['ended_at' => now(), 'end_reason' => $reason])->save();
            CustomerMeter::where('customer_account_id', $t->tenant_account_id)->where('dev_eui', $t->dev_eui)->where('link', 'occupant')->delete();
            if (! Tenancy::where('dev_eui', $t->dev_eui)->whereNull('ended_at')->exists()) {
                CustomerMeter::where('customer_account_id', $t->landlord_account_id)->where('dev_eui', $t->dev_eui)->update(['can_vend' => true]);
            }
        });
        $t->load('tenant', 'landlord');
        $where = $t->plot ?: 'the property';
        Sms::send($t->tenant_account_id, $t->tenant->phone, 'Your lease at '.$where.' has ended, so its water meter is no longer on your Leeroy account. Your purchase history stays available.', 'tenancy');
        PortalAlert::create(['customer_account_id' => $t->tenant_account_id, 'dev_eui' => $t->dev_eui, 'kind' => 'tenancy', 'level' => 'info',
            'title' => 'Lease ended at '.$where, 'body' => 'The meter has been removed from your account. Your purchases are still listed here.']);
        PortalAlert::create(['customer_account_id' => $t->landlord_account_id, 'dev_eui' => $t->dev_eui, 'kind' => 'tenancy', 'level' => 'info',
            'title' => $t->tenant->name.' moved out of '.$where, 'body' => 'You buy water for this property again until the next tenant moves in.']);

        return $t;
    }

    /** Leases whose end date has passed; and a reminder to the landlord a week before. Run daily. */
    public static function daily(): array
    {
        $ended = 0;
        Tenancy::whereNull('ended_at')->whereNotNull('ends_on')->whereDate('ends_on', '<', today())->each(function ($t) use (&$ended) {
            self::end($t, 'Lease ended on '.$t->ends_on->format('j M Y'));
            $ended++;
        });
        $reminded = 0;
        Tenancy::with('tenant')->whereNull('ended_at')->whereDate('ends_on', today()->addDays(7))->each(function ($t) use (&$reminded) {
            PortalAlert::firstOrCreate(['customer_account_id' => $t->landlord_account_id, 'dev_eui' => $t->dev_eui, 'kind' => 'lease_end', 'title' => 'Lease at '.($t->plot ?: 'your property').' ends in 7 days'],
                ['level' => 'warn', 'body' => $t->tenant->name.'\'s lease ends on '.$t->ends_on->format('j M Y').'. Extend it in Tenants if they are staying.']);
            $reminded++;
        });

        return ['ended' => $ended, 'reminded' => $reminded];
    }

    public static function portalUrl(): string
    {
        return 'https://'.config('mowana.portal_host');
    }

    private static function inviteLink(User $u): string
    {
        $token = Password::broker('invites')->createToken($u);

        return self::portalUrl().'/reset-password/'.$token.'?email='.urlencode($u->email);
    }

    private static function nextAccountNo(CustomerAccount $landlord): string
    {
        $n = Tenancy::where('landlord_account_id', $landlord->id)->count() + 1;
        do {
            $no = $landlord->account_no.'-T'.$n++;
        } while (CustomerAccount::where('account_no', $no)->exists());

        return $no;
    }
}
