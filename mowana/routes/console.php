<?php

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

Schedule::command('portal:alerts')->everyThirtyMinutes()->withoutOverlapping();
Schedule::command('portal:daily')->dailyAt('06:10')->timezone('Africa/Gaborone')->withoutOverlapping();
