<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NetworkChange extends Model
{
    protected $fillable = ['user_id', 'action', 'object_id', 'name', 'detail'];

    protected function casts(): array
    {
        return ['detail' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
