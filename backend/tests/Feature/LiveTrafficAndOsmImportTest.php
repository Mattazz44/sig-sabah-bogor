<?php

namespace Tests\Feature;

use App\Models\TouristSpot;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class LiveTrafficAndOsmImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_backend_traffic_tile_proxy_is_disabled_for_direct_frontend_cdn(): void
    {
        // Live Traffic dimuat langsung dari CDN TomTom Orbis di Frontend agar tidak membebani PHP lokal
        $this->get('/api/traffic-tiles/14/13052/8492')->assertStatus(404);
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
