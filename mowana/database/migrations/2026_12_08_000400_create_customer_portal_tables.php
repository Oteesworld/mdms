<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** myaccount: KYC, tenancies, purchases (token history), alerts, support tickets and the SMS outbox. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customer_accounts', function (Blueprint $table) {
            $table->string('email')->nullable()->after('phone');
            $table->string('id_type')->nullable();          // omang | passport | company_reg | government
            $table->string('id_number')->nullable();
            $table->string('physical_address')->nullable();
            $table->string('postal_address')->nullable();
            $table->string('kyc_status')->default('pending'); // pending | verified
            $table->timestamp('kyc_verified_at')->nullable();
            $table->boolean('alert_sms')->default(true);
            $table->boolean('alert_email')->default(false);
            $table->unsignedInteger('low_balance_l')->default(2000);
        });

        Schema::table('customer_meters', function (Blueprint $table) {
            $table->string('sts_no', 20)->nullable()->after('dev_eui'); // for meters not in Assets > Meters (added before Mowana)
        });

        Schema::create('kyc_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_account_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->json('changes');
            $table->text('message')->nullable();
            $table->string('status')->default('pending'); // pending | approved | rejected
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->string('review_note')->nullable();
            $table->timestamps();
        });

        Schema::create('kyc_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_account_id')->constrained()->cascadeOnDelete();
            $table->foreignId('kyc_request_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('kind');
            $table->string('filename');
            $table->string('mime');
            $table->unsignedInteger('size');
            $table->longText('content'); // base64: the container has no persistent file storage
            $table->timestamps();
        });

        Schema::create('tenancies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('landlord_account_id')->constrained('customer_accounts')->cascadeOnDelete();
            $table->foreignId('tenant_account_id')->constrained('customer_accounts')->cascadeOnDelete();
            $table->string('dev_eui', 16);
            $table->string('plot')->nullable();
            $table->date('starts_on');
            $table->date('ends_on')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->string('end_reason')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['dev_eui', 'ended_at']);
        });

        Schema::create('purchases', function (Blueprint $table) {
            $table->id();
            $table->string('reference')->unique();
            $table->foreignId('customer_account_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('dev_eui', 16)->nullable();
            $table->string('meter_no')->nullable();
            $table->string('sts_no')->nullable();
            $table->decimal('amount', 10, 2);
            $table->unsignedInteger('units_l')->nullable();
            $table->string('token')->nullable();
            $table->string('channel');
            $table->string('status'); // pending | paid | issued | failed
            $table->string('payment_ref')->nullable();
            $table->string('vending_ref')->nullable();
            $table->string('failure')->nullable();
            $table->boolean('test')->default(false);
            $table->timestamp('issued_at')->nullable();
            $table->timestamps();
            $table->index(['customer_account_id', 'created_at']);
            $table->index('dev_eui');
        });

        Schema::create('portal_alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_account_id')->constrained()->cascadeOnDelete();
            $table->string('dev_eui', 16)->nullable();
            $table->string('kind');   // low_balance | leak | token | tenancy
            $table->string('level');  // info | warn | bad
            $table->string('title');
            $table->text('body');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['customer_account_id', 'created_at']);
        });

        Schema::create('support_tickets', function (Blueprint $table) {
            $table->id();
            $table->string('reference')->unique();
            $table->foreignId('customer_account_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('dev_eui', 16)->nullable();
            $table->string('category');
            $table->string('subject');
            $table->text('body');
            $table->string('status')->default('open'); // open | in_progress | resolved | closed
            $table->string('crm_ref')->nullable();
            $table->string('crm_state')->default('queued'); // queued | sent | failed
            $table->string('crm_error')->nullable();
            $table->timestamps();
        });

        Schema::create('sms_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_account_id')->nullable()->constrained()->nullOnDelete();
            $table->string('to');
            $table->text('body');
            $table->string('purpose');
            $table->string('status'); // sent | test | not_sent | failed
            $table->string('provider_ref')->nullable();
            $table->string('error')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['sms_messages', 'support_tickets', 'portal_alerts', 'purchases', 'tenancies', 'kyc_documents', 'kyc_requests'] as $t) {
            Schema::dropIfExists($t);
        }
        Schema::table('customer_meters', fn (Blueprint $table) => $table->dropColumn('sts_no'));
        Schema::table('customer_accounts', function (Blueprint $table) {
            $table->dropColumn(['email', 'id_type', 'id_number', 'physical_address', 'postal_address', 'kyc_status', 'kyc_verified_at', 'alert_sms', 'alert_email', 'low_balance_l']);
        });
    }
};
