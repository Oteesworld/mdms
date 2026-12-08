<?php

use App\Http\Controllers\Admin\CustomerAccountController;
use App\Http\Controllers\Admin\MailController;
use App\Http\Controllers\Admin\ModuleController;
use App\Http\Controllers\Admin\RoleController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\AppController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BulkMeterController;
use App\Http\Controllers\LiveController;
use App\Http\Controllers\MeterController;
use App\Http\Controllers\NetworkController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\Admin\IntegrationController;
use App\Http\Controllers\Admin\KycReviewController;
use App\Http\Controllers\Portal\AccountController as PortalAccount;
use App\Http\Controllers\Portal\KycController;
use App\Http\Controllers\Portal\PurchaseController;
use App\Http\Controllers\Portal\TenancyController;
use App\Http\Controllers\Portal\TicketController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'show'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:20,1');
    Route::get('/forgot-password', [PasswordController::class, 'forgotForm'])->name('password.request');
    Route::post('/forgot-password', [PasswordController::class, 'sendLink'])->middleware('throttle:5,1')->name('password.email');
    Route::get('/reset-password/{token}', [PasswordController::class, 'resetForm'])->name('password.reset');
    Route::post('/reset-password', [PasswordController::class, 'reset'])->middleware('throttle:10,1')->name('password.update');
});
Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');

Route::middleware(['auth', 'track'])->group(function () {
    Route::get('/', [AppController::class, 'show']);
    Route::redirect('/index.html', '/');
    Route::get('/{page}', [AppController::class, 'show'])->where('page', '[A-Za-z %0-9]+\.dc\.html');

    Route::prefix('api')->group(function () {
        Route::get('/bootstrap', [AppController::class, 'bootstrap']);
        // Customer portal (myaccount): the signed-in customer's own account. Staff may preview one read-only with ?account=ID.
        Route::prefix('portal')->group(function () {
            Route::get('/', [PortalAccount::class, 'show']);
            Route::get('/meters/{eui}/summary', [PortalAccount::class, 'summary'])->where('eui', '[0-9a-fA-F]{16}');
            Route::get('/statement', [PurchaseController::class, 'statement']);
            Route::get('/kyc/documents/{document}', [KycController::class, 'document']);
            // each limit has its own counter (the third argument)
            Route::middleware('throttle:60,1,portal')->group(function () {
                Route::put('/contact', [PortalAccount::class, 'contact']);
                Route::put('/alerts', [PortalAccount::class, 'alertSettings']);
                Route::post('/alerts/read', [PortalAccount::class, 'readAlerts']);
                Route::post('/meters/validate', [PurchaseController::class, 'validateMeter']);
                Route::post('/tenancies', [TenancyController::class, 'store']);
                Route::put('/tenancies/{tenancy}', [TenancyController::class, 'update']);
                Route::post('/tenancies/{tenancy}/end', [TenancyController::class, 'end']);
            });
            Route::post('/kyc', [KycController::class, 'store'])->middleware('throttle:10,60,kyc');
            Route::post('/purchases', [PurchaseController::class, 'store'])->middleware('throttle:10,1,buy');
            Route::post('/tickets', [TicketController::class, 'store'])->middleware('throttle:10,10,ticket');
        });
        Route::put('/me/password', [PasswordController::class, 'change'])->middleware('throttle:10,1');

        // ChirpStack: form options, new gateways, new meters (each creates a device)
        Route::get('/chirpstack/options', [NetworkController::class, 'options']);
        Route::get('/chirpstack/changes', [NetworkController::class, 'changes'])->middleware('perm:gateways.manage');
        Route::post('/gateways', [NetworkController::class, 'storeGateway'])->middleware(['perm:screen.gateways', 'perm:gateways.manage,2', 'throttle:30,1']);
        Route::post('/meters', [MeterController::class, 'store'])->middleware(['perm:screen.meters', 'perm:meter.commission,2', 'throttle:60,1']);

        // Assets > Bulk meters
        Route::get('/bulk-meters', [BulkMeterController::class, 'index'])->middleware('perm:screen.bulk');
        Route::middleware(['perm:screen.bulk', 'perm:meter.commission,2'])->group(function () {
            Route::post('/bulk-meters', [BulkMeterController::class, 'store']);
            Route::post('/bulk-meters/import', [BulkMeterController::class, 'import']);
            Route::put('/bulk-meters/{bulkMeter}', [BulkMeterController::class, 'update']);
            Route::delete('/bulk-meters/{bulkMeter}', [BulkMeterController::class, 'destroy']);
        });

        // Live data, read-only, from the production MDMS API
        Route::get('/gateways/{id?}', [LiveController::class, 'gateways'])->where('id', '[0-9a-fA-F]{16}');
        Route::get('/devices/{eui}/{part?}', [LiveController::class, 'device'])
            ->where(['eui' => '[0-9a-fA-F]{16}', 'part' => 'consumption|battery|reports|valve']);

        Route::prefix('admin')->group(function () {
            Route::get('/users', [UserController::class, 'index'])->middleware('perm:users.manage');
            Route::middleware('perm:users.manage,2')->group(function () {
                Route::post('/users', [UserController::class, 'store']);
                Route::put('/users/{user}', [UserController::class, 'update']);
                Route::post('/users/{user}/reset-link', [UserController::class, 'resetLink'])->middleware('throttle:20,1');
                Route::put('/mail', [MailController::class, 'update']);
                Route::put('/chirpstack', [NetworkController::class, 'updateSettings']);
                Route::post('/chirpstack/test', [NetworkController::class, 'test'])->middleware('throttle:10,1');
                Route::post('/mail/test', [MailController::class, 'test'])->middleware('throttle:5,1');
                Route::delete('/users/{user}', [UserController::class, 'destroy']);
                Route::post('/roles', [RoleController::class, 'store']);
                Route::put('/roles/{role}', [RoleController::class, 'update']);
                Route::delete('/roles/{role}', [RoleController::class, 'destroy']);
                Route::put('/modules/{module:key}', [ModuleController::class, 'update']);
            });
            Route::get('/accounts', [CustomerAccountController::class, 'index'])->middleware('perm:customers.manage');
            Route::get('/kyc', [KycReviewController::class, 'index'])->middleware('perm:customers.manage');
            Route::post('/kyc/{kyc}', [KycReviewController::class, 'decide'])->middleware('perm:customers.manage,2');
            Route::get('/tickets', [IntegrationController::class, 'tickets'])->middleware('perm:customers.manage');
            Route::get('/sms', [IntegrationController::class, 'outbox'])->middleware('perm:users.manage');
            Route::put('/integrations/{name}', [IntegrationController::class, 'update'])->middleware('perm:users.manage,2');
            Route::middleware('perm:customers.manage,2')->group(function () {
                Route::post('/accounts', [CustomerAccountController::class, 'store']);
                Route::put('/accounts/{account}', [CustomerAccountController::class, 'update']);
                Route::delete('/accounts/{account}', [CustomerAccountController::class, 'destroy']);
            });
        });
    });
});
