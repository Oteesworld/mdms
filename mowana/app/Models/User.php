<?php

namespace App\Models;

use App\Support\Access;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    protected $fillable = ['name', 'email', 'password', 'role_id', 'title', 'scope', 'status', 'last_seen_at', 'customer_account_id'];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_seen_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    public function customerAccount(): BelongsTo
    {
        return $this->belongsTo(CustomerAccount::class);
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function isCustomer(): bool
    {
        return (bool) optional($this->role)->is_customer;
    }

    /** Effective level (0 none, 1 limited, 2 full) for a capability or screen.<key> permission. */
    public function level(string $key): int
    {
        return Access::for($this)[$key] ?? 0;
    }

    public function can_(string $key, int $min = 1): bool
    {
        return $this->level($key) >= $min;
    }
}
