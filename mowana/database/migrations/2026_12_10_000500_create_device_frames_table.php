<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Raw uplinks of meters whose ChirpStack codec does not decode their frames (Lesira prepaid meters).
 * Mowana keeps them so it can decode readings itself and work out consumption; the live API keeps only the last few.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('device_frames', function (Blueprint $table) {
            $table->id();
            $table->string('dev_eui', 16)->index();
            $table->timestamp('received_at');
            $table->unsignedSmallInteger('f_port');
            $table->unsignedInteger('f_cnt')->nullable();
            $table->string('payload_hex', 512);
            $table->timestamp('meter_time')->nullable();          // the meter's own clock, as UTC
            $table->unsignedBigInteger('reading_l')->nullable();  // total register, litres
            $table->json('data')->nullable();                     // other decoded fields
            $table->smallInteger('rssi')->nullable();
            $table->decimal('snr', 5, 1)->nullable();
            $table->timestamps();
            $table->unique(['dev_eui', 'received_at', 'f_port']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_frames');
    }
};
