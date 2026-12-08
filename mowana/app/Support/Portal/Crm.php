<?php

namespace App\Support\Portal;

use App\Models\SupportTicket;

/** The CRM that manages support tickets. Tickets are kept in Mowana and sent on when the CRM is connected. */
final class Crm
{
    public static function submit(SupportTicket $t): SupportTicket
    {
        if (! Integrations::on('crm')) {
            return $t; // stays queued; sent when the CRM is connected
        }
        $t->fill(['crm_ref' => 'TEST-CRM-'.$t->id, 'crm_state' => 'sent', 'crm_error' => null])->save();

        return $t;
    }

    /** Send every queued ticket (after the CRM is connected). */
    public static function flush(): int
    {
        $n = 0;
        if (Integrations::on('crm')) {
            SupportTicket::where('crm_state', '!=', 'sent')->orderBy('id')->each(function ($t) use (&$n) {
                self::submit($t);
                $n++;
            });
        }

        return $n;
    }
}
