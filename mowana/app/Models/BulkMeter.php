<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BulkMeter extends Model
{
    public const ROLES = [
        'dma_inlet' => 'DMA inlet', 'dma_outlet' => 'DMA outlet', 'reservoir_outlet' => 'Reservoir outlet',
        'borehole' => 'Borehole / source', 'bulk_customer' => 'Bulk customer', 'zone_boundary' => 'Zone boundary',
    ];

    public const SIZES = ['DN50', 'DN80', 'DN100', 'DN150', 'DN200', 'DN250', 'DN300', 'DN400', 'DN500', 'DN600'];

    public const TYPES = ['Woltman', 'Electromagnetic', 'Ultrasonic', 'Combination'];

    public const STATUSES = ['pending', 'active', 'decommissioned'];

    protected $fillable = ['meter_no', 'name', 'dev_eui', 'role', 'dma', 'suburb', 'size', 'meter_type', 'latitude', 'longitude',
        'installed_on', 'customer_account_id', 'status', 'notes', 'created_by', 'cs_device_profile_id', 'cs_device_profile'];

    protected function casts(): array
    {
        return ['installed_on' => 'date', 'latitude' => 'float', 'longitude' => 'float'];
    }

    public function customerAccount(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class);
    }
}
