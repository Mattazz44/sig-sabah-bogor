<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Post;
use App\Services\ImageCompressor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdminPostController extends Controller
{
    /**
     * Daftar publik postingan berstatus 'published' untuk feed Aktivitas & Detail Destinasi.
     * Route: GET /api/posts
     */
    public function publicIndex(Request $request): JsonResponse
    {
        $category = strtolower(trim((string) $request->query('category', '')));
        $spotId = $request->query('tourist_spot_id');
        $spotSlug = trim((string) $request->query('spot_slug', ''));
        $search = trim((string) $request->query('q', ''));
        $limit = max(1, min(50, (int) $request->query('limit', 24)));

        $query = Post::query()
            ->published()
            ->with([
                'user:id,name,username,avatar',
                'touristSpot:id,name,slug,category,image',
            ]);

        if (in_array($category, Post::ALLOWED_CATEGORIES, true)) {
            $query->where('category', $category);
        }

        if ($spotId !== null && is_numeric($spotId)) {
            $query->where('tourist_spot_id', (int) $spotId);
        } elseif ($spotSlug !== '') {
            $query->whereHas('touristSpot', function ($q) use ($spotSlug) {
                $q->where('slug', $spotSlug);
            });
        }

        if ($search !== '') {
            $likeOp = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('title', $likeOp, "%{$search}%")
                  ->orWhere('content', $likeOp, "%{$search}%");
            });
        }

        $posts = $query->orderByDesc('created_at')->orderByDesc('id')->limit($limit)->get();

        return response()->json([
            'status' => 'success',
            'data' => $posts->map(fn (Post $post) => self::formatPost($post))->values(),
        ]);
    }

    /**
     * Detail publik satu postingan berstatus 'published'.
     * Route: GET /api/posts/{slugOrId}
     */
    public function publicShow(string $slugOrId): JsonResponse
    {
        $query = Post::query()
            ->published()
            ->with([
                'user:id,name,username,avatar',
                'touristSpot:id,name,slug,category,image',
            ]);

        $post = is_numeric($slugOrId)
            ? $query->find((int) $slugOrId)
            : $query->where('slug', $slugOrId)->first();

        if (!$post) {
            return response()->json([
                'status' => 'error',
                'message' => 'Postingan tidak ditemukan.',
            ], 404);
        }

        return response()->json([
            'status' => 'success',
            'data' => self::formatPost($post),
        ]);
    }

    /**
     * Daftar postingan untuk Admin dengan pencarian, filter status/kategori, pagination, & statistik.
     * Route: GET /api/admin/posts
     */
    public function index(Request $request): JsonResponse
    {
        $status = strtolower(trim((string) $request->query('status', 'all')));
        $category = strtolower(trim((string) $request->query('category', 'all')));
        $search = trim((string) $request->query('q', ''));
        $perPage = max(1, min(50, (int) $request->query('per_page', 12)));

        $query = Post::query()->with([
            'user:id,name,username,avatar',
            'touristSpot:id,name,slug,category,image',
        ]);

        if (in_array($status, Post::ALLOWED_STATUSES, true)) {
            $query->where('status', $status);
        }

        if (in_array($category, Post::ALLOWED_CATEGORIES, true)) {
            $query->where('category', $category);
        }

        if ($search !== '') {
            $likeOp = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('title', $likeOp, "%{$search}%")
                  ->orWhere('content', $likeOp, "%{$search}%")
                  ->orWhere('slug', $likeOp, "%{$search}%");
            });
        }

        $paginator = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'data' => collect($paginator->items())->map(fn (Post $post) => self::formatPost($post))->values(),
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
            'stats' => self::computeStats(),
        ]);
    }

    /**
     * Buat postingan baru oleh Admin dengan validasi upload ketat (2MB) & sanitasi XSS.
     * Route: POST /api/admin/posts
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => 'required|string|min:3|max:255',
            'content' => 'required|string|min:5|max:20000',
            'category' => ['required', 'string', Rule::in(Post::ALLOWED_CATEGORIES)],
            'status' => ['nullable', 'string', Rule::in(Post::ALLOWED_STATUSES)],
            'tourist_spot_id' => 'nullable|integer|exists:tourist_spots,id',
            'image' => 'nullable|file|image|mimes:jpg,jpeg,png,webp|max:2048',
        ]);

        $cleanTitle = self::sanitizePlainText($validated['title'], 255);
        $cleanContent = self::sanitizeMultilineText($validated['content'], 20000);
        if ($cleanTitle === '' || $cleanContent === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'Judul dan isi postingan tidak boleh kosong setelah sanitasi.',
            ], 422);
        }

        $imagePath = null;
        if ($request->hasFile('image')) {
            try {
                $imagePath = self::storeUploadedImage($request->file('image'));
            } catch (\Throwable $e) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Gambar tidak valid atau gagal diproses: ' . $e->getMessage(),
                ], 422);
            }
        }

        $post = new Post();
        $post->user_id = (int) $request->user()->id;
        $post->tourist_spot_id = $validated['tourist_spot_id'] ?? null;
        $post->title = $cleanTitle;
        $post->slug = self::generateUniqueSlug($cleanTitle);
        $post->content = $cleanContent;
        $post->image_path = $imagePath;
        $post->category = $validated['category'];
        $post->status = $validated['status'] ?? 'published';
        $post->save();

        $post->load([
            'user:id,name,username,avatar',
            'touristSpot:id,name,slug,category,image',
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Postingan berhasil dibuat.',
            'data' => self::formatPost($post),
            'stats' => self::computeStats(),
        ], 201);
    }

    /**
     * Perbarui postingan atau status tayang/sembunyikan oleh Admin.
     * Route: PUT/PATCH/POST /api/admin/posts/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $post = Post::findOrFail($id);

        $validated = $request->validate([
            'title' => 'sometimes|required|string|min:3|max:255',
            'content' => 'sometimes|required|string|min:5|max:20000',
            'category' => ['sometimes', 'required', 'string', Rule::in(Post::ALLOWED_CATEGORIES)],
            'status' => ['sometimes', 'required', 'string', Rule::in(Post::ALLOWED_STATUSES)],
            'tourist_spot_id' => 'nullable|integer|exists:tourist_spots,id',
            'image' => 'nullable|file|image|mimes:jpg,jpeg,png,webp|max:2048',
            'remove_image' => 'nullable|boolean',
        ]);

        if (array_key_exists('title', $validated)) {
            $cleanTitle = self::sanitizePlainText($validated['title'], 255);
            if ($cleanTitle === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Judul postingan tidak valid.',
                ], 422);
            }
            if ($cleanTitle !== $post->title) {
                $post->slug = self::generateUniqueSlug($cleanTitle, $post->id);
            }
            $post->title = $cleanTitle;
        }

        if (array_key_exists('content', $validated)) {
            $cleanContent = self::sanitizeMultilineText($validated['content'], 20000);
            if ($cleanContent === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Isi postingan tidak valid.',
                ], 422);
            }
            $post->content = $cleanContent;
        }

        if (array_key_exists('category', $validated)) {
            $post->category = $validated['category'];
        }

        if (array_key_exists('status', $validated)) {
            $post->status = $validated['status'];
        }

        if ($request->exists('tourist_spot_id')) {
            $post->tourist_spot_id = $validated['tourist_spot_id'] ?? null;
        }

        $oldImagePath = $post->image_path;
        if ($request->hasFile('image')) {
            try {
                $post->image_path = self::storeUploadedImage($request->file('image'));
                if ($oldImagePath && $oldImagePath !== $post->image_path) {
                    self::deleteStoredImage($oldImagePath);
                }
            } catch (\Throwable $e) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Gambar tidak valid atau gagal diproses: ' . $e->getMessage(),
                ], 422);
            }
        } elseif ($request->boolean('remove_image') && $oldImagePath) {
            self::deleteStoredImage($oldImagePath);
            $post->image_path = null;
        }

        $post->save();
        $post->load([
            'user:id,name,username,avatar',
            'touristSpot:id,name,slug,category,image',
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Postingan berhasil diperbarui.',
            'data' => self::formatPost($post),
            'stats' => self::computeStats(),
        ]);
    }

    /**
     * Hapus postingan beserta file gambar fisiknya secara aman.
     * Route: DELETE /api/admin/posts/{id}
     */
    public function destroy(int $id): JsonResponse
    {
        $post = Post::findOrFail($id);
        $imagePath = $post->image_path;

        $post->delete();
        if ($imagePath) {
            self::deleteStoredImage($imagePath);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Postingan berhasil dihapus.',
            'stats' => self::computeStats(),
        ]);
    }

    public static function computeStats(): array
    {
        return [
            'total' => Post::count(),
            'published' => Post::where('status', 'published')->count(),
            'draft' => Post::where('status', 'draft')->count(),
            'hidden' => Post::where('status', 'hidden')->count(),
        ];
    }

    public static function sanitizePlainText(string $value, int $maxLength = 255): string
    {
        $withoutBlocks = preg_replace('#<(script|style)\b[^>]*>.*?</\1>#is', '', $value) ?? $value;
        $stripped = trim(preg_replace('/\s+/u', ' ', strip_tags($withoutBlocks)) ?? '');

        return Str::limit($stripped, $maxLength, '');
    }

    public static function sanitizeMultilineText(string $value, int $maxLength = 20000): string
    {
        $withoutBlocks = preg_replace('#<(script|style)\b[^>]*>.*?</\1>#is', '', $value) ?? $value;
        $stripped = strip_tags($withoutBlocks);
        $normalized = preg_replace("/\r\n|\r/", "\n", $stripped) ?? $stripped;
        $collapsed = trim(preg_replace("/\n{3,}/", "\n\n", $normalized) ?? $normalized);

        return mb_substr($collapsed, 0, $maxLength);
    }

    public static function generateUniqueSlug(string $title, ?int $ignoreId = null): string
    {
        $base = Str::slug($title) ?: 'postingan-bogor';
        $slug = $base;
        $counter = 1;

        while (
            Post::where('slug', $slug)
                ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists()
        ) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }

    public static function storeUploadedImage($uploadedFile): string
    {
        $postsDir = public_path('images/posts');
        if (!file_exists($postsDir)) {
            mkdir($postsDir, 0755, true);
        }

        $ext = strtolower((string) $uploadedFile->getClientOriginalExtension());
        if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) {
            $ext = 'jpg';
        } elseif ($ext === 'jpeg') {
            $ext = 'jpg';
        }

        $fileName = 'post_' . time() . '_' . uniqid() . '.' . $ext;
        ImageCompressor::compressAndSave($uploadedFile, $postsDir, $fileName, 1280, 1280, 82);

        return '/images/posts/' . $fileName;
    }

    public static function deleteStoredImage(?string $imagePath): void
    {
        if (!is_string($imagePath) || !str_starts_with($imagePath, '/images/posts/')) {
            return;
        }

        $postsRoot = realpath(public_path('images/posts'));
        if ($postsRoot === false) {
            return;
        }

        $candidate = public_path(ltrim($imagePath, '/'));
        $resolved = realpath($candidate);
        $prefix = rtrim($postsRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;

        if ($resolved !== false && is_file($resolved) && str_starts_with($resolved, $prefix)) {
            @unlink($resolved);
        }
    }

    public static function formatPost(Post $post): array
    {
        return [
            'id' => $post->id,
            'user_id' => $post->user_id,
            'tourist_spot_id' => $post->tourist_spot_id,
            'title' => $post->title,
            'slug' => $post->slug,
            'content' => $post->content,
            'excerpt' => Str::limit($post->content, 160),
            'image_path' => $post->image_path,
            'category' => $post->category,
            'status' => $post->status,
            'author' => $post->user ? [
                'id' => $post->user->id,
                'name' => $post->user->name,
                'username' => $post->user->username,
                'avatar' => $post->user->avatar,
            ] : null,
            'tourist_spot' => $post->touristSpot ? [
                'id' => $post->touristSpot->id,
                'name' => $post->touristSpot->name,
                'slug' => $post->touristSpot->slug,
                'category' => $post->touristSpot->category,
                'image' => $post->touristSpot->image,
            ] : null,
            'created_at' => $post->created_at?->toIso8601String(),
            'updated_at' => $post->updated_at?->toIso8601String(),
            'date_label' => $post->created_at?->translatedFormat('d M Y') ?? '',
        ];
    }
}
