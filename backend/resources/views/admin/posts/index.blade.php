@extends('layouts.admin')

@section('title', 'Kelola Postingan')

@section('content')
@php
    $categoryLabels = [
        'berita' => 'Berita',
        'event' => 'Event',
        'ulasan' => 'Ulasan',
        'tips' => 'Tips',
    ];
    $categoryColors = [
        'berita' => 'border-sky-400/25 bg-sky-500/10 text-sky-200',
        'event' => 'border-amber-400/25 bg-amber-500/10 text-amber-200',
        'ulasan' => 'border-fuchsia-400/25 bg-fuchsia-500/10 text-fuchsia-200',
        'tips' => 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200',
    ];
    $statusLabels = [
        'published' => 'Tayang',
        'draft' => 'Draf',
        'hidden' => 'Disembunyikan',
    ];
    $statusColors = [
        'published' => 'border-[#8FB596]/35 bg-[#8FB596]/15 text-[#A3C4A8]',
        'draft' => 'border-[#C5A868]/35 bg-[#C5A868]/15 text-[#E2CC96]',
        'hidden' => 'border-rose-400/30 bg-rose-500/15 text-rose-200',
    ];
    $statusTabs = [
        'all' => ['label' => 'Semua', 'count' => $stats['total'] ?? 0],
        'published' => ['label' => 'Tayang', 'count' => $stats['published'] ?? 0],
        'draft' => ['label' => 'Draf', 'count' => $stats['draft'] ?? 0],
        'hidden' => ['label' => 'Disembunyikan', 'count' => $stats['hidden'] ?? 0],
    ];
@endphp

<section class="space-y-7">
    <!-- 1. Compact Metric Strip: 4 Metrik Postingan -->
    <div
        id="admin-posts-metric-strip"
        aria-label="Ringkasan statistik postingan"
        class="grid grid-cols-2 overflow-hidden rounded-2xl border border-[#F2ECE1]/[0.07] bg-[#161D19] md:grid-cols-4"
    >
        <div class="border-b border-r border-[#F2ECE1]/[0.07] px-5 py-4 md:border-b-0">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Total Postingan</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['total'] ?? 0 }}</span>
                <span class="text-[12px] font-medium text-[#F5F2EB]/50">artikel</span>
            </p>
        </div>

        <div class="border-b border-[#F2ECE1]/[0.07] px-5 py-4 md:border-b-0 md:border-r">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Tayang</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['published'] ?? 0 }}</span>
                <span class="text-[12px] font-medium text-[#8FB596]">publik</span>
            </p>
        </div>

        <div class="border-r border-[#F2ECE1]/[0.07] px-5 py-4">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Draf</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['draft'] ?? 0 }}</span>
                <span class="text-[12px] font-medium text-[#C5A868]">tersimpan</span>
            </p>
        </div>

        <div class="px-5 py-4">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Disembunyikan</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['hidden'] ?? 0 }}</span>
                <span class="text-[12px] font-medium text-rose-300/90">moderasi</span>
            </p>
        </div>
    </div>

    <!-- 2. Toolbar Pencarian, Filter Kategori, & Tombol Aksi Primer Tunggal -->
    <div id="admin-posts-control-bar" class="space-y-4">
        <div class="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
            <form
                id="admin-posts-filter-form"
                action="{{ route('admin.posts.index') }}"
                method="GET"
                class="flex w-full flex-wrap items-center gap-2 lg:max-w-2xl"
            >
                <input type="hidden" name="status" value="{{ $status }}">

                <div class="relative min-w-[200px] flex-1">
                    <label for="admin-posts-search-q" class="sr-only">Cari postingan</label>
                    <input
                        id="admin-posts-search-q"
                        type="search"
                        name="q"
                        value="{{ $search }}"
                        placeholder="Cari judul atau isi postingan..."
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
                            href="{{ route('admin.posts.index', array_filter(['status' => $status !== 'all' ? $status : null, 'category' => $category !== 'all' ? $category : null])) }}"
                            aria-label="Hapus kata kunci pencarian"
                            class="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#F5F2EB]/55 transition-colors hover:bg-white/[0.06] hover:text-[#F5F2EB]"
                        >
                            <span aria-hidden="true">✕</span>
                        </a>
                    @endif
                </div>

                <label for="admin-posts-category-select" class="sr-only">Filter kategori postingan</label>
                <select
                    id="admin-posts-category-select"
                    name="category"
                    onchange="this.form.submit()"
                    class="h-11 shrink-0 rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] px-3 text-[13px] font-medium text-[#F5F2EB]/90 transition-colors focus:border-[#8FB596]/55 focus:outline-none"
                >
                    <option value="all" {{ $category === 'all' ? 'selected' : '' }} class="bg-[#161D19]">Semua Kategori</option>
                    @foreach($categoryLabels as $catKey => $catText)
                        <option value="{{ $catKey }}" {{ $category === $catKey ? 'selected' : '' }} class="bg-[#161D19]">{{ $catText }}</option>
                    @endforeach
                </select>

                <button
                    type="submit"
                    id="admin-posts-search-submit"
                    class="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] px-4 text-[13px] font-semibold text-[#F5F2EB]/85 transition-colors hover:border-[#F2ECE1]/20 hover:bg-[#1D2621] hover:text-[#F5F2EB] active:scale-[0.98]"
                >
                    Cari
                </button>
            </form>

            <button
                type="button"
                id="btn-add-post"
                class="apple-retro-cta inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-[13.5px] font-bold tracking-[-0.01em] sm:w-auto"
            >
                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
                <span>Tambah Postingan</span>
            </button>
        </div>

        <!-- Tab Status Moderasi -->
        <div class="flex flex-col gap-2.5 border-b border-[#F2ECE1]/[0.08] lg:flex-row lg:items-center lg:justify-between">
            <nav aria-label="Filter status postingan" class="no-scrollbar -mb-px flex min-w-0 items-center gap-2.5 overflow-x-auto pr-5">
                @foreach($statusTabs as $tabKey => $tabMeta)
                    @php
                        $isActive = ($status === $tabKey);
                    @endphp
                    <a
                        href="{{ route('admin.posts.index', array_filter(['status' => $tabKey !== 'all' ? $tabKey : null, 'category' => $category !== 'all' ? $category : null, 'q' => $search !== '' ? $search : null])) }}"
                        aria-current="{{ $isActive ? 'page' : 'false' }}"
                        class="relative inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2 text-[13px] transition-colors sm:min-h-[44px] sm:px-3 sm:py-2.5 {{ $isActive ? 'border-[#8FB596] font-semibold text-[#F5F2EB]' : 'border-transparent font-medium text-[#F5F2EB]/55 hover:border-[#F2ECE1]/20 hover:text-[#F5F2EB]/90' }}"
                    >
                        <span>{{ $tabMeta['label'] }}</span>
                        <span class="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] tabular-nums {{ $isActive ? 'text-[#8FB596]' : 'text-[#F5F2EB]/45' }}">
                            {{ $tabMeta['count'] }}
                        </span>
                    </a>
                @endforeach
            </nav>

            <p class="pb-2 text-[12px] text-[#F5F2EB]/50 lg:pb-0">
                Menampilkan <span class="font-mono font-semibold text-[#F5F2EB]">{{ $posts->count() }}</span> dari <span class="font-mono font-semibold text-[#F5F2EB]">{{ $posts->total() }}</span> postingan
            </p>
        </div>
    </div>

    <!-- 3. Daftar Postingan -->
    @if($posts->isEmpty())
        <div id="admin-posts-empty" class="apple-glass-card rounded-2xl px-6 py-12 text-center">
            <div class="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F2ECE1]/10 bg-[#1D2621] text-[#8FB596]">
                <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="16" y1="13" x2="8" y2="13"></line>
                    <line x1="16" y1="17" x2="8" y2="17"></line>
                </svg>
            </div>
            <h2 class="text-[16px] font-bold text-[#F5F2EB]">
                {{ ($search || $status !== 'all' || $category !== 'all') ? 'Tidak ada postingan yang cocok' : 'Belum ada postingan wisata' }}
            </h2>
            <p class="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#F5F2EB]/55">
                {{ ($search || $status !== 'all' || $category !== 'all')
                    ? 'Coba ubah kata kunci pencarian, kategori, atau tab status untuk melihat postingan lain.'
                    : 'Buat berita wisata, agenda event, ulasan kurasi, atau tips perjalanan pertama untuk pengunjung Sabah Bogor.' }}
            </p>
            <div class="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                @if($search || $status !== 'all' || $category !== 'all')
                    <a
                        href="{{ route('admin.posts.index') }}"
                        class="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#F2ECE1]/15 bg-[#1D2621] px-4 py-2 text-[13px] font-semibold text-[#F5F2EB] transition-colors hover:border-[#F2ECE1]/25"
                    >
                        Reset Filter
                    </a>
                @endif
                <button
                    type="button"
                    data-open-create-post
                    class="apple-retro-cta inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2 text-[13px] font-bold"
                >
                    <span>Tambah Postingan Baru</span>
                </button>
            </div>
        </div>
    @else
        <div id="admin-posts-grid" class="grid grid-cols-1 gap-4 md:grid-cols-2">
            @foreach($posts as $post)
                @php
                    $catBadgeClass = $categoryColors[$post->category] ?? 'border-[#F2ECE1]/15 bg-white/5 text-[#F5F2EB]/80';
                    $catLabel = $categoryLabels[$post->category] ?? ucfirst($post->category);
                    $stBadgeClass = $statusColors[$post->status] ?? 'border-[#F2ECE1]/15 bg-white/5 text-[#F5F2EB]/80';
                    $stLabel = $statusLabels[$post->status] ?? ucfirst($post->status);
                    $isPublished = $post->status === 'published';
                    $postPayload = [
                        'id' => $post->id,
                        'title' => $post->title,
                        'slug' => $post->slug,
                        'content' => $post->content,
                        'category' => $post->category,
                        'category_label' => $catLabel,
                        'status' => $post->status,
                        'status_label' => $stLabel,
                        'tourist_spot_id' => $post->tourist_spot_id,
                        'tourist_spot_name' => $post->touristSpot?->name,
                        'image_path' => $post->image_path,
                        'author_name' => $post->user?->name ?? 'Admin Sabah Bogor',
                        'date_label' => $post->created_at?->translatedFormat('d M Y, H:i') ?? '-',
                        'update_url' => route('admin.posts.update', $post->id),
                        'delete_url' => route('admin.posts.destroy', $post->id),
                    ];
                @endphp

                <article
                    data-admin-post-card="{{ $post->id }}"
                    class="apple-glass-card flex flex-col overflow-hidden rounded-2xl transition-colors hover:border-[#F2ECE1]/15"
                >
                    <!-- Thumbnail Cover -->
                    <div class="relative aspect-[16/8.5] w-full overflow-hidden border-b border-[#F2ECE1]/[0.06] bg-[#111613]">
                        @if($post->image_path)
                            <img
                                src="{{ $post->image_path }}"
                                alt="{{ $post->title }}"
                                loading="lazy"
                                decoding="async"
                                class="h-full w-full object-cover object-center"
                            />
                        @else
                            <div class="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#121914] text-[#F5F2EB]/30">
                                <svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                    <polyline points="14 2 14 8 20 8"></polyline>
                                    <line x1="16" y1="13" x2="8" y2="13"></line>
                                    <line x1="16" y1="17" x2="8" y2="17"></line>
                                </svg>
                                <span class="text-[11px] font-medium">Tanpa Gambar Sampul</span>
                            </div>
                        @endif

                        <!-- Overlay Badge Kategori & Status -->
                        <div class="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                            <span class="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md {{ $catBadgeClass }}">
                                {{ $catLabel }}
                            </span>
                            <span class="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md {{ $stBadgeClass }}">
                                {{ $stLabel }}
                            </span>
                        </div>
                    </div>

                    <!-- Isi Ringkas Kartu -->
                    <div class="flex flex-1 flex-col p-4 sm:p-5">
                        <h2 class="line-clamp-2 text-[15.5px] font-bold leading-snug text-[#F5F2EB]">
                            {{ $post->title }}
                        </h2>

                        <p class="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[#F5F2EB]/65">
                            {{ \Illuminate\Support\Str::limit($post->content, 145) }}
                        </p>

                        <div class="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-[#F5F2EB]/50">
                            <span class="inline-flex items-center gap-1 font-medium text-[#F5F2EB]/70">
                                <svg class="h-3.5 w-3.5 text-[#8FB596]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                                    <circle cx="12" cy="7" r="4"></circle>
                                </svg>
                                <span>{{ $post->user?->name ?? 'Admin' }}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span class="font-mono tabular-nums">{{ $post->created_at?->translatedFormat('d M Y') }}</span>
                            @if($post->touristSpot)
                                <span aria-hidden="true">·</span>
                                <span class="inline-flex max-w-[190px] items-center gap-1 truncate rounded-md border border-[#F2ECE1]/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-[#C5A868]">
                                    <svg class="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                                        <circle cx="12" cy="10" r="3"></circle>
                                    </svg>
                                    <span class="truncate">{{ $post->touristSpot->name }}</span>
                                </span>
                            @endif
                        </div>

                        <!-- 4 Tombol Aksi Cepat -->
                        <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F2ECE1]/[0.07] pt-3.5">
                            <button
                                type="button"
                                data-action-preview-post
                                data-post='@json($postPayload)'
                                class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F2ECE1]/12 bg-[#111613] px-3 py-1.5 text-[12px] font-semibold text-[#F5F2EB]/85 transition-colors hover:border-[#F2ECE1]/25 hover:text-[#F5F2EB]"
                            >
                                <span>Lihat</span>
                            </button>

                            <button
                                type="button"
                                data-action-edit-post
                                data-post='@json($postPayload)'
                                class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#8FB596]/25 bg-[#8FB596]/10 px-3 py-1.5 text-[12px] font-semibold text-[#A3C4A8] transition-colors hover:border-[#8FB596]/45 hover:bg-[#8FB596]/20 hover:text-[#F5F2EB]"
                            >
                                <span>Edit</span>
                            </button>

                            <form
                                action="{{ route('admin.posts.toggle-status', $post->id) }}"
                                method="POST"
                                class="inline-flex"
                            >
                                @csrf
                                @method('PATCH')
                                <input type="hidden" name="return_status" value="{{ $status }}">
                                <input type="hidden" name="return_category" value="{{ $category }}">
                                <input type="hidden" name="return_q" value="{{ $search }}">
                                <button
                                    type="submit"
                                    data-action-toggle-post="{{ $post->id }}"
                                    class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors {{ $isPublished ? 'border-[#C5A868]/30 bg-[#C5A868]/10 text-[#E2CC96] hover:bg-[#C5A868]/20' : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20' }}"
                                >
                                    <span>{{ $isPublished ? 'Sembunyikan' : 'Tayangkan' }}</span>
                                </button>
                            </form>

                            <button
                                type="button"
                                data-action-delete-post
                                data-post='@json($postPayload)'
                                class="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-1.5 text-[12px] font-semibold text-rose-200 transition-colors hover:border-rose-400/40 hover:bg-rose-500/20"
                            >
                                <span>Hapus</span>
                            </button>
                        </div>
                    </div>
                </article>
            @endforeach
        </div>

        @if($posts->hasPages())
            <div class="pt-2">
                {{ $posts->links() }}
            </div>
        @endif
    @endif
</section>

<!-- Modal 1: Tambah / Edit Postingan -->
<div
    id="modal-post-form"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-post-form-title"
    class="fixed inset-0 z-50 hidden items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
>
    <div class="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#F2ECE1]/15 bg-[#151C18] shadow-2xl">
        <div class="flex items-center justify-between gap-3 border-b border-[#F2ECE1]/[0.08] px-5 py-4">
            <div>
                <h2 id="modal-post-form-title" class="text-[17px] font-bold text-[#F5F2EB]">
                    Tambah Postingan Baru
                </h2>
                <p id="modal-post-form-subtitle" class="mt-0.5 text-[12px] text-[#F5F2EB]/55">
                    Publikasikan berita wisata, jadwal event, ulasan, atau tips kunjungan Bogor.
                </p>
            </div>
            <button
                type="button"
                data-close-modal="modal-post-form"
                aria-label="Tutup dialog formulir postingan"
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F2ECE1]/10 bg-[#1B241E] text-[#F5F2EB]/75 transition-colors hover:border-[#F2ECE1]/25 hover:text-[#F5F2EB]"
            >
                <span aria-hidden="true">✕</span>
            </button>
        </div>

        <form
            id="admin-post-crud-form"
            action="{{ route('admin.posts.store') }}"
            method="POST"
            enctype="multipart/form-data"
            class="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4"
        >
            @csrf
            <input type="hidden" id="post-form-method" name="_method" value="POST" disabled>
            <input type="hidden" name="return_status" value="{{ $status }}">
            <input type="hidden" name="return_category" value="{{ $category }}">
            <input type="hidden" name="return_q" value="{{ $search }}">

            <div>
                <label for="post-input-title" class="mb-1.5 block text-[12.5px] font-semibold text-[#F5F2EB]/90">
                    Judul Postingan <span class="text-rose-300">*</span>
                </label>
                <input
                    id="post-input-title"
                    name="title"
                    type="text"
                    required
                    minlength="3"
                    maxlength="255"
                    placeholder="Contoh: Festival Bunga Kebun Raya Bogor Akhir Pekan Ini"
                    class="liquid-glass-input h-11 w-full rounded-xl px-3.5 text-[13.5px]"
                />
            </div>

            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                    <label for="post-input-category" class="mb-1.5 block text-[12.5px] font-semibold text-[#F5F2EB]/90">
                        Kategori <span class="text-rose-300">*</span>
                    </label>
                    <select
                        id="post-input-category"
                        name="category"
                        required
                        class="liquid-glass-input h-11 w-full rounded-xl px-3 text-[13px]"
                    >
                        @foreach($categoryLabels as $catKey => $catText)
                            <option value="{{ $catKey }}" class="bg-[#161D19]">{{ $catText }}</option>
                        @endforeach
                    </select>
                </div>

                <div>
                    <label for="post-input-status" class="mb-1.5 block text-[12.5px] font-semibold text-[#F5F2EB]/90">
                        Status Publikasi <span class="text-rose-300">*</span>
                    </label>
                    <select
                        id="post-input-status"
                        name="status"
                        required
                        class="liquid-glass-input h-11 w-full rounded-xl px-3 text-[13px]"
                    >
                        <option value="published" class="bg-[#161D19]">Tayang (Publik)</option>
                        <option value="draft" class="bg-[#161D19]">Draf (Internal)</option>
                        <option value="hidden" class="bg-[#161D19]">Disembunyikan</option>
                    </select>
                </div>

                <div>
                    <label for="post-input-spot" class="mb-1.5 block text-[12.5px] font-semibold text-[#F5F2EB]/90">
                        Destinasi Terkait
                    </label>
                    <select
                        id="post-input-spot"
                        name="tourist_spot_id"
                        class="liquid-glass-input h-11 w-full rounded-xl px-3 text-[13px]"
                    >
                        <option value="" class="bg-[#161D19]">Umum (Kota Bogor)</option>
                        @foreach($spots as $spot)
                            <option value="{{ $spot->id }}" class="bg-[#161D19]">{{ $spot->name }}</option>
                        @endforeach
                    </select>
                </div>
            </div>

            <div>
                <label for="post-input-content" class="mb-1.5 block text-[12.5px] font-semibold text-[#F5F2EB]/90">
                    Isi Postingan <span class="text-rose-300">*</span>
                </label>
                <textarea
                    id="post-input-content"
                    name="content"
                    rows="6"
                    required
                    minlength="5"
                    maxlength="20000"
                    placeholder="Tulis informasi lengkap, jadwal kegiatan, tips akses, atau ulasan destinasi..."
                    class="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-[13.5px] leading-relaxed"
                ></textarea>
            </div>

            <!-- Upload Gambar + Live Preview & Validasi 2 MB -->
            <div>
                <label for="post-input-image" class="mb-1.5 block text-[12.5px] font-semibold text-[#F5F2EB]/90">
                    Gambar Sampul (Opsional · JPG, PNG, WebP · Maks 2 MB)
                </label>
                <input
                    id="post-input-image"
                    name="image"
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    class="liquid-glass-input block w-full rounded-xl px-3 py-2.5 text-[12.5px] file:mr-3 file:rounded-lg file:border-0 file:bg-[#8FB596]/20 file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-[#A3C4A8] hover:file:bg-[#8FB596]/30"
                />
                <p id="post-image-error" class="mt-1.5 hidden text-[12px] font-medium text-rose-300"></p>

                <div id="post-image-preview-wrap" class="mt-3 hidden overflow-hidden rounded-xl border border-[#F2ECE1]/12 bg-[#111613]">
                    <img
                        id="post-image-preview-img"
                        src=""
                        alt="Pratinjau gambar postingan"
                        class="max-h-52 w-full object-cover object-center"
                    />
                    <div class="flex items-center justify-between gap-2 px-3 py-2 text-[12px] text-[#F5F2EB]/65">
                        <span id="post-image-preview-label" class="truncate">Pratinjau gambar sampul</span>
                        <label id="post-remove-image-wrap" class="hidden inline-flex items-center gap-1.5 text-rose-200">
                            <input type="checkbox" id="post-input-remove-image" name="remove_image" value="1" class="rounded border-rose-400/40 bg-[#161D19]">
                            <span>Hapus gambar saat simpan</span>
                        </label>
                    </div>
                </div>
            </div>

            <div class="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#F2ECE1]/[0.08] pt-4">
                <button
                    type="button"
                    data-close-modal="modal-post-form"
                    class="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#F2ECE1]/15 bg-[#1B241E] px-4 py-2 text-[13px] font-semibold text-[#F5F2EB]/80 transition-colors hover:border-[#F2ECE1]/25 hover:text-[#F5F2EB]"
                >
                    Batal
                </button>
                <button
                    type="submit"
                    id="btn-submit-post-form"
                    class="apple-retro-cta inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2 text-[13.5px] font-bold disabled:opacity-50"
                >
                    <span id="btn-submit-post-label">Simpan Postingan</span>
                </button>
            </div>
        </form>
    </div>
</div>

<!-- Modal 2: Pratinjau Baca Postingan -->
<div
    id="modal-post-preview"
    role="dialog"
    aria-modal="true"
    aria-labelledby="preview-post-title"
    class="fixed inset-0 z-50 hidden items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
>
    <div class="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#F2ECE1]/15 bg-[#151C18] shadow-2xl">
        <div class="flex items-start justify-between gap-3 border-b border-[#F2ECE1]/[0.08] px-5 py-4">
            <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                    <span id="preview-post-category" class="rounded-full border border-[#8FB596]/30 bg-[#8FB596]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#A3C4A8]"></span>
                    <span id="preview-post-status" class="rounded-full border border-[#F2ECE1]/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-[#F5F2EB]/85"></span>
                    <span id="preview-post-spot" class="hidden rounded-full border border-[#C5A868]/30 bg-[#C5A868]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#E2CC96]"></span>
                </div>
                <h2 id="preview-post-title" class="mt-2 text-[18px] font-bold leading-snug text-[#F5F2EB]"></h2>
                <p id="preview-post-meta" class="mt-1 text-[12px] text-[#F5F2EB]/55"></p>
            </div>
            <button
                type="button"
                data-close-modal="modal-post-preview"
                aria-label="Tutup pratinjau postingan"
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F2ECE1]/10 bg-[#1B241E] text-[#F5F2EB]/75 transition-colors hover:border-[#F2ECE1]/25 hover:text-[#F5F2EB]"
            >
                <span aria-hidden="true">✕</span>
            </button>
        </div>

        <div class="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div id="preview-post-image-wrap" class="hidden overflow-hidden rounded-xl border border-[#F2ECE1]/10 bg-[#111613]">
                <img id="preview-post-image" src="" alt="" class="max-h-72 w-full object-cover object-center" />
            </div>
            <div id="preview-post-content" class="whitespace-pre-line text-[14px] leading-relaxed text-[#F5F2EB]/85"></div>
        </div>
    </div>
</div>

<!-- Modal 3: Konfirmasi Hapus Postingan -->
<div
    id="modal-post-delete"
    role="dialog"
    aria-modal="true"
    aria-labelledby="delete-post-modal-title"
    class="fixed inset-0 z-50 hidden items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
>
    <div class="w-full max-w-md rounded-2xl border border-rose-400/25 bg-[#191517] p-5 shadow-2xl">
        <h2 id="delete-post-modal-title" class="text-[17px] font-bold text-[#F5F2EB]">
            Hapus Postingan?
        </h2>
        <p class="mt-2 text-[13px] leading-relaxed text-[#F5F2EB]/70">
            Anda akan menghapus postingan <strong id="delete-post-target-title" class="text-[#F5F2EB]"></strong> beserta file gambarnya secara permanen. Tindakan ini tidak dapat dibatalkan.
        </p>

        <form id="admin-post-delete-form" action="" method="POST" class="mt-5 flex items-center justify-end gap-2.5">
            @csrf
            @method('DELETE')
            <input type="hidden" name="return_status" value="{{ $status }}">
            <input type="hidden" name="return_category" value="{{ $category }}">
            <input type="hidden" name="return_q" value="{{ $search }}">
            <button
                type="button"
                data-close-modal="modal-post-delete"
                class="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#F2ECE1]/15 bg-[#231D20] px-4 py-2 text-[13px] font-semibold text-[#F5F2EB]/85 transition-colors hover:border-[#F2ECE1]/25"
            >
                Batal
            </button>
            <button
                type="submit"
                id="btn-confirm-delete-post"
                class="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-rose-400/35 bg-rose-600/85 px-5 py-2 text-[13px] font-bold text-white transition-colors hover:bg-rose-600"
            >
                Ya, Hapus Permanen
            </button>
        </form>
    </div>
</div>
@endsection

@push('scripts')
<script>
    (function () {
        const STORE_URL = @json(route('admin.posts.store'));
        const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
        const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

        const formModal = document.getElementById('modal-post-form');
        const previewModal = document.getElementById('modal-post-preview');
        const deleteModal = document.getElementById('modal-post-delete');

        const crudForm = document.getElementById('admin-post-crud-form');
        const methodInput = document.getElementById('post-form-method');
        const modalTitle = document.getElementById('modal-post-form-title');
        const submitLabel = document.getElementById('btn-submit-post-label');
        const submitBtn = document.getElementById('btn-submit-post-form');

        const titleInput = document.getElementById('post-input-title');
        const categoryInput = document.getElementById('post-input-category');
        const statusInput = document.getElementById('post-input-status');
        const spotInput = document.getElementById('post-input-spot');
        const contentInput = document.getElementById('post-input-content');
        const imageInput = document.getElementById('post-input-image');
        const imageError = document.getElementById('post-image-error');
        const previewWrap = document.getElementById('post-image-preview-wrap');
        const previewImg = document.getElementById('post-image-preview-img');
        const previewLabel = document.getElementById('post-image-preview-label');
        const removeWrap = document.getElementById('post-remove-image-wrap');
        const removeCheckbox = document.getElementById('post-input-remove-image');

        let activeBlobUrl = null;

        function revokeBlob() {
            if (activeBlobUrl) {
                URL.revokeObjectURL(activeBlobUrl);
                activeBlobUrl = null;
            }
        }

        function openModal(el) {
            if (!el) return;
            el.classList.remove('hidden');
            el.classList.add('flex');
        }

        function closeModal(el) {
            if (!el) return;
            el.classList.add('hidden');
            el.classList.remove('flex');
            if (el === formModal) {
                revokeBlob();
            }
        }

        function resetImageError() {
            if (!imageError) return;
            imageError.textContent = '';
            imageError.classList.add('hidden');
            if (submitBtn) submitBtn.disabled = false;
        }

        function openCreateModal() {
            revokeBlob();
            resetImageError();
            crudForm.action = STORE_URL;
            methodInput.value = 'POST';
            methodInput.disabled = true;
            modalTitle.textContent = 'Tambah Postingan Baru';
            submitLabel.textContent = 'Publikasikan Postingan';

            titleInput.value = '';
            categoryInput.value = 'berita';
            statusInput.value = 'published';
            spotInput.value = '';
            contentInput.value = '';
            imageInput.value = '';
            removeCheckbox.checked = false;
            removeWrap.classList.add('hidden');
            previewWrap.classList.add('hidden');
            previewImg.src = '';

            openModal(formModal);
            setTimeout(() => titleInput.focus(), 40);
        }

        function openEditModal(post) {
            revokeBlob();
            resetImageError();
            crudForm.action = post.update_url;
            methodInput.value = 'PUT';
            methodInput.disabled = false;
            modalTitle.textContent = 'Edit Postingan';
            submitLabel.textContent = 'Simpan Perubahan';

            titleInput.value = post.title || '';
            categoryInput.value = post.category || 'berita';
            statusInput.value = post.status || 'published';
            spotInput.value = post.tourist_spot_id ? String(post.tourist_spot_id) : '';
            contentInput.value = post.content || '';
            imageInput.value = '';
            removeCheckbox.checked = false;

            if (post.image_path) {
                previewImg.src = post.image_path;
                previewLabel.textContent = 'Gambar saat ini';
                previewWrap.classList.remove('hidden');
                removeWrap.classList.remove('hidden');
            } else {
                previewImg.src = '';
                previewWrap.classList.add('hidden');
                removeWrap.classList.add('hidden');
            }

            openModal(formModal);
            setTimeout(() => titleInput.focus(), 40);
        }

        function openPreviewModal(post) {
            document.getElementById('preview-post-category').textContent = post.category_label || post.category || '';
            document.getElementById('preview-post-status').textContent = post.status_label || post.status || '';
            const spotBadge = document.getElementById('preview-post-spot');
            if (post.tourist_spot_name) {
                spotBadge.textContent = post.tourist_spot_name;
                spotBadge.classList.remove('hidden');
            } else {
                spotBadge.classList.add('hidden');
            }
            document.getElementById('preview-post-title').textContent = post.title || '';
            document.getElementById('preview-post-meta').textContent =
                (post.author_name || 'Admin') + ' · ' + (post.date_label || '');
            document.getElementById('preview-post-content').textContent = post.content || '';

            const imgWrap = document.getElementById('preview-post-image-wrap');
            const imgEl = document.getElementById('preview-post-image');
            if (post.image_path) {
                imgEl.src = post.image_path;
                imgEl.alt = post.title || 'Gambar postingan';
                imgWrap.classList.remove('hidden');
            } else {
                imgEl.src = '';
                imgWrap.classList.add('hidden');
            }

            openModal(previewModal);
        }

        function openDeleteModal(post) {
            document.getElementById('delete-post-target-title').textContent = '"' + (post.title || 'Postingan') + '"';
            document.getElementById('admin-post-delete-form').action = post.delete_url;
            openModal(deleteModal);
        }

        document.getElementById('btn-add-post')?.addEventListener('click', openCreateModal);
        document.querySelectorAll('[data-open-create-post]').forEach((btn) => {
            btn.addEventListener('click', openCreateModal);
        });

        document.querySelectorAll('[data-action-edit-post]').forEach((btn) => {
            btn.addEventListener('click', () => {
                try {
                    openEditModal(JSON.parse(btn.getAttribute('data-post') || '{}'));
                } catch {}
            });
        });

        document.querySelectorAll('[data-action-preview-post]').forEach((btn) => {
            btn.addEventListener('click', () => {
                try {
                    openPreviewModal(JSON.parse(btn.getAttribute('data-post') || '{}'));
                } catch {}
            });
        });

        document.querySelectorAll('[data-action-delete-post]').forEach((btn) => {
            btn.addEventListener('click', () => {
                try {
                    openDeleteModal(JSON.parse(btn.getAttribute('data-post') || '{}'));
                } catch {}
            });
        });

        imageInput?.addEventListener('change', (e) => {
            revokeBlob();
            resetImageError();
            const file = e.target.files?.[0];
            if (!file) return;

            if (!ALLOWED_MIME.includes(file.type)) {
                imageError.textContent = 'Format file harus JPG, PNG, atau WebP.';
                imageError.classList.remove('hidden');
                submitBtn.disabled = true;
                imageInput.value = '';
                return;
            }
            if (file.size > MAX_IMAGE_BYTES) {
                imageError.textContent = 'Ukuran gambar maksimal 2 MB. Pilih file lebih kecil.';
                imageError.classList.remove('hidden');
                submitBtn.disabled = true;
                imageInput.value = '';
                return;
            }

            activeBlobUrl = URL.createObjectURL(file);
            previewImg.src = activeBlobUrl;
            previewLabel.textContent = file.name + ' (' + Math.round(file.size / 1024) + ' KB)';
            previewWrap.classList.remove('hidden');
            removeCheckbox.checked = false;
            removeWrap.classList.add('hidden');
        });

        document.querySelectorAll('[data-close-modal]').forEach((btn) => {
            btn.addEventListener('click', () => {
                closeModal(document.getElementById(btn.getAttribute('data-close-modal')));
            });
        });

        [formModal, previewModal, deleteModal].forEach((modalEl) => {
            modalEl?.addEventListener('click', (e) => {
                if (e.target === modalEl) closeModal(modalEl);
            });
        });

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            [formModal, previewModal, deleteModal].forEach((modalEl) => {
                if (modalEl && !modalEl.classList.contains('hidden')) {
                    closeModal(modalEl);
                }
            });
        });
    })();
</script>
@endpush
