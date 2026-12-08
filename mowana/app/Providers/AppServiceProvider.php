<?php

namespace App\Providers;

use App\Support\Portal\Host;
use Illuminate\Support\Facades\View;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // sign-in pages on myaccount are branded for customers
        View::composer('auth.*', fn ($view) => $view->with('portal', Host::isPortal()));
    }
}
