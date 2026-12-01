<?php

namespace App\Console\Commands;

use App\Models\TouristSpot;
use Illuminate\Console\Command;

class SyncTouristSpots extends Command
{
    protected $signature = 'spots:sync
        {--fresh : Reset penuh database dengan migrate:fresh --seed sebelum verifikasi aset}
        {--seed-pages : Sekaligus jalankan AdditionalPagesSeeder (user contoh, saved activity, rute)}';

    protected $description = 'Menerapkan migrasi database, menyinkronkan data destinasi wisata kurasi dari fixtures, membuat storage symlink jika perlu, dan memverifikasi file gambar lokal.';

    public function handle(): int
    {
        if ($this->option('fresh')) {
            $this->warn('Menjalankan migrate:fresh --seed...');
            $exitCode = $this->call('migrate:fresh', ['--seed' => true, '--force' => true]);
            if ($exitCode !== self::SUCCESS) {
                return $exitCode;
            }
        } else {
            $exitCode = $this->call('migrate', ['--force' => true]);
            if ($exitCode !== self::SUCCESS) {
                return $exitCode;
            }

            $exitCode = $this->call('db:seed', [
                '--class' => 'Database\\Seeders\\TouristSpotSeeder',
                '--force' => true,
            ]);
            if ($exitCode !== self::SUCCESS) {
                return $exitCode;
            }

            if ($this->option('seed-pages')) {
                $exitCode = $this->call('db:seed', [
                    '--class' => 'Database\\Seeders\\AdditionalPagesSeeder',
                    '--force' => true,
                ]);
                if ($exitCode !== self::SUCCESS) {
                    return $exitCode;
                }
            }
        }

        if (! file_exists(public_path('storage'))) {
            $this->call('storage:link');
        }

        $spots = TouristSpot::query()->orderBy('id')->get();
        $missingImages = ExportTouristSpots::collectMissingImagePaths($spots);

        $this->call('config:clear');

        $this->info(sprintf('Sinkronisasi selesai: %d destinasi wisata aktif.', $spots->count()));
        if (! empty($missingImages)) {
            $this->warn(sprintf('Peringatan: %d path gambar tidak ditemukan di disk:', count($missingImages)));
            foreach (array_slice($missingImages, 0, 10) as $missing) {
                $this->line(" - {$missing}");
            }
        } else {
            $this->info('Semua aset gambar wisata terverifikasi tersedia.');
        }

        return self::SUCCESS;
    }
}
