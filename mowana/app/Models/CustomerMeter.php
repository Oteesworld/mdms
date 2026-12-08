<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomerMeter extends Model
{
    protected $fillable = ['dev_eui', 'sts_no', 'label', 'plot', 'link', 'can_vend'];

    protected $casts = ['can_vend' => 'bool'];

    public function account(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class, 'customer_account_id');
    }
}
