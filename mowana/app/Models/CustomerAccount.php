<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CustomerAccount extends Model
{
    /** KYC fields: shown to the customer, changed only by staff (or by approving the customer's request). */
    public const KYC = ['name' => 'Full name', 'id_type' => 'ID type', 'id_number' => 'ID number', 'physical_address' => 'Physical address', 'postal_address' => 'Postal address'];

    public const ID_TYPES = ['omang' => 'Omang', 'passport' => 'Passport', 'company_reg' => 'Company registration', 'government' => 'Government entity'];

    protected $fillable = ['account_no', 'name', 'kind', 'relationship', 'phone', 'email', 'id_type', 'id_number', 'physical_address', 'postal_address',
        'kyc_status', 'kyc_verified_at', 'alert_sms', 'alert_email', 'low_balance_l'];

    protected $casts = ['kyc_verified_at' => 'datetime', 'alert_sms' => 'bool', 'alert_email' => 'bool', 'low_balance_l' => 'int'];

    public function meters(): HasMany
    {
        return $this->hasMany(CustomerMeter::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function kycRequests(): HasMany
    {
        return $this->hasMany(KycRequest::class);
    }

    public function purchases(): HasMany
    {
        return $this->hasMany(Purchase::class);
    }

    public function alerts(): HasMany
    {
        return $this->hasMany(PortalAlert::class);
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(SupportTicket::class);
    }

    /** Landlord: tenancies on this account's properties. */
    public function lettings(): HasMany
    {
        return $this->hasMany(Tenancy::class, 'landlord_account_id');
    }

    public function isLandlord(): bool
    {
        return in_array($this->relationship, ['landlord', 'property_owner'], true);
    }
}
