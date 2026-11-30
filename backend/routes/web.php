<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Admin\AdminAuthController;
use App\Http\Controllers\Admin\AdminPostWebController;
use App\Http\Controllers\Admin\AdminTouristSpotController;
use App\Http\Controllers\Admin\AdminUserController;

// 1. Rute Autentikasi Admin (Login & Logout)
Route::get('/login', [AdminAuthController::class, 'showLoginForm'])->name('login');
Route::post('/login', [AdminAuthController::class, 'login'])->middleware('throttle:5,1,admin_login')->name('admin.login.submit');
Route::post('/logout', [AdminAuthController::class, 'logout'])->name('admin.logout');

// 2. Rute Admin yang Diproteksi Autentikasi & RBAC Admin
Route::middleware(['auth', 'admin'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('/', [AdminTouristSpotController::class, 'index'])->name('index');
    Route::get('/spots', [AdminTouristSpotController::class, 'index'])->name('spots.index');
    Route::get('/spots/osm-preview', [AdminTouristSpotController::class, 'previewOsmImport'])->middleware('throttle:15,1')->name('spots.osm.preview');
    Route::post('/spots/osm-import', [AdminTouristSpotController::class, 'importOsmSpots'])->middleware('throttle:15,1')->name('spots.osm.import');
    Route::get('/spots/create', [AdminTouristSpotController::class, 'create'])->name('spots.create');
    Route::post('/spots', [AdminTouristSpotController::class, 'store'])->name('spots.store');
    Route::get('/spots/{id}/edit', [AdminTouristSpotController::class, 'edit'])->name('spots.edit');
    Route::put('/spots/{id}', [AdminTouristSpotController::class, 'update'])->name('spots.update');
    Route::patch('/spots/{id}/toggle-popular', [AdminTouristSpotController::class, 'togglePopular'])->name('spots.toggle-popular');
    Route::delete('/spots/{id}', [AdminTouristSpotController::class, 'destroy'])->name('spots.destroy');

    // Manajemen Pengguna (RBAC + Anti-Self-Lockout)
    Route::get('/users', [AdminUserController::class, 'index'])->name('users.index');
    Route::patch('/users/{id}/role', [AdminUserController::class, 'updateRole'])->name('users.update-role');
    Route::delete('/users/{id}', [AdminUserController::class, 'destroy'])->name('users.destroy');

    // Kelola Postingan & Moderasi Admin
    Route::get('/posts', [AdminPostWebController::class, 'index'])->name('posts.index');
    Route::post('/posts', [AdminPostWebController::class, 'store'])->name('posts.store');
    Route::put('/posts/{id}', [AdminPostWebController::class, 'update'])->name('posts.update');
    Route::patch('/posts/{id}/toggle-status', [AdminPostWebController::class, 'toggleStatus'])->name('posts.toggle-status');
    Route::delete('/posts/{id}', [AdminPostWebController::class, 'destroy'])->name('posts.destroy');
});

// 3. Halaman Pengguna Umum (React PWA SPA)
$servePwaApp = function () {
    $indexPath = public_path('index.html');
    if (!file_exists($indexPath)) {
        abort(404, 'Frontend PWA build (public/index.html) belum tersedia.');
    }

    return response(file_get_contents($indexPath), 200, [
        'Content-Type' => 'text/html; charset=UTF-8',
    ]);
};

Route::get('/', $servePwaApp)->name('pwa.home');

// Fallback untuk route SPA React (misal /place/slug-wisata, /for-you, /saved, /activities)
Route::get('/{any}', $servePwaApp)
    ->where('any', '^(?!api|admin|login|logout|images|assets).*$');
