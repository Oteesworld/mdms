<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('description')->nullable();
            $table->boolean('is_system')->default(false);   // cannot be deleted
            $table->boolean('is_customer')->default(false); // portal-only role
            $table->unsignedSmallInteger('sort')->default(100);
            $table->timestamps();
        });

        Schema::create('permissions', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->string('label');
            $table->string('group'); // screens | capabilities
            $table->unsignedSmallInteger('sort')->default(100);
        });

        Schema::create('permission_role', function (Blueprint $table) {
            $table->foreignId('role_id')->constrained()->cascadeOnDelete();
            $table->foreignId('permission_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('level'); // 1 limited, 2 full
            $table->primary(['role_id', 'permission_id']);
        });

        Schema::create('modules', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->string('name');
            $table->string('description');
            $table->string('meta')->nullable();
            $table->boolean('enabled')->default(true);
            $table->json('screens');      // screens hidden while the module is off
            $table->json('permissions');  // capabilities withdrawn while the module is off
            $table->unsignedSmallInteger('sort')->default(100);
            $table->timestamps();
        });

        Schema::create('customer_accounts', function (Blueprint $table) {
            $table->id();
            $table->string('account_no')->unique();
            $table->string('name');
            $table->string('kind');         // domestic | business | government
            $table->string('relationship'); // tenant | landlord | owner_occupier | property_owner
            $table->string('phone')->nullable();
            $table->timestamps();
        });

        Schema::create('customer_meters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_account_id')->constrained()->cascadeOnDelete();
            $table->string('dev_eui', 16);
            $table->string('label')->nullable();
            $table->string('plot')->nullable();
            $table->string('link');                 // owner | occupant
            $table->boolean('can_vend')->default(true);
            $table->timestamps();
            $table->unique(['customer_account_id', 'dev_eui']);
            $table->index('dev_eui');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('role_id')->nullable()->after('password')->constrained()->nullOnDelete();
            $table->string('title')->nullable()->after('role_id');
            $table->string('scope')->nullable()->after('title');
            $table->string('status')->default('active')->after('scope'); // active | suspended
            $table->timestamp('last_seen_at')->nullable()->after('status');
            $table->foreignId('customer_account_id')->nullable()->after('last_seen_at')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('customer_account_id');
            $table->dropConstrainedForeignId('role_id');
            $table->dropColumn(['title', 'scope', 'status', 'last_seen_at']);
        });
        Schema::dropIfExists('customer_meters');
        Schema::dropIfExists('customer_accounts');
        Schema::dropIfExists('modules');
        Schema::dropIfExists('permission_role');
        Schema::dropIfExists('permissions');
        Schema::dropIfExists('roles');
    }
};
