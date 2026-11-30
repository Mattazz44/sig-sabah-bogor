<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class TrafficTileController extends Controller
{
    /**
     * Bounding box penuh 6 kecamatan administratif Kota Bogor:
     * Bogor Tengah, Bogor Utara, Bogor Selatan, Bogor Timur, Bogor Barat, dan Tanah Sareal
     * (mencakup Situ Gede, CIFOR, Yasmin, Kedung Halang, Tajur, hingga Rancamaya).
     */
    public const BOGOR_MIN_LAT = -6.6850;
    public const BOGOR_MAX_LAT = -6.5050;
    public const BOGOR_MIN_LNG = 106.7250;
    public const BOGOR_MAX_LNG = 106.8650;

    public const TRAFFIC_MIN_ZOOM = 12;
    public const TRAFFIC_MAX_ZOOM = 17;
    public const CACHE_TTL_SECONDS = 180;

    /**
     * Proxy publik TomTom Orbis Traffic Flow Extended Tiles agar TOMTOM_API_KEY tetap tersembunyi di server.
     * - Tile di luar bounding box Kota Bogor atau di luar zoom 12..17 langsung mengembalikan HTTP 204 No Content
     *   tanpa memanggil API TomTom sama sekali (hemat kuota API).
     * - Tile valid disimpan di cache Laravel selama 180 detik (3 menit) dan dikirim dengan header
     *   Cache-Control: public, max-age=180.
     * Route: GET /api/traffic-tiles/{z}/{x}/{y}
     */
    public function tile(int $z, int $x, int $y): Response
    {
        if ($z < 0 || $z > 22) {
            return response('Invalid zoom level.', 400);
        }

        $maxCoord = (1 << $z) - 1;
        if ($x < 0 || $x > $maxCoord || $y < 0 || $y > $maxCoord) {
            return response('Invalid tile coordinates.', 400);
        }

        // Potong area di luar Kota Bogor dan di luar zoom efektif sebelum menyentuh API TomTom
        if (
            $z < self::TRAFFIC_MIN_ZOOM
            || $z > self::TRAFFIC_MAX_ZOOM
            || !$this->tileIntersectsBogor($z, $x, $y)
        ) {
            return response('', 204, [
                'Cache-Control' => 'public, max-age=' . self::CACHE_TTL_SECONDS,
            ]);
        }

        $apiKey = trim((string) config('services.tomtom.key', ''));
        if ($apiKey === '') {
            Log::warning('TomTom Orbis traffic tile skipped: services.tomtom.key is empty.', [
                'z' => $z,
                'x' => $x,
                'y' => $y,
            ]);

            return $this->emptyTileResponse();
        }

        $cacheKey = "tomtom_traffic_{$z}_{$x}_{$y}";

        $cachedBase64 = Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($z, $x, $y, $apiKey): ?string {
            $upstreamUrl = "https://api.tomtom.com/maps/orbis/traffic/tile/flow/{$z}/{$x}/{$y}.png";

            try {
                $upstream = Http::withoutVerifying()
                    ->timeout(10)
                    ->accept('image/png')
                    ->get($upstreamUrl, [
                        'apiVersion' => 1,
                        'key' => $apiKey,
                        'style' => 'light',
                    ]);
            } catch (\Throwable $e) {
                Log::error('TomTom Orbis traffic tile connection error.', [
                    'z' => $z,
                    'x' => $x,
                    'y' => $y,
                    'error' => str_replace($apiKey, '[REDACTED]', $e->getMessage()),
                ]);

                return null;
            }

            $status = $upstream->status();
            $contentType = strtolower((string) $upstream->header('Content-Type', ''));
            $body = $upstream->body();

            if ($status !== 200 || !str_contains($contentType, 'image/png') || !str_starts_with($body, "\x89PNG\r\n\x1A\n")) {
                Log::warning('TomTom Orbis traffic tile non-200 or non-PNG response.', [
                    'z' => $z,
                    'x' => $x,
                    'y' => $y,
                    'status' => $status,
                    'content_type' => $contentType,
                    'body' => mb_substr(str_replace($apiKey, '[REDACTED]', $body), 0, 1000),
                ]);

                return null;
            }

            return base64_encode($body);
        });

        if (!is_string($cachedBase64) || $cachedBase64 === '') {
            Cache::forget($cacheKey);

            return $this->emptyTileResponse();
        }

        $pngBytes = base64_decode($cachedBase64, true);
        if (!is_string($pngBytes) || !str_starts_with($pngBytes, "\x89PNG\r\n\x1A\n")) {
            Cache::forget($cacheKey);

            return $this->emptyTileResponse();
        }

        return $this->pngResponse($pngBytes, self::CACHE_TTL_SECONDS);
    }

    /**
     * Hitung kotak geografis (minLat, maxLat, minLng, maxLng) dari tile XYZ Web Mercator
     * dan periksa apakah beririsan dengan bounding box penuh Kota Bogor.
     */
    private function tileIntersectsBogor(int $z, int $x, int $y): bool
    {
        $n = (float) (1 << $z);
        $tileMinLng = ($x / $n) * 360.0 - 180.0;
        $tileMaxLng = (($x + 1) / $n) * 360.0 - 180.0;

        // Sumbu Y Slippy-Map bertambah ke selatan: y = tepi utara (maxLat), y + 1 = tepi selatan (minLat)
        $tileMaxLat = rad2deg(atan(sinh(M_PI * (1.0 - (2.0 * $y / $n)))));
        $tileMinLat = rad2deg(atan(sinh(M_PI * (1.0 - (2.0 * ($y + 1) / $n)))));

        if (
            $tileMaxLat < self::BOGOR_MIN_LAT
            || $tileMinLat > self::BOGOR_MAX_LAT
            || $tileMaxLng < self::BOGOR_MIN_LNG
            || $tileMinLng > self::BOGOR_MAX_LNG
        ) {
            return false;
        }

        return true;
    }

    private function emptyTileResponse(): Response
    {
        return response('', 204, [
            'Cache-Control' => 'no-store',
        ]);
    }

    private function pngResponse(string $bytes, int $maxAgeSeconds): Response
    {
        return response($bytes, 200, [
            'Content-Type' => 'image/png',
            'Cache-Control' => "public, max-age={$maxAgeSeconds}",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
