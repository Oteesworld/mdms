<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CustomerAccount extends Model
{
    protected $fillable = ['account_no', 'name', 'kind', 'relationship', 'phone'];

    public function meters(): HasMany
    {
        return $this->hasMany(CustomerMeter::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
