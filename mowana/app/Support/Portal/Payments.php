<?php

namespace App\Support\Portal;

use App\Models\Purchase;

/** The payment gateway. In test mode every payment succeeds and no money moves. */
final class Payments
{
    public const METHODS = ['card' => 'Card', 'orange' => 'Orange Money', 'myzaka' => 'MyZaka', 'smega' => 'Smega'];

    public static function charge(Purchase $p, string $method, ?string $phone): Purchase
    {
        if (! Integrations::on('payment')) {
            throw new IntegrationOff('Online payment is not connected yet.');
        }
        $p->fill(['payment_ref' => 'TEST-P'.strtoupper(bin2hex(random_bytes(4))), 'status' => 'paid', 'test' => true])->save();

        return $p;
    }
}
