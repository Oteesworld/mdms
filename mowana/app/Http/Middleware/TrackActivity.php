<?php

namespace App\Http\Middleware;

use App\Support\Access;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/** Signs out suspended users (and customers while the portal module is off) and records when users were last seen. */
class TrackActivity
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user && (! $user->isActive() || ($user->isCustomer() && ! Access::portalEnabled()))) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            $msg = $user->isActive() ? 'The customer portal is switched off.' : 'Your account is suspended.';

            return $request->expectsJson() || $request->is('api/*')
                ? response()->json(['error' => $msg], 401)
                : redirect()->route('login')->withErrors(['email' => $msg]);
        }
        if ($user && (! $user->last_seen_at || $user->last_seen_at->lt(now()->subMinute()))) {
            $user->forceFill(['last_seen_at' => now()])->saveQuietly();
        }

        return $next($request);
    }
}
