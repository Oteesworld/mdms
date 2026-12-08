<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\SmsMessage;
use App\Models\SupportTicket;
use App\Support\Portal\Crm;
use App\Support\Portal\Integrations;
use App\Support\Portal\PortalData;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Settings > Integrations: SMS, vending, payment gateway and CRM for the customer portal. */
class IntegrationController extends Controller
{
    public function update(Request $request, string $name)
    {
        abort_unless(array_key_exists($name, Integrations::NAMES), 404);
        $rules = ['mode' => ['required', Rule::in(Integrations::MODES)]];
        if ($name === 'sms') {
            $rules['sender'] = ['required', 'string', 'max:11', 'regex:/^[A-Za-z0-9 ]+$/'];
        }
        if ($name === 'vending') {
            $rules += ['tariff' => ['required', 'numeric', 'min:0.01', 'max:10000'], 'min' => ['required', 'integer', 'min:1', 'max:1000'], 'max' => ['required', 'integer', 'gte:min', 'max:100000']];
        }
        $data = $request->validate($rules, ['sender.regex' => 'Letters, digits and spaces only (at most 11).']);
        Integrations::put($name, $data);
        $sent = $name === 'crm' ? Crm::flush() : 0;

        return response()->json(['integrations' => Integrations::public(), 'ticketsSent' => $sent]);
    }

    public function outbox()
    {
        return response()->json(SmsMessage::latest()->limit(200)->get()->map(fn ($m) => ['id' => $m->id, 'to' => $m->to, 'body' => $m->body,
            'purpose' => $m->purpose, 'status' => $m->status, 'error' => $m->error, 'at' => $m->created_at->toIso8601String()]));
    }

    public function tickets()
    {
        return response()->json(SupportTicket::with('account:id,name,account_no')->latest()->limit(200)->get()->map(fn ($t) => PortalData::ticket($t)
            + ['account' => $t->account ? $t->account->name.' · '.$t->account->account_no : null]));
    }
}
