<?php

namespace App\Support;

use App\Models\AppSetting;
use Illuminate\Support\Facades\Mail;

/**
 * Outgoing email (password reset links), set in Settings > Email. When it is not set up, mail goes to the log
 * and administrators hand out reset links from Settings > Users instead.
 */
final class MailSettings
{
    public static function get(): array
    {
        return AppSetting::get('mail');
    }

    public static function configured(): bool
    {
        $m = self::get();

        return ! empty($m['host']) && ! empty($m['from_address']);
    }

    /** Use the saved SMTP server for mail sent during this request. */
    public static function apply(): void
    {
        if (! self::configured()) {
            return;
        }
        $m = self::get();
        config([
            'mail.default' => 'smtp',
            'mail.mailers.smtp.scheme' => ($m['encryption'] ?? 'tls') === 'ssl' ? 'smtps' : 'smtp',
            'mail.mailers.smtp.host' => $m['host'],
            'mail.mailers.smtp.port' => (int) ($m['port'] ?? 587),
            'mail.mailers.smtp.username' => $m['username'] ?? null,
            'mail.mailers.smtp.password' => $m['password'] ?? null,
            'mail.from.address' => $m['from_address'],
            'mail.from.name' => $m['from_name'] ?: 'Leeroy MDMS',
        ]);
        Mail::purge('smtp');
    }

    /** What the front end may see: never the password. */
    public static function public(): array
    {
        $m = self::get();

        return [
            'configured' => self::configured(), 'host' => $m['host'] ?? '', 'port' => $m['port'] ?? 587,
            'encryption' => $m['encryption'] ?? 'tls', 'username' => $m['username'] ?? '',
            'hasPassword' => ! empty($m['password']), 'fromAddress' => $m['from_address'] ?? '', 'fromName' => $m['from_name'] ?? 'Leeroy MDMS',
        ];
    }
}
