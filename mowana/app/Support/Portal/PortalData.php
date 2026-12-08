<?php

namespace App\Support\Portal;

use App\Models\CustomerAccount;
use App\Models\KycDocument;
use App\Models\Purchase;
use App\Models\SupportTicket;
use App\Models\Tenancy;

/** Everything the myaccount portal shows for one customer account. */
final class PortalData
{
    public static function for(CustomerAccount $a): array
    {
        $a->loadMissing('meters', 'users');
        $tenancies = Tenancy::with('tenant.users')->where('landlord_account_id', $a->id)->latest('starts_on')->get();
        $myLease = Tenancy::with('landlord')->where('tenant_account_id', $a->id)->whereNull('ended_at')->get()->keyBy('dev_eui');

        return [
            'account' => [
                'id' => $a->id, 'accountNo' => $a->account_no, 'name' => $a->name, 'kind' => $a->kind, 'relationship' => $a->relationship,
                'isLandlord' => $a->isLandlord(), 'phone' => $a->phone, 'email' => $a->email,
                'kyc' => ['status' => $a->kyc_status, 'verifiedAt' => optional($a->kyc_verified_at)->toIso8601String(),
                    'name' => $a->name, 'idType' => $a->id_type, 'idTypeLabel' => CustomerAccount::ID_TYPES[$a->id_type] ?? null, 'idNumber' => self::maskId($a->id_number),
                    'physicalAddress' => $a->physical_address, 'postalAddress' => $a->postal_address],
                'alerts' => ['sms' => $a->alert_sms, 'email' => $a->alert_email, 'lowBalanceL' => $a->low_balance_l],
                'logins' => $a->users->count(),
            ],
            'meters' => $a->meters->map(function ($m) use ($myLease) {
                $d = MeterDirectory::describe($m->dev_eui);
                $lease = $myLease->get($m->dev_eui);

                return ['devEui' => $m->dev_eui, 'label' => $m->label, 'meterNo' => $d['meterNo'], 'stsNo' => $d['stsNo'], 'plot' => $m->plot ?: $d['plot'],
                    'link' => $m->link, 'canVend' => $m->can_vend,
                    'lease' => $lease ? ['landlord' => $lease->landlord->name, 'startsOn' => $lease->starts_on->toDateString(), 'endsOn' => optional($lease->ends_on)->toDateString()] : null];
            })->values()->all(),
            'tenancies' => $a->isLandlord() ? $tenancies->map(fn ($t) => self::tenancy($t))->values()->all() : [],
            'purchases' => Purchase::where('customer_account_id', $a->id)->latest()->limit(200)->get()->map(fn ($p) => self::purchase($p))->all(),
            'alerts' => $a->alerts()->latest()->limit(40)->get()->map(fn ($x) => ['id' => $x->id, 'kind' => $x->kind, 'level' => $x->level, 'title' => $x->title, 'body' => $x->body,
                'devEui' => $x->dev_eui, 'at' => $x->created_at->toIso8601String(), 'read' => (bool) $x->read_at])->all(),
            'tickets' => $a->tickets()->latest()->limit(50)->get()->map(fn ($t) => self::ticket($t))->all(),
            'kycRequests' => $a->kycRequests()->with('documents')->latest()->limit(10)->get()->map(fn ($r) => ['id' => $r->id, 'status' => $r->status,
                'changes' => $r->changes, 'message' => $r->message, 'note' => $r->review_note, 'at' => $r->created_at->toIso8601String(),
                'reviewedAt' => optional($r->reviewed_at)->toIso8601String(),
                'documents' => $r->documents->map(fn ($d) => ['id' => $d->id, 'kind' => $d->kind, 'kindLabel' => KycDocument::KINDS[$d->kind] ?? $d->kind, 'filename' => $d->filename, 'size' => $d->size])->all()])->all(),
            'options' => ['idTypes' => CustomerAccount::ID_TYPES, 'docKinds' => KycDocument::KINDS, 'ticketCategories' => SupportTicket::CATEGORIES,
                'payMethods' => Payments::METHODS, 'kycFields' => CustomerAccount::KYC],
            'integrations' => Integrations::public(),
        ];
    }

    public static function tenancy(Tenancy $t): array
    {
        $login = $t->tenant->users->first();

        return ['id' => $t->id, 'devEui' => $t->dev_eui, 'plot' => $t->plot, 'tenant' => $t->tenant->name, 'tenantAccountNo' => $t->tenant->account_no,
            'phone' => $t->tenant->phone, 'email' => $login?->email ?: $t->tenant->email, 'hasLogin' => (bool) $login,
            'startsOn' => $t->starts_on->toDateString(), 'endsOn' => optional($t->ends_on)->toDateString(),
            'endedAt' => optional($t->ended_at)->toIso8601String(), 'endReason' => $t->end_reason, 'active' => $t->active()];
    }

    public static function purchase(Purchase $p): array
    {
        return ['id' => $p->id, 'reference' => $p->reference, 'devEui' => $p->dev_eui, 'meterNo' => $p->meter_no, 'stsNo' => $p->sts_no,
            'amount' => (float) $p->amount, 'litres' => $p->units_l, 'token' => $p->token, 'channel' => $p->channel, 'status' => $p->status,
            'failure' => $p->failure, 'test' => $p->test, 'at' => $p->created_at->toIso8601String(), 'issuedAt' => optional($p->issued_at)->toIso8601String()];
    }

    public static function ticket(SupportTicket $t): array
    {
        return ['id' => $t->id, 'reference' => $t->reference, 'category' => $t->category, 'categoryLabel' => SupportTicket::CATEGORIES[$t->category] ?? $t->category,
            'subject' => $t->subject, 'body' => $t->body, 'status' => $t->status, 'devEui' => $t->dev_eui, 'crm' => $t->crm_state, 'crmRef' => $t->crm_ref,
            'at' => $t->created_at->toIso8601String()];
    }

    /** Only the last 3 characters of an ID number are shown. */
    public static function maskId(?string $id): ?string
    {
        if (! $id) {
            return null;
        }

        return str_repeat('•', max(0, mb_strlen($id) - 3)).mb_substr($id, -3);
    }
}
