<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\KycDocument;
use App\Models\KycRequest;
use App\Models\PortalAlert;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Staff review of customers' KYC update requests. */
class KycReviewController extends Controller
{
    public function index(Request $request)
    {
        $status = $request->query('status', 'pending');

        return response()->json(KycRequest::with(['account', 'user', 'documents'])->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->latest()->limit(200)->get()->map(fn ($r) => [
                'id' => $r->id, 'status' => $r->status, 'at' => $r->created_at->toIso8601String(), 'message' => $r->message, 'note' => $r->review_note,
                'account' => ['id' => $r->account->id, 'name' => $r->account->name, 'accountNo' => $r->account->account_no, 'kind' => $r->account->kind],
                'by' => $r->user?->name,
                'changes' => collect($r->changes)->map(fn ($v, $k) => ['field' => $k, 'from' => $r->account->{$k}, 'to' => $v])->values()->all(),
                'documents' => $r->documents->map(fn ($d) => ['id' => $d->id, 'kindLabel' => KycDocument::KINDS[$d->kind] ?? $d->kind, 'filename' => $d->filename, 'size' => $d->size])->all(),
            ]));
    }

    public function decide(Request $request, KycRequest $kyc)
    {
        abort_unless($kyc->status === 'pending', 409, 'This request was already reviewed.');
        $data = $request->validate(['decision' => ['required', 'in:approve,reject'], 'note' => ['nullable', 'string', 'max:255', 'required_if:decision,reject']],
            ['note.required_if' => 'Tell the customer why the update was not accepted.']);
        DB::transaction(function () use ($kyc, $data, $request) {
            $a = $kyc->account;
            if ($data['decision'] === 'approve') {
                $a->fill($kyc->changes + ['kyc_status' => 'verified', 'kyc_verified_at' => now()])->save();
            }
            $kyc->fill(['status' => $data['decision'] === 'approve' ? 'approved' : 'rejected', 'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(), 'review_note' => $data['note'] ?? null])->save();
            PortalAlert::create(['customer_account_id' => $a->id, 'kind' => 'kyc', 'level' => $data['decision'] === 'approve' ? 'info' : 'warn',
                'title' => $data['decision'] === 'approve' ? 'Your details were updated' : 'Your KYC update was not accepted',
                'body' => $data['decision'] === 'approve' ? 'Leeroy Systems checked and accepted the update to your details.' : $data['note']]);
        });

        return response()->json(['status' => $kyc->status]);
    }
}
