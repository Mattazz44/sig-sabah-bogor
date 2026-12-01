@extends('layouts.admin')

@section('title', 'Daftar Lokasi Wisata')

@section('content')
@php
    $summaryStats = $stats ?? [
        'total' => $totalSpots ?? 0,
        'popular' => 0,
        'free' => 0,
        'avgRating' => 0,
    ];
    $allowedList = $allowedCategories ?? [
        'Alam & Curug',
        'Taman Kota',
        'Rekreasi & Wahana',
        'Kuliner',
        'Edukasi & Budaya',
    ];
    $pillCategories = ['Semua' => 'Semua'];
    foreach ($allowedList as $catItem) {
        $pillCategories[$catItem] = $catItem === 'Alam & Curug' ? 'Alam' : $catItem;
    }
    $categoryIconColors = [
        'Semua' => 'text-[#F5F2EB]/75',
        'Alam & Curug' => 'text-[#4ADE80]',
        'Taman Kota' => 'text-[#A3E635]',
        'Rekreasi & Wahana' => 'text-[#38BDF8]',
        'Kuliner' => 'text-[#FB923C]',
        'Edukasi & Budaya' => 'text-[#F472B6]',
    ];
    $activeSort = $sort ?? 'latest';
    $currentListParams = array_filter([
        'category' => ($category && $category !== 'Semua') ? $category : null,
        'q' => trim((string) $search) !== '' ? trim((string) $search) : null,
        'sort' => $activeSort !== 'latest' ? $activeSort : null,
        'page' => $spots->currentPage() > 1 ? $spots->currentPage() : null,
    ], fn ($value) => $value !== null && $value !== '');
@endphp

<section class="space-y-7">
    <!-- 1. Compact Metric Strip: 1 Baris Statistik Ringkas (Tanpa Ikon Kotak Berlebih) -->
    <div
        id="admin-metric-strip"
        aria-label="Ringkasan statistik destinasi"
        class="grid grid-cols-2 overflow-hidden rounded-2xl border border-[#F2ECE1]/[0.07] bg-[#161D19] md:grid-cols-4"
    >
        <div class="border-b border-r border-[#F2ECE1]/[0.07] px-5 py-4 md:border-b-0">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Total Destinasi</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $summaryStats['total'] }}</span>
                <span class="text-[12px] font-medium text-[#F5F2EB]/50">lokasi</span>
            </p>
        </div>

        <div class="border-b border-[#F2ECE1]/[0.07] px-5 py-4 md:border-b-0 md:border-r">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Wisata Populer</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $summaryStats['popular'] }}</span>
                <span class="text-[12px] font-medium text-[#C5A868]">unggulan</span>
            </p>
        </div>

        <div class="border-r border-[#F2ECE1]/[0.07] px-5 py-4">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Wisata Gratis</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $summaryStats['free'] }}</span>
                <span class="text-[12px] font-medium text-[#8FB596]">bebas tiket</span>
            </p>
        </div>

        <div class="px-5 py-4">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Rating Rata-Rata</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ number_format((float)$summaryStats['avgRating'], 1) }}</span>
                <span class="text-[14px] font-semibold text-[#C5A868]" aria-hidden="true">★</span>
                <span class="text-[12px] font-medium text-[#F5F2EB]/45">/ 5.0</span>
            </p>
        </div>
    </div>

    <!-- 2. Toolbar Terpadu: Filter Kategori Minimalis + Pencarian + Aksi Primer Tunggal -->
    <div id="admin-control-bar" class="space-y-4">
        <div class="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
            <!-- Form Pencarian & Pengurutan Ringkas -->
            <form
                id="admin-filter-form"
                data-applied-category="{{ $category }}"
                action="{{ route('admin.spots.index') }}"
                method="GET"
                class="flex w-full flex-wrap items-center gap-2 lg:max-w-2xl"
            >
                <input type="hidden" id="admin-filter-category-input" name="category" value="{{ $category }}">

                <div class="relative min-w-[200px] flex-1">
                    <label for="admin-search-q" class="sr-only">Cari destinasi wisata</label>
                    <input
                        id="admin-search-q"
                        type="search"
                        name="q"
                        value="{{ $search }}"
                        data-applied-query="{{ $search }}"
                        placeholder="Cari nama wisata, alamat, atau deskripsi..."
                        class="h-11 w-full rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] pl-10 pr-10 text-[13.5px] text-[#F5F2EB] placeholder:text-[#F5F2EB]/40 transition-colors focus:border-[#8FB596]/55 focus:bg-[#19211C] focus:outline-none"
                    />
                    <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                        class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#F5F2EB]/45"
                    >
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>

                    @if($search)
                        <a
                            href="{{ route('admin.spots.index', array_filter(['category' => $category, 'sort' => $activeSort !== 'latest' ? $activeSort : null])) }}"
                            aria-label="Hapus kata kunci pencarian"
                            class="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#F5F2EB]/55 transition-colors hover:bg-white/[0.06] hover:text-[#F5F2EB]"
                        >
                            <span aria-hidden="true">✕</span>
                        </a>
                    @endif
                </div>

                <label for="admin-sort-select" class="sr-only">Urutkan destinasi</label>
                <select
                    id="admin-sort-select"
                    name="sort"
                    onchange="this.form.submit()"
                    class="h-11 shrink-0 rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] px-3 text-[13px] font-medium text-[#F5F2EB]/90 transition-colors focus:border-[#8FB596]/55 focus:outline-none"
                >
                    <option value="latest" {{ $activeSort === 'latest' ? 'selected' : '' }} class="bg-[#161D19]">Terbaru</option>
                    <option value="rating" {{ $activeSort === 'rating' ? 'selected' : '' }} class="bg-[#161D19]">Rating Tertinggi</option>
                    <option value="name" {{ $activeSort === 'name' ? 'selected' : '' }} class="bg-[#161D19]">Nama A-Z</option>
                    <option value="popular" {{ $activeSort === 'popular' ? 'selected' : '' }} class="bg-[#161D19]">Hanya Populer</option>
                </select>

                <button
                    type="submit"
                    id="admin-search-submit"
                    class="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] px-4 text-[13px] font-semibold text-[#F5F2EB]/85 transition-colors hover:border-[#F2ECE1]/20 hover:bg-[#1D2621] hover:text-[#F5F2EB] active:scale-[0.98]"
                >
                    Cari
                </button>
            </form>

            <!-- Grup Tombol Aksi Toolbar: Sync OpenStreetMap (sekunder) & Tambah Destinasi (primer tunggal) -->
            <div class="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <button
                    type="button"
                    id="btn-open-osm-sync"
                    class="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#8FB596]/30 bg-[#161D19] px-4 text-[13px] font-semibold text-[#A3C4A8] transition-colors hover:border-[#8FB596]/55 hover:bg-[#1D2621] hover:text-[#F5F2EB] active:scale-[0.98] sm:w-auto"
                >
                    <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="2" y1="12" x2="22" y2="12"></line>
                        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                    </svg>
                    <span>Sync OpenStreetMap</span>
                </button>

                <!-- Satu-satunya Tombol Aksi Primer Berwarna Aksen Cerah -->
                <a
                    href="{{ route('admin.spots.create') }}"
                    id="btn-add-destination"
                    class="apple-retro-cta inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-[13.5px] font-bold tracking-[-0.01em] sm:w-auto"
                >
                    <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                    <span>Tambah Destinasi</span>
                </a>
            </div>
        </div>

        <!-- Baris Tab Kategori Minimalis dengan Horizontal Scroll & Ikon -->
        <div class="flex flex-col gap-2.5 border-b border-[#F2ECE1]/[0.08] lg:flex-row lg:items-center lg:justify-between">
            <nav aria-label="Filter kategori wisata" class="no-scrollbar -mb-px flex min-w-0 items-center gap-2.5 overflow-x-auto pr-5">
                @foreach($pillCategories as $catValue => $catLabel)
                    @php
                        $isActive = ($category === $catValue) || (empty($category) && $catValue === 'Semua');
                        $count = $categoriesCount[$catValue] ?? 0;
                        $iconColor = $categoryIconColors[$catValue] ?? 'text-[#F5F2EB]/70';
                    @endphp
                    <a
                        href="{{ route('admin.spots.index', array_filter(['category' => $catValue, 'q' => request('q'), 'sort' => $activeSort !== 'latest' ? $activeSort : null])) }}"
                        data-admin-category-pill
                        data-category-value="{{ $catValue }}"
                        aria-current="{{ $isActive ? 'page' : 'false' }}"
                        class="relative inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2 text-[13px] transition-colors sm:min-h-[44px] sm:px-3 sm:py-2.5 {{ $isActive ? 'border-[#8FB596] font-semibold text-[#F5F2EB]' : 'border-transparent font-medium text-[#F5F2EB]/55 hover:border-[#F2ECE1]/20 hover:text-[#F5F2EB]/90' }}"
                    >
                        @if($catValue === 'Alam & Curug')
                            <svg class="h-3.5 w-3.5 shrink-0 {{ $iconColor }}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-7 10h4l-3 5h12l-3-5h4L12 3Z"/><path d="M12 18v3"/></svg>
                        @elseif($catValue === 'Taman Kota')
                            <svg class="h-3.5 w-3.5 shrink-0 {{ $iconColor }}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="4"/><path d="M8 12v8"/><path d="M13 15h8"/><path d="M14 15v5"/><path d="M20 15v5"/><path d="M13 12h8"/></svg>
                        @elseif($catValue === 'Rekreasi & Wahana')
                            <svg class="h-3.5 w-3.5 shrink-0 {{ $iconColor }}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0 2 1 2 1"/><path d="M2 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0 2 1 2 1"/><path d="M9 8a3 3 0 1 1 6 0"/></svg>
                        @elseif($catValue === 'Kuliner')
                            <svg class="h-3.5 w-3.5 shrink-0 {{ $iconColor }}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v7a3 3 0 0 0 6 0V2"/><path d="M9 2v20"/><path d="M18 22V2c-2.2 1.6-3 5-3 9h3"/></svg>
                        @elseif($catValue === 'Edukasi & Budaya')
                            <svg class="h-3.5 w-3.5 shrink-0 {{ $iconColor }}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h18"/><path d="M5 10v8"/><path d="M10 10v8"/><path d="M14 10v8"/><path d="M19 10v8"/><path d="M2 20h20"/><path d="m12 3 9 5H3l9-5Z"/></svg>
                        @else
                            <svg class="h-3.5 w-3.5 shrink-0 {{ $iconColor }}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
                        @endif
                        <span>{{ $catLabel }}</span>
                        <span class="font-mono text-[11.5px] tabular-nums {{ $isActive ? 'text-[#8FB596]' : 'text-[#F5F2EB]/40' }}">{{ $count }}</span>
                    </a>
                @endforeach
            </nav>

            @if(!$spots->isEmpty())
                <p class="shrink-0 pb-2.5 text-[12px] font-medium text-[#F5F2EB]/50 lg:pb-0">
                    Menampilkan <span class="font-mono tabular-nums text-[#F5F2EB]/85">{{ $spots->firstItem() }}–{{ $spots->lastItem() }}</span> dari <span class="font-mono tabular-nums text-[#F5F2EB]/85">{{ $spots->total() }}</span>
                </p>
            @endif
        </div>
    </div>

    <!-- 3. Konten Grid Tempat Wisata -->
    @if($spots->isEmpty())
        <div class="flex flex-col items-center justify-center rounded-2xl border border-[#F2ECE1]/[0.07] bg-[#161D19] py-16 px-6 text-center">
            <p class="text-[15px] font-semibold text-[#F5F2EB]">
                {{ $totalSpots === 0 ? 'Belum ada destinasi wisata di database' : 'Tidak ada destinasi yang sesuai filter' }}
            </p>
            <p class="mt-1.5 max-w-sm text-[13px] text-[#F5F2EB]/55">
                {{ $totalSpots === 0 ? 'Mulai tambahkan destinasi pertama Anda untuk mengisi peta wisata Kota Bogor.' : 'Ubah kata kunci pencarian atau pilih kategori Semua untuk melihat seluruh data.' }}
            </p>
            <div class="mt-6">
                @if($totalSpots === 0)
                    <a href="{{ route('admin.spots.create') }}"
                       class="apple-retro-cta inline-flex min-h-[44px] items-center rounded-xl px-5 text-[13px] font-bold">
                        + Tambah Destinasi Pertama
                    </a>
                @else
                    <a href="{{ route('admin.spots.index') }}"
                       class="inline-flex min-h-[44px] items-center rounded-xl border border-[#F2ECE1]/15 bg-[#1D2621] px-5 text-[13px] font-semibold text-[#F5F2EB] transition-colors hover:bg-[#243029]">
                        Reset Filter
                    </a>
                @endif
            </div>
        </div>
    @else
        <!-- Grid Kartu Wisata Responsif: 1 kolom mobile, 2 kolom tablet, 3 kolom desktop -->
        <div class="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            @foreach($spots as $spot)
                <article class="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#F2ECE1]/[0.06] bg-[#161D19] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#8FB596]/35">
                    <div>
                        <!-- Thumbnail Seragam 16:10 Bersih Tanpa Overlay Tombol -->
                        <div class="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-[#111613]">
                            <img
                                src="{{ $spot->image ?: '/images/spots/taman-peranginan.jpg' }}"
                                alt="{{ $spot->name }}"
                                width="640"
                                height="400"
                                onerror="this.onerror=null;this.src='/images/spots/taman-peranginan.jpg';"
                                class="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                                loading="{{ $loop->index < 3 ? 'eager' : 'lazy' }}"
                                @if($loop->first) fetchpriority="high" @endif
                            />
                            <div class="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#161D19]/80 via-[#161D19]/15 to-transparent"></div>

                            <span class="absolute top-2.5 left-2.5 rounded-lg bg-[#0D110F]/80 px-2.5 py-1 text-[11px] font-medium text-[#F5F2EB]/95 backdrop-blur-sm">
                                {{ $spot->category === 'Alam & Curug' ? 'Alam' : $spot->category }}
                            </span>

                            <!-- Toggle Cepat Status Populer -->
                            <form
                                action="{{ route('admin.spots.toggle-popular', $spot->id) }}"
                                method="POST"
                                class="absolute top-2 right-2"
                            >
                                @csrf
                                @method('PATCH')
                                @if(!empty($currentListParams['category']))
                                    <input type="hidden" name="return_category" value="{{ $currentListParams['category'] }}">
                                @endif
                                @if(!empty($currentListParams['q']))
                                    <input type="hidden" name="return_q" value="{{ $currentListParams['q'] }}">
                                @endif
                                @if(!empty($currentListParams['sort']))
                                    <input type="hidden" name="return_sort" value="{{ $currentListParams['sort'] }}">
                                @endif
                                @if(!empty($currentListParams['page']))
                                    <input type="hidden" name="return_page" value="{{ $currentListParams['page'] }}">
                                @endif
                                <button
                                    type="submit"
                                    data-toggle-popular="{{ $spot->id }}"
                                    aria-pressed="{{ $spot->is_popular ? 'true' : 'false' }}"
                                    title="{{ $spot->is_popular ? 'Hapus dari destinasi populer' : 'Tandai sebagai destinasi populer' }}"
                                    class="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm transition-colors active:scale-95 {{ $spot->is_popular ? 'bg-[#0D110F]/88 text-[#DFAA63] ring-1 ring-[#DFAA63]/35 hover:bg-[#1B2118]' : 'bg-[#0D110F]/68 text-[#F5F2EB]/70 hover:bg-[#0D110F]/90 hover:text-[#F5F2EB]' }}"
                                >
                                    <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="{{ $spot->is_popular ? 'currentColor' : 'none' }}" stroke="currentColor" stroke-width="2" aria-hidden="true">
                                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                    </svg>
                                    <span>{{ $spot->is_popular ? 'Populer' : 'Tandai' }}</span>
                                </button>
                            </form>
                        </div>

                        <!-- Info Body -->
                        <div class="space-y-2 p-4 sm:p-5">
                            <div class="flex items-start justify-between gap-2.5">
                                <h2 class="line-clamp-1 text-[15px] font-semibold tracking-[-0.01em] text-[#F5F2EB]" title="{{ $spot->name }}">
                                    {{ $spot->name }}
                                </h2>
                                <span class="inline-flex shrink-0 items-center gap-1 font-mono text-[12px] font-semibold tabular-nums text-[#C5A868]">
                                    <svg class="h-3.5 w-3.5 text-[#C5A868]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                    </svg>
                                    {{ number_format((float)$spot->rating, 1) }}
                                </span>
                            </div>

                            <p class="text-[12.5px] font-medium tabular-nums text-[#8FB596]">
                                {{ $spot->ticket_price ?: 'Gratis' }}
                            </p>

                            <p class="line-clamp-2 min-h-[36px] text-[12.5px] leading-relaxed text-[#F5F2EB]/60">
                                {{ $spot->address ?: 'Alamat belum tercatat' }}
                            </p>

                            <p class="font-mono text-[11px] tabular-nums text-[#F5F2EB]/40">
                                {{ number_format((float)$spot->latitude, 5) }}, {{ number_format((float)$spot->longitude, 5) }}
                            </p>
                        </div>
                    </div>

                    <!-- Tombol Aksi Ringkas: Pratinjau Peta, Edit, & Hapus -->
                    <div class="grid grid-cols-3 gap-2 border-t border-[#F2ECE1]/[0.06] px-4 py-3 sm:px-5">
                        <a
                            href="{{ url('/place/' . $spot->slug) }}"
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buka halaman publik {{ $spot->name }}"
                            class="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#F2ECE1]/10 bg-[#141B17] px-2.5 text-[12px] font-semibold text-[#F5F2EB]/80 transition-colors hover:border-[#F2ECE1]/20 hover:bg-[#1D2621] hover:text-[#F5F2EB] active:scale-[0.98]"
                        >
                            <span>Lihat</span>
                        </a>

                        <a
                            href="{{ route('admin.spots.edit', array_merge(['id' => $spot->id], $currentListParams)) }}"
                            class="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#1D2621] px-2.5 text-[12px] font-semibold text-[#F5F2EB]/90 transition-colors hover:bg-[#25312A] hover:text-[#F5F2EB] active:scale-[0.98]"
                        >
                            <svg class="h-3.5 w-3.5 text-[#8FB596]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M12 20h9"></path>
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                            </svg>
                            <span>Edit</span>
                        </a>

                        <form
                            action="{{ route('admin.spots.destroy', $spot->id) }}"
                            method="POST"
                            data-admin-delete-form
                            data-spot-name="{{ $spot->name }}"
                        >
                            @csrf
                            @method('DELETE')
                            @if(!empty($currentListParams['category']))
                                <input type="hidden" name="return_category" value="{{ $currentListParams['category'] }}">
                            @endif
                            @if(!empty($currentListParams['q']))
                                <input type="hidden" name="return_q" value="{{ $currentListParams['q'] }}">
                            @endif
                            @if(!empty($currentListParams['sort']))
                                <input type="hidden" name="return_sort" value="{{ $currentListParams['sort'] }}">
                            @endif
                            @if(!empty($currentListParams['page']))
                                <input type="hidden" name="return_page" value="{{ $currentListParams['page'] }}">
                            @endif
                            <button
                                type="submit"
                                class="inline-flex w-full min-h-[40px] items-center justify-center gap-1 rounded-xl bg-rose-500/10 px-2.5 text-[12px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 hover:text-rose-100 active:scale-[0.98]"
                            >
                                <svg class="h-3.5 w-3.5 text-rose-300/85" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <polyline points="3 6 5 6 21 6"></polyline>
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                                <span>Hapus</span>
                            </button>
                        </form>
                    </div>
                </article>
            @endforeach
        </div>

        <!-- Pagination Ringkas -->
        @if($spots->hasPages())
            <nav aria-label="Navigasi halaman wisata" class="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#F2ECE1]/[0.06] bg-[#161D19] px-4 py-3 text-[12.5px] text-[#F5F2EB]/65 sm:flex-row">
                <div class="flex items-center gap-2">
                    @if($spots->onFirstPage())
                        <span class="inline-flex min-h-[40px] items-center rounded-xl bg-[#111613] px-3.5 text-[#F5F2EB]/30">
                            ← Sebelumnya
                        </span>
                    @else
                        <a href="{{ $spots->previousPageUrl() }}" class="inline-flex min-h-[40px] items-center rounded-xl bg-[#1D2621] px-3.5 font-medium text-[#F5F2EB]/90 transition-colors hover:bg-[#25312A] hover:text-[#F5F2EB]">
                            ← Sebelumnya
                        </a>
                    @endif

                    @if($spots->hasMorePages())
                        <a href="{{ $spots->nextPageUrl() }}" class="inline-flex min-h-[40px] items-center rounded-xl bg-[#1D2621] px-3.5 font-medium text-[#F5F2EB]/90 transition-colors hover:bg-[#25312A] hover:text-[#F5F2EB]">
                            Berikutnya →
                        </a>
                    @else
                        <span class="inline-flex min-h-[40px] items-center rounded-xl bg-[#111613] px-3.5 text-[#F5F2EB]/30">
                            Berikutnya →
                        </span>
                    @endif
                </div>

                <span class="font-medium text-[#F5F2EB]/65">
                    Halaman <span class="font-mono tabular-nums text-[#F5F2EB]">{{ $spots->currentPage() }}</span> dari <span class="font-mono tabular-nums text-[#8FB596]">{{ $spots->lastPage() }}</span>
                </span>
            </nav>
        @endif
    @endif
</section>

<!-- Modal Preview & Import OpenStreetMap (Overpass API) -->
<div
    id="modal-osm-sync"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-osm-sync-title"
    class="fixed inset-0 z-[1200] hidden items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
>
    <div class="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#F2ECE1]/12 bg-[#141B17] text-[#F5F2EB] shadow-2xl">
        <!-- Modal Header -->
        <div class="flex items-start justify-between gap-4 border-b border-[#F2ECE1]/[0.08] px-5 py-4 sm:px-6">
            <div>
                <h2 id="modal-osm-sync-title" class="text-[17px] font-bold tracking-[-0.015em] text-[#F5F2EB]">
                    Sync Data dari OpenStreetMap
                </h2>
                <p class="mt-0.5 text-[12.5px] text-[#F5F2EB]/60">
                    Tarik data gratis wisata dan kuliner Kota Bogor via Overpass API, lalu pilih lokasi baru untuk disimpan tanpa duplikasi.
                </p>
            </div>
            <button
                type="button"
                id="btn-close-osm-modal"
                aria-label="Tutup dialog sync OpenStreetMap"
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F2ECE1]/10 bg-[#1B241F] text-[#F5F2EB]/75 transition-colors hover:bg-[#243029] hover:text-[#F5F2EB]"
            >
                <span aria-hidden="true">✕</span>
            </button>
        </div>

        <!-- Controls Bar -->
        <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#F2ECE1]/[0.07] bg-[#111613] px-5 py-3.5 sm:px-6">
            <div class="flex flex-wrap items-center gap-2">
                <label for="osm-scope-select" class="sr-only">Filter tag OpenStreetMap</label>
                <select
                    id="osm-scope-select"
                    class="h-10 rounded-xl border border-[#F2ECE1]/12 bg-[#161D19] px-3 text-[12.5px] font-medium text-[#F5F2EB] focus:border-[#8FB596]/55 focus:outline-none"
                >
                    <option value="all">Semua (Wisata & Kuliner)</option>
                    <option value="tourism">Khusus Wisata (tourism)</option>
                    <option value="culinary">Khusus Kuliner (restaurant & cafe)</option>
                </select>

                <button
                    type="button"
                    id="btn-fetch-osm"
                    class="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#8FB596]/40 bg-[#1C2821] px-4 text-[12.5px] font-semibold text-[#A3C4A8] transition-colors hover:bg-[#233329] hover:text-[#F5F2EB] disabled:opacity-50"
                >
                    <span>Tarik Data OSM</span>
                </button>
            </div>

            <div class="flex min-w-[200px] flex-1 items-center gap-2 sm:max-w-xs">
                <label for="osm-preview-search" class="sr-only">Saring hasil pratinjau</label>
                <input
                    id="osm-preview-search"
                    type="search"
                    placeholder="Saring nama hasil OSM..."
                    class="h-10 w-full rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] px-3 text-[12.5px] text-[#F5F2EB] placeholder:text-[#F5F2EB]/40 focus:border-[#8FB596]/55 focus:outline-none"
                />
            </div>
        </div>

        <!-- Status & Select All Strip -->
        <div id="osm-summary-strip" class="hidden flex-wrap items-center justify-between gap-2 border-b border-[#F2ECE1]/[0.07] bg-[#151D18] px-5 py-2.5 text-[12px] sm:px-6">
            <div id="osm-summary-counts" class="flex flex-wrap items-center gap-3 text-[#F5F2EB]/75"></div>
            <label class="inline-flex min-h-[36px] cursor-pointer items-center gap-2 font-medium text-[#A3C4A8]">
                <input id="osm-select-all" type="checkbox" class="h-4 w-4 rounded border-[#F2ECE1]/25 bg-[#111613] accent-[#8FB596]" />
                <span>Pilih Semua Baru</span>
            </label>
        </div>

        <!-- Body: Idle / Loading / Error / Preview List -->
        <div class="min-h-[260px] flex-1 overflow-y-auto px-5 py-4 sm:px-6">
            <div id="osm-idle-state" class="flex flex-col items-center justify-center py-10 text-center">
                <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1B241F] text-[#8FB596]">
                    <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="2" y1="12" x2="22" y2="12"></line>
                        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                    </svg>
                </div>
                <p class="mt-3 text-[14px] font-semibold text-[#F5F2EB]">Siap Menarik Data Wilayah Kota Bogor</p>
                <p class="mt-1 max-w-md text-[12.5px] text-[#F5F2EB]/55">
                    Klik tombol <strong class="text-[#A3C4A8]">Tarik Data OSM</strong> di atas untuk memuat daftar destinasi wisata dan kuliner dari OpenStreetMap.
                </p>
            </div>

            <div id="osm-loading-state" class="hidden space-y-2.5 py-2" aria-busy="true">
                <p class="text-[12.5px] font-medium text-[#A3C4A8]">Menghubungi Overpass API OpenStreetMap untuk wilayah Kota Bogor...</p>
                @for($i = 0; $i < 4; $i++)
                    <div class="h-16 animate-pulse rounded-xl bg-[#1B241F]/80"></div>
                @endfor
            </div>

            <div id="osm-error-state" role="alert" class="hidden rounded-2xl border border-rose-400/25 bg-rose-500/10 p-4 text-[13px] text-rose-100"></div>

            <div id="osm-results-list" class="hidden space-y-2"></div>
        </div>

        <!-- Modal Footer -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[#F2ECE1]/[0.08] bg-[#111613] px-5 py-3.5 sm:px-6">
            <p id="osm-selected-status" class="text-[12.5px] text-[#F5F2EB]/65">
                <span id="osm-selected-count" class="font-mono font-bold tabular-nums text-[#F5F2EB]">0</span> lokasi dipilih untuk diimpor
            </p>
            <div class="flex items-center gap-2.5">
                <button
                    type="button"
                    id="btn-cancel-osm-modal"
                    class="inline-flex min-h-[42px] items-center rounded-xl border border-[#F2ECE1]/12 bg-[#161D19] px-4 text-[13px] font-semibold text-[#F5F2EB]/85 transition-colors hover:bg-[#1D2621]"
                >
                    Batal
                </button>
                <button
                    type="button"
                    id="btn-import-osm-selected"
                    disabled
                    class="apple-retro-cta inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-[13px] font-bold disabled:opacity-45"
                >
                    <span>Simpan Terpilih</span>
                </button>
            </div>
        </div>
    </div>
</div>

<script>
(function () {
    const modal = document.getElementById('modal-osm-sync');
    const openBtn = document.getElementById('btn-open-osm-sync');
    const closeBtn = document.getElementById('btn-close-osm-modal');
    const cancelBtn = document.getElementById('btn-cancel-osm-modal');
    const fetchBtn = document.getElementById('btn-fetch-osm');
    const scopeSelect = document.getElementById('osm-scope-select');
    const searchInput = document.getElementById('osm-preview-search');
    const selectAllCheckbox = document.getElementById('osm-select-all');
    const importBtn = document.getElementById('btn-import-osm-selected');
    const summaryStrip = document.getElementById('osm-summary-strip');
    const summaryCounts = document.getElementById('osm-summary-counts');
    const idleState = document.getElementById('osm-idle-state');
    const loadingState = document.getElementById('osm-loading-state');
    const errorState = document.getElementById('osm-error-state');
    const resultsList = document.getElementById('osm-results-list');
    const selectedCountEl = document.getElementById('osm-selected-count');

    if (!modal || !openBtn) return;

    const PREVIEW_URL = @json(route('admin.spots.osm.preview'));
    const IMPORT_URL = @json(route('admin.spots.osm.import'));
    const CSRF_TOKEN = @json(csrf_token());
    const ALLOWED_CATS = @json($allowedList);

    let osmItems = [];
    const selectedOsmIds = new Set();

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function openModal() {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        if (osmItems.length === 0) {
            fetchOsmPreview();
        }
    }

    function closeModal() {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }

    function syncSelectedCounter() {
        selectedCountEl.textContent = String(selectedOsmIds.size);
        importBtn.disabled = selectedOsmIds.size === 0;
        const eligible = getFilteredItems().filter((item) => !item.is_duplicate);
        if (selectAllCheckbox) {
            selectAllCheckbox.checked = eligible.length > 0 && eligible.every((item) => selectedOsmIds.has(item.osm_id));
        }
    }

    function getFilteredItems() {
        const q = (searchInput?.value || '').trim().toLowerCase();
        if (!q) return osmItems;
        return osmItems.filter((item) =>
            (item.name || '').toLowerCase().includes(q) ||
            (item.address || '').toLowerCase().includes(q) ||
            (item.category || '').toLowerCase().includes(q)
        );
    }

    function renderItems() {
        const visible = getFilteredItems();
        if (visible.length === 0) {
            resultsList.innerHTML = '<div class="rounded-xl bg-[#161D19] px-4 py-8 text-center text-[13px] text-[#F5F2EB]/60">Tidak ada data OpenStreetMap yang cocok dengan pencarian Anda.</div>';
            syncSelectedCounter();
            return;
        }

        resultsList.innerHTML = visible.map((item) => {
            const isChecked = selectedOsmIds.has(item.osm_id);
            const catOptions = ALLOWED_CATS.map((cat) =>
                '<option value="' + escapeHtml(cat) + '"' + (item.category === cat ? ' selected' : '') + ' class="bg-[#161D19]">' + escapeHtml(cat === 'Alam & Curug' ? 'Alam' : cat) + '</option>'
            ).join('');

            return `
                <div class="flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${item.is_duplicate ? 'border-[#F2ECE1]/[0.05] bg-[#131915]/60 opacity-65' : 'border-[#F2ECE1]/[0.09] bg-[#161D19]'}">
                    <label class="flex min-w-0 flex-1 items-start gap-3 ${item.is_duplicate ? 'cursor-not-allowed' : 'cursor-pointer'}">
                        <input
                            type="checkbox"
                            data-osm-check="${escapeHtml(item.osm_id)}"
                            ${isChecked ? 'checked' : ''}
                            ${item.is_duplicate ? 'disabled' : ''}
                            class="mt-1 h-4 w-4 shrink-0 rounded border-[#F2ECE1]/25 bg-[#111613] accent-[#8FB596]"
                        />
                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="truncate text-[13.5px] font-semibold text-[#F5F2EB]">${escapeHtml(item.name)}</span>
                                <span class="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] text-[#F5F2EB]/60">${escapeHtml(item.osm_tag)}</span>
                                ${item.is_duplicate ? '<span class="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">Sudah di DB</span>' : '<span class="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-200">Baru</span>'}
                            </div>
                            <p class="mt-0.5 truncate text-[12px] text-[#F5F2EB]/60">${escapeHtml(item.address)}</p>
                            <p class="mt-0.5 font-mono text-[11px] tabular-nums text-[#F5F2EB]/40">${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}</p>
                        </div>
                    </label>
                    <div class="flex shrink-0 items-center gap-2 pl-7 sm:pl-0">
                        <select
                            data-osm-cat="${escapeHtml(item.osm_id)}"
                            ${item.is_duplicate ? 'disabled' : ''}
                            aria-label="Kategori untuk ${escapeHtml(item.name)}"
                            class="h-9 rounded-lg border border-[#F2ECE1]/12 bg-[#111613] px-2.5 text-[12px] text-[#F5F2EB] focus:border-[#8FB596]/55 focus:outline-none disabled:opacity-50"
                        >${catOptions}</select>
                    </div>
                </div>
            `;
        }).join('');

        resultsList.querySelectorAll('[data-osm-check]').forEach((cb) => {
            cb.addEventListener('change', function () {
                const id = this.getAttribute('data-osm-check');
                if (this.checked) selectedOsmIds.add(id);
                else selectedOsmIds.delete(id);
                syncSelectedCounter();
            });
        });

        resultsList.querySelectorAll('[data-osm-cat]').forEach((sel) => {
            sel.addEventListener('change', function () {
                const id = this.getAttribute('data-osm-cat');
                const found = osmItems.find((x) => x.osm_id === id);
                if (found) found.category = this.value;
            });
        });

        syncSelectedCounter();
    }

    async function fetchOsmPreview() {
        idleState.classList.add('hidden');
        errorState.classList.add('hidden');
        resultsList.classList.add('hidden');
        summaryStrip.classList.add('hidden');
        loadingState.classList.remove('hidden');
        fetchBtn.disabled = true;
        selectedOsmIds.clear();
        syncSelectedCounter();

        try {
            const scope = encodeURIComponent(scopeSelect?.value || 'all');
            const res = await fetch(`${PREVIEW_URL}?scope=${scope}`, {
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || json.status !== 'success') {
                throw new Error(json.message || 'Gagal memuat data OpenStreetMap.');
            }

            osmItems = Array.isArray(json.data?.items) ? json.data.items : [];
            loadingState.classList.add('hidden');
            resultsList.classList.remove('hidden');
            summaryStrip.classList.remove('hidden');
            summaryStrip.classList.add('flex');

            summaryCounts.innerHTML = `
                <span>Ditemukan <strong class="font-mono text-[#F5F2EB]">${json.data.total_fetched}</strong> titik</span>
                <span>•</span>
                <span class="text-emerald-300"><strong class="font-mono">${json.data.new_count}</strong> baru siap impor</span>
                <span>•</span>
                <span class="text-amber-200/80"><strong class="font-mono">${json.data.duplicate_count}</strong> sudah ada</span>
            `;

            renderItems();
        } catch (err) {
            loadingState.classList.add('hidden');
            errorState.textContent = err.message || 'Gagal menarik data dari Overpass API.';
            errorState.classList.remove('hidden');
        } finally {
            fetchBtn.disabled = false;
        }
    }

    async function submitImport() {
        const chosen = osmItems.filter((item) => !item.is_duplicate && selectedOsmIds.has(item.osm_id));
        if (chosen.length === 0) return;

        importBtn.disabled = true;
        importBtn.textContent = 'Menyimpan...';
        errorState.classList.add('hidden');

        try {
            const res = await fetch(IMPORT_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': CSRF_TOKEN,
                },
                credentials: 'same-origin',
                body: JSON.stringify({ items: chosen }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || json.status !== 'success') {
                throw new Error(json.message || 'Gagal menyimpan data impor ke database.');
            }

            window.location.reload();
        } catch (err) {
            errorState.textContent = err.message || 'Gagal menyimpan data terpilih.';
            errorState.classList.remove('hidden');
            importBtn.disabled = false;
            importBtn.textContent = 'Simpan Terpilih';
        }
    }

    openBtn.addEventListener('click', openModal);
    closeBtn?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);
    fetchBtn?.addEventListener('click', fetchOsmPreview);
    importBtn?.addEventListener('click', submitImport);
    searchInput?.addEventListener('input', renderItems);
    selectAllCheckbox?.addEventListener('change', function () {
        const eligible = getFilteredItems().filter((item) => !item.is_duplicate);
        eligible.forEach((item) => {
            if (this.checked) selectedOsmIds.add(item.osm_id);
            else selectedOsmIds.delete(item.osm_id);
        });
        renderItems();
    });
    modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
    });
    window.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeModal();
        }
    });
})();
</script>
@endsection
