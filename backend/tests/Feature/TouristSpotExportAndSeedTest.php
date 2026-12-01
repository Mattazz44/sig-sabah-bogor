<?php

namespace Tests\Feature;

use App\Console\Commands\ExportTouristSpots;
use App\Models\SavedActivity;
use App\Models\TouristSpot;
use App\Models\User;
use Database\Seeders\TouristSpotSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class TouristSpotExportAndSeedTest extends TestCase
{
    use RefreshDatabase;

    public function test_tourist_spot_seeder_syncs_all_curated_spots_removes_obsolete_entries_and_verifies_images(): void
    {
        $user = User::factory()->create(['username' => 'keep_user']);

        $staleSpot = TouristSpot::create([
            'slug' => 'stale-removed-spot',
            'name' => 'Lokasi Lama Terhapus',
            'category' => 'Kuliner',
            'latitude' => -6.5975,
            'longitude' => 106.7995,
        ]);

        $savedActivity = SavedActivity::create([
            'user_id' => $user->id,
            'tourist_spot_id' => $staleSpot->id,
            'spot_slug' => $staleSpot->slug,
            'name' => 'Rencana Lama',
            'location' => 'Bogor Tengah',
            'date_label' => 'Sabtu',
        ]);

        $this->seed(TouristSpotSeeder::class);

        $geoJson = json_decode(File::get(database_path('data/tourist_spots.geojson')), true, 512, JSON_THROW_ON_ERROR);
        $expectedCount = count($geoJson['features'] ?? []);

        $this->assertSame(71, $expectedCount);
        $this->assertSame($expectedCount, TouristSpot::count());
        $this->assertDatabaseMissing('tourist_spots', ['slug' => 'stale-removed-spot']);
        $this->assertDatabaseHas('users', ['id' => $user->id, 'username' => 'keep_user']);

        $savedActivity->refresh();
        $this->assertNull($savedActivity->tourist_spot_id);

        // Idempoten saat dijalankan ulang setelah git pull berikutnya
        $this->seed(TouristSpotSeeder::class);
        $this->assertSame($expectedCount, TouristSpot::count());

        $categories = TouristSpot::query()
            ->selectRaw('category, COUNT(*) as total')
            ->groupBy('category')
            ->pluck('total', 'category')
            ->all();

        $this->assertSame(17, (int) ($categories['Taman Kota'] ?? 0));
        $this->assertSame(17, (int) ($categories['Kuliner'] ?? 0));
        $this->assertSame(23, (int) ($categories['Edukasi & Budaya'] ?? 0));
        $this->assertSame(6, (int) ($categories['Alam & Curug'] ?? 0));
        $this->assertSame(8, (int) ($categories['Rekreasi & Wahana'] ?? 0));

        $missingImages = ExportTouristSpots::collectMissingImagePaths(TouristSpot::all());
        $this->assertSame([], $missingImages);
    }

    public function test_spots_export_command_writes_valid_geojson_and_frontend_json_to_temp_paths(): void
    {
        TouristSpot::create([
            'slug' => 'taman-contoh-bogor',
            'name' => 'Taman Contoh Bogor',
            'category' => 'Taman Kota',
            'description' => 'Deskripsi singkat',
            'detailed_description' => 'Deskripsi lengkap',
            'address' => 'Bogor Tengah',
            'rating' => 4.7,
            'operational_hours' => '08.00 - 17.00 WIB',
            'ticket_price' => 'Gratis',
            'image' => '/images/spots/kebun-raya-bogor.jpg',
            'gallery' => ['/images/spots/kebun-raya-bogor.jpg'],
            'latitude' => -6.5976,
            'longitude' => 106.7996,
            'is_popular' => true,
        ]);

        $tempGeo = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'sabah_bogor_test_' . uniqid() . '.geojson';
        $tempFront = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'sabah_bogor_test_' . uniqid() . '.json';

        try {
            $this->artisan('spots:export', [
                '--geojson' => $tempGeo,
                '--frontend' => $tempFront,
            ])->assertExitCode(0);

            $this->assertFileExists($tempGeo);
            $this->assertFileExists($tempFront);

            $geo = json_decode(File::get($tempGeo), true, 512, JSON_THROW_ON_ERROR);
            $this->assertSame('FeatureCollection', $geo['type']);
            $this->assertCount(1, $geo['features']);
            $this->assertSame('taman-contoh-bogor', $geo['features'][0]['properties']['slug']);
            $this->assertSame([106.7996, -6.5976], $geo['features'][0]['geometry']['coordinates']);

            $front = json_decode(File::get($tempFront), true, 512, JSON_THROW_ON_ERROR);
            $this->assertCount(1, $front);
            $this->assertSame('taman-contoh-bogor', $front[0]['slug']);
            $this->assertSame(['lat' => -6.5976, 'lng' => 106.7996], $front[0]['coordinates']);
        } finally {
            @unlink($tempGeo);
            @unlink($tempFront);
        }
    }

    public function test_spots_export_command_aborts_when_database_is_empty(): void
    {
        $this->artisan('spots:export', ['--skip-frontend' => true])->assertExitCode(1);
    }
}
