<?php

use App\Http\Controllers\Admin\CustomerAccountController;
use App\Http\Controllers\Admin\ModuleController;
use App\Http\Controllers\Admin\RoleController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\AppController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\LiveController;
use App\Http\Controllers\PortalController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'show'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:20,1');
});
Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');

Route::middleware(['auth', 'track'])->group(function () {
    Route::get('/', [AppController::class, 'show']);
    Route::redirect('/index.html', '/');
    Route::get('/{page}', [AppController::class, 'show'])->where('page', '[A-Za-z %0-9]+\.dc\.html');

    Route::prefix('api')->group(function () {
        Route::get('/bootstrap', [AppController::class, 'bootstrap']);
        Route::get('/portal', [PortalController::class, 'show']);

        // Live data, read-only, from the production MDMS API
        Route::get('/gateways/{id?}', [LiveController::class, 'gateways'])->where('id', '[0-9a-fA-F]{16}');
        Route::get('/devices/{eui}/{part?}', [LiveController::class, 'device'])
            ->where(['eui' => '[0-9a-fA-F]{16}', 'part' => 'consumption|battery|reports|valve']);

        Route::prefix('admin')->group(function () {
            Route::get('/users', [UserController::class, 'index'])->middleware('perm:users.manage');
            Route::middleware('perm:users.manage,2')->group(function () {
                Route::post('/users', [UserController::class, 'store']);
                Route::put('/users/{user}', [UserController::class, 'update']);
                Route::delete('/users/{user}', [UserController::class, 'destroy']);
                Route::post('/roles', [RoleController::class, 'store']);
                Route::put('/roles/{role}', [RoleController::class, 'update']);
                Route::delete('/roles/{role}', [RoleController::class, 'destroy']);
                Route::put('/modules/{module:key}', [ModuleController::class, 'update']);
            });
            Route::get('/accounts', [CustomerAccountController::class, 'index'])->middleware('perm:customers.manage');
            Route::middleware('perm:customers.manage,2')->group(function () {
                Route::post('/accounts', [CustomerAccountController::class, 'store']);
                Route::put('/accounts/{account}', [CustomerAccountController::class, 'update']);
                Route::delete('/accounts/{account}', [CustomerAccountController::class, 'destroy']);
            });
        });
    });
});
