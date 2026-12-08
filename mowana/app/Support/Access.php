<?php

namespace App\Support;

use App\Models\Module;
use App\Models\User;

/** Works out what a user may do: role grants, minus anything belonging to a module that is switched off. */
final class Access
{
    /** @var array<int, array<string,int>> */
    private static array $memo = [];

    /** @return array<string,int> permission key => level */
    public static function for(User $user): array
    {
        if (isset(self::$memo[$user->id])) {
            return self::$memo[$user->id];
        }
        if (! $user->isActive() || ! $user->role) {
            return self::$memo[$user->id] = [];
        }
        $levels = $user->role->loadMissing('permissions')->levels();
        foreach (Module::where('enabled', false)->get() as $off) {
            foreach ($off->screens as $s) {
                unset($levels['screen.'.$s]);
            }
            foreach ($off->permissions as $p) {
                unset($levels[$p]);
            }
        }

        return self::$memo[$user->id] = $levels;
    }

    /** Screens the user may open, in navigation order. */
    public static function screens(User $user): array
    {
        $levels = self::for($user);

        return array_values(array_filter(array_keys(Catalog::SCREENS), fn ($s) => ($levels['screen.'.$s] ?? 0) > 0));
    }

    public static function forget(): void
    {
        self::$memo = [];
    }

    public static function portalEnabled(): bool
    {
        return (bool) optional(Module::where('key', 'portal')->first())->enabled;
    }
}
