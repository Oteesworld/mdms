<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SmsMessage extends Model
{
    protected $fillable = ['customer_account_id', 'to', 'body', 'purpose', 'status', 'provider_ref', 'error'];
}
