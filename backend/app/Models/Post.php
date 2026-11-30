<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Post extends Model
{
    use HasFactory;

    public const ALLOWED_CATEGORIES = ['berita', 'event', 'ulasan', 'tips'];

    public const ALLOWED_STATUSES = ['published', 'draft', 'hidden'];

    protected $fillable = [
        'tourist_spot_id',
        'title',
        'slug',
        'content',
        'image_path',
        'category',
        'status',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function touristSpot(): BelongsTo
    {
        return $this->belongsTo(TouristSpot::class);
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', 'published');
    }
}
