<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A customer's request to update their KYC details. Staff approve it; customers never edit KYC directly. */
class KycRequest extends Model
{
    protected $fillable = ['customer_account_id', 'user_id', 'changes', 'message', 'status', 'reviewed_by', 'reviewed_at', 'review_note'];

    protected $casts = ['changes' => 'array', 'reviewed_at' => 'datetime'];

    public function account(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class, 'customer_account_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(KycDocument::class);
    }
}
