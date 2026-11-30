<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Api\AdminPostController;
use App\Http\Controllers\Controller;
use App\Models\Post;
use App\Models\TouristSpot;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminPostWebController extends Controller
{
    private const PER_PAGE = 10;

    public function index(Request $request)
    {
        $status = strtolower(trim((string) $request->query('status', 'all')));
        $category = strtolower(trim((string) $request->query('category', 'all')));
        $search = trim((string) $request->query('q', ''));

        $query = Post::query()->with([
            'user:id,name,username,avatar',
            'touristSpot:id,name,slug,category',
        ]);

        if (in_array($status, Post::ALLOWED_STATUSES, true)) {
            $query->where('status', $status);
        } else {
            $status = 'all';
        }

        if (in_array($category, Post::ALLOWED_CATEGORIES, true)) {
            $query->where('category', $category);
        } else {
            $category = 'all';
        }

        if ($search !== '') {
            $likeOp = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('title', $likeOp, "%{$search}%")
                  ->orWhere('content', $likeOp, "%{$search}%");
            });
        }

        $posts = $query->orderByDesc('created_at')->orderByDesc('id')->paginate(self::PER_PAGE)->withQueryString();
        $stats = AdminPostController::computeStats();
        $spots = TouristSpot::query()->orderBy('name')->get(['id', 'name', 'slug', 'category']);

        return view('admin.posts.index', compact('posts', 'stats', 'spots', 'status', 'category', 'search'));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|min:3|max:255',
            'content' => 'required|string|min:5|max:20000',
            'category' => ['required', 'string', Rule::in(Post::ALLOWED_CATEGORIES)],
            'status' => ['required', 'string', Rule::in(Post::ALLOWED_STATUSES)],
            'tourist_spot_id' => 'nullable|integer|exists:tourist_spots,id',
            'image' => 'nullable|file|image|mimes:jpg,jpeg,png,webp|max:2048',
        ]);

        $cleanTitle = AdminPostController::sanitizePlainText($validated['title'], 255);
        $cleanContent = AdminPostController::sanitizeMultilineText($validated['content'], 20000);

        if ($cleanTitle === '' || $cleanContent === '') {
            return redirect()->route('admin.posts.index')
                ->withErrors(['title' => 'Judul dan isi postingan wajib berisi teks valid.']);
        }

        $imagePath = null;
        if ($request->hasFile('image')) {
            try {
                $imagePath = AdminPostController::storeUploadedImage($request->file('image'));
            } catch (\Throwable $e) {
                return redirect()->route('admin.posts.index')
                    ->withErrors(['image' => 'Gambar tidak valid: ' . $e->getMessage()]);
            }
        }

        $post = new Post();
        $post->user_id = (int) $request->user()->id;
        $post->tourist_spot_id = $validated['tourist_spot_id'] ?: null;
        $post->title = $cleanTitle;
        $post->slug = AdminPostController::generateUniqueSlug($cleanTitle);
        $post->content = $cleanContent;
        $post->image_path = $imagePath;
        $post->category = $validated['category'];
        $post->status = $validated['status'];
        $post->save();

        return redirect()->route('admin.posts.index')
            ->with('success', "Postingan '{$post->title}' berhasil ditambahkan!")
            ->with('admin_feedback_type', 'save-success');
    }

    public function update(Request $request, int $id)
    {
        $post = Post::findOrFail($id);

        $validated = $request->validate([
            'title' => 'required|string|min:3|max:255',
            'content' => 'required|string|min:5|max:20000',
            'category' => ['required', 'string', Rule::in(Post::ALLOWED_CATEGORIES)],
            'status' => ['required', 'string', Rule::in(Post::ALLOWED_STATUSES)],
            'tourist_spot_id' => 'nullable|integer|exists:tourist_spots,id',
            'image' => 'nullable|file|image|mimes:jpg,jpeg,png,webp|max:2048',
            'remove_image' => 'nullable|boolean',
        ]);

        $cleanTitle = AdminPostController::sanitizePlainText($validated['title'], 255);
        $cleanContent = AdminPostController::sanitizeMultilineText($validated['content'], 20000);
        if ($cleanTitle === '' || $cleanContent === '') {
            return redirect()->route('admin.posts.index')
                ->withErrors(['title' => 'Judul dan isi postingan wajib berisi teks valid.']);
        }

        if ($cleanTitle !== $post->title) {
            $post->slug = AdminPostController::generateUniqueSlug($cleanTitle, $post->id);
        }

        $oldImagePath = $post->image_path;
        if ($request->hasFile('image')) {
            try {
                $post->image_path = AdminPostController::storeUploadedImage($request->file('image'));
                if ($oldImagePath && $oldImagePath !== $post->image_path) {
                    AdminPostController::deleteStoredImage($oldImagePath);
                }
            } catch (\Throwable $e) {
                return redirect()->route('admin.posts.index')
                    ->withErrors(['image' => 'Gambar tidak valid: ' . $e->getMessage()]);
            }
        } elseif ($request->boolean('remove_image') && $oldImagePath) {
            AdminPostController::deleteStoredImage($oldImagePath);
            $post->image_path = null;
        }

        $post->title = $cleanTitle;
        $post->content = $cleanContent;
        $post->category = $validated['category'];
        $post->status = $validated['status'];
        $post->tourist_spot_id = $validated['tourist_spot_id'] ?: null;
        $post->save();

        return redirect()->route('admin.posts.index', $this->listParams($request))
            ->with('success', "Postingan '{$post->title}' berhasil diperbarui!")
            ->with('admin_feedback_type', 'save-success');
    }

    public function toggleStatus(Request $request, int $id)
    {
        $post = Post::findOrFail($id);
        $nextStatus = $post->status === 'published' ? 'hidden' : 'published';
        $post->status = $nextStatus;
        $post->save();

        $msg = $nextStatus === 'published'
            ? "Postingan '{$post->title}' kini tayang untuk publik."
            : "Postingan '{$post->title}' disembunyikan dari publik.";

        return redirect()->route('admin.posts.index', $this->listParams($request))
            ->with('success', $msg)
            ->with('admin_feedback_type', 'save-success');
    }

    public function destroy(Request $request, int $id)
    {
        $post = Post::findOrFail($id);
        $title = $post->title;
        $imagePath = $post->image_path;

        $post->delete();
        if ($imagePath) {
            AdminPostController::deleteStoredImage($imagePath);
        }

        return redirect()->route('admin.posts.index', $this->listParams($request))
            ->with('success', "Postingan '{$title}' telah dihapus.")
            ->with('admin_feedback_type', 'delete-success');
    }

    private function listParams(Request $request): array
    {
        return array_filter([
            'status' => $request->input('return_status'),
            'category' => $request->input('return_category'),
            'q' => $request->input('return_q'),
        ], fn ($v) => $v !== null && $v !== '' && $v !== 'all');
    }
}
