<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeviceFrame extends Model
{
    protected $fillable = ['dev_eui', 'received_at', 'f_port', 'f_cnt', 'payload_hex', 'meter_time', 'reading_l', 'data', 'rssi', 'snr'];

    protected function casts(): array
    {
        return ['received_at' => 'datetime', 'meter_time' => 'datetime', 'data' => 'array', 'reading_l' => 'integer'];
    }
}
