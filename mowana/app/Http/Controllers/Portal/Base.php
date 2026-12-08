<?php

namespace App\Http\Controllers\Portal;

use App\Http\Controllers\Controller;
use App\Models\CustomerAccount;
use Illuminate\Http\Request;

abstract class Base extends Controller
{
    /**
     * The customer's own account. Staff who manage customer accounts may read (never change) one with ?account=ID,
     * which is how Customer portal in the staff app previews a real account.
     */
    protected function account(Request $request, bool $write = false): CustomerAccount
    {
        $user = $request->user();
        if ($user->isCustomer()) {
            abort_unless($user->customer_account_id, 403, 'This login is not linked to a customer account yet.');

            return CustomerAccount::findOrFail($user->customer_account_id);
        }
        abort_if($write, 403, 'Only the customer can make changes in their portal.');
        abort_unless($user->level('customers.manage') > 0 || $user->level('screen.portal') > 0, 403);

        return CustomerAccount::findOrFail((int) $request->query('account'));
    }
}
