<?php

namespace Tests\Feature;

use App\Models\SavedActivity;
use App\Models\TouristSpot;
use App\Models\User;
use App\Services\ImageCompressor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use InvalidArgumentException;
use Tests\TestCase;

class AdminAndSavedActivityUpgradeTest extends TestCase
{
    use RefreshDatabase;

    private function withSanctumToken(?string $token): self
    {
        $this->app['auth']->forgetGuards();

        return $token ? $this->withToken($token) : $this->flushHeaders();
    }

    public function test_saved_activity_update_enforces_ownership_and_spot_linking(): void
    {
        $alice = User::factory()->create(['username' => 'alice_upgrade']);
        $bob = User::factory()->create(['username' => 'bob_upgrade']);

        $spot1 = TouristSpot::create([
            'slug' => 'taman-sempur-test',
            'name' => 'Taman Sempur Test',
            'category' => 'Taman Kota',
            'latitude' => -6.592,
            'longitude' => 106.801,
        ]);
        $spot2 = TouristSpot::create([
            'slug' => 'the-jungle-test',
            'name' => 'The Jungle Test',
            'category' => 'Rekreasi & Wahana',
            'latitude' => -6.634,
            'longitude' => 106.794,
        ]);

        $activity = SavedActivity::create([
            'user_id' => $alice->id,
            'tourist_spot_id' => $spot1->id,
            'spot_slug' => $spot1->slug,
            'name' => 'Jogging Pagi',
            'location' => 'Taman Sempur Test',
            'date_label' => 'Hari ini',
        ]);

        $aliceToken = $alice->createToken('alice')->plainTextToken;
        $bobToken = $bob->createToken('bob')->plainTextToken;

        // Unauthenticated -> 401
        $this->putJson("/api/saved-activities/{$activity->id}", [
            'name' => 'No Auth',
            'location' => 'Bogor',
        ])->assertStatus(401);

        // Non-owner Bob -> 403 (Anti-IDOR)
        $this->withSanctumToken($bobToken)->putJson("/api/saved-activities/{$activity->id}", [
            'name' => 'Hacked Activity',
            'location' => 'Bogor',
        ])->assertStatus(403);

        // Invalid payload -> 422
        $this->withSanctumToken($aliceToken)->putJson("/api/saved-activities/{$activity->id}", [
            'name' => '',
            'location' => '',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'location']);

        // Owner Alice updates name, location, and linked spot -> 200
        $this->withSanctumToken($aliceToken)->putJson("/api/saved-activities/{$activity->id}", [
            'name' => 'Berenang Sore',
            'location' => 'The Jungle Test',
            'tourist_spot_id' => $spot2->id,
            'spot_slug' => $spot2->slug,
        ])->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.name', 'Berenang Sore')
            ->assertJsonPath('data.location', 'The Jungle Test')
            ->assertJsonPath('data.tourist_spot_id', $spot2->id)
            ->assertJsonPath('data.spot_slug', $spot2->slug);

        $this->assertDatabaseHas('saved_activities', [
            'id' => $activity->id,
            'user_id' => $alice->id,
            'name' => 'Berenang Sore',
            'tourist_spot_id' => $spot2->id,
            'spot_slug' => $spot2->slug,
        ]);
    }

    public function test_admin_user_management_rbac_role_update_token_revocation_and_lockout_guards(): void
    {
        $admin1 = User::factory()->create([
            'name' => 'Admin Utama',
            'username' => 'admin_utama',
            'email' => 'admin1@sabahbogor.test',
            'password' => Hash::make('AdminPass123!'),
        ]);
        $admin1->forceFill(['role' => 'admin'])->save();

        $admin2 = User::factory()->create([
            'name' => 'Admin Cadangan',
            'username' => 'admin_cadangan',
            'email' => 'admin2@sabahbogor.test',
        ]);
        $admin2->forceFill(['role' => 'admin'])->save();

        $explorer = User::factory()->create([
            'name' => 'Penjelajah Bogor',
            'username' => 'penjelajah_bogor',
            'email' => 'explorer@sabahbogor.test',
        ]);

        // Regular user -> 403 on all /admin/users endpoints
        $this->actingAs($explorer, 'web')->get('/admin/users')->assertStatus(403);
        $this->actingAs($explorer, 'web')->patch("/admin/users/{$admin2->id}/role", ['role' => 'user'])->assertStatus(403);
        $this->actingAs($explorer, 'web')->delete("/admin/users/{$admin2->id}")->assertStatus(403);

        // Admin lists users & filters cleanly
        $this->actingAs($admin1, 'web')
            ->get('/admin/users?role=user&search=Penjelajah')
            ->assertStatus(200)
            ->assertSee('Penjelajah Bogor')
            ->assertDontSee('Admin Cadangan');

        // Self-demote blocked
        $this->actingAs($admin1, 'web')
            ->patch("/admin/users/{$admin1->id}/role", ['role' => 'user'])
            ->assertRedirect()
            ->assertSessionHasErrors('role');
        $this->assertSame('admin', $admin1->fresh()->role);

        // Self-delete blocked
        $this->actingAs($admin1, 'web')
            ->delete("/admin/users/{$admin1->id}")
            ->assertRedirect()
            ->assertSessionHasErrors('user');
        $this->assertDatabaseHas('users', ['id' => $admin1->id]);

        // Promote regular user to admin
        $this->actingAs($admin1, 'web')
            ->patch("/admin/users/{$explorer->id}/role", ['role' => 'admin'])
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertSame('admin', $explorer->fresh()->role);

        // Demote back to user -> Sanctum tokens must be revoked
        $explorer->createToken('mobile-session');
        $this->assertSame(1, $explorer->tokens()->count());

        $this->actingAs($admin1, 'web')
            ->patch("/admin/users/{$explorer->id}/role", ['role' => 'user'])
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertSame('user', $explorer->fresh()->role);
        $this->assertSame(0, $explorer->tokens()->count());

        // Delete second admin and regular user
        $this->actingAs($admin1, 'web')
            ->delete("/admin/users/{$admin2->id}")
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertDatabaseMissing('users', ['id' => $admin2->id]);

        $explorer->createToken('to-be-revoked');
        $this->actingAs($admin1, 'web')
            ->delete("/admin/users/{$explorer->id}")
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertDatabaseMissing('users', ['id' => $explorer->id]);
    }

    public function test_admin_spots_toggle_popular_sorting_and_upload_hardening(): void
    {
        $admin = User::factory()->create(['username' => 'admin_spots_test']);
        $admin->forceFill(['role' => 'admin'])->save();

        $spot = TouristSpot::create([
            'slug' => 'taman-kencana-test',
            'name' => 'Taman Kencana Test',
            'category' => 'Taman Kota',
            'latitude' => -6.589,
            'longitude' => 106.803,
            'rating' => 4.7,
            'is_popular' => false,
        ]);

        // Toggle popular ON -> OFF
        $this->actingAs($admin, 'web')
            ->patch("/admin/spots/{$spot->id}/toggle-popular")
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertTrue((bool) $spot->fresh()->is_popular);

        $this->actingAs($admin, 'web')
            ->patch("/admin/spots/{$spot->id}/toggle-popular")
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertFalse((bool) $spot->fresh()->is_popular);

        // Sorting options return 200 and find our filtered spot across all sort modes
        foreach (['latest', 'rating', 'name', 'popular'] as $sort) {
            $this->actingAs($admin, 'web')
                ->get("/admin/spots?sort={$sort}&q=Taman+Kencana+Test")
                ->assertStatus(200)
                ->assertSee('Taman Kencana Test');
        }

        // Upload validation rejects .svg and .php files
        $svgUpload = UploadedFile::fake()->createWithContent('xss.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        $this->actingAs($admin, 'web')
            ->post('/admin/spots', [
                'name' => 'SVG Reject Spot',
                'category' => 'Taman Kota',
                'latitude' => -6.59,
                'longitude' => 106.8,
                'photos' => [$svgUpload],
            ])
            ->assertSessionHasErrors('photos.0');

        // ImageCompressor rejects JPEG-magic-byte + PHP polyglot (must NOT copy raw fallback)
        $polyglotPath = tempnam(sys_get_temp_dir(), 'polyglot_');
        file_put_contents($polyglotPath, "\xFF\xD8\xFF\xE0\x00\x10JFIF<?php echo 'pwn'; ?>");

        try {
            $this->expectException(InvalidArgumentException::class);
            ImageCompressor::compressAndSave(
                $polyglotPath,
                sys_get_temp_dir(),
                'blocked_polyglot_' . uniqid() . '.jpg'
            );
        } finally {
            @unlink($polyglotPath);
        }
    }

    public function test_api_tourist_spot_enforces_five_categories_and_blocks_external_photo_order(): void
    {
        $admin = User::factory()->create(['username' => 'admin_api_test']);
        $admin->forceFill(['role' => 'admin'])->save();
        $adminToken = $admin->createToken('admin')->plainTextToken;

        // Invalid category rejected with 422
        $this->withSanctumToken($adminToken)->postJson('/api/tourists', [
            'name' => 'Kategori Tidak Valid',
            'category' => 'Kategori Sembarang',
            'latitude' => -6.60,
            'longitude' => 106.80,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['category']);

        // Valid new category Taman Kota accepted with 201
        $created = $this->withSanctumToken($adminToken)->postJson('/api/tourists', [
            'name' => 'Alun Alun Upgrade Test',
            'category' => 'Taman Kota',
            'latitude' => -6.595,
            'longitude' => 106.791,
        ])->assertStatus(201);

        $spotId = $created->json('data.id');

        // External / traversal URLs in photo_order must be stripped
        $updated = $this->withSanctumToken($adminToken)->putJson("/api/tourists/{$spotId}", [
            'name' => 'Alun Alun Upgrade Test',
            'category' => 'Rekreasi & Wahana',
            'latitude' => -6.595,
            'longitude' => 106.791,
            'photo_order' => json_encode([
                'https://evil.example/tracker.jpg',
                '/images/../.env',
                '/images/alun-alun-bogor.jpg',
            ]),
        ])->assertStatus(200);

        $gallery = $updated->json('data.gallery') ?? [];
        $this->assertNotContains('https://evil.example/tracker.jpg', $gallery);
        $this->assertNotContains('/images/../.env', $gallery);
    }
}
