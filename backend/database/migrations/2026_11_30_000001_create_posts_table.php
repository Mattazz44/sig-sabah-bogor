<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('posts')) {
            return;
        }

        Schema::create('posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('tourist_spot_id')->nullable()->constrained('tourist_spots')->nullOnDelete();
            $table->string('title', 255);
            $table->string('slug', 255)->unique();
            $table->text('content');
            $table->string('image_path', 500)->nullable();
            $table->string('category', 40)->default('berita');
            $table->string('status', 30)->default('published');
            $table->timestamps();

            $table->index(['status', 'created_at']);
            $table->index('category');
            $table->index('tourist_spot_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('posts');
    }
};
