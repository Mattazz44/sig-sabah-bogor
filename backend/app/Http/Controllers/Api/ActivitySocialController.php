<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityPost;
use App\Models\PostComment;
use App\Models\PostLike;
use App\Models\SocialNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ActivitySocialController extends Controller
{
    /**
     * Toggle like/unlike pada postingan aktivitas dengan proteksi duplikat & trigger notifikasi.
     * Route: POST /api/activities/{id}/like
     */
    public function toggleLike(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Tidak terautentikasi.'], 401);
        }

        $post = ActivityPost::find($id);
        if (!$post || ($post->is_hidden && !$user->isAdmin())) {
            return response()->json(['status' => 'error', 'message' => 'Postingan tidak ditemukan.'], 404);
        }

        $liked = DB::transaction(function () use ($post, $user): bool {
            $existing = PostLike::where('post_id', $post->id)
                ->where('user_id', $user->id)
                ->first();

            if ($existing) {
                $existing->delete();

                // Bersihkan notifikasi like lama agar toggle berulang tidak memicu spam notifikasi
                SocialNotification::where('actor_id', $user->id)
                    ->where('post_id', $post->id)
                    ->where('type', 'like')
                    ->delete();

                return false;
            }

            PostLike::create([
                'post_id' => $post->id,
                'user_id' => $user->id,
            ]);

            if ($post->user_id !== null && (int) $post->user_id !== (int) $user->id) {
                SocialNotification::create([
                    'recipient_id' => (int) $post->user_id,
                    'actor_id' => (int) $user->id,
                    'post_id' => $post->id,
                    'comment_id' => null,
                    'type' => 'like',
                    'is_read' => false,
                ]);
            }

            return true;
        });

        $likesCount = PostLike::where('post_id', $post->id)->count();

        return response()->json([
            'status' => 'success',
            'liked' => $liked,
            'likes_count' => $likesCount,
        ]);
    }

    /**
     * Mengambil daftar komentar beserta nested replies untuk satu postingan aktivitas.
     * Route: GET /api/activities/{id}/comments
     */
    public function commentsIndex(Request $request, int $id): JsonResponse
    {
        $authUser = $request->user('sanctum');
        $post = ActivityPost::find($id);

        if (!$post || ($post->is_hidden && !($authUser && $authUser->isAdmin()))) {
            return response()->json(['status' => 'error', 'message' => 'Postingan tidak ditemukan.'], 404);
        }

        $allComments = PostComment::query()
            ->where('post_id', $post->id)
            ->with('user:id,name,username,avatar,role')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        $byId = $allComments->keyBy('id');

        $resolveRootId = function (PostComment $comment) use ($byId): int {
            $cursor = $comment;
            $guard = 0;
            while ($cursor->parent_comment_id !== null && $guard < 20) {
                $parent = $byId->get($cursor->parent_comment_id);
                if (!$parent) {
                    break;
                }
                $cursor = $parent;
                $guard++;
            }

            return (int) $cursor->id;
        };

        $threads = [];
        foreach ($allComments as $comment) {
            if ($comment->parent_comment_id === null) {
                $threads[(int) $comment->id] = self::formatComment($comment, null, []);
            }
        }

        foreach ($allComments as $comment) {
            if ($comment->parent_comment_id === null) {
                continue;
            }
            $directParent = $byId->get($comment->parent_comment_id);
            $rootId = $resolveRootId($comment);
            $replyToName = $directParent?->user?->name ?? null;
            $formattedReply = self::formatComment($comment, $replyToName, []);

            if (isset($threads[$rootId])) {
                $threads[$rootId]['replies'][] = $formattedReply;
            } else {
                // Fallback jika parent terhapus secara tidak wajar
                $threads[(int) $comment->id] = $formattedReply;
            }
        }

        return response()->json([
            'status' => 'success',
            'data' => array_values($threads),
            'comments_count' => $allComments->count(),
        ]);
    }

    /**
     * Menambahkan komentar baru atau balasan (nested reply) + trigger notifikasi.
     * Route: POST /api/activities/{id}/comments
     */
    public function storeComment(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Tidak terautentikasi.'], 401);
        }

        $post = ActivityPost::find($id);
        if (!$post || ($post->is_hidden && !$user->isAdmin())) {
            return response()->json(['status' => 'error', 'message' => 'Postingan tidak ditemukan.'], 404);
        }

        $validated = $request->validate([
            'content' => 'required|string|max:1000',
            'parent_comment_id' => 'nullable|integer',
        ]);

        $cleanContent = trim(strip_tags($validated['content']));
        if ($cleanContent === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'Isi komentar tidak boleh kosong.',
            ], 422);
        }

        $parentComment = null;
        if (!empty($validated['parent_comment_id'])) {
            $parentComment = PostComment::where('id', (int) $validated['parent_comment_id'])
                ->where('post_id', $post->id)
                ->with('user:id,name,username,avatar,role')
                ->first();

            if (!$parentComment) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Komentar tujuan balasan tidak ditemukan pada postingan ini.',
                ], 422);
            }
        }

        $comment = DB::transaction(function () use ($post, $user, $parentComment, $cleanContent): PostComment {
            $created = PostComment::create([
                'post_id' => $post->id,
                'user_id' => $user->id,
                'parent_comment_id' => $parentComment?->id,
                'content' => $cleanContent,
            ]);

            if ($parentComment) {
                // Notifikasi 'reply' ke pemilik komentar yang dibalas (kecuali membalas diri sendiri)
                if ((int) $parentComment->user_id !== (int) $user->id) {
                    SocialNotification::create([
                        'recipient_id' => (int) $parentComment->user_id,
                        'actor_id' => (int) $user->id,
                        'post_id' => $post->id,
                        'comment_id' => $created->id,
                        'type' => 'reply',
                        'is_read' => false,
                    ]);
                }

                // Notifikasi juga ke pemilik postingan bila berbeda dari pengomentar & pemilik parent
                if (
                    $post->user_id !== null &&
                    (int) $post->user_id !== (int) $user->id &&
                    (int) $post->user_id !== (int) $parentComment->user_id
                ) {
                    SocialNotification::create([
                        'recipient_id' => (int) $post->user_id,
                        'actor_id' => (int) $user->id,
                        'post_id' => $post->id,
                        'comment_id' => $created->id,
                        'type' => 'comment',
                        'is_read' => false,
                    ]);
                }
            } elseif ($post->user_id !== null && (int) $post->user_id !== (int) $user->id) {
                SocialNotification::create([
                    'recipient_id' => (int) $post->user_id,
                    'actor_id' => (int) $user->id,
                    'post_id' => $post->id,
                    'comment_id' => $created->id,
                    'type' => 'comment',
                    'is_read' => false,
                ]);
            }

            return $created;
        });

        $comment->load('user:id,name,username,avatar,role');

        // Hitung root_parent_id agar frontend langsung menempatkan balasan di bawah thread induk
        $rootParentId = null;
        if ($parentComment) {
            $cursor = $parentComment;
            $guard = 0;
            while ($cursor->parent_comment_id !== null && $guard < 20) {
                $nextParent = PostComment::find($cursor->parent_comment_id);
                if (!$nextParent) {
                    break;
                }
                $cursor = $nextParent;
                $guard++;
            }
            $rootParentId = (int) $cursor->id;
        }

        $commentsCount = PostComment::where('post_id', $post->id)->count();

        return response()->json([
            'status' => 'success',
            'message' => 'Komentar berhasil dikirim.',
            'data' => array_merge(
                self::formatComment($comment, $parentComment?->user?->name ?? null, []),
                ['root_parent_id' => $rootParentId]
            ),
            'comments_count' => $commentsCount,
        ], 201);
    }

    /**
     * Menghapus komentar (pemilik komentar atau Admin untuk moderasi).
     * Route: DELETE /api/activities/{postId}/comments/{commentId}
     */
    public function destroyComment(Request $request, int $postId, int $commentId): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Tidak terautentikasi.'], 401);
        }

        $comment = PostComment::where('id', $commentId)
            ->where('post_id', $postId)
            ->first();

        if (!$comment) {
            return response()->json(['status' => 'error', 'message' => 'Komentar tidak ditemukan.'], 404);
        }

        $isOwner = (int) $comment->user_id === (int) $user->id;
        if (!$isOwner && !$user->isAdmin()) {
            return response()->json([
                'status' => 'error',
                'message' => 'Anda tidak memiliki hak akses untuk menghapus komentar ini.',
            ], 403);
        }

        DB::transaction(function () use ($comment): void {
            // Kumpulkan komentar dan seluruh turunannya agar aman lintas driver (termasuk SQLite)
            $idsToDelete = [(int) $comment->id];
            $frontier = [(int) $comment->id];
            $guard = 0;
            while (!empty($frontier) && $guard < 20) {
                $childIds = PostComment::whereIn('parent_comment_id', $frontier)
                    ->pluck('id')
                    ->map(fn ($v) => (int) $v)
                    ->all();
                $frontier = array_values(array_diff($childIds, $idsToDelete));
                $idsToDelete = array_merge($idsToDelete, $frontier);
                $guard++;
            }

            SocialNotification::whereIn('comment_id', $idsToDelete)->delete();
            PostComment::whereIn('id', $idsToDelete)->delete();
        });

        $commentsCount = PostComment::where('post_id', $postId)->count();

        return response()->json([
            'status' => 'success',
            'message' => 'Komentar berhasil dihapus.',
            'comments_count' => $commentsCount,
        ]);
    }

    /**
     * Moderasi postingan khusus Admin: Pin / Sembunyikan postingan.
     * Route: PATCH /api/activities/{id}/moderate
     */
    public function moderatePost(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->isAdmin()) {
            return response()->json(['status' => 'error', 'message' => 'Akses ditolak. Khusus Admin.'], 403);
        }

        $post = ActivityPost::find($id);
        if (!$post) {
            return response()->json(['status' => 'error', 'message' => 'Postingan tidak ditemukan.'], 404);
        }

        $validated = $request->validate([
            'is_pinned' => 'sometimes|boolean',
            'is_hidden' => 'sometimes|boolean',
        ]);

        if (array_key_exists('is_pinned', $validated)) {
            $post->is_pinned = (bool) $validated['is_pinned'];
        }
        if (array_key_exists('is_hidden', $validated)) {
            $post->is_hidden = (bool) $validated['is_hidden'];
        }
        $post->save();

        return response()->json([
            'status' => 'success',
            'message' => 'Status moderasi postingan diperbarui.',
            'data' => [
                'id' => $post->id,
                'is_pinned' => (bool) $post->is_pinned,
                'is_hidden' => (bool) $post->is_hidden,
            ],
        ]);
    }

    /**
     * Daftar notifikasi sosial pengguna terautentikasi + jumlah belum dibaca.
     * Route: GET /api/notifications
     */
    public function notificationsIndex(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Tidak terautentikasi.'], 401);
        }

        $isAdmin = $user->isAdmin();

        $notifications = SocialNotification::query()
            ->where('recipient_id', $user->id)
            ->with([
                'actor:id,name,username,avatar,role',
                'post:id,title,location,image,is_hidden',
                'comment:id,content',
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->filter(function (SocialNotification $notif) use ($isAdmin): bool {
                if (!$notif->post || !$notif->actor) {
                    return false;
                }
                if ($notif->post->is_hidden && !$isAdmin) {
                    return false;
                }

                return true;
            })
            ->values();

        $unreadCount = SocialNotification::query()
            ->where('recipient_id', $user->id)
            ->where('is_read', false)
            ->whereHas('post', function ($q) use ($isAdmin) {
                if (!$isAdmin) {
                    $q->where('is_hidden', false);
                }
            })
            ->count();

        return response()->json([
            'status' => 'success',
            'unread_count' => $unreadCount,
            'data' => $notifications->map(fn (SocialNotification $n) => [
                'id' => $n->id,
                'type' => $n->type,
                'is_read' => (bool) $n->is_read,
                'post_id' => $n->post_id,
                'comment_id' => $n->comment_id,
                'actor' => [
                    'id' => $n->actor->id,
                    'name' => $n->actor->name,
                    'username' => $n->actor->username,
                    'avatar' => $n->actor->avatar,
                    'role' => $n->actor->role ?? 'user',
                ],
                'post' => [
                    'id' => $n->post->id,
                    'title' => $n->post->title,
                    'location' => $n->post->location,
                    'image' => $n->post->image,
                ],
                'comment_preview' => $n->comment?->content,
                'created_at' => $n->created_at?->toIso8601String(),
            ])->all(),
        ]);
    }

    /**
     * Tandai satu notifikasi sosial sebagai sudah dibaca (is_read = true).
     * Route: PATCH /api/notifications/{id}/read
     */
    public function markNotificationRead(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Tidak terautentikasi.'], 401);
        }

        $notification = SocialNotification::where('id', $id)
            ->where('recipient_id', $user->id)
            ->first();

        if (!$notification) {
            return response()->json(['status' => 'error', 'message' => 'Notifikasi tidak ditemukan.'], 404);
        }

        if (!$notification->is_read) {
            $notification->is_read = true;
            $notification->save();
        }

        $unreadCount = SocialNotification::where('recipient_id', $user->id)
            ->where('is_read', false)
            ->count();

        return response()->json([
            'status' => 'success',
            'unread_count' => $unreadCount,
        ]);
    }

    /**
     * Tandai semua notifikasi sosial milik user sebagai sudah dibaca.
     * Route: PATCH /api/notifications/read-all
     */
    public function markAllNotificationsRead(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Tidak terautentikasi.'], 401);
        }

        SocialNotification::where('recipient_id', $user->id)
            ->where('is_read', false)
            ->update(['is_read' => true]);

        return response()->json([
            'status' => 'success',
            'unread_count' => 0,
        ]);
    }

    private static function formatComment(PostComment $comment, ?string $replyToUserName, array $replies): array
    {
        return [
            'id' => $comment->id,
            'post_id' => $comment->post_id,
            'user_id' => $comment->user_id,
            'parent_comment_id' => $comment->parent_comment_id,
            'content' => $comment->content,
            'reply_to_user_name' => $replyToUserName,
            'created_at' => $comment->created_at?->toIso8601String(),
            'user' => $comment->user ? [
                'id' => $comment->user->id,
                'name' => $comment->user->name,
                'username' => $comment->user->username,
                'avatar' => $comment->user->avatar,
                'role' => $comment->user->role ?? 'user',
            ] : null,
            'replies' => $replies,
        ];
    }
}
