<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Meter extends Model
{
    protected $fillable = ['serial', 'sts_no', 'meter_class', 'size', 'model', 'tariff', 'dev_eui', 'join_eui', 'device_class', 'cs_application_id',
        'cs_device_profile_id', 'cs_device_profile', 'customer_account_id', 'suburb', 'gateway_id', 'latitude', 'longitude', 'technician', 'installed_on', 'created_by'];

    protected function casts(): array
    {
        return ['installed_on' => 'date', 'latitude' => 'float', 'longitude' => 'float'];
    }

    public function customerAccount(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class);
    }
}
