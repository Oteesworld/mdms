<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PortalAlert extends Model
{
    protected $fillable = ['customer_account_id', 'dev_eui', 'kind', 'level', 'title', 'body', 'read_at'];

    protected $casts = ['read_at' => 'datetime'];
}
