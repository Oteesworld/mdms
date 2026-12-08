<?php

namespace App\Http\Controllers\Portal;

use App\Models\SupportTicket;
use App\Support\Portal\Crm;
use App\Support\Portal\PortalData;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TicketController extends Base
{
    public function store(Request $request)
    {
        $a = $this->account($request, true);
        $data = $request->validate([
            'category' => ['required', Rule::in(array_keys(SupportTicket::CATEGORIES))],
            'dev_eui' => ['nullable', 'regex:/^[0-9a-fA-F]{16}$/', Rule::exists('customer_meters', 'dev_eui')->where('customer_account_id', $a->id)],
            'subject' => ['required', 'string', 'max:160'],
            'body' => ['required', 'string', 'max:4000'],
        ], ['dev_eui.exists' => 'Choose one of your meters.']);
        $t = SupportTicket::create($data + ['customer_account_id' => $a->id, 'user_id' => $request->user()->id, 'reference' => 'TMP'.uniqid(),
            'dev_eui' => isset($data['dev_eui']) ? strtolower($data['dev_eui']) : null]);
        $t->forceFill(['reference' => 'LS-'.now()->format('ym').'-'.str_pad((string) $t->id, 5, '0', STR_PAD_LEFT)])->save();
        Crm::submit($t);

        return response()->json(['ticket' => PortalData::ticket($t->fresh()), 'portal' => PortalData::for($a)], 201);
    }
}
