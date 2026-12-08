<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Settings changed in the app. Values are stored encrypted with APP_KEY. */
class AppSetting extends Model
{
    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['key', 'value'];

    protected function casts(): array
    {
        return ['value' => 'encrypted:array'];
    }

    public static function get(string $key, array $default = []): array
    {
        return static::find($key)?->value ?? $default;
    }

    public static function put(string $key, array $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
    }
}
