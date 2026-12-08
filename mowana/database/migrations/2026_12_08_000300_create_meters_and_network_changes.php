<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Meters added from Assets > Meters > Add meter. Each one is also a device in ChirpStack.
        // The AppKey is not kept here: it goes straight to ChirpStack.
        Schema::create('meters', function (Blueprint $table) {
            $table->id();
            $table->string('serial', 40)->unique();
            $table->string('sts_no', 20)->nullable();
            $table->string('meter_class', 20);
            $table->string('size', 10);
            $table->string('model', 80)->nullable();
            $table->string('tariff', 60);
            $table->string('dev_eui', 16)->unique();
            $table->string('join_eui', 16);
            $table->string('device_class', 1);
            $table->string('cs_application_id', 40);
            $table->string('cs_device_profile_id', 40);
            $table->string('cs_device_profile', 160);
            $table->foreignId('customer_account_id')->nullable()->constrained()->nullOnDelete();
            $table->string('suburb', 120)->nullable();
            $table->string('gateway_id', 16)->nullable();
            $table->decimal('latitude', 9, 6);
            $table->decimal('longitude', 9, 6);
            $table->string('technician', 120)->nullable();
            $table->date('installed_on')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::table('bulk_meters', function (Blueprint $table) {
            $table->string('cs_device_profile_id', 40)->nullable();
            $table->string('cs_device_profile', 160)->nullable();
        });

        // What Mowana created in ChirpStack, by whom: an audit trail for changes to the live network server.
        Schema::create('network_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 40); // gateway.create, device.create
            $table->string('object_id', 40);
            $table->string('name', 160)->nullable();
            $table->json('detail')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('network_changes');
        Schema::table('bulk_meters', fn (Blueprint $table) => $table->dropColumn(['cs_device_profile_id', 'cs_device_profile']));
        Schema::dropIfExists('meters');
    }
};
