<?php

namespace App\Http\Controllers\Portal;

use App\Models\CustomerAccount;
use App\Models\KycDocument;
use App\Models\KycRequest;
use App\Support\Portal\PortalData;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Customers ask for KYC changes and attach documents; Leeroy staff review them. KYC is never edited directly. */
class KycController extends Base
{
    public function store(Request $request)
    {
        $a = $this->account($request, true);
        abort_if($a->kycRequests()->where('status', 'pending')->exists(), 409, 'You already have a KYC update waiting for review.');
        $data = $request->validate([
            'name' => ['nullable', 'string', 'max:160'],
            'id_type' => ['nullable', Rule::in(array_keys(CustomerAccount::ID_TYPES))],
            'id_number' => ['nullable', 'string', 'max:40'],
            'physical_address' => ['nullable', 'string', 'max:255'],
            'postal_address' => ['nullable', 'string', 'max:255'],
            'message' => ['nullable', 'string', 'max:1000'],
            'documents' => ['nullable', 'array', 'max:4'],
            'documents.*.kind' => ['required', Rule::in(array_keys(KycDocument::KINDS))],
            'documents.*.file' => ['required', 'file', 'max:5120', 'mimes:pdf,jpg,jpeg,png'],
        ], ['documents.*.file.max' => 'Each document can be at most 5 MB.', 'documents.*.file.mimes' => 'Documents must be PDF, JPG or PNG.']);

        $changes = [];
        foreach (array_keys(CustomerAccount::KYC) as $f) {
            $v = isset($data[$f]) ? trim((string) $data[$f]) : '';
            if ($v !== '' && $v !== (string) $a->{$f}) {
                $changes[$f] = $v;
            }
        }
        if (! $changes && empty($data['documents'])) {
            throw ValidationException::withMessages(['name' => 'Change at least one detail or attach a document.']);
        }
        DB::transaction(function () use ($a, $data, $changes, $request) {
            $r = KycRequest::create(['customer_account_id' => $a->id, 'user_id' => $request->user()->id, 'changes' => $changes, 'message' => $data['message'] ?? null]);
            foreach ($data['documents'] ?? [] as $d) {
                $f = $d['file'];
                KycDocument::create(['customer_account_id' => $a->id, 'kyc_request_id' => $r->id, 'kind' => $d['kind'],
                    'filename' => mb_substr(preg_replace('/[^\w.\- ]+/u', '_', $f->getClientOriginalName()), 0, 120), 'mime' => $f->getMimeType(),
                    'size' => $f->getSize(), 'content' => base64_encode(file_get_contents($f->getRealPath()))]);
            }
        });

        return response()->json(PortalData::for($a), 201);
    }

    /** Download a KYC document: its owner, or staff who manage customer accounts. */
    public function document(Request $request, KycDocument $document)
    {
        $u = $request->user();
        $ok = $u->isCustomer() ? $u->customer_account_id === $document->customer_account_id : $u->level('customers.manage') > 0;
        abort_unless($ok, 403);

        return response(base64_decode($document->content))->header('Content-Type', $document->mime)
            ->header('Content-Disposition', 'attachment; filename="'.addslashes($document->filename).'"')
            ->header('X-Content-Type-Options', 'nosniff')->header('Cache-Control', 'private, no-store');
    }
}
