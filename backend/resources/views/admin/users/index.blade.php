@extends('layouts.admin')

@section('title', 'Manajemen Pengguna')

@section('content')
@php
    $currentAdminId = auth()->id();
    $roleTabs = [
        'Semua' => 'Semua Pengguna',
        'admin' => 'Admin',
        'user' => 'Penjelajah',
    ];
@endphp

<section class="space-y-7">
    <!-- 1. Compact Metric Strip: Statistik Pengguna 1 Baris -->
    <div
        id="admin-users-metric-strip"
        aria-label="Ringkasan statistik pengguna"
        class="grid grid-cols-2 overflow-hidden rounded-2xl border border-[#F2ECE1]/[0.07] bg-[#161D19] md:grid-cols-4"
    >
        <div class="border-b border-r border-[#F2ECE1]/[0.07] px-5 py-4 md:border-b-0">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Total Pengguna</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['total'] }}</span>
                <span class="text-[12px] font-medium text-[#F5F2EB]/50">akun</span>
            </p>
        </div>

        <div class="border-b border-[#F2ECE1]/[0.07] px-5 py-4 md:border-b-0 md:border-r">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Akun Admin</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['admins'] }}</span>
                <span class="text-[12px] font-medium text-[#C5A868]">pengelola</span>
            </p>
        </div>

        <div class="border-r border-[#F2ECE1]/[0.07] px-5 py-4">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Penjelajah</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['explorers'] }}</span>
                <span class="text-[12px] font-medium text-[#8FB596]">wisatawan</span>
            </p>
        </div>

        <div class="px-5 py-4">
            <span class="block text-[11.5px] font-medium tracking-wide text-[#F5F2EB]/50">Aktivitas &amp; Rute</span>
            <p class="mt-1.5 flex items-baseline gap-1.5">
                <span class="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#F5F2EB]">{{ $stats['communityTotal'] }}</span>
                <span class="text-[12px] font-medium text-[#F5F2EB]/50">kontribusi</span>
            </p>
        </div>
    </div>

    <!-- 2. Toolbar Pencarian & Filter Peran -->
    <div class="space-y-4">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <form action="{{ route('admin.users.index') }}" method="GET" class="flex w-full items-center gap-2 sm:max-w-md">
                @if($role !== 'Semua')
                    <input type="hidden" name="role" value="{{ $role }}">
                @endif
                <div class="relative min-w-0 flex-1">
                    <label for="admin-users-search" class="sr-only">Cari nama, username, atau email pengguna</label>
                    <input
                        id="admin-users-search"
                        type="search"
                        name="q"
                        value="{{ $search }}"
                        placeholder="Cari nama, username, atau email..."
                        class="h-11 w-full rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] pl-10 pr-10 text-[13.5px] text-[#F5F2EB] placeholder:text-[#F5F2EB]/40 transition-colors focus:border-[#8FB596]/55 focus:bg-[#19211C] focus:outline-none"
                    />
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#F5F2EB]/45">
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    @if($search !== '')
                        <a
                            href="{{ route('admin.users.index', $role !== 'Semua' ? ['role' => $role] : []) }}"
                            aria-label="Hapus pencarian pengguna"
                            class="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#F5F2EB]/55 transition-colors hover:bg-white/[0.06] hover:text-[#F5F2EB]"
                        >
                            <span aria-hidden="true">✕</span>
                        </a>
                    @endif
                </div>
                <button
                    type="submit"
                    class="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-[#F2ECE1]/10 bg-[#161D19] px-4 text-[13px] font-semibold text-[#F5F2EB]/85 transition-colors hover:border-[#F2ECE1]/20 hover:bg-[#1D2621] hover:text-[#F5F2EB] active:scale-[0.98]"
                >
                    Cari
                </button>
            </form>

            @if(!$users->isEmpty())
                <p class="text-[12px] font-medium text-[#F5F2EB]/50">
                    Menampilkan <span class="font-mono tabular-nums text-[#F5F2EB]/85">{{ $users->firstItem() }}–{{ $users->lastItem() }}</span> dari <span class="font-mono tabular-nums text-[#F5F2EB]/85">{{ $users->total() }}</span> pengguna
                </p>
            @endif
        </div>

        <div class="border-b border-[#F2ECE1]/[0.08]">
            <nav aria-label="Filter peran pengguna" class="no-scrollbar -mb-px flex items-center gap-2.5 overflow-x-auto pr-5">
                @foreach($roleTabs as $roleKey => $roleLabel)
                    @php
                        $isActive = $role === $roleKey;
                        $count = $roleCounts[$roleKey] ?? 0;
                        $tabQuery = array_filter([
                            'role' => $roleKey !== 'Semua' ? $roleKey : null,
                            'q' => $search !== '' ? $search : null,
                        ]);
                    @endphp
                    <a
                        href="{{ route('admin.users.index', $tabQuery) }}"
                        data-role-tab="{{ $roleKey }}"
                        aria-current="{{ $isActive ? 'page' : 'false' }}"
                        class="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-[13px] transition-colors {{ $isActive ? 'border-[#8FB596] font-semibold text-[#F5F2EB]' : 'border-transparent font-medium text-[#F5F2EB]/55 hover:border-[#F2ECE1]/20 hover:text-[#F5F2EB]/90' }}"
                    >
                        <span>{{ $roleLabel }}</span>
                        <span class="font-mono text-[11.5px] tabular-nums {{ $isActive ? 'text-[#8FB596]' : 'text-[#F5F2EB]/40' }}">{{ $count }}</span>
                    </a>
                @endforeach
            </nav>
        </div>
    </div>

    <!-- 3. Daftar Pengguna Responsif (Kartu Rapi Mobile -> Baris Terstruktur Desktop) -->
    @if($users->isEmpty())
        <div class="flex flex-col items-center justify-center rounded-2xl border border-[#F2ECE1]/[0.07] bg-[#161D19] px-6 py-14 text-center">
            <p class="text-[15px] font-semibold text-[#F5F2EB]">Tidak ada pengguna yang cocok</p>
            <p class="mt-1.5 max-w-sm text-[13px] text-[#F5F2EB]/55">
                Coba ubah kata kunci pencarian atau pilih filter Semua Pengguna.
            </p>
            <a
                href="{{ route('admin.users.index') }}"
                class="mt-5 inline-flex min-h-[44px] items-center rounded-xl border border-[#F2ECE1]/15 bg-[#1D2621] px-5 text-[13px] font-semibold text-[#F5F2EB] transition-colors hover:bg-[#243029]"
            >
                Reset Filter
            </a>
        </div>
    @else
        <div class="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl border border-[#F2ECE1]/[0.07] bg-[#161D19]">
            @foreach($users as $user)
                @php
                    $isSelf = (int) $user->id === (int) $currentAdminId;
                    $isUserAdmin = $user->isAdmin();
                    $isLastAdmin = $isUserAdmin && ($adminCount ?? 0) <= 1;
                    $initials = strtoupper(mb_substr(trim((string) $user->name), 0, 1)) ?: 'U';
                @endphp
                <article
                    data-user-row-id="{{ $user->id }}"
                    class="flex flex-col gap-4 p-4 transition-colors hover:bg-[#1A231E]/60 sm:p-5 lg:flex-row lg:items-center lg:justify-between"
                >
                    <div class="flex min-w-0 items-center gap-3.5">
                        <div class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#F2ECE1]/12 bg-[#1D2721] text-[14px] font-bold text-[#F5F2EB]">
                            @if(!empty($user->avatar))
                                <img
                                    src="{{ $user->avatar }}"
                                    alt="{{ $user->name }}"
                                    width="44"
                                    height="44"
                                    loading="lazy"
                                    onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"
                                    class="h-full w-full object-cover object-top"
                                />
                                <span style="display:none" class="h-full w-full items-center justify-center">{{ $initials }}</span>
                            @else
                                <span>{{ $initials }}</span>
                            @endif
                        </div>

                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                                <h2 class="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-[#F5F2EB]">
                                    {{ $user->name }}
                                </h2>
                                <span class="rounded-md px-2 py-0.5 text-[11px] font-semibold {{ $isUserAdmin ? 'bg-[#C5A868]/18 text-[#DFAA63]' : 'bg-[#8FB596]/15 text-[#A3C4A8]' }}">
                                    {{ $isUserAdmin ? 'Admin' : 'Penjelajah' }}
                                </span>
                                @if($isSelf)
                                    <span class="rounded-md bg-white/[0.08] px-2 py-0.5 text-[10.5px] font-medium text-[#F5F2EB]/75">
                                        Akun Anda
                                    </span>
                                @endif
                            </div>

                            <p class="mt-0.5 truncate text-[12.5px] text-[#F5F2EB]/60">
                                {{ $user->email }}
                                @if($user->username)
                                    <span class="text-[#F5F2EB]/35"> · </span><span>&#64;{{ $user->username }}</span>
                                @endif
                            </p>

                            <div class="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] text-[#F5F2EB]/50">
                                <span class="tabular-nums">{{ $user->custom_routes_count }} rute</span>
                                <span class="tabular-nums">{{ $user->saved_activities_count }} tersimpan</span>
                                <span class="tabular-nums">{{ $user->activity_posts_count }} postingan</span>
                                <span class="tabular-nums">{{ $user->followers_count }} pengikut</span>
                                @if($user->created_at)
                                    <span>Bergabung {{ $user->created_at->format('d M Y') }}</span>
                                @endif
                            </div>
                        </div>
                    </div>

                    <div class="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
                        @if($isSelf)
                            <span class="inline-flex min-h-[40px] items-center rounded-xl border border-[#F2ECE1]/10 bg-white/[0.03] px-3.5 text-[12px] font-medium text-[#F5F2EB]/45">
                                Terlindungi (Sesi Aktif)
                            </span>
                        @else
                            <form
                                action="{{ route('admin.users.update-role', $user->id) }}"
                                method="POST"
                                data-confirm-role-form
                                data-user-name="{{ $user->name }}"
                                data-next-role="{{ $isUserAdmin ? 'user' : 'admin' }}"
                            >
                                @csrf
                                @method('PATCH')
                                <input type="hidden" name="role" value="{{ $isUserAdmin ? 'user' : 'admin' }}">
                                <input type="hidden" name="return_role" value="{{ $role }}">
                                <input type="hidden" name="return_q" value="{{ $search }}">
                                <button
                                    type="submit"
                                    @if($isLastAdmin) disabled title="Tidak dapat menurunkan admin terakhir" @endif
                                    class="inline-flex min-h-[40px] items-center justify-center rounded-xl border px-3.5 text-[12.5px] font-semibold transition-colors active:scale-[0.98] disabled:opacity-45 {{ $isUserAdmin ? 'border-[#C5A868]/25 bg-[#C5A868]/10 text-[#E5C98B] hover:bg-[#C5A868]/18' : 'border-[#8FB596]/25 bg-[#1D2621] text-[#F5F2EB]/90 hover:bg-[#243029]' }}"
                                >
                                    {{ $isUserAdmin ? 'Turunkan ke User' : 'Jadikan Admin' }}
                                </button>
                            </form>

                            <form
                                action="{{ route('admin.users.destroy', $user->id) }}"
                                method="POST"
                                data-confirm-delete-user
                                data-user-name="{{ $user->name }}"
                            >
                                @csrf
                                @method('DELETE')
                                <input type="hidden" name="return_role" value="{{ $role }}">
                                <input type="hidden" name="return_q" value="{{ $search }}">
                                <button
                                    type="submit"
                                    @if($isLastAdmin) disabled title="Tidak dapat menghapus admin terakhir" @endif
                                    class="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-rose-300/15 bg-rose-500/10 px-3.5 text-[12.5px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 hover:text-rose-100 active:scale-[0.98] disabled:opacity-45"
                                >
                                    Hapus
                                </button>
                            </form>
                        @endif
                    </div>
                </article>
            @endforeach
        </div>

        @if($users->hasPages())
            <div class="pt-2">
                {{ $users->links() }}
            </div>
        @endif
    @endif
</section>

<!-- Modal Konfirmasi Aksi Pengguna (Role / Hapus) -->
<div
    id="admin-user-confirm-overlay"
    class="fixed inset-0 z-[1200] hidden items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-labelledby="admin-user-confirm-title"
>
    <div class="w-full max-w-sm rounded-3xl border border-[#F2ECE1]/12 bg-[#161D19] p-6 text-[#F5F2EB] shadow-2xl">
        <h3 id="admin-user-confirm-title" class="text-[17px] font-bold tracking-[-0.015em] text-[#F5F2EB]">
            Konfirmasi Tindakan
        </h3>
        <p id="admin-user-confirm-desc" class="mt-2 text-[13px] leading-relaxed text-[#F5F2EB]/70"></p>
        <div class="mt-6 flex items-center gap-2.5">
            <button
                type="button"
                id="btn-cancel-user-action"
                class="min-h-[44px] flex-1 rounded-xl border border-[#F2ECE1]/12 bg-[#1D2621] text-[13px] font-semibold text-[#F5F2EB]/90 transition-colors hover:bg-[#25312A]"
            >
                Batal
            </button>
            <button
                type="button"
                id="btn-confirm-user-action"
                class="min-h-[44px] flex-1 rounded-xl bg-[#F2ECE1] text-[13px] font-bold text-[#141A14] transition-colors hover:bg-[#E7DFD1]"
            >
                Ya, Lanjutkan
            </button>
        </div>
    </div>
</div>
@endsection

@push('scripts')
<script>
document.addEventListener('DOMContentLoaded', function () {
    const overlay = document.getElementById('admin-user-confirm-overlay');
    const titleEl = document.getElementById('admin-user-confirm-title');
    const descEl = document.getElementById('admin-user-confirm-desc');
    const cancelBtn = document.getElementById('btn-cancel-user-action');
    const confirmBtn = document.getElementById('btn-confirm-user-action');
    let pendingForm = null;

    function closeModal() {
        pendingForm = null;
        if (overlay) {
            overlay.classList.add('hidden');
            overlay.classList.remove('flex');
        }
    }

    function openModal(title, desc, isDanger, form) {
        pendingForm = form;
        if (titleEl) titleEl.textContent = title;
        if (descEl) descEl.textContent = desc;
        if (confirmBtn) {
            confirmBtn.className = isDanger
                ? 'min-h-[44px] flex-1 rounded-xl bg-rose-500 text-[13px] font-bold text-white transition-colors hover:bg-rose-400'
                : 'min-h-[44px] flex-1 rounded-xl bg-[#F2ECE1] text-[13px] font-bold text-[#141A14] transition-colors hover:bg-[#E7DFD1]';
        }
        if (overlay) {
            overlay.classList.remove('hidden');
            overlay.classList.add('flex');
        }
    }

    document.querySelectorAll('[data-confirm-role-form]').forEach((form) => {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = form.getAttribute('data-user-name') || 'pengguna ini';
            const nextRole = form.getAttribute('data-next-role');
            const label = nextRole === 'admin' ? 'Admin' : 'Penjelajah (User)';
            openModal(
                'Ubah Peran Pengguna?',
                `Akun "${name}" akan diubah perannya menjadi ${label}.`,
                false,
                form
            );
        });
    });

    document.querySelectorAll('[data-confirm-delete-user]').forEach((form) => {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = form.getAttribute('data-user-name') || 'pengguna ini';
            openModal(
                'Hapus Akun Pengguna?',
                `Akun "${name}" beserta sesi aktifnya akan dihapus permanen dari database.`,
                true,
                form
            );
        });
    });

    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
    if (confirmBtn) {
        confirmBtn.addEventListener('click', () => {
            if (pendingForm) pendingForm.submit();
        });
    }
    if (overlay) {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && pendingForm) closeModal();
    });
});
</script>
@endpush
