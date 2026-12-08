<?php

namespace App\Support\Portal;

/** Is this request for the customer portal's own address (myaccount)? */
final class Host
{
    public static function isPortal(): bool
    {
        $host = config('mowana.portal_host');

        return $host && strcasecmp(request()->getHost(), $host) === 0;
    }
}
