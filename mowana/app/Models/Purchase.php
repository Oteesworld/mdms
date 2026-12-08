<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A water purchase and its STS token: bought in the portal, or loaded from the vending system's history. */
class Purchase extends Model
{
    protected $fillable = ['reference', 'customer_account_id', 'user_id', 'dev_eui', 'meter_no', 'sts_no', 'amount', 'units_l', 'token', 'channel',
        'status', 'payment_ref', 'vending_ref', 'failure', 'test', 'issued_at'];

    protected $casts = ['amount' => 'decimal:2', 'test' => 'bool', 'issued_at' => 'datetime'];
}
