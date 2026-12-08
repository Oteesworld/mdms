<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Module extends Model
{
    protected $fillable = ['key', 'name', 'description', 'meta', 'enabled', 'screens', 'permissions', 'sort'];

    protected $casts = ['enabled' => 'bool', 'screens' => 'array', 'permissions' => 'array'];
}
