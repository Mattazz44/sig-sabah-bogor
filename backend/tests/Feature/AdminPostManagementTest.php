<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\TouristSpot;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminPostManagementTest extends TestCase
{
    use RefreshDatabase;

    private function createAdmin(): User
    {
        return User::factory()->create([
            'name' => 'Admin Post Tester',
            'email' => 'admin.posts@sabahbogor.test',
            'username' => 'admin_posts',
            'role' => 'admin',
            'password' => 'Secret123!',
        ]);
    }

    private function createRegularUser(): User
    {
        return User::factory()->create([
            'name' => 'Penjelajah Biasa',
            'email' => 'explorer.posts@sabahbogor.test',
            'username' => 'explorer_posts',
            'role' => 'user',
            'password' => 'Secret123!',
        ]);
    }

    private function createSpot(): TouristSpot
    {
        return TouristSpot::create([
            'name' => 'Kebun Raya Bogor',
            'slug' => 'kebun-raya-bogor',
            'category' => 'Taman Kota',
            'description' => 'Kebun botani bersejarah di jantung Kota Bogor.',
            'address' => 'Jl. Ir. H. Juanda No.13, Kota Bogor',
            'latitude' => -6.5976,
            'longitude' => 106.7996,
            'rating' => 4.8,
            'ticket_price' => 'Rp 15.000',
            'opening_hours' => 'Setiap hari 08:00 - 16:00',
            'is_popular' => true,
        ]);
    }

    private function makeValidPng(string $name = 'cover.png'): UploadedFile
    {
        $img = imagecreatetruecolor(120, 80);
        $bg = imagecolorallocate($img, 34, 92, 64);
        imagefilledrectangle($img, 0, 0, 120, 80, $bg);
        ob_start();
        imagepng($img);
        $pngData = ob_get_clean();
        imagedestroy($img);

        return UploadedFile::fake()->createWithContent($name, $pngData);
    }

    public function test_guest_and_non_admin_cannot_access_admin_posts_endpoints(): void
    {
        $this->getJson('/api/admin/posts')->assertStatus(401);
        $this->postJson('/api/admin/posts', ['title' => 'Test'])->assertStatus(401);

        $regular = $this->createRegularUser();
        Sanctum::actingAs($regular);

        $this->getJson('/api/admin/posts')->assertStatus(403);
        $this->postJson('/api/admin/posts', [
            'title' => 'Tidak Boleh',
            'content' => 'Konten oleh user non admin.',
            'category' => 'berita',
            'status' => 'published',
        ])->assertStatus(403);

        $this->actingAs($regular)->get('/admin/posts')->assertStatus(403);
    }

    public function test_admin_api_full_crud_sanitizes_xss_validates_images_and_cleans_up_files(): void
    {
        $admin = $this->createAdmin();
        $spot = $this->createSpot();
        Sanctum::actingAs($admin);

        // 1. Reject invalid mime type (.php / .svg) and oversized (> 2MB) image
        $svgFake = UploadedFile::fake()->create('exploit.svg', 10, 'image/svg+xml');
        $this->post('/api/admin/posts', [
            'title' => 'Postingan SVG Invalid',
            'content' => 'Harus ditolak oleh validasi mime.',
            'category' => 'berita',
            'status' => 'published',
            'image' => $svgFake,
        ], ['Accept' => 'application/json'])->assertStatus(422);

        $tooBig = UploadedFile::fake()->create('oversize.jpg', 2500, 'image/jpeg');
        $this->post('/api/admin/posts', [
            'title' => 'Postingan Oversize',
            'content' => 'Harus ditolak karena melebihi 2MB.',
            'category' => 'berita',
            'status' => 'published',
            'image' => $tooBig,
        ], ['Accept' => 'application/json'])->assertStatus(422);

        // 2. Create published post with valid PNG and XSS payload
        $createRes = $this->post('/api/admin/posts', [
            'title' => '<script>alert(1)</script>Festival Bunga <b>Kebun Raya</b>',
            'content' => "<script>evil()</script>Halo pengunjung Bogor!\n\nBawa payung saat sore hari.",
            'category' => 'event',
            'status' => 'published',
            'tourist_spot_id' => $spot->id,
            'image' => $this->makeValidPng('festival.png'),
        ], ['Accept' => 'application/json']);

        $createRes->assertStatus(201)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.title', 'Festival Bunga Kebun Raya')
            ->assertJsonPath('data.category', 'event')
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.tourist_spot_id', $spot->id);

        $postId = $createRes->json('data.id');
        $firstImagePath = $createRes->json('data.image_path');
        $this->assertNotNull($firstImagePath);
        $this->assertStringStartsWith('/images/posts/', $firstImagePath);
        $firstDiskPath = public_path(ltrim($firstImagePath, '/'));
        $this->assertFileExists($firstDiskPath);

        // Verify XSS stripped completely
        $this->assertStringNotContainsString('<script>', (string) $createRes->json('data.content'));
        $this->assertStringNotContainsString('evil()', (string) $createRes->json('data.content'));

        // 3. Create draft and hidden posts to verify public visibility isolation
        $draftPost = new Post([
            'tourist_spot_id' => $spot->id,
            'title' => 'Draf Internal Admin',
            'slug' => 'draf-internal-admin',
            'content' => 'Tidak boleh muncul di API publik.',
            'category' => 'tips',
            'status' => 'draft',
        ]);
        $draftPost->user_id = $admin->id;
        $draftPost->save();

        $hiddenPost = new Post([
            'tourist_spot_id' => $spot->id,
            'title' => 'Postingan Disembunyikan',
            'slug' => 'postingan-disembunyikan',
            'content' => 'Sedang dimoderasi dan disembunyikan.',
            'category' => 'ulasan',
            'status' => 'hidden',
        ]);
        $hiddenPost->user_id = $admin->id;
        $hiddenPost->save();

        // Public API MUST return ONLY published posts
        $publicList = $this->getJson('/api/posts');
        $publicList->assertStatus(200);
        $this->assertCount(1, $publicList->json('data'));
        $this->assertSame($postId, $publicList->json('data.0.id'));

        // Public detail MUST return 404 for draft/hidden
        $this->getJson('/api/posts/draf-internal-admin')->assertStatus(404);
        $this->getJson('/api/posts/postingan-disembunyikan')->assertStatus(404);
        $this->getJson('/api/posts/' . $createRes->json('data.slug'))->assertStatus(200);

        // Admin list returns all 3 + stats
        $adminList = $this->getJson('/api/admin/posts');
        $adminList->assertStatus(200)
            ->assertJsonPath('stats.total', 3)
            ->assertJsonPath('stats.published', 1)
            ->assertJsonPath('stats.draft', 1)
            ->assertJsonPath('stats.hidden', 1);

        // 4. Update post with replacement image & verify old image is deleted
        $updateRes = $this->post("/api/admin/posts/{$postId}", [
            'title' => 'Festival Bunga Kebun Raya Edisi Baru',
            'status' => 'hidden',
            'image' => $this->makeValidPng('festival-new.png'),
        ], ['Accept' => 'application/json']);

        $updateRes->assertStatus(200)
            ->assertJsonPath('data.status', 'hidden');

        $secondImagePath = $updateRes->json('data.image_path');
        $this->assertNotSame($firstImagePath, $secondImagePath);
        $this->assertFileDoesNotExist($firstDiskPath);
        $secondDiskPath = public_path(ltrim($secondImagePath, '/'));
        $this->assertFileExists($secondDiskPath);

        // Once hidden, public list must be empty
        $this->assertCount(0, $this->getJson('/api/posts')->json('data'));

        // 5. Delete post & verify physical image is unlinked
        $this->deleteJson("/api/admin/posts/{$postId}")->assertStatus(200);
        $this->assertDatabaseMissing('posts', ['id' => $postId]);
        $this->assertFileDoesNotExist($secondDiskPath);
    }

    public function test_admin_web_dashboard_posts_crud_and_toggle_status(): void
    {
        $admin = $this->createAdmin();
        $spot = $this->createSpot();

        $this->actingAs($admin)
            ->get('/admin/posts')
            ->assertStatus(200)
            ->assertSee('Kelola Postingan');

        $this->actingAs($admin)
            ->post('/admin/posts', [
                'title' => 'Tips Wisata Pagi di Kebun Raya',
                'content' => 'Datang pukul 08.00 WIB agar udara masih segar dan parkir lapang.',
                'category' => 'tips',
                'status' => 'published',
                'tourist_spot_id' => $spot->id,
            ])
            ->assertRedirect('/admin/posts');

        $post = Post::where('title', 'Tips Wisata Pagi di Kebun Raya')->firstOrFail();
        $this->assertSame('published', $post->status);

        // Toggle published -> hidden
        $this->actingAs($admin)
            ->patch("/admin/posts/{$post->id}/toggle-status")
            ->assertRedirect('/admin/posts');
        $this->assertSame('hidden', $post->fresh()->status);

        // Toggle hidden -> published
        $this->actingAs($admin)
            ->patch("/admin/posts/{$post->id}/toggle-status")
            ->assertRedirect('/admin/posts');
        $this->assertSame('published', $post->fresh()->status);

        // Delete
        $this->actingAs($admin)
            ->delete("/admin/posts/{$post->id}")
            ->assertRedirect('/admin/posts');
        $this->assertDatabaseMissing('posts', ['id' => $post->id]);
    }
}
