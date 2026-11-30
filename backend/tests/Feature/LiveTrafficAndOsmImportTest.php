<?php

namespace Tests\Feature;

use App\Models\TouristSpot;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class LiveTrafficAndOsmImportTest extends TestCase
{
    use RefreshDatabase;

    private function samplePngBytes(): string
    {
        return (string) base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
            true
        );
    }

    public function test_traffic_tiles_proxy_enforces_bogor_bbox_caches_180s_and_hides_api_key(): void
    {
        Cache::flush();
        Config::set('services.tomtom.key', 'SUPER_SECRET_TOMTOM_TEST_KEY');

        $pngBytes = $this->samplePngBytes();

        // Tile inside Kota Bogor (Kebun Raya Bogor: z=14, x=13052, y=8492) and Tajur (14/13054/8494)
        Http::fake([
            'https://api.tomtom.com/maps/orbis/traffic/tile/flow/14/13052/8492.png*' => Http::response($pngBytes, 200, [
                'Content-Type' => 'image/png',
            ]),
            'https://api.tomtom.com/maps/orbis/traffic/tile/flow/14/13054/8494.png*' => Http::response('', 204),
        ]);

        // 1. Out-of-bounds tiles (Jakarta Monas 14/13053/8473, Parung 14/13044/8485, or zoom < 12)
        // MUST immediately return 204 No Content WITHOUT calling TomTom API at all
        $this->get('/api/traffic-tiles/14/13053/8473')->assertStatus(204);
        $this->get('/api/traffic-tiles/14/13044/8485')->assertStatus(204);
        $this->get('/api/traffic-tiles/11/1631/1061')->assertStatus(204);
        Http::assertNothingSent();

        // 2. Valid tile inside Kota Bogor -> 200 image/png + Cache-Control: public, max-age=180 + cached in Laravel
        $res = $this->get('/api/traffic-tiles/14/13052/8492');
        $res->assertStatus(200);
        $res->assertHeader('Content-Type', 'image/png');
        $res->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertStringContainsString('public', (string) $res->headers->get('Cache-Control'));
        $this->assertStringContainsString('max-age=180', (string) $res->headers->get('Cache-Control'));
        $this->assertStringStartsWith("\x89PNG\r\n\x1A\n", (string) $res->getContent());
        $this->assertStringNotContainsString('SUPER_SECRET_TOMTOM_TEST_KEY', (string) $res->getContent());
        $this->assertTrue(Cache::has('tomtom_traffic_14_13052_8492'));

        // Second request hits Laravel Cache::remember without sending a second upstream TomTom call
        $resCached = $this->get('/api/traffic-tiles/14/13052/8492');
        $resCached->assertStatus(200);
        Http::assertSentCount(1);

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://api.tomtom.com/maps/orbis/traffic/tile/flow/14/13052/8492.png')
                && (string) ($request->data()['apiVersion'] ?? '') === '1'
                && ($request->data()['style'] ?? null) === 'light'
                && ($request->data()['key'] ?? null) === 'SUPER_SECRET_TOMTOM_TEST_KEY';
        });

        // 3. Empty TomTom 204 tile inside Kota Bogor -> returns HTTP 204 No Content & does not stick in cache
        $emptyRes = $this->get('/api/traffic-tiles/14/13054/8494');
        $emptyRes->assertStatus(204);
        $this->assertFalse(Cache::has('tomtom_traffic_14_13054_8494'));

        // 4. Invalid structural coordinates rejected with 400
        $this->get('/api/traffic-tiles/25/0/0')->assertStatus(400);
        $this->get('/api/traffic-tiles/1/99/0')->assertStatus(400);

        // 5. Missing API key -> returns HTTP 204 No Content safely without exposing config
        Cache::flush();
        Config::set('services.tomtom.key', '');
        $this->get('/api/traffic-tiles/14/13052/8492')->assertStatus(204);
    }

    public function test_admin_osm_preview_and_import_enforces_rbac_boundary_and_deduplication(): void
    {
        $regularUser = User::factory()->create(['username' => 'osm_regular']);
        $adminUser = User::factory()->create(['username' => 'osm_admin']);
        $adminUser->forceFill(['role' => 'admin'])->save();

        TouristSpot::create([
            'slug' => 'warung-duplikat-bogor',
            'name' => 'Warung Duplikat Bogor',
            'category' => 'Kuliner',
            'latitude' => -6.5975,
            'longitude' => 106.7995,
        ]);

        // Non-admin blocked with 403
        $this->actingAs($regularUser, 'web')->getJson('/admin/spots/osm-preview')->assertStatus(403);
        $this->actingAs($regularUser, 'web')->postJson('/admin/spots/osm-import', ['items' => []])->assertStatus(403);

        Http::fake([
            'https://overpass-api.de/api/interpreter' => Http::response([
                'elements' => [
                    // 1. New culinary spot inside Kota Bogor
                    [
                        'type' => 'node',
                        'id' => 1001,
                        'lat' => -6.5942,
                        'lon' => 106.8018,
                        'tags' => [
                            'name' => 'Kopi Kenangan Sempur OSM',
                            'amenity' => 'cafe',
                            'addr:street' => 'Jl. Jalak Harupat',
                            'cuisine' => 'coffee_shop',
                        ],
                    ],
                    // 2. Duplicate of existing DB spot
                    [
                        'type' => 'node',
                        'id' => 1002,
                        'lat' => -6.5975,
                        'lon' => 106.7995,
                        'tags' => [
                            'name' => 'Warung Duplikat Bogor',
                            'amenity' => 'restaurant',
                        ],
                    ],
                    // 3. Hotel (excluded from tourist attractions)
                    [
                        'type' => 'node',
                        'id' => 1003,
                        'lat' => -6.5960,
                        'lon' => 106.8010,
                        'tags' => [
                            'name' => 'Hotel Abaikan OSM',
                            'tourism' => 'hotel',
                        ],
                    ],
                    // 4. Outside Kota Bogor (Jakarta coordinates)
                    [
                        'type' => 'node',
                        'id' => 1004,
                        'lat' => -6.1754,
                        'lon' => 106.8272,
                        'tags' => [
                            'name' => 'Monas Luar Bogor',
                            'tourism' => 'attraction',
                        ],
                    ],
                ],
            ], 200),
        ]);

        // Admin previews OSM data
        $preview = $this->actingAs($adminUser, 'web')
            ->getJson('/admin/spots/osm-preview?scope=all')
            ->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.total_fetched', 2)
            ->assertJsonPath('data.new_count', 1)
            ->assertJsonPath('data.duplicate_count', 1);

        $items = $preview->json('data.items');
        $this->assertSame('Kopi Kenangan Sempur OSM', $items[0]['name']);
        $this->assertSame('Kuliner', $items[0]['category']);
        $this->assertFalse($items[0]['is_duplicate']);
        $this->assertSame('Warung Duplikat Bogor', $items[1]['name']);
        $this->assertTrue($items[1]['is_duplicate']);

        // Admin imports: 1 valid new + 1 duplicate + 1 out-of-bounds -> only 1 inserted!
        $this->actingAs($adminUser, 'web')
            ->postJson('/admin/spots/osm-import', [
                'items' => [
                    [
                        'name' => 'Kopi Kenangan Sempur OSM',
                        'category' => 'Kuliner',
                        'latitude' => -6.5942,
                        'longitude' => 106.8018,
                        'address' => 'Jl. Jalak Harupat, Kota Bogor',
                    ],
                    [
                        'name' => 'Warung Duplikat Bogor',
                        'category' => 'Kuliner',
                        'latitude' => -6.5975,
                        'longitude' => 106.7995,
                    ],
                    [
                        'name' => 'Luar Batas Jakarta',
                        'category' => 'Taman Kota',
                        'latitude' => -6.1754,
                        'longitude' => 106.8272,
                    ],
                ],
            ])
            ->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('imported_count', 1)
            ->assertJsonPath('skipped_count', 2);

        $this->assertDatabaseHas('tourist_spots', [
            'name' => 'Kopi Kenangan Sempur OSM',
            'category' => 'Kuliner',
        ]);
        $this->assertDatabaseMissing('tourist_spots', [
            'name' => 'Luar Batas Jakarta',
        ]);
    }
}
