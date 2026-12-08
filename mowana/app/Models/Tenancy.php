<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A tenant occupying one of a landlord's metered properties for the length of a lease. */
class Tenancy extends Model
{
    protected $fillable = ['landlord_account_id', 'tenant_account_id', 'dev_eui', 'plot', 'starts_on', 'ends_on', 'ended_at', 'end_reason', 'created_by'];

    protected $casts = ['starts_on' => 'date', 'ends_on' => 'date', 'ended_at' => 'datetime'];

    public function landlord(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class, 'landlord_account_id');
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class, 'tenant_account_id');
    }

    public function active(): bool
    {
        return ! $this->ended_at;
    }
}
