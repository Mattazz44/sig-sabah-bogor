<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('activity_posts')) {
            Schema::table('activity_posts', function (Blueprint $table) {
                if (!Schema::hasColumn('activity_posts', 'is_pinned')) {
                    $table->boolean('is_pinned')->default(false)->after('location');
                    $table->index('is_pinned');
                }
                if (!Schema::hasColumn('activity_posts', 'is_hidden')) {
                    $table->boolean('is_hidden')->default(false)->after('is_pinned');
                    $table->index('is_hidden');
                }
            });
        }

        if (!Schema::hasTable('post_likes')) {
            Schema::create('post_likes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('post_id')->constrained('activity_posts')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->timestamp('created_at')->useCurrent();

                $table->unique(['post_id', 'user_id']);
                $table->index('user_id');
            });
        }

        if (!Schema::hasTable('post_comments')) {
            Schema::create('post_comments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('post_id')->constrained('activity_posts')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('parent_comment_id')->nullable()->constrained('post_comments')->cascadeOnDelete();
                $table->text('content');
                $table->timestamps();

                $table->index(['post_id', 'created_at']);
                $table->index('parent_comment_id');
            });
        }

        if (!Schema::hasTable('notifications')) {
            Schema::create('notifications', function (Blueprint $table) {
                $table->id();
                $table->foreignId('recipient_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('actor_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('post_id')->constrained('activity_posts')->cascadeOnDelete();
                $table->foreignId('comment_id')->nullable()->constrained('post_comments')->cascadeOnDelete();
                $table->string('type', 20); // 'like' | 'comment' | 'reply'
                $table->boolean('is_read')->default(false);
                $table->timestamps();

                $table->index(['recipient_id', 'is_read', 'created_at']);
                $table->index(['post_id', 'type']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('post_comments');
        Schema::dropIfExists('post_likes');

        if (Schema::hasTable('activity_posts')) {
            Schema::table('activity_posts', function (Blueprint $table) {
                if (Schema::hasColumn('activity_posts', 'is_hidden')) {
                    $table->dropIndex(['is_hidden']);
                    $table->dropColumn('is_hidden');
                }
                if (Schema::hasColumn('activity_posts', 'is_pinned')) {
                    $table->dropIndex(['is_pinned']);
                    $table->dropColumn('is_pinned');
                }
            });
        }
    }
};
