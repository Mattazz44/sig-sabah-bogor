<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\TouristSpot;
use App\Services\ImageCompressor;
use App\Services\SpatialBoundaryService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdminTouristSpotController extends Controller
{
    private const PER_PAGE = 10;

    private const ALLOWED_CATEGORIES = [
        'Alam & Curug',
        'Taman Kota',
        'Rekreasi & Wahana',
        'Kuliner',
        'Edukasi & Budaya',
    ];

    private const ALLOWED_SORTS = ['latest', 'rating', 'name', 'popular'];

    /**
     * Tampilkan halaman dashboard admin daftar dan form input tempat wisata
     */
    public function index(Request $request)
    {
        $category = $request->query('category', 'Semua');
        $search = $request->query('q', '');
        $sort = $request->query('sort', 'latest');
        if (!in_array($sort, self::ALLOWED_SORTS, true)) {
            $sort = 'latest';
        }

        $query = $this->buildFilteredSpotsQuery($category, $search, $sort);
        match ($sort) {
            'rating' => $query->orderByDesc('rating')->orderBy('name', 'asc'),
            'name' => $query->orderBy('name', 'asc'),
            'popular' => $query->orderByDesc('rating')->orderBy('created_at', 'desc'),
            default => $query->orderBy('created_at', 'desc')->orderBy('id', 'desc'),
        };

        $spots = $query->paginate(self::PER_PAGE)->withQueryString();
        $totalSpots = TouristSpot::count();
        $popularSpots = TouristSpot::where('is_popular', true)->count();
        $freeSpots = TouristSpot::where(function ($q) {
            $q->whereNull('ticket_price')
              ->orWhereRaw("TRIM(ticket_price) = ''")
              ->orWhereRaw("LOWER(ticket_price) LIKE '%gratis%'")
              ->orWhereRaw("LOWER(ticket_price) LIKE '%free%'");
        })->count();
        $averageRating = round((float) (TouristSpot::whereNotNull('rating')->where('rating', '>', 0)->avg('rating') ?? 0), 1);

        $stats = [
            'total' => $totalSpots,
            'popular' => $popularSpots,
            'free' => $freeSpots,
            'avgRating' => $averageRating,
        ];

        $allowedCategories = self::ALLOWED_CATEGORIES;
        $categoriesCount = ['Semua' => $totalSpots];
        foreach ($allowedCategories as $catName) {
            $categoriesCount[$catName] = TouristSpot::where('category', $catName)->count();
        }

        return view('admin.spots.index', compact('spots', 'category', 'search', 'sort', 'totalSpots', 'categoriesCount', 'allowedCategories', 'stats'));
    }

    /**
     * Tampilkan form pembuatan tempat wisata baru
     */
    public function create()
    {
        $totalSpots = TouristSpot::count();
        $allowedCategories = self::ALLOWED_CATEGORIES;
        return view('admin.spots.create', compact('totalSpots', 'allowedCategories'));
    }

    /**
     * Simpan tempat wisata baru ke database PostgreSQL / PostGIS
     */
    public function store(Request $request, SpatialBoundaryService $spatialBoundary)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'required|string|in:' . implode(',', self::ALLOWED_CATEGORIES),
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
            'address' => 'nullable|string|max:500',
            'description' => 'nullable|string',
            'detailed_description' => 'nullable|string',
            'operational_hours' => 'nullable|string|max:100',
            'ticket_price' => 'nullable|string|max:100',
            'rating' => 'nullable|numeric|between:0,5',
            'is_popular' => 'nullable|boolean',
            'photos' => 'nullable|array|max:10',
            'photos.*' => 'nullable|file|mimes:jpg,jpeg,png,webp,gif,avif,heic,heif|max:10240',
            'photo_order' => 'nullable|string', // JSON array of identifiers
        ]);

        // Silent Spatial Validation (Auto-Kill / Quarantine jika di luar batas administrasi Kota Bogor)
        if (!$spatialBoundary->isWithinKotaBogor((float) $validated['latitude'], (float) $validated['longitude'])) {
            $spatialBoundary->quarantine($request, $validated, 'create', 'web_admin');
            $cleanName = trim((string) $validated['name']);

            return redirect()->route('admin.spots.index')
                ->with('success', "Tempat wisata '{$cleanName}' berhasil ditambahkan ke database!")
                ->with('admin_feedback_type', 'save-success');
        }

        // Buat slug unik
        $baseSlug = Str::slug($validated['name']);
        $slug = $baseSlug;
        $counter = 1;
        while (TouristSpot::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$counter}";
            $counter++;
        }

        // Upload file foto-foto yang diunggah ke folder public/images/spots/
        $uploadedMap = $this->processUploadedPhotos($request);

        // Susun urutan foto berdasarkan photo_order yang dikirim (hasil drag and drop)
        $orderedGallery = [];
        $orderList = json_decode($request->input('photo_order', '[]'), true) ?: [];

        foreach ($orderList as $item) {
            $src = $item['src'] ?? '';
            $fileId = $item['fileId'] ?? null;

            if ($fileId && isset($uploadedMap[$fileId])) {
                $orderedGallery[] = $uploadedMap[$fileId];
            } elseif (!empty($src) && str_starts_with($src, '/images/')) {
                $orderedGallery[] = $src;
            }
        }

        // Pastikan seluruh foto baru yang terunggah ikut masuk ke galeri (meski tidak ada di photo_order)
        foreach ($uploadedMap as $uploadedPath) {
            if (!in_array($uploadedPath, $orderedGallery, true)) {
                $orderedGallery[] = $uploadedPath;
            }
        }

        // Jika sama sekali tidak ada foto yang diupload, gunakan foto default
        if (empty($orderedGallery)) {
            $orderedGallery = ['/images/spots/taman-peranginan.jpg'];
        }

        // Foto paling atas (indeks 0) menjadi foto utama!
        $primaryImage = $orderedGallery[0];

        $spot = DB::transaction(function () use ($slug, $validated, $request, $primaryImage, $orderedGallery) {
            $created = TouristSpot::create([
                'slug' => $slug,
                'name' => $validated['name'],
                'category' => $validated['category'],
                'latitude' => $validated['latitude'],
                'longitude' => $validated['longitude'],
                'address' => $validated['address'] ?? null,
                'description' => $validated['description'] ?? null,
                'detailed_description' => $validated['detailed_description'] ?? null,
                'operational_hours' => $validated['operational_hours'] ?? '08.00 - 17.00 WIB',
                'ticket_price' => $validated['ticket_price'] ?? 'Gratis',
                'rating' => $validated['rating'] ?? 4.5,
                'is_popular' => $request->has('is_popular'),
                'image' => $primaryImage,
                'gallery' => array_values(array_unique($orderedGallery)),
            ]);

            // Simpan Geometry spasial (kompatibel PostgreSQL PostGIS & MySQL/MariaDB)
            $this->updateSpatialPoint($created->id, (float) $validated['longitude'], (float) $validated['latitude']);

            return $created;
        });

        return redirect()->route('admin.spots.index')
            ->with('success', "Tempat wisata '{$spot->name}' berhasil ditambahkan ke database!")
            ->with('admin_feedback_type', 'save-success');
    }

    /**
     * Tampilkan form edit tempat wisata
     */
    public function edit(Request $request, $id)
    {
        $spot = TouristSpot::findOrFail($id);
        $totalSpots = TouristSpot::count();
        $returnContext = $this->extractListContext($request);
        $returnQuery = $this->formatRawListParams($returnContext);
        $backToListUrl = route('admin.spots.index', $returnQuery);

        $allowedCategories = self::ALLOWED_CATEGORIES;

        return view('admin.spots.edit', compact('spot', 'totalSpots', 'allowedCategories', 'returnQuery', 'backToListUrl'));
    }

    /**
     * Update data tempat wisata
     */
    public function update(Request $request, $id, SpatialBoundaryService $spatialBoundary)
    {
        $spot = TouristSpot::findOrFail($id);
        $listContext = $this->extractListContext($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'required|string|in:' . implode(',', self::ALLOWED_CATEGORIES),
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
            'address' => 'nullable|string|max:500',
            'description' => 'nullable|string',
            'detailed_description' => 'nullable|string',
            'operational_hours' => 'nullable|string|max:100',
            'ticket_price' => 'nullable|string|max:100',
            'rating' => 'nullable|numeric|between:0,5',
            'is_popular' => 'nullable|boolean',
            'photos' => 'nullable|array|max:10',
            'photos.*' => 'nullable|file|mimes:jpg,jpeg,png,webp,gif,avif,heic,heif|max:10240',
            'photo_order' => 'nullable|string',
        ]);

        // Silent Spatial Validation (Auto-Kill / Quarantine jika koordinat baru keluar batas Kota Bogor)
        if (!$spatialBoundary->isWithinKotaBogor((float) $validated['latitude'], (float) $validated['longitude'])) {
            $spatialBoundary->quarantine($request, $validated, 'update', 'web_admin', $spot);
            $cleanName = trim((string) $validated['name']);
            $redirectParams = $this->buildListRedirectParams($listContext);

            return redirect()->route('admin.spots.index', $redirectParams)
                ->with('success', "Tempat wisata '{$cleanName}' berhasil diperbarui!")
                ->with('admin_feedback_type', 'save-success');
        }

        // Upload file foto baru yang diunggah ke public/images/spots/
        $uploadedMap = $this->processUploadedPhotos($request);

        // Susun urutan foto berdasarkan photo_order drag-and-drop
        $orderedGallery = [];
        $orderList = json_decode($request->input('photo_order', '[]'), true) ?: [];

        if (!empty($uploadedMap)) {
            // Ketika admin mengunggah foto baru pada halaman Edit, ganti foto lama dengan bersih
            // mengikuti urutan drag-and-drop foto baru (dan pastikan semua foto baru tersimpan)
            foreach ($orderList as $item) {
                $fileId = $item['fileId'] ?? null;
                if ($fileId && isset($uploadedMap[$fileId])) {
                    $orderedGallery[] = $uploadedMap[$fileId];
                }
            }
            foreach ($uploadedMap as $uploadedPath) {
                if (!in_array($uploadedPath, $orderedGallery, true)) {
                    $orderedGallery[] = $uploadedPath;
                }
            }
        } else {
            // Tidak ada foto baru: pertahankan urutan/penghapusan foto lama dari photo_order
            foreach ($orderList as $item) {
                $src = $item['src'] ?? '';
                if (!empty($src) && str_starts_with($src, '/images/')) {
                    $orderedGallery[] = $src;
                }
            }
        }

        // Fallback jika kosong, pertahankan foto yang ada sebelumnya
        if (empty($orderedGallery)) {
            $orderedGallery = is_array($spot->gallery) && count($spot->gallery) > 0 ? $spot->gallery : [$spot->image];
        }

        $orderedGallery = array_values(array_unique(array_filter($orderedGallery)));
        $primaryImage = $orderedGallery[0] ?? $spot->image;

        DB::transaction(function () use ($spot, $validated, $request, $primaryImage, $orderedGallery) {
            $spot->update([
                'name' => $validated['name'],
                'category' => $validated['category'],
                'latitude' => $validated['latitude'],
                'longitude' => $validated['longitude'],
                'address' => $validated['address'] ?? null,
                'description' => $validated['description'] ?? null,
                'detailed_description' => $validated['detailed_description'] ?? null,
                'operational_hours' => $validated['operational_hours'] ?? $spot->operational_hours,
                'ticket_price' => $validated['ticket_price'] ?? $spot->ticket_price,
                'rating' => $validated['rating'] ?? $spot->rating,
                'is_popular' => $request->has('is_popular'),
                'image' => $primaryImage,
                'gallery' => $orderedGallery,
            ]);

            // Update Geometry spasial (kompatibel PostgreSQL PostGIS & MySQL/MariaDB)
            $this->updateSpatialPoint($spot->id, (float) $validated['longitude'], (float) $validated['latitude']);
        });

        $redirectParams = $this->buildListRedirectParams($listContext);

        return redirect()->route('admin.spots.index', $redirectParams)
            ->with('success', "Tempat wisata '{$spot->name}' berhasil diperbarui!")
            ->with('admin_feedback_type', 'save-success');
    }

    /**
     * Toggle cepat status unggulan (is_popular) langsung dari daftar destinasi admin.
     */
    public function togglePopular(Request $request, $id)
    {
        $spot = TouristSpot::findOrFail($id);
        $listContext = $this->extractListContext($request);
        $nextPopular = !$spot->is_popular;
        $spot->update(['is_popular' => $nextPopular]);

        $redirectParams = $this->buildListRedirectParams($listContext);
        $statusMsg = $nextPopular
            ? "'{$spot->name}' ditandai sebagai destinasi populer."
            : "'{$spot->name}' dihapus dari daftar populer.";

        return redirect()->route('admin.spots.index', $redirectParams)
            ->with('success', $statusMsg)
            ->with('admin_feedback_type', 'save-success');
    }

    /**
     * Tarik pratinjau data wisata & kuliner Kota Bogor secara gratis dari Overpass API OpenStreetMap.
     * Route: GET /admin/spots/osm-preview
     */
    public function previewOsmImport(Request $request, SpatialBoundaryService $spatialBoundary)
    {
        $scope = (string) $request->query('scope', 'all');
        if (!in_array($scope, ['all', 'tourism', 'culinary'], true)) {
            $scope = 'all';
        }

        $bbox = '-6.6850,106.7300,-6.5050,106.8550';
        $clauses = [];
        if ($scope === 'all' || $scope === 'tourism') {
            $clauses[] = "nwr[\"tourism\"][\"name\"]({$bbox});";
        }
        if ($scope === 'all' || $scope === 'culinary') {
            $clauses[] = "nwr[\"amenity\"~\"^(restaurant|cafe)$\"][\"name\"]({$bbox});";
        }

        $overpassQuery = "[out:json][timeout:25];\n(\n  " . implode("\n  ", $clauses) . "\n);\nout center 140;";

        $endpoints = [
            'https://overpass-api.de/api/interpreter',
            'https://overpass.kumi.systems/api/interpreter',
        ];

        $elements = null;
        $usedEndpoint = null;
        $lastError = null;

        foreach ($endpoints as $endpoint) {
            try {
                $response = Http::timeout(25)
                    ->asForm()
                    ->withHeaders([
                        'User-Agent' => 'SabahBogorAdmin/1.0 (Bogor Tourism GIS)',
                        'Accept' => 'application/json',
                    ])
                    ->post($endpoint, ['data' => $overpassQuery]);

                if ($response->successful()) {
                    $decoded = $response->json();
                    if (is_array($decoded) && isset($decoded['elements']) && is_array($decoded['elements'])) {
                        $elements = $decoded['elements'];
                        $usedEndpoint = $endpoint;
                        break;
                    }
                }
                $lastError = 'HTTP ' . $response->status();
            } catch (\Throwable $e) {
                $lastError = $e->getMessage();
            }
        }

        if ($elements === null) {
            return response()->json([
                'status' => 'error',
                'message' => 'Gagal menghubungi server Overpass API OpenStreetMap saat ini. Silakan coba lagi beberapa saat lagi.',
                'detail' => app()->isLocal() ? $lastError : null,
            ], 502);
        }

        $existingSpots = TouristSpot::query()
            ->get(['id', 'name', 'slug', 'latitude', 'longitude'])
            ->map(fn ($s) => [
                'name_norm' => $this->normalizeSpotKey((string) $s->name),
                'slug' => (string) $s->slug,
                'lat' => (float) $s->latitude,
                'lng' => (float) $s->longitude,
            ])
            ->all();

        $excludedTourismTypes = ['hotel', 'motel', 'hostel', 'guest_house', 'apartment', 'chalet', 'information'];
        $seenBatchKeys = [];
        $items = [];

        foreach ($elements as $el) {
            if (!is_array($el)) {
                continue;
            }
            $tags = is_array($el['tags'] ?? null) ? $el['tags'] : [];
            $name = trim((string) ($tags['name'] ?? ''));
            if ($name === '' || mb_strlen($name) < 2) {
                continue;
            }

            $tourismTag = strtolower(trim((string) ($tags['tourism'] ?? '')));
            $amenityTag = strtolower(trim((string) ($tags['amenity'] ?? '')));

            if ($tourismTag !== '' && $amenityTag === '' && in_array($tourismTag, $excludedTourismTypes, true)) {
                continue;
            }

            $lat = isset($el['lat']) ? (float) $el['lat'] : (isset($el['center']['lat']) ? (float) $el['center']['lat'] : null);
            $lng = isset($el['lon']) ? (float) $el['lon'] : (isset($el['center']['lon']) ? (float) $el['center']['lon'] : null);
            if ($lat === null || $lng === null || !$spatialBoundary->isWithinKotaBogor($lat, $lng)) {
                continue;
            }

            $normKey = $this->normalizeSpotKey($name);
            if ($normKey === '' || isset($seenBatchKeys[$normKey])) {
                continue;
            }
            $seenBatchKeys[$normKey] = true;

            $category = $this->mapOsmTagsToCategory($tags, $name);
            $address = $this->formatOsmAddress($tags);
            $description = $this->formatOsmDescription($tags, $name, $category);
            $openingHours = trim((string) ($tags['opening_hours'] ?? ''));
            $operationalHours = $openingHours !== '' ? Str::limit($openingHours, 95, '') : '08.00 - 17.00 WIB';
            $feeTag = strtolower(trim((string) ($tags['fee'] ?? '')));
            $ticketPrice = $feeTag === 'no' ? 'Gratis' : ($category === 'Kuliner' ? 'Sesuai menu' : 'Cek di lokasi');

            $isDuplicate = $this->isDuplicateAgainstExisting($name, $lat, $lng, $existingSpots);

            $osmTagLabel = $amenityTag !== ''
                ? "amenity={$amenityTag}"
                : ($tourismTag !== '' ? "tourism={$tourismTag}" : 'osm');

            $items[] = [
                'osm_id' => (($el['type'] ?? 'node') . '/' . ($el['id'] ?? uniqid())),
                'name' => Str::limit($name, 250, ''),
                'category' => $category,
                'latitude' => round($lat, 6),
                'longitude' => round($lng, 6),
                'address' => $address,
                'description' => $description,
                'operational_hours' => $operationalHours,
                'ticket_price' => $ticketPrice,
                'osm_tag' => $osmTagLabel,
                'is_duplicate' => $isDuplicate,
            ];

            if (count($items) >= 80) {
                break;
            }
        }

        // Urutkan lokasi baru (non-duplikat) di atas agar admin langsung mudah memilih
        usort($items, function (array $a, array $b) {
            if ($a['is_duplicate'] !== $b['is_duplicate']) {
                return $a['is_duplicate'] ? 1 : -1;
            }
            return strcasecmp($a['name'], $b['name']);
        });

        $newCount = count(array_filter($items, fn (array $item) => !$item['is_duplicate']));
        $duplicateCount = count($items) - $newCount;

        return response()->json([
            'status' => 'success',
            'data' => [
                'items' => $items,
                'total_fetched' => count($items),
                'new_count' => $newCount,
                'duplicate_count' => $duplicateCount,
                'source' => parse_url((string) $usedEndpoint, PHP_URL_HOST) ?: 'overpass-api.de',
            ],
        ]);
    }

    /**
     * Impor item OpenStreetMap terpilih ke tabel tourist_spots secara atomik tanpa duplikasi.
     * Route: POST /admin/spots/osm-import
     */
    public function importOsmSpots(Request $request, SpatialBoundaryService $spatialBoundary)
    {
        $validated = $request->validate([
            'items' => 'required|array|min:1|max:80',
            'items.*.name' => 'required|string|max:255',
            'items.*.category' => 'required|string|in:' . implode(',', self::ALLOWED_CATEGORIES),
            'items.*.latitude' => 'required|numeric|between:-90,90',
            'items.*.longitude' => 'required|numeric|between:-180,180',
            'items.*.address' => 'nullable|string|max:500',
            'items.*.description' => 'nullable|string|max:1500',
            'items.*.operational_hours' => 'nullable|string|max:100',
            'items.*.ticket_price' => 'nullable|string|max:100',
        ]);

        $existingSpots = TouristSpot::query()
            ->get(['id', 'name', 'slug', 'latitude', 'longitude'])
            ->map(fn ($s) => [
                'name_norm' => $this->normalizeSpotKey((string) $s->name),
                'slug' => (string) $s->slug,
                'lat' => (float) $s->latitude,
                'lng' => (float) $s->longitude,
            ])
            ->all();

        $importedCount = 0;
        $skippedCount = 0;

        DB::transaction(function () use ($validated, $spatialBoundary, &$existingSpots, &$importedCount, &$skippedCount) {
            foreach ($validated['items'] as $item) {
                $name = trim((string) $item['name']);
                $lat = (float) $item['latitude'];
                $lng = (float) $item['longitude'];

                if ($name === '' || !$spatialBoundary->isWithinKotaBogor($lat, $lng)) {
                    $skippedCount++;
                    continue;
                }

                if ($this->isDuplicateAgainstExisting($name, $lat, $lng, $existingSpots)) {
                    $skippedCount++;
                    continue;
                }

                $baseSlug = Str::slug($name) ?: 'lokasi-bogor';
                $slug = $baseSlug;
                $counter = 1;
                while (TouristSpot::where('slug', $slug)->exists()) {
                    $slug = "{$baseSlug}-{$counter}";
                    $counter++;
                }

                $defaultPhoto = '/images/spots/taman-peranginan.jpg';
                $description = trim((string) ($item['description'] ?? ''));
                $address = trim((string) ($item['address'] ?? '')) ?: 'Kota Bogor, Jawa Barat';

                $created = TouristSpot::create([
                    'slug' => $slug,
                    'name' => $name,
                    'category' => $item['category'],
                    'latitude' => $lat,
                    'longitude' => $lng,
                    'address' => $address,
                    'description' => $description !== '' ? $description : "{$name} merupakan salah satu destinasi {$item['category']} di Kota Bogor.",
                    'detailed_description' => $description !== '' ? $description : "{$name} merupakan salah satu destinasi {$item['category']} di Kota Bogor yang terdata melalui OpenStreetMap.",
                    'operational_hours' => trim((string) ($item['operational_hours'] ?? '')) ?: '08.00 - 17.00 WIB',
                    'ticket_price' => trim((string) ($item['ticket_price'] ?? '')) ?: 'Cek di lokasi',
                    'rating' => 4.4,
                    'is_popular' => false,
                    'image' => $defaultPhoto,
                    'gallery' => [$defaultPhoto],
                ]);

                $this->updateSpatialPoint($created->id, $lng, $lat);

                $existingSpots[] = [
                    'name_norm' => $this->normalizeSpotKey($name),
                    'slug' => $slug,
                    'lat' => $lat,
                    'lng' => $lng,
                ];
                $importedCount++;
            }
        });

        $message = $importedCount > 0
            ? "{$importedCount} destinasi baru dari OpenStreetMap berhasil diimpor" . ($skippedCount > 0 ? " ({$skippedCount} dilewati karena duplikat/di luar batas)." : '.')
            : "Tidak ada destinasi baru yang disimpan ({$skippedCount} sudah ada di database atau di luar wilayah Kota Bogor).";

        return response()->json([
            'status' => 'success',
            'imported_count' => $importedCount,
            'skipped_count' => $skippedCount,
            'message' => $message,
        ]);
    }

    private function normalizeSpotKey(string $name): string
    {
        return Str::slug(mb_strtolower(trim($name)));
    }

    private function isDuplicateAgainstExisting(string $name, float $lat, float $lng, array $existingSpots): bool
    {
        $normName = $this->normalizeSpotKey($name);
        foreach ($existingSpots as $existing) {
            if ($normName !== '' && ($existing['name_norm'] === $normName || $existing['slug'] === $normName)) {
                return true;
            }
            $dLat = abs($existing['lat'] - $lat);
            $dLng = abs($existing['lng'] - $lng);
            // ~35m proximity check prevents importing the same coordinate pin under a slightly different OSM alias
            if ($dLat < 0.00032 && $dLng < 0.00032) {
                return true;
            }
        }

        return false;
    }

    private function mapOsmTagsToCategory(array $tags, string $name): string
    {
        $amenity = strtolower(trim((string) ($tags['amenity'] ?? '')));
        $tourism = strtolower(trim((string) ($tags['tourism'] ?? '')));
        $lowerName = mb_strtolower($name);

        if (in_array($amenity, ['restaurant', 'cafe', 'fast_food', 'food_court'], true)) {
            return 'Kuliner';
        }
        if (in_array($tourism, ['museum', 'gallery', 'artwork'], true) || preg_match('/museum|prasasti|istana|monumen|tugu|galeri|budaya/i', $lowerName)) {
            return 'Edukasi & Budaya';
        }
        if (in_array($tourism, ['theme_park', 'zoo', 'aquarium'], true) || preg_match('/waterpark|jungle|wahana|kolam renang|outbound/i', $lowerName)) {
            return 'Rekreasi & Wahana';
        }
        if (preg_match('/curug|air terjun|hutan|gunung|situ|danau|bukit/i', $lowerName) || in_array($tourism, ['viewpoint', 'camp_site', 'wilderness_hut'], true)) {
            return 'Alam & Curug';
        }
        if (preg_match('/taman|alun|lapangan|kebun|park/i', $lowerName) || $tourism === 'picnic_site') {
            return 'Taman Kota';
        }

        return 'Edukasi & Budaya';
    }

    private function formatOsmAddress(array $tags): string
    {
        if (!empty($tags['addr:full'])) {
            return Str::limit(trim((string) $tags['addr:full']), 240, '');
        }

        $parts = array_filter([
            trim((string) ($tags['addr:street'] ?? '')),
            trim((string) ($tags['addr:housenumber'] ?? '')),
            trim((string) ($tags['addr:suburb'] ?? $tags['addr:village'] ?? '')),
            trim((string) ($tags['addr:district'] ?? '')),
            trim((string) ($tags['addr:city'] ?? 'Kota Bogor')),
        ], fn ($p) => $p !== '');

        return !empty($parts)
            ? Str::limit(implode(', ', array_unique($parts)), 240, '')
            : 'Kota Bogor, Jawa Barat';
    }

    private function formatOsmDescription(array $tags, string $name, string $category): string
    {
        $rawDesc = trim((string) ($tags['description'] ?? ''));
        if ($rawDesc !== '') {
            return Str::limit($rawDesc, 400, '');
        }

        $cuisine = trim((string) ($tags['cuisine'] ?? ''));
        if ($category === 'Kuliner' && $cuisine !== '') {
            $formattedCuisine = str_replace([';', '_'], [', ', ' '], $cuisine);
            return "{$name} adalah tempat kuliner di Kota Bogor yang menyajikan pilihan hidangan {$formattedCuisine}.";
        }

        return "{$name} merupakan destinasi {$category} di Kota Bogor yang tercatat pada peta OpenStreetMap.";
    }

    /**
     * Hapus tempat wisata
     */
    public function destroy(Request $request, $id)
    {
        $spot = TouristSpot::findOrFail($id);
        $listContext = $this->extractListContext($request);
        $name = $spot->name;
        $spot->delete();

        $redirectParams = $this->buildListRedirectParams($listContext);

        return redirect()->route('admin.spots.index', $redirectParams)
            ->with('success', "Tempat wisata '{$name}' telah dihapus.")
            ->with('admin_feedback_type', 'delete-success');
    }

    /**
     * Bangun query daftar destinasi berdasarkan filter kategori, kata kunci pencarian, & mode urut.
     */
    private function buildFilteredSpotsQuery(?string $category, ?string $search, ?string $sort = 'latest')
    {
        $query = TouristSpot::query();

        if ($category && $category !== 'Semua' && in_array($category, self::ALLOWED_CATEGORIES, true)) {
            $query->where('category', $category);
        }

        if ($sort === 'popular') {
            $query->where('is_popular', true);
        }

        $trimmedSearch = trim((string) ($search ?? ''));
        if ($trimmedSearch !== '') {
            $likeOp = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($trimmedSearch, $likeOp) {
                $q->where('name', $likeOp, "%{$trimmedSearch}%")
                  ->orWhere('address', $likeOp, "%{$trimmedSearch}%")
                  ->orWhere('description', $likeOp, "%{$trimmedSearch}%");
            });
        }

        return $query;
    }

    /**
     * Ekstrak konteks halaman daftar wisata (kategori, pencarian, urut, nomor halaman) secara aman
     * dari input form, query string, atau Referer internal /admin/spots (anti open-redirect).
     *
     * @return array{category: ?string, q: string, sort: string, page: int}
     */
    private function extractListContext(Request $request): array
    {
        $rawCategory = $request->input('return_category', $request->query('category'));
        $rawSearch = $request->input('return_q', $request->query('q'));
        $rawSort = $request->input('return_sort', $request->query('sort'));
        $rawPage = $request->input('return_page', $request->query('page'));

        // Fallback aman: baca hanya query string dari Referer internal /admin/spots jika input tidak dikirim
        if ($rawCategory === null && $rawSearch === null && $rawSort === null && $rawPage === null) {
            $referer = (string) $request->headers->get('referer', '');
            if ($referer !== '') {
                $parsed = parse_url($referer);
                $refPath = $parsed['path'] ?? '';
                if (in_array($refPath, ['/admin', '/admin/spots'], true) && !empty($parsed['query'])) {
                    parse_str($parsed['query'], $refParams);
                    $rawCategory = $refParams['category'] ?? null;
                    $rawSearch = $refParams['q'] ?? null;
                    $rawSort = $refParams['sort'] ?? null;
                    $rawPage = $refParams['page'] ?? null;
                }
            }
        }

        $category = is_string($rawCategory) && in_array($rawCategory, self::ALLOWED_CATEGORIES, true)
            ? $rawCategory
            : null;
        $search = is_string($rawSearch) ? trim($rawSearch) : '';
        $sort = is_string($rawSort) && in_array($rawSort, self::ALLOWED_SORTS, true) ? $rawSort : 'latest';
        $page = is_numeric($rawPage) ? max(1, (int) $rawPage) : 1;

        return [
            'category' => $category,
            'q' => $search,
            'sort' => $sort,
            'page' => $page,
        ];
    }

    /**
     * Konversi konteks daftar mentah menjadi array query parameter yang ringkas.
     *
     * @param  array{category: ?string, q: string, sort?: string, page: int}  $context
     * @return array<string, int|string>
     */
    private function formatRawListParams(array $context): array
    {
        $params = [];
        if (!empty($context['category'])) {
            $params['category'] = $context['category'];
        }
        if ($context['q'] !== '') {
            $params['q'] = $context['q'];
        }
        if (!empty($context['sort']) && $context['sort'] !== 'latest') {
            $params['sort'] = $context['sort'];
        }
        if ($context['page'] > 1) {
            $params['page'] = $context['page'];
        }

        return $params;
    }

    /**
     * Bangun parameter redirect ke daftar wisata dengan clamp halaman otomatis
     * agar tidak pernah mendarat pada halaman kosong pasca hapus/ubah kategori.
     *
     * @param  array{category: ?string, q: string, sort?: string, page: int}  $context
     * @return array<string, int|string>
     */
    private function buildListRedirectParams(array $context): array
    {
        $sort = $context['sort'] ?? 'latest';
        $matchingCount = $this->buildFilteredSpotsQuery($context['category'], $context['q'], $sort)->count();
        $lastPage = max(1, (int) ceil($matchingCount / self::PER_PAGE));
        $clampedPage = min(max(1, $context['page']), $lastPage);

        return $this->formatRawListParams([
            'category' => $context['category'],
            'q' => $context['q'],
            'sort' => $sort,
            'page' => $clampedPage,
        ]);
    }

    /**
     * Proses seluruh file foto yang diunggah ke public/images/spots/ dengan validasi non-ketat (isValid + <= 15MB)
     * dan fallback langsung copy/move jika GD gagal mendekode gambar unduhan browser.
     *
     * @return array<string, string>
     */
    private function processUploadedPhotos(Request $request): array
    {
        $uploadedMap = [];
        if (!$request->hasFile('photos')) {
            return $uploadedMap;
        }

        $spotsDir = public_path('images/spots');
        if (!file_exists($spotsDir)) {
            mkdir($spotsDir, 0755, true);
        }

        $files = $request->file('photos');
        if (!is_array($files)) {
            $files = [$files];
        }

        foreach (array_values($files) as $idx => $photoFile) {
            if (!$photoFile) {
                continue;
            }

            if (!$photoFile->isValid()) {
                throw ValidationException::withMessages([
                    'photos' => ['Upload foto gagal: ' . $photoFile->getErrorMessage()],
                ]);
            }

            $ext = $this->resolvePhotoExtension($photoFile);
            $cleanName = Str::slug(pathinfo($photoFile->getClientOriginalName(), PATHINFO_FILENAME)) ?: 'spot';
            $fileName = time() . '_' . uniqid() . '_' . $cleanName . '.' . $ext;

            try {
                ImageCompressor::compressAndSave($photoFile, $spotsDir, $fileName, 1280, 1280, 82);
            } catch (\Throwable $e) {
                throw ValidationException::withMessages([
                    'photos' => ['Salah satu file foto tidak valid atau gagal diproses: ' . $e->getMessage()],
                ]);
            }

            $uploadedMap['new_' . $idx] = '/images/spots/' . $fileName;
        }

        return $uploadedMap;
    }

    /**
     * Tentukan ekstensi aman dari tipe MIME asli file (menangani AVIF/WebP/JFIF yang berekstensi .jpg).
     */
    private function resolvePhotoExtension($photoFile): string
    {
        $realPath = $photoFile->getRealPath();
        $realMime = is_string($realPath) && $realPath !== ''
            ? ImageCompressor::detectRealMime($realPath)
            : null;

        $mimeToExt = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
            'image/avif' => 'avif',
            'image/heic' => 'heic',
            'image/heif' => 'heif',
            'image/bmp' => 'bmp',
        ];

        if ($realMime && isset($mimeToExt[$realMime])) {
            return $mimeToExt[$realMime];
        }

        $clientExt = strtolower((string) $photoFile->getClientOriginalExtension());
        if ($clientExt === 'jfif' || $clientExt === 'jpeg') {
            return 'jpg';
        }

        if (in_array($clientExt, ['jpg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif', 'bmp'], true)) {
            return $clientExt;
        }

        $guessedExt = strtolower((string) ($photoFile->guessExtension() ?: 'jpg'));
        if ($guessedExt === 'jfif' || $guessedExt === 'jpeg') {
            return 'jpg';
        }

        return in_array($guessedExt, ['jpg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif', 'bmp'], true)
            ? $guessedExt
            : 'jpg';
    }

    /**
     * Update kolom spasial geom sesuai driver database (PostGIS / MySQL).
     */
    private function updateSpatialPoint(int $spotId, float $lon, float $lat): void
    {
        $driver = DB::getDriverName();
        if ($driver === 'pgsql') {
            DB::statement(
                'UPDATE tourist_spots SET geom = ST_SetSRID(ST_MakePoint(?, ?), 4326) WHERE id = ?',
                [$lon, $lat, $spotId]
            );
        } elseif ($driver === 'mysql') {
            DB::statement(
                'UPDATE tourist_spots SET geom = POINT(?, ?) WHERE id = ?',
                [$lon, $lat, $spotId]
            );
        }
    }
}
