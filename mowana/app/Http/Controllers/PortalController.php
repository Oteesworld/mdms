<?php

namespace App\Http\Controllers;

use App\Support\Bootstrap;
use Illuminate\Http\Request;

class PortalController extends Controller
{
    /** The signed-in customer's own account and meters. */
    public function show(Request $request)
    {
        $user = $request->user()->loadMissing('customerAccount.meters');
        if (! $user->isCustomer()) {
            return response()->json(['error' => 'Only customer accounts have a portal account.'], 403);
        }
        if (! $user->customerAccount) {
            return response()->json(['account' => null]);
        }

        return response()->json(['account' => Bootstrap::account($user->customerAccount)]);
    }
}
