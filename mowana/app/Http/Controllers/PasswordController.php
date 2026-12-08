<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\MailSettings;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as Rule;

/** Changing your own password, and resetting a forgotten one with an emailed (or administrator-issued) link. */
class PasswordController extends Controller
{
    public static function rule(): Rule
    {
        return Rule::min(10)->max(200);
    }

    /** PUT /api/me/password: the signed-in user changes their own password. */
    public function change(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'confirmed', 'different:current_password', self::rule()],
        ], ['current_password.current_password' => 'Your current password is not correct.', 'password.different' => 'Choose a password you have not used here before.']);
        $user = $request->user();
        $user->forceFill(['password' => $data['password'], 'remember_token' => Str::random(60)])->save();
        $request->session()->regenerate();

        return response()->json(['changed' => true]);
    }

    public function forgotForm()
    {
        return view('auth.forgot');
    }

    /** POST /forgot-password: always the same answer, so it cannot be used to find out who has an account. */
    public function sendLink(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email']]);
        MailSettings::apply();
        try {
            Password::sendResetLink(['email' => strtolower($data['email'])]);
        } catch (\Throwable $e) {
            report($e);
        }

        return back()->with('status', 'If an account uses that email, a reset link is on its way. It works for 60 minutes. Nothing arriving? Ask your administrator for a reset link.');
    }

    public function resetForm(Request $request, string $token)
    {
        return view('auth.reset', ['token' => $token, 'email' => $request->query('email', '')]);
    }

    public function reset(Request $request)
    {
        $data = $request->validate([
            'token' => ['required', 'string'], 'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', self::rule()],
        ]);
        $creds = ['email' => strtolower($data['email'])] + $data;
        $save = function (User $user, string $password) {
            $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
            event(new PasswordReset($user));
        };
        $status = Password::reset($creds, $save);
        if ($status === Password::INVALID_TOKEN) { // a tenant invitation lasts 7 days, not 60 minutes
            $status = Password::broker('invites')->reset($creds, $save);
        }
        if ($status !== Password::PASSWORD_RESET) {
            return back()->withInput($request->only('email'))->withErrors(['email' => 'This reset link is invalid or has expired. Ask for a new one.']);
        }
        Auth::logout();

        return redirect()->route('login')->with('status', 'Your password has been changed. Sign in with the new password.');
    }
}
