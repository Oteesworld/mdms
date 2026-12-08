<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use App\Support\Access;
use App\Support\Bootstrap;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class RoleController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60', 'unique:roles,name'],
            'description' => ['nullable', 'string', 'max:190'],
            'copy_from' => ['nullable', 'exists:roles,id'],
        ]);
        $slug = Str::slug($data['name']) ?: 'role';
        $base = $slug;
        for ($i = 2; Role::where('slug', $slug)->exists(); $i++) {
            $slug = $base.'-'.$i;
        }
        $role = Role::create(['name' => $data['name'], 'slug' => $slug, 'description' => $data['description'] ?? null, 'sort' => 50]);
        if (! empty($data['copy_from'])) {
            $src = Role::with('permissions')->find($data['copy_from']);
            if (! $src->is_customer) {
                $role->permissions()->sync($src->permissions->mapWithKeys(fn ($p) => [$p->id => ['level' => $p->pivot->level]]));
            }
        }

        return response()->json(Bootstrap::role($role->load('permissions')), 201);
    }

    public function update(Request $request, Role $role)
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:60', 'unique:roles,name,'.$role->id],
            'description' => ['sometimes', 'nullable', 'string', 'max:190'],
            'levels' => ['sometimes', 'array'],
            'levels.*' => ['integer', 'between:0,2'],
        ]);
        if ($role->slug === 'admin' && isset($data['levels'])) {
            return response()->json(['error' => 'The Admin role always has full access and cannot be changed.'], 422);
        }
        $role->fill(array_intersect_key($data, array_flip(['name', 'description'])))->save();
        if (isset($data['levels'])) {
            $perms = Permission::whereIn('key', array_keys($data['levels']))->get()->keyBy('key');
            if ($role->is_customer) { // customers only ever get the portal screen
                $perms = $perms->filter(fn ($p) => $p->key === 'screen.portal');
            }
            foreach ($perms as $key => $p) {
                $lv = (int) $data['levels'][$key];
                $lv > 0 ? $role->permissions()->syncWithoutDetaching([$p->id => ['level' => $lv]]) : $role->permissions()->detach($p->id);
            }
        }
        Access::forget();

        return response()->json(Bootstrap::role($role->fresh('permissions')));
    }

    public function destroy(Role $role)
    {
        if ($role->is_system) {
            return response()->json(['error' => 'Built-in roles cannot be deleted.'], 422);
        }
        if ($role->users()->exists()) {
            return response()->json(['error' => 'Move this role\'s users to another role first.'], 422);
        }
        $role->delete();

        return response()->json(['deleted' => true]);
    }
}
