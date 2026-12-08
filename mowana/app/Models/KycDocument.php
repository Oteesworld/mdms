<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class KycDocument extends Model
{
    public const KINDS = ['id_copy' => 'ID or passport copy', 'proof_of_address' => 'Proof of address', 'lease' => 'Lease agreement',
        'title_deed' => 'Title deed', 'company_reg' => 'Company registration', 'other' => 'Other document'];

    protected $fillable = ['customer_account_id', 'kyc_request_id', 'kind', 'filename', 'mime', 'size', 'content'];

    protected $hidden = ['content'];
}
