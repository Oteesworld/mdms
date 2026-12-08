<?php

namespace App\Support\Portal;

use App\Models\SmsMessage;

/** Every SMS goes through here and is kept in the outbox, whether or not an SMS provider is connected. */
final class Sms
{
    public static function send(?int $accountId, ?string $to, string $body, string $purpose): ?SmsMessage
    {
        $to = self::normalise($to);
        if (! $to) {
            return null;
        }
        $mode = Integrations::mode('sms');

        // A real provider is plugged in here once its API is supplied.
        return SmsMessage::create([
            'customer_account_id' => $accountId, 'to' => $to, 'body' => mb_substr($body, 0, 480), 'purpose' => $purpose,
            'status' => $mode === 'test' ? 'test' : 'not_sent',
            'error' => $mode === 'off' ? 'SMS is not connected' : null,
        ]);
    }

    /** Botswana numbers: 7xxxxxxx -> +2677xxxxxxx. */
    public static function normalise(?string $n): ?string
    {
        $d = preg_replace('/\D+/', '', (string) $n);
        if ($d === '') {
            return null;
        }
        if (strlen($d) === 8) {
            $d = '267'.$d;
        }

        return strlen($d) >= 10 && strlen($d) <= 15 ? '+'.$d : null;
    }
}
