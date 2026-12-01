<?php

namespace App\Console\Commands;

use App\Models\TouristSpot;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\File;

class ExportTouristSpots extends Command
{
    protected $signature = 'spots:export
        {--geojson= : Path file output GeoJSON seeder (default: database/data/tourist_spots.geojson)}
        {--frontend= : Path file output JSON frontend (default: ../Front end/src/data/tourists.json)}
        {--skip-frontend : Lewati pembaruan file fallback JSON frontend}';

    protected $description = 'Ekspor seluruh data destinasi wisata aktif dari database ke file seeder GeoJSON dan fallback JSON frontend.';

    public function handle(): int
    {
        $spots = TouristSpot::query()->orderBy('id')->get();

        if ($spots->isEmpty()) {
            $this->error('Tabel tourist_spots kosong. Ekspor dibatalkan agar file fixture tidak tertimpa data kosong.');
            return self::FAILURE;
        }

        $geojsonPath = $this->option('geojson') ?: database_path('data' . DIRECTORY_SEPARATOR . 'tourist_spots.geojson');
        $frontendPath = $this->option('frontend') ?: base_path('..' . DIRECTORY_SEPARATOR . 'Front end' . DIRECTORY_SEPARATOR . 'src' . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'tourists.json');

        $features = [];
        $frontendItems = [];

        foreach ($spots as $spot) {
            $gallery = is_array($spot->gallery) ? array_values($spot->gallery) : [];
            $lat = (float) $spot->latitude;
            $lng = (float) $spot->longitude;

            $features[] = [
                'type' => 'Feature',
                'properties' => [
                    'id' => (int) $spot->id,
                    'slug' => (string) $spot->slug,
                    'name' => (string) $spot->name,
                    'category' => (string) $spot->category,
                    'description' => $spot->description,
                    'detailed_description' => $spot->detailed_description,
                    'address' => $spot->address,
                    'rating' => $spot->rating !== null ? (float) $spot->rating : 0.0,
                    'operational_hours' => $spot->operational_hours,
                    'ticket_price' => $spot->ticket_price,
                    'image' => $spot->image,
                    'gallery' => $gallery,
                    'latitude' => $lat,
                    'longitude' => $lng,
                    'is_popular' => (bool) $spot->is_popular,
                ],
                'geometry' => [
                    'type' => 'Point',
                    'coordinates' => [$lng, $lat],
                ],
            ];

            $frontendItems[] = [
                'id' => (int) $spot->id,
                'slug' => (string) $spot->slug,
                'name' => (string) $spot->name,
                'category' => (string) $spot->category,
                'description' => $spot->description,
                'detailedDescription' => $spot->detailed_description,
                'address' => $spot->address,
                'rating' => $spot->rating !== null ? (float) $spot->rating : 0.0,
                'operationalHours' => $spot->operational_hours,
                'ticketPrice' => $spot->ticket_price,
                'image' => $spot->image,
                'gallery' => $gallery,
                'isPopular' => (bool) $spot->is_popular,
                'coordinates' => [
                    'lat' => $lat,
                    'lng' => $lng,
                ],
            ];
        }

        $geoJsonPayload = [
            'type' => 'FeatureCollection',
            'name' => 'tourist_spots',
            'crs' => [
                'type' => 'name',
                'properties' => [
                    'name' => 'urn:ogc:def:crs:OGC:1.3:CRS84',
                ],
            ],
            'features' => $features,
        ];

        $this->writeJsonFile($geojsonPath, $geoJsonPayload);
        $this->info(sprintf('Berhasil mengekspor %d destinasi wisata ke %s', $spots->count(), $geojsonPath));

        if (! $this->option('skip-frontend')) {
            $frontendDir = dirname($frontendPath);
            if (File::isDirectory($frontendDir) || $this->option('frontend')) {
                $this->writeJsonFile($frontendPath, $frontendItems);
                $this->info(sprintf('Berhasil mengekspor %d destinasi wisata ke %s', $spots->count(), $frontendPath));
            }
        }

        $missingImages = self::collectMissingImagePaths($spots);
        if (! empty($missingImages)) {
            $this->warn(sprintf('Ditemukan %d path gambar lokal yang tidak ada di disk:', count($missingImages)));
            foreach (array_slice($missingImages, 0, 10) as $missing) {
                $this->line(" - {$missing}");
            }
        } else {
            $this->info('Semua path gambar lokal terverifikasi ada di backend/public/images.');
        }

        return self::SUCCESS;
    }

    /**
     * Memeriksa apakah semua path gambar lokal (/images/... atau /storage/...) pada koleksi destinasi tersedia di public_path().
     *
     * @param  Collection<int, TouristSpot>  $spots
     * @return array<int, string>
     */
    public static function collectMissingImagePaths(Collection $spots): array
    {
        $missing = [];

        foreach ($spots as $spot) {
            $paths = [];
            if (is_string($spot->image) && $spot->image !== '') {
                $paths[] = $spot->image;
            }
            if (is_array($spot->gallery)) {
                foreach ($spot->gallery as $galleryPath) {
                    if (is_string($galleryPath) && $galleryPath !== '') {
                        $paths[] = $galleryPath;
                    }
                }
            }

            foreach (array_unique($paths) as $path) {
                if (preg_match('#^https?://#i', $path)) {
                    continue;
                }

                $relative = ltrim(parse_url($path, PHP_URL_PATH) ?: $path, '/');
                if (! File::exists(public_path($relative))) {
                    $missing[] = "{$spot->slug}: /{$relative}";
                }
            }
        }

        return $missing;
    }

    /**
     * Menulis payload array menjadi file JSON terformat (pretty-printed UTF-8).
     */
    private function writeJsonFile(string $path, array $payload): void
    {
        File::ensureDirectoryExists(dirname($path));

        $encoded = json_encode(
            $payload,
            JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
        );

        File::put($path, $encoded . "\n");
    }
}
