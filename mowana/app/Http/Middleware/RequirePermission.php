<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Usage: ->middleware('perm:users.manage') or 'perm:users.manage,2' for full access only. */
class RequirePermission
{
    public function handle(Request $request, Closure $next, string $key, string $min = '1'): Response
    {
        if (! $request->user() || $request->user()->level($key) < (int) $min) {
            return response()->json(['error' => 'You do not have permission to do this.'], 403);
        }

        return $next($request);
    }
}
