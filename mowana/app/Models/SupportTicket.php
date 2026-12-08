<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupportTicket extends Model
{
    public const CATEGORIES = ['leak' => 'Report a leak', 'meter' => 'Meter problem', 'token' => 'Token not loading', 'billing' => 'Billing or purchase', 'account' => 'My account', 'other' => 'Something else'];

    protected $fillable = ['reference', 'customer_account_id', 'user_id', 'dev_eui', 'category', 'subject', 'body', 'status', 'crm_ref', 'crm_state', 'crm_error'];

    public function account(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class, 'customer_account_id');
    }
}
