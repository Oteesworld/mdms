<?php

use App\Support\Meters\LesiraMeters;
use App\Support\Portal\BalanceAlerts;
use App\Support\Portal\Crm;
use App\Support\Portal\Tenancies;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('portal:alerts', function () {
    $r = BalanceAlerts::run();
    $this->info("checked {$r['checked']} meters: {$r['low']} low balance, {$r['leak']} leak alerts");
})->purpose('Low balance and leak alerts for customer meters');

Artisan::command('portal:daily', function () {
    $r = Tenancies::daily();
    $sent = Crm::flush();
    $this->info("leases ended: {$r['ended']}, landlords reminded: {$r['reminded']}, tickets sent to CRM: {$sent}");
})->purpose('End expired leases, remind landlords, send queued tickets to the CRM');

Artisan::command('meters:collect', function () {
    foreach (LesiraMeters::collectAll() as $eui => $n) {
        $this->info($eui.': '.($n === null ? 'live API unavailable' : $n.' new frames'));
    }
})->purpose('Store and decode the latest uplinks of Lesira meters');

Schedule::command('meters:collect')->everyFiveMinutes()->withoutOverlapping();
Schedule::command('portal:alerts')->everyThirtyMinutes()->withoutOverlapping();
Schedule::command('portal:daily')->dailyAt('06:10')->timezone('Africa/Gaborone')->withoutOverlapping();
