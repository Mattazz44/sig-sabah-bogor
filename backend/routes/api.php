<?php

use App\Http\Controllers\Api\ActivityPostController;
use App\Http\Controllers\Api\AdminPostController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ForYouController;
use App\Http\Controllers\Api\GoogleAuthController;
use App\Http\Controllers\Api\SavedActivityController;
use App\Http\Controllers\Api\TouristSpotController;
use App\Http\Controllers\Api\TrafficTileController;
use Illuminate\Support\Facades\Route;

// 1. Auth & Users API
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1,login');
Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:5,1,register');
Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->name('auth.google.redirect');
Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->name('auth.google.callback');
Route::post('/auth/google/exchange', [GoogleAuthController::class, 'exchange'])->middleware('throttle:10,1')->name('auth.google.exchange');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/current-user', [AuthController::class, 'currentUser']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/update-avatar', [AuthController::class, 'updateAvatar'])->middleware('throttle:30,1');
    Route::match(['put', 'patch'], '/auth/profile', [AuthController::class, 'updateProfile'])->middleware('throttle:30,1');
    Route::match(['put', 'patch'], '/auth/password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1');
    Route::post('/users/{usernameOrId}/follow', [AuthController::class, 'toggleFollow'])->middleware('throttle:30,1');

    // Halaman 'Tersimpan' & Rute Custom (khusus akun terautentikasi)
    Route::get('/saved-activities', [SavedActivityController::class, 'index']);
    Route::post('/saved-activities', [SavedActivityController::class, 'storeActivity'])->middleware('throttle:30,1');
    Route::match(['put', 'patch'], '/saved-activities/{id}', [SavedActivityController::class, 'updateActivity'])->middleware('throttle:30,1');
    Route::delete('/saved-activities/{id}', [SavedActivityController::class, 'destroyActivity'])->middleware('throttle:30,1');
    Route::post('/custom-routes', [SavedActivityController::class, 'storeCustomRoute'])->middleware('throttle:30,1');
    Route::delete('/custom-routes/{slugOrId}', [SavedActivityController::class, 'destroyCustomRoute'])->middleware('throttle:30,1');

    // Mutasi Aktivitas
    Route::post('/activities', [ActivityPostController::class, 'store'])->middleware('throttle:30,1');
    Route::delete('/activities/{id}', [ActivityPostController::class, 'destroy'])->middleware('throttle:30,1');
});

Route::get('/users/{usernameOrId}', [AuthController::class, 'userProfile']);

// 2. API Wisata Bogor (Publik Read & Admin-Only Write)
Route::get('/tourists', [TouristSpotController::class, 'index']);
Route::get('/tourists/{slugOrId}', [TouristSpotController::class, 'show']);
Route::get('/boundary', [TouristSpotController::class, 'boundary']);

// Proxy publik TomTom Live Traffic Flow Tiles (API key tersembunyi di server)
Route::get('/traffic-tiles/{z}/{x}/{y}', [TrafficTileController::class, 'tile'])
    ->whereNumber(['z', 'x', 'y'])
    ->middleware('throttle:300,1');

Route::middleware(['auth:sanctum', 'admin'])->group(function () {
    Route::post('/tourists', [TouristSpotController::class, 'store']);
    Route::match(['put', 'patch', 'post'], '/tourists/{id}', [TouristSpotController::class, 'update']);
    Route::delete('/tourists/{id}', [TouristSpotController::class, 'destroy']);

    // Kelola Postingan & Moderasi Admin (RBAC + Validasi Upload 2MB + Sanitasi XSS)
    Route::get('/admin/posts', [AdminPostController::class, 'index']);
    Route::post('/admin/posts', [AdminPostController::class, 'store'])->middleware('throttle:30,1');
    Route::match(['put', 'patch', 'post'], '/admin/posts/{id}', [AdminPostController::class, 'update'])->middleware('throttle:30,1');
    Route::delete('/admin/posts/{id}', [AdminPostController::class, 'destroy'])->middleware('throttle:30,1');
});

// Endpoint Media Gambar dengan sanitasi path ketat & validasi realpath di dalam public/images
Route::get('/media/{filename}', function (string $filename) {
    $normalized = str_replace('\\', '/', $filename);
    if ($normalized === '' || str_contains($normalized, "\0") || str_contains($normalized, '..')) {
        abort(404);
    }

    $safeName = basename($normalized);
    if ($safeName === '' || $safeName === '.' || $safeName === '..') {
        abort(404);
    }

    $imagesRoot = realpath(public_path('images'));
    if ($imagesRoot === false) {
        abort(404);
    }

    $imagesRootPrefix = rtrim($imagesRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    $candidates = [
        public_path('images/spots/' . $safeName),
        public_path('images/avatars/' . $safeName),
        public_path('images/activities/' . $safeName),
        public_path('images/posts/' . $safeName),
        public_path('images/' . $safeName),
    ];

    $targetPath = null;
    foreach ($candidates as $candidate) {
        $resolved = realpath($candidate);
        if ($resolved !== false && is_file($resolved) && str_starts_with($resolved, $imagesRootPrefix)) {
            $targetPath = $resolved;
            break;
        }
    }

    if (!$targetPath) {
        abort(404);
    }

    return response()->file($targetPath, [
        'Cache-Control' => 'public, max-age=86400',
    ]);
})->where('filename', '.*');

// 3. API Halaman 'Untuk Anda'
Route::get('/for-you', [ForYouController::class, 'index']);

// 4. API Halaman 'Aktivitas' (Feed publik) & Postingan Artikel Terpublikasi
Route::get('/activities', [ActivityPostController::class, 'index']);
Route::get('/posts', [AdminPostController::class, 'publicIndex']);
Route::get('/posts/{slugOrId}', [AdminPostController::class, 'publicShow']);
