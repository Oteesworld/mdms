<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AppSetting;
use App\Support\MailSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;

/** Settings > Email: the SMTP server used to send password reset links. */
class MailController extends Controller
{
    public function update(Request $request)
    {
        $data = $request->validate([
            'host' => ['nullable', 'string', 'max:190', 'regex:/^[A-Za-z0-9.\-]+$/'],
            'port' => ['required_with:host', 'nullable', 'integer', 'between:1,65535'],
            'encryption' => ['required', Rule::in(['tls', 'ssl', 'none'])],
            'username' => ['nullable', 'string', 'max:190'],
            'password' => ['nullable', 'string', 'max:300'],
            'from_address' => ['required_with:host', 'nullable', 'email', 'max:190'],
            'from_name' => ['nullable', 'string', 'max:120'],
        ]);
        $old = MailSettings::get();
        // an empty password field keeps the saved one; clearing the host switches email off
        $data['password'] = ($data['password'] ?? '') !== '' ? $data['password'] : ($old['password'] ?? null);
        AppSetting::put('mail', empty($data['host']) ? [] : $data);

        return response()->json(MailSettings::public());
    }

    public function test(Request $request)
    {
        if (! MailSettings::configured()) {
            return response()->json(['error' => 'Save an SMTP server first.'], 422);
        }
        MailSettings::apply();
        $to = $request->user()->email;
        try {
            Mail::raw("This is a test email from the Leeroy MDMS (Mowana) test environment.\n\nIf you can read this, password reset emails will be delivered.", function ($m) use ($to) {
                $m->to($to)->subject('Leeroy MDMS · test email');
            });
        } catch (\Throwable $e) {
            return response()->json(['error' => 'The mail server refused the message: '.$e->getMessage()], 422);
        }

        return response()->json(['sent' => $to]);
    }
}
