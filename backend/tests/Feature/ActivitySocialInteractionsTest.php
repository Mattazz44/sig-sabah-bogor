<?php

namespace Tests\Feature;

use App\Models\ActivityPost;
use App\Models\PostComment;
use App\Models\PostLike;
use App\Models\SocialNotification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ActivitySocialInteractionsTest extends TestCase
{
    use RefreshDatabase;

    private function createUser(string $name, string $username, string $role = 'user'): User
    {
        $user = User::factory()->create([
            'name' => $name,
            'username' => $username,
            'email' => "{$username}@sabahbogor.test",
            'password' => 'Secret123!',
        ]);
        if ($role !== 'user') {
            $user->forceFill(['role' => $role])->save();
        }

        return $user;
    }

    private function createPost(User $author, string $title = 'Pagi di Kebun Raya', string $location = 'Kebun Raya Bogor'): ActivityPost
    {
        return ActivityPost::create([
            'user_id' => $author->id,
            'user_name' => $author->name,
            'user_avatar' => $author->avatar,
            'date' => '2 Desember 2026',
            'image' => null,
            'title' => $title,
            'location' => $location,
        ]);
    }

    public function test_like_toggle_enforces_uniqueness_and_triggers_notification_except_self(): void
    {
        $owner = $this->createUser('Pemilik Post', 'owner_social');
        $liker = $this->createUser('Penyuka Post', 'liker_social');
        $post = $this->createPost($owner);

        // Self-like tidak boleh membuat notifikasi
        Sanctum::actingAs($owner);
        $this->postJson("/api/activities/{$post->id}/like")
            ->assertOk()
            ->assertJson([
                'status' => 'success',
                'liked' => true,
                'likes_count' => 1,
            ]);

        $this->assertDatabaseCount('post_likes', 1);
        $this->assertDatabaseCount('notifications', 0);

        // User lain menyukai -> notifikasi 'like' dibuat untuk pemilik post
        Sanctum::actingAs($liker);
        $this->postJson("/api/activities/{$post->id}/like")
            ->assertOk()
            ->assertJson([
                'liked' => true,
                'likes_count' => 2,
            ]);

        $this->assertDatabaseHas('notifications', [
            'recipient_id' => $owner->id,
            'actor_id' => $liker->id,
            'post_id' => $post->id,
            'type' => 'like',
            'is_read' => 0,
        ]);

        // Feed mengembalikan counter likes & is_liked akurat
        $this->getJson('/api/activities')
            ->assertOk()
            ->assertJsonPath('data.0.likes_count', 2)
            ->assertJsonPath('data.0.is_liked', true);

        // Toggle unlike -> menghapus like & notifikasi like terkait
        $this->postJson("/api/activities/{$post->id}/like")
            ->assertOk()
            ->assertJson([
                'liked' => false,
                'likes_count' => 1,
            ]);

        $this->assertDatabaseMissing('post_likes', [
            'post_id' => $post->id,
            'user_id' => $liker->id,
        ]);
        $this->assertDatabaseCount('notifications', 0);
    }

    public function test_nested_comments_replies_notifications_and_read_tracking(): void
    {
        $owner = $this->createUser('Rani Bogor', 'rani_owner');
        $commenter = $this->createUser('Budi Penjelajah', 'budi_commenter');
        $replier = $this->createUser('Siti Wisata', 'siti_replier');
        $post = $this->createPost($owner);

        // Komentar utama dari Budi -> sanitasi XSS + notifikasi 'comment' ke Rani
        Sanctum::actingAs($commenter);
        $commentRes = $this->postJson("/api/activities/{$post->id}/comments", [
            'content' => '<b>Keren sekali</b> pemandangannya!',
        ]);
        $commentRes->assertStatus(201)
            ->assertJsonPath('data.content', 'Keren sekali pemandangannya!')
            ->assertJsonPath('comments_count', 1);

        $parentCommentId = (int) $commentRes->json('data.id');

        $this->assertDatabaseHas('notifications', [
            'recipient_id' => $owner->id,
            'actor_id' => $commenter->id,
            'post_id' => $post->id,
            'comment_id' => $parentCommentId,
            'type' => 'comment',
            'is_read' => 0,
        ]);

        // Pemilik komentar sendiri pada post sendiri -> tidak membuat notifikasi untuk diri sendiri
        Sanctum::actingAs($owner);
        $this->postJson("/api/activities/{$post->id}/comments", [
            'content' => 'Terima kasih sudah mampir!',
        ])->assertStatus(201);

        $this->assertSame(1, SocialNotification::where('recipient_id', $owner->id)->count());

        // Siti membalas komentar Budi -> 'reply' untuk Budi & 'comment' untuk Rani
        Sanctum::actingAs($replier);
        $replyRes = $this->postJson("/api/activities/{$post->id}/comments", [
            'content' => 'Setuju, adem banget di sana!',
            'parent_comment_id' => $parentCommentId,
        ]);
        $replyRes->assertStatus(201)
            ->assertJsonPath('data.parent_comment_id', $parentCommentId)
            ->assertJsonPath('data.root_parent_id', $parentCommentId)
            ->assertJsonPath('data.reply_to_user_name', 'Budi Penjelajah')
            ->assertJsonPath('comments_count', 3);

        $this->assertDatabaseHas('notifications', [
            'recipient_id' => $commenter->id,
            'actor_id' => $replier->id,
            'type' => 'reply',
            'is_read' => 0,
        ]);

        // GET /api/activities/{id}/comments mengembalikan struktur nested replies
        $this->getJson("/api/activities/{$post->id}/comments")
            ->assertOk()
            ->assertJsonPath('comments_count', 3)
            ->assertJsonPath('data.0.id', $parentCommentId)
            ->assertJsonPath('data.0.replies.0.content', 'Setuju, adem banget di sana!');

        // Budi mengecek notifikasi & menandai sudah dibaca (IDOR dilindungi)
        Sanctum::actingAs($commenter);
        $notifList = $this->getJson('/api/notifications')->assertOk();
        $notifList->assertJsonPath('unread_count', 1);
        $budiNotifId = (int) $notifList->json('data.0.id');

        // Siti tidak boleh menandai notifikasi Budi
        Sanctum::actingAs($replier);
        $this->patchJson("/api/notifications/{$budiNotifId}/read")->assertStatus(404);

        // Budi menandai notifikasinya sendiri sebagai terbaca
        Sanctum::actingAs($commenter);
        $this->patchJson("/api/notifications/{$budiNotifId}/read")
            ->assertOk()
            ->assertJsonPath('unread_count', 0);

        $this->assertDatabaseHas('notifications', [
            'id' => $budiNotifId,
            'is_read' => 1,
        ]);

        // Rani menandai semua notifikasi sebagai terbaca
        Sanctum::actingAs($owner);
        $this->patchJson('/api/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('unread_count', 0);
    }

    public function test_admin_can_moderate_posts_and_delete_any_comment_or_post_while_regular_user_blocked(): void
    {
        $owner = $this->createUser('User Biasa', 'regular_author');
        $otherUser = $this->createUser('User Lain', 'other_regular');
        $admin = $this->createUser('Admin Sabah', 'admin_moderator', 'admin');

        $post = $this->createPost($owner, 'Curug Indah', 'Bogor Selatan');
        $comment = PostComment::create([
            'post_id' => $post->id,
            'user_id' => $owner->id,
            'content' => 'Komentar yang akan dimoderasi',
        ]);
        PostLike::create([
            'post_id' => $post->id,
            'user_id' => $otherUser->id,
        ]);

        // User biasa lain tidak boleh moderasi post atau hapus komentar orang lain
        Sanctum::actingAs($otherUser);
        $this->patchJson("/api/activities/{$post->id}/moderate", ['is_pinned' => true])->assertStatus(403);
        $this->deleteJson("/api/activities/{$post->id}/comments/{$comment->id}")->assertStatus(403);
        $this->deleteJson("/api/activities/{$post->id}")->assertStatus(403);

        // Admin dapat pin & sembunyikan post
        Sanctum::actingAs($admin);
        $this->patchJson("/api/activities/{$post->id}/moderate", [
            'is_pinned' => true,
            'is_hidden' => true,
        ])->assertOk()->assertJsonPath('data.is_pinned', true)->assertJsonPath('data.is_hidden', true);

        // User biasa tidak melihat postingan tersembunyi, sementara Admin tetap melihatnya
        Sanctum::actingAs($otherUser);
        $this->getJson('/api/activities')->assertOk()->assertJsonCount(0, 'data');

        Sanctum::actingAs($admin);
        $this->getJson('/api/activities')->assertOk()->assertJsonCount(1, 'data');

        // Admin dapat menghapus komentar siapa pun
        $this->deleteJson("/api/activities/{$post->id}/comments/{$comment->id}")
            ->assertOk()
            ->assertJsonPath('comments_count', 0);
        $this->assertDatabaseMissing('post_comments', ['id' => $comment->id]);

        // Admin dapat menghapus postingan siapa pun beserta likes & notifikasi terkait
        $this->deleteJson("/api/activities/{$post->id}")->assertOk();
        $this->assertDatabaseMissing('activity_posts', ['id' => $post->id]);
        $this->assertDatabaseMissing('post_likes', ['post_id' => $post->id]);
    }
}
