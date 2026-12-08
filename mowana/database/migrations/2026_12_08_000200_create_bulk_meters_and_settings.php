<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Bulk (zone / district) meters registered in Mowana: Assets > Bulk meters > Add bulk meter.
        Schema::create('bulk_meters', function (Blueprint $table) {
            $table->id();
            $table->string('meter_no', 40)->unique();
            $table->string('name', 160);
            $table->string('dev_eui', 16)->nullable()->unique();
            $table->string('role', 30); // dma_inlet, dma_outlet, reservoir_outlet, borehole, bulk_customer, zone_boundary
            $table->string('dma', 120)->nullable();
            $table->string('suburb', 120)->nullable();
            $table->string('size', 10);
            $table->string('meter_type', 40);
            $table->decimal('latitude', 9, 6)->nullable();
            $table->decimal('longitude', 9, 6)->nullable();
            $table->date('installed_on')->nullable();
            $table->foreignId('customer_account_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status', 20)->default('pending'); // pending, active, decommissioned
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // Small key/value store for settings changed in the app (outgoing email). Values are encrypted.
        Schema::create('app_settings', function (Blueprint $table) {
            $table->string('key', 80)->primary();
            $table->text('value')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('app_settings');
        Schema::dropIfExists('bulk_meters');
    }
};
