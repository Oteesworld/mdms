<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Support\Access;
use App\Support\Bootstrap;
use Illuminate\Http\Request;

class ModuleController extends Controller
{
    public function update(Request $request, Module $module)
    {
        $data = $request->validate(['enabled' => ['required', 'boolean']]);
        $module->update($data);
        Access::forget();

        return response()->json(Bootstrap::module($module));
    }
}
