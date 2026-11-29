<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Re-klasifikasi data wisata agar memisahkan kategori:
     * - 'Taman Kota' (taman kota, alun-alun, taman tematik)
     * - 'Rekreasi & Wahana' (waterpark, kolam renang, wahana bermain, outbound, golf/sport club)
     */
    public function up(): void
    {
        if (!Schema::hasTable('tourist_spots')) {
            return;
        }

        // 1. Pindahkan taman kota & ruang taman tematik ke 'Taman Kota'
        $tamanKotaSlugs = [
            'alun-alun-kota-bogor',
            'taman-air-mancur',
            'taman-akuatik-kebun-raya-bogor',
            'taman-bambu',
            'taman-cipaku',
            'taman-corat-coret',
            'taman-ekspresi',
            'taman-heulang',
            'taman-kencana',
            'taman-kresna',
            'taman-malabar',
            'taman-meksiko',
            'taman-palupuh',
            'taman-pangrango',
            'taman-peranginan',
            'taman-sempur',
            'taman-teijsmann',
        ];

        DB::table('tourist_spots')
            ->whereIn('slug', $tamanKotaSlugs)
            ->update(['category' => 'Taman Kota']);

        // Tangkap pula data taman/alun-alun lain yang masih berada di Alam & Curug
        DB::table('tourist_spots')
            ->where('category', 'Alam & Curug')
            ->where(function ($q) {
                $q->whereRaw("LOWER(name) LIKE 'taman %'")
                  ->orWhereRaw("LOWER(name) LIKE '%alun-alun%'")
                  ->orWhereRaw("LOWER(name) LIKE '%alun alun%'");
            })
            ->update(['category' => 'Taman Kota']);

        // 2. Pindahkan waterpark, kolam renang, wahana bermain, & rekreasi keluarga ke 'Rekreasi & Wahana'
        $rekreasiSlugs = [
            'the-jungle-waterpark-bogor',
            'jbound',
            'kampoeng-air-katulampa',
            'kolam-renang-monte-carlo',
            'sagara-swimming-pool',
            'sport-club-danau-bogor-raya',
            'bogor-golf-club',
            'rancamaya-country-club',
        ];

        DB::table('tourist_spots')
            ->whereIn('slug', $rekreasiSlugs)
            ->update(['category' => 'Rekreasi & Wahana']);

        // Tangkap pula waterpark / wahana lain (Marcopolo, Bogor Aquagame, Devoyage, dll.)
        DB::table('tourist_spots')
            ->whereIn('category', ['Alam & Curug', 'Taman Kota'])
            ->where(function ($q) {
                $q->whereRaw("LOWER(name) LIKE '%waterpark%'")
                  ->orWhereRaw("LOWER(name) LIKE '%waterboom%'")
                  ->orWhereRaw("LOWER(name) LIKE '%marcopolo%'")
                  ->orWhereRaw("LOWER(name) LIKE '%aquagame%'")
                  ->orWhereRaw("LOWER(name) LIKE '%devoyage%'")
                  ->orWhereRaw("LOWER(name) LIKE '%kolam renang%'")
                  ->orWhereRaw("LOWER(name) LIKE '%swimming pool%'")
                  ->orWhereRaw("LOWER(name) LIKE '%wahana%'")
                  ->orWhereRaw("LOWER(name) LIKE '%jungle%'");
            })
            ->update(['category' => 'Rekreasi & Wahana']);
    }

    public function down(): void
    {
        if (!Schema::hasTable('tourist_spots')) {
            return;
        }

        DB::table('tourist_spots')
            ->whereIn('category', ['Taman Kota', 'Rekreasi & Wahana'])
            ->update(['category' => 'Alam & Curug']);
    }
};
