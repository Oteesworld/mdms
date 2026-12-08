<?php

namespace App\Http\Controllers;

use App\Support\Access;
use App\Support\Portal\Host;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function show()
    {
        return Auth::check() ? redirect('/') : view('auth.login');
    }

    public function login(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string']]);
        $key = 'login:'.Str::lower($data['email']).'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw ValidationException::withMessages(['email' => 'Too many attempts. Try again in '.RateLimiter::availableIn($key).' seconds.']);
        }
        if (! Auth::attempt(['email' => $data['email'], 'password' => $data['password']], $request->boolean('remember'))) {
            RateLimiter::hit($key, 60);
            throw ValidationException::withMessages(['email' => 'These details do not match an account.']);
        }
        RateLimiter::clear($key);
        $user = Auth::user();
        $refuse = ! $user->isActive() ? 'Your account is suspended. Contact your administrator.'
            : ($user->isCustomer() && ! Access::portalEnabled() ? 'The customer portal is switched off.'
            : (! $user->role ? 'Your account has no role yet. Contact your administrator.'
            : (Host::isPortal() && ! $user->isCustomer() ? 'This site is for customers. Leeroy staff sign in at https://'.parse_url(config('app.url'), PHP_URL_HOST).'.' : null)));
        if ($refuse) {
            Auth::logout();
            throw ValidationException::withMessages(['email' => $refuse]);
        }
        $request->session()->regenerate();
        $user->forceFill(['last_seen_at' => now()])->saveQuietly();

        return redirect()->intended('/');
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }
}
