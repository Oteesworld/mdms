<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Role extends Model
{
    protected $fillable = ['name', 'slug', 'description', 'is_system', 'is_customer', 'sort'];

    protected $casts = ['is_system' => 'bool', 'is_customer' => 'bool'];

    public function permissions(): BelongsToMany
    {
        return $this->belongsToMany(Permission::class)->withPivot('level');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    /** @return array<string,int> permission key => level */
    public function levels(): array
    {
        return $this->permissions->mapWithKeys(fn ($p) => [$p->key => (int) $p->pivot->level])->all();
    }
}
