# Changelog

Semua perubahan penting pada proyek **SIG Wisata Sabah Bogor** didokumentasikan di file ini.

Format changelog mengikuti standar [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [1.6.0] - 2026-12-02

### Added
- **Fitur Interaksi Sosial Bergaya Instagram pada Halaman Aktivitas (`ActivitiesPage.jsx`, `ActivityDetailModal.jsx`, `ActivitySocialController.php`, `VectorIcons.jsx`, `i18n.js`, `routes/api.php`)**:
  - Menambahkan action bar di bagian bawah setiap kartu postingan (tab **Kamu** & **Komunitas**) dengan nuansa dark-mode hijau gelap:
    - **Like** (`POST /api/activities/{id}/like`): Ikon hati dengan counter jumlah like, *optimistic UI update* (rollback otomatis bila gagal), serta proteksi 1 like per user per postingan.
    - **Comment & Nested Reply** (`GET/POST /api/activities/{id}/comments`): Modal detail postingan & komentar bertingkat (*indented replies*) dengan tombol **"Balas"** per komentar, indikator target balasan di atas input, sanitasi anti-XSS, serta penghitungan counter otomatis.
    - **Share**: Salin tautan spesifik postingan (`/activities?post={id}`) ke clipboard dengan toast *"Tautan berhasil disalin"*, dukungan *Web Share API* pada perangkat sentuh mobile, serta *deep-link* otomatis membuka modal postingan saat tautan dibuka.
- **Sistem Notifikasi Interaksi Sosial & Badge Lonceng (`SocialNotification.php`, `ActivitySocialController.php`, `NotificationDrawer.jsx`, `ActivitiesPage.jsx`)**:
  - Memicu pembuatan record di tabel `notifications` secara otomatis saat pengguna lain menyukai (`like`), mengomentari (`comment`), atau membalas komentar (`reply`) — dengan pengecualian tidak membuat notifikasi untuk aksi terhadap postingan/komentar sendiri.
  - Menampilkan badge merah jumlah notifikasi belum dibaca pada ikon lonceng kanan atas, polling latar belakang, daftar notifikasi interaktif di `NotificationDrawer`, penandaan sudah dibaca (`PATCH /api/notifications/{id}/read` dengan proteksi anti-IDOR & `PATCH /api/notifications/read-all`), serta navigasi langsung ke postingan terkait saat diklik.
- **Kontrol Moderasi Admin (`ActivitySocialController.php`, `ActivityPostController.php`, `ActivitiesPage.jsx`, `ActivityDetailModal.jsx`)**:
  - Menampilkan menu kontrol titik tiga khusus pengguna dengan `role === 'admin'` pada **seluruh kartu postingan** untuk aksi **Sematkan / Lepas Sematan** (`is_pinned`), **Sembunyikan / Tampilkan** (`is_hidden`), dan **Hapus Postingan** (dialog konfirmasi dengan pembersihan file gambar, likes, komentar, dan notifikasi terkait).
  - Menyediakan tombol hapus komentar (`DELETE /api/activities/{postId}/comments/{commentId}`) untuk pemilik komentar maupun Admin guna moderasi komentar spam/kasar.
- **Skema Database Sosial & Otomasi Ekspor/Sinkronisasi Destinasi (`2026_12_02_000001_create_activity_social_interactions_tables.php`, `PostLike.php`, `PostComment.php`, `SocialNotification.php`, `ExportTouristSpots.php`, `SyncTouristSpots.php`, `README.md`)**:
  - Menambahkan tabel `post_likes` (unique constraint `(post_id, user_id)`), `post_comments` (dengan `parent_comment_id` nullable), `notifications`, serta kolom `is_pinned` dan `is_hidden` pada `activity_posts`.
  - Menambahkan perintah Artisan `php artisan spots:export` dan `php artisan spots:sync` (`composer db-sync`) serta panduan singkat sinkronisasi 71 destinasi wisata dan aset gambar di `backend/public/images/` pasca `git pull`.
- **Kontrol Smooth Zoom (`+` / `-`) & Pengujian Otomatis (`LocateControl.jsx`, `ActivitySocialInteractionsTest.php`, `TouristSpotExportAndSeedTest.php`)**:
  - Menambahkan tombol kontrol Zoom In (`+`) dan Zoom Out (`-`) pada panel kontrol kanan peta dengan animasi `zoomTo` (*cubic ease-out*) dan akumulasi klik cepat.
  - Menambahkan feature test PHPUnit untuk interaksi sosial (like/unlike, nested reply, notifikasi, anti-IDOR, moderasi admin) serta ekspor & seeder destinasi wisata (total 38 tes PHPUnit, 380 assertions lulus).

### Changed
- **Optimasi Interaksi & Gesture Peta Seperti Google Maps (`MapContainer.jsx`, `MapController.jsx`, `TouristMarkersLayer.jsx`, `useMapControls.js`, `index.css`)**:
  - Melonggarkan `BOGOR_MAX_BOUNDS` ke `[[106.45, -6.88], [107.15, -6.32]]` agar zoom ke titik kursor/jari dan luncuran *inertia* tidak tertarik paksa ke tengah layar pada laptop maupun tablet landscape.
  - Mengaktifkan *two-finger pan* halus di trackpad laptop (berbasis `requestAnimationFrame` tanpa membajak *mouse scroll-wheel* maupun *pinch-to-zoom* trackpad), kalibrasi sensitivitas zoom (`scrollZoom`, `touchZoomRotate`), `dragPan` dengan *inertia* halus (`deceleration: 1750`, `maxSpeed: 1900`), `touch-action: none` + `overscroll-behavior: none` pada kontainer peta, `map.stop()` saat klik pin/cluster agar respons instan, serta menghapus `ResizeObserver` duplikat.
- **Penonaktifan Auto-On Live Traffic (`MapContainer.jsx`, `TrafficLayer.jsx`)**:
  - Mengubah status awal (*default state*) Live Traffic menjadi nonaktif (`false`) saat peta pertama kali dimuat baik di halaman Explore maupun Navigasi, serta menghapus layer & source `traffic-tiles` saat dimatikan agar benar-benar bebas request API TomTom saat idle.
- **Penyempurnaan Empty State Aktivitas, Label Kategori `Alam`, & Seeder Idempoten (`ActivitiesPage.jsx`, `ActivityPost.php`, `ActivityPostController.php`, `TouristSpotSeeder.php`, `i18n.js`, `admin/spots/*.blade.php`)**:
  - Memperbarui tampilan *empty state* tab **Kamu** dan **Komunitas** dengan animasi maskot mengambang halus (`.sabah-mascot-float`) dan ajakan berbagi melalui tombol `+ Post`.
  - Menyederhanakan label tampilan kategori `Alam & Curug` menjadi **`Alam`** (`Nature` pada EN) di seluruh UI tanpa mengubah nilai ID atau logika filter.
  - Memperbarui `TouristSpotSeeder` agar menyinkronkan 71 destinasi secara idempoten dari `tourist_spots.geojson` dan memperkaya respons `GET /api/activities` dengan `likes_count`, `comments_count`, `is_liked`, `is_pinned`, serta `is_hidden`.

### Fixed
- **Perbaikan UI Overlap Tombol "End Trip" pada `/navigate` (`MapContainer.jsx`)**:
  - Menaikkan posisi vertikal tombol mengambang `#btn-akhiri-perjalanan` secara responsif (`+92px` mobile, `+108px` tablet `md`, `+114px` desktop `lg` ditambah `env(safe-area-inset-bottom, 0px)`) pada `z-[620]` agar berada `~18–20px` di atas bilah navigasi bawah (`BottomNav`, `z-[600]`) tanpa menempel atau bertumpuk.
- **Perbaikan Bug Modal "Posting Foto Perjalanan" Tertutup Saat Mengetik & Layout Layar (`GlassModal.jsx`, `ActivitiesPage.jsx`)**:
  - Memperbaiki *focus-stealing bug* di `GlassModal` dengan menyimpan `onClose` di ref (sehingga mengetik di input tidak lagi memindahkan fokus ke tombol tutup `X` dan menutup modal saat menekan Spasi/Enter), menambahkan proteksi backdrop `e.target === e.currentTarget`, `e.preventDefault()`, dan `type="button"` pada tombol non-submit.
  - Merender `GlassModal` via `createPortal(..., document.body)` dengan ruang backdrop lega (`p-4 sm:p-6 md:p-8`) serta batas tinggi `max-h-[85vh] overflow-y-auto` agar proporsional di semua layar.
  - Menghapus sisa data uji dummy `QA Tester & Bogor!` dari tabel `activity_posts` agar feed awal bersih (`[]`).

### Removed
- **Penghapusan Fitur Artikel / Artikel & Info (`ActivitiesPage.jsx`, `TouristDetailPage.jsx`, `App.jsx`, `i18n.js`, `MascotWritingAnimation.tsx`, `AdminPostController.php`, `AdminPostWebController.php`, `Post.php`, `admin/posts/`, `layouts/admin.blade.php`, `routes/web.php`, `routes/api.php`)**:
  - Menghapus seluruh tab **Artikel & Info**, modal pembaca artikel, artikel terkait destinasi, menu admin **Kelola Postingan**, beserta controller, model, view, rute, dan test khusus artikel agar halaman Aktivitas terfokus pada tab **Kamu** dan **Komunitas**.

---

## [1.5.0] - 2026-11-30

### Added
- **TomTom Orbis Live Traffic Khusus 6 Kecamatan Kota Bogor (`TrafficLayer.jsx`, `BogorBoundaryLayer.jsx`, `LocateControl.jsx`, `MapContainer.jsx`, `Front end/.env.example`)**:
  - Menambahkan lapisan lalu lintas langsung (*Direct Frontend*) ke CDN TomTom Orbis Traffic Flow Raster Tiles (`apiVersion=1`, `style=light`, `tileSize=256`, `minzoom: 13`, `maxzoom: 17`, `bounds: [106.7300, -6.6800, 106.8600, -6.5100]`) lengkap dengan tombol toggle dan legenda status (*Lancar*, *Padat*, *Macet*).
  - Menetapkan status default Live Traffic **nonaktif** pada halaman *Explore*/*For You* (hemat kuota API) dan **otomatis aktif** saat memasuki mode *Navigate*, dengan kontrol toggle manual di kedua mode.
  - Menambahkan **Inverted Polygon Mask** (`bogor-outside-mask`) berbasis GeoJSON batas administratif Kota Bogor tepat di atas layer traffic sehingga garis lalu lintas dan fokus visual terpotong presisi hanya pada wilayah 6 kecamatan Kota Bogor (Bogor Tengah, Bogor Utara, Bogor Selatan, Bogor Timur, Bogor Barat, dan Tanah Sareal) tanpa meluber ke Dramaga, Parung, Depok, Sentul, maupun Sukaraja.
- **Sinkronisasi Wisata OpenStreetMap Overpass API (`AdminTouristSpotController.php`, `admin/spots/index.blade.php`, `routes/web.php`)**:
  - Menambahkan endpoint pratinjau dan impor wisata Kota Bogor dari Overpass API (`GET /admin/spots/osm-preview`, `POST /admin/spots/osm-import`) beserta modal pratinjau **Sync OpenStreetMap** di dashboard Admin, lengkap dengan mirror fallback, filter poligon batas Kota Bogor, deteksi duplikat otomatis, dan transaksi database atomik.
- **Modul CRUD & Moderasi Kelola Postingan Admin (`2026_11_30_000001_create_posts_table.php`, `Post.php`, `AdminPostController.php`, `AdminPostWebController.php`, `layouts/admin.blade.php`, `admin/posts/index.blade.php`, `ActivitiesPage.jsx`, `TouristDetailPage.jsx`)**:
  - Menambahkan tabel `posts`, endpoint publik (`GET /api/posts`, `GET /api/posts/{slugOrId}` khusus status `published`), serta API dan antarmuka dashboard Admin **Kelola Postingan** (`/admin/posts`, `/api/admin/posts*`) dengan 4 strip metrik (*Total*, *Tayang*, *Draf*, *Disembunyikan*), filter status/kategori, modal tambah/edit dengan pratinjau gambar sampul, pratinjau baca, toggle cepat Tayang/Sembunyikan, dan konfirmasi hapus.
  - Menampilkan artikel berstatus `published` pada tab **Artikel & Info** di halaman Aktivitas serta bagian **Berita, Event & Tips Terkait** pada halaman Detail Destinasi lengkap dengan modal pembaca artikel.
- **Pilih Titik Awal di Peta & Pencarian Lokasi Asal Navigasi (`NavigationOriginBar.jsx`, `MapContainer.jsx`, `RouteMetrics.jsx`)**:
  - Menambahkan mode **Pilih Titik Awal di Peta** (*crosshair click*) serta input pencarian lokasi keberangkatan (mencakup titik transit utama Kota Bogor dan seluruh daftar destinasi) pada halaman `/navigate` agar pengguna PC/laptop tanpa GPS tetap mendapatkan rute OSRM akurat mengikuti jalan raya.
- **Banner Prompt "Install Aplikasi" Maskot & Navigasi Kembali Profil (`MascotInstallBanner.jsx`, `BackButton.jsx`, `useSafeBack.js`, `ProfilePage.jsx`)**:
  - Menambahkan banner pemasangan PWA interaktif dengan maskot Rusa Tutul lintas perangkat (ID/EN) serta tombol panah kembali dengan *fallback history* yang aman pada halaman Profil dan sub-halaman.
- **Pengujian Otomatis Fitur Terbaru (`LiveTrafficAndOsmImportTest.php`, `AdminPostManagementTest.php`, `AdminAndSavedActivityUpgradeTest.php`)**:
  - Menambahkan tes PHPUnit untuk sinkronisasi OSM Overpass, RBAC/XSS/validasi gambar/isolasi publik modul Kelola Postingan, serta konfirmasi penonaktifan proxy traffic backend (total 35 tes PHPUnit lulus).

### Changed
- **Optimasi Persistent Map & WebGL Clustering (`App.jsx`, `MapContainer.jsx`, `TouristMarkersLayer.jsx`, `vite.config.js`)**:
  - Menjadikan kanvas MapLibre GL **persisten (*Keep-Alive*)** lintas tab agar tidak memuat ulang style saat berpindah halaman.
  - Mengonversi 70+ marker destinasi dari elemen HTML DOM menjadi **MapLibre GeoJSON Source + Symbol/Circle Layer** WebGL dengan clustering GPU native dan sprite pin kategori 2x.
  - Menonaktifkan otomatis ekstrusi bangunan 3D (`building-3d`) saat mode navigasi, menambahkan debounce `250ms` pada event viewport, serta menerapkan `React.lazy()`/`Suspense` dan `loading="lazy"` untuk aset non-kritis.
- **Perbaikan Layout `/saved` Layar Lebar & Tablet Landscape (`SavedActivitiesPage.jsx`, `BottomNav.jsx`)**:
  - Merombak tampilan `/saved` pada Laptop (`>= 1024px`) dan Tablet Landscape (`768px-1023px`) menjadi tata letak 2 kolom proporsional `4:8` (`max-w-7xl`) dengan strip 3 metrik, tab filter kategori cepat + pencarian lokal, kartu destinasi dinamis dengan aksi cepat (*Lihat di Peta*, *Detail*, *Hapus*), *Empty State* interaktif dua CTA, tooltip aksi kanan atas, dan proporsi floating dock bawah yang selaras.
- **Pembaruan Kategori Wisata & Split Hero "Jelajah Cepat Destinasi" (`ForYouPage.jsx`, `InteractivePhotoStack.jsx`, `categories.js`, `i18n.js`)**:
  - Memperbarui pill filter kategori di Explore dan Admin agar mencakup **Taman Kota** dan **Rekreasi & Wahana** (ID/EN), serta mengubah tampilan *Jelajah Cepat Destinasi* pada layar landscape dan desktop menjadi *Split Hero Card* 2 kolom sambil mempertahankan tampilan mobile portrait.
- **Penguncian Kamera Peta Kota Bogor (`MapContainer.jsx`)**:
  - Mengunci `maxBounds` peta pada `[[106.7150, -6.6950], [106.8750, -6.4950]]` dengan `minZoom: 11` agar kamera tidak bergeser terlalu jauh keluar wilayah Kota Bogor.

### Fixed
- **Urutan Layer MapLibre (`beforeId`) & Z-Index Kontrol Peta (`TrafficLayer.jsx`, `BogorBoundaryLayer.jsx`, `MapContainer.jsx`, `LocateControl.jsx`, `index.css`)**:
  - Mengunci urutan layer `traffic-layer` agar selalu menempel tepat di atas badan jalan dan berada di bawah `bogor-outside-mask`, batas wilayah, garis rute navigasi biru (`navigation-route-*`), bangunan 3D, label nama jalan/tempat, dan pin wisata.
  - Mengisolasi kanvas peta pada `relative isolate z-0` serta menaikkan tumpukan tombol kontrol peta dan legenda traffic ke `z-[850]` (di bawah HUD navigasi `z-[900]` dan tombol Akhiri Perjalanan `z-[1000]`) sehingga tidak pernah tertumpuk marker atau kanvas peta.
- **Stabilisasi State Pemuatan `/saved` (`SavedActivitiesPage.jsx`)**:
  - Memperbaiki pembaruan `savedLoadState` agar *Empty State* tampil langsung tanpa tertahan pada tampilan skeleton ketika data rencana perjalanan masih kosong.

### Security
- **Hardening Modul Kelola Postingan (`AdminPostController.php`, `AdminPostWebController.php`)**:
  - Menegakkan RBAC khusus admin, sanitasi teks anti-XSS (menghapus blok `<script>`/`<style>` dan tag HTML), validasi unggahan gambar ketat (`mimes:jpg,jpeg,png,webp`, maks `2 MB`), isolasi endpoint publik hanya untuk postingan `published`, serta penghapusan aman file gambar fisik berbasis validasi `realpath()`.

### Removed
- **Penonaktifan Proxy Backend Traffic Tiles (`backend/routes/api.php`, `TrafficTileController.php`)**:
  - Menghapus route proxy `GET /api/traffic-tiles/{z}/{x}/{y}` setelah pemuatan Live Traffic beralih ke *Direct Frontend* CDN TomTom Orbis agar tidak membebani server PHP lokal.

---

## [1.4.0] - 2026-11-28

### Added
- **Notifikasi & Konfirmasi Maskot Terpadu:** Menambahkan komponen notifikasi toast dan modal konfirmasi animasi maskot untuk status simpan berhasil, filter belum tersimpan, konfirmasi hapus data wisata, serta konfirmasi logout admin.
- **Animasi Interaktif Lintas Perangkat:** Menambahkan *micro-interactions* berbasis *spring physics*, efek *scroll-reveal* halus pada daftar kartu wisata di halaman Explore, serta dukungan interaksi gestur sentuh (mobile) dan hover/drag (tablet & desktop).
- **Aksi Cepat Mulai Perjalanan:** Menambahkan tombol langsung **Mulai** pada kartu *preview* pin peta agar pengguna dapat memulai navigasi tanpa harus membuka halaman detail terlebih dahulu.
- **Penyambungan Garis Rute Presisi:** Menambahkan segmen garis putus-putus (*last-mile connector*) yang menghubungkan titik ujung jalan raya langsung tepat ke pusat ikon pin lokasi tujuan.

### Changed
- **Redesign UI Halaman Admin, Saved, & Custom Routes:** Merombak tampilan agar lebih modern, bersih, dan bergaya aplikasi *native* dengan mengurangi garis bingkai kaku serta menyederhanakan kartu statistik menjadi strip metrik ringkas.
- **Lokalisasi Penuh Bilingual (ID / EN):** Menyelesaikan translasi bahasa Indonesia dan Inggris secara menyeluruh di seluruh halaman (*Explore*, *For You*, *Navigation*, *Saved*, *Activity*, *Place Detail*, *Admin*, dan *Bottom Navigation*).
- **Perbaikan Spacing & Layout Responsif:** Memperlebar jarak vertikal dan horizontal antar-kartu populer serta daftar tujuan wisata di halaman Explore, dan menyesuaikan kanvas peta agar tampil layar penuh (*full-screen*) di tablet maupun desktop.
- **Pembaruan Label Kategori Wisata:** Memperbaiki kategori destinasi taman kota non-air terjun (seperti Kebun Raya Bogor) agar lebih akurat.

### Removed
- **Pembersihan Jalur Navigasi Peta:** Menghapus jalur alternatif dan simulasi segmen warna kemacetan agar navigasi fokus pada satu rute utama yang bersih, akurat, dan bebas jalur memutar.
- **Penyederhanaan Kartu & Profil:** Menghapus tombol *Buka di Google Maps* pada halaman detail wisata, menghapus badge *Active Explorer* pada halaman profil, serta membersihkan duplikasi tombol Edit & Hapus pada kartu wisata Admin.
- **Optimasi Build PWA:** Membersihkan sisa *asset* hasil *build* lama di folder publik dan menghapus file `manifest.webmanifest` tidak terpakai sehingga ukuran *precache* Service Worker menyusut drastis menjadi ~2,2 MB.

---

## [1.3.0] - 2026-11-26

### Added
- **Identitas Visual & Ikon Aplikasi `SABAH.png` (`index.html`, `manifest.json`, `vite.config.js`, `android/app/src/main/res/mipmap-*`, `admin.blade.php`, `login.blade.php`)**:
  - Mengganti favicon browser (`icon`, `shortcut icon`) dan `apple-touch-icon` dengan `/SABAH.png` pada aplikasi utama maupun panel Admin.
  - Memperbarui ikon PWA (`pwa-192x192.png`, `pwa-512x512.png`, dan `/SABAH.png`) serta seluruh 15 aset launcher icon Android Capacitor (`ic_launcher`, `ic_launcher_round`, `ic_launcher_foreground` pada `mipmap-mdpi` s/d `mipmap-xxxhdpi`) di atas warna latar hijau hutan gelap `#161D15`.
- **Animasi Intro Logo SABAH pada Modal Login (`LoginModal.jsx`)**:
  - Mengganti ikon kompas dengan emblem `/SABAH.png` (`w-20 h-20 rounded-2xl`) disertai animasi intro berdurasi `~2.4 detik` (`cubic-bezier(0.22, 1, 0.36, 1)`): trace jalur lengkung `S` peta, kemunculan pin lokasi & cincin radar, *glow pulse* hijau-emas, pembentukan penuh logo dengan sapuan kilau diagonal (*specular sheen*), serta *fade-in stagger* bertahap untuk judul dan input form di bawahnya (mulai detik ke `1.55–2.02`).
- **Dukungan PWA Standalone & Komponen `ResponsiveSidebar` 2-State (`manifest.json`, `index.html`, `ResponsiveSidebar.jsx`)**:
  - Menambahkan konfigurasi PWA `display: "standalone"` dan meta viewport `viewport-fit=cover` untuk tampilan layar penuh di perangkat mobile.
  - Menambahkan komponen `ResponsiveSidebar.jsx` berbasis `framer-motion` dengan floating sidebar dark glassmorphism di desktop dan draggable bottom sheet 2 posisi (`expanded` & `minimized`) di mobile, lengkap dengan auto-minimize saat pengguna berinteraksi dengan peta atau mengklik marker wisata.
- **Penyimpanan Notifikasi Terfilter (`Front end/src/utils/notifications.js`)**:
  - Menambahkan pengelola notifikasi terpusat dengan *allowlist* ketat untuk 4 kategori aktivitas penting: status keberhasilan aksi (`success`), penambahan rute kustom baru (`route`), aktivitas sosial (`social`), dan penyimpanan tempat wisata ke daftar Tersimpan (`favorite`).
- **Validasi Spasial Senyap & Karantina Koordinat (`SpatialBoundaryService.php`, `SpatialQuarantine.php`, `config/gis.php`, `SilentSpatialValidationTest.php`)**:
  - Menambahkan mekanisme *silent spatial validation* (Point-in-Polygon ray-casting terhadap batas wilayah Bogor) yang otomatis mengarahkan input koordinat di luar batas ke tabel `spatial_quarantines` tanpa memunculkan error mentah ke klien.

### Changed
- **Penyaringan Pemicu Notifikasi (`NotificationDrawer.jsx`, `App.jsx`, `ActivitiesPage.jsx`, `SavedActivitiesPage.jsx`, `CustomRoutePage.jsx`, `ProfilePage.jsx`)**:
  - Menghapus pembuatan notifikasi otomatis `"Baru dilihat / Riwayat jelajah"` (`recentSlugs`) saat pengguna sekadar membuka detail tempat wisata.
  - Menghubungkan pemicu notifikasi hanya pada aksi nyata: menyimpan destinasi favorit, membuat/menghapus rute kustom, mengikuti pengguna atau membagikan cerita komunitas, serta menyimpan aktivitas dan memperbarui foto profil.
- **Pengayaan Foto & Proporsi Gambar Wisata (`scrape_wisata.js`, `TouristCard.jsx`, `TouristList.jsx`, `TouristDetailPage.jsx`, `SafeImage.jsx`, `imageHelper.js`)**:
  - Memperbarui foto nyata dan galeri untuk 80 destinasi wisata Kota Bogor serta menyeragamkan rasio thumbnail (`aspect-[16/10]`), hero detail (`h-64 md:h-80 object-cover`), dan lightbox (`max-h-[80vh] max-w-[90vw] object-contain`).
- **Standardisasi Port Backend `8001` (`Front end/.env`, `vite.config.js`, `api.js`, `backend/.env`, `config/*.php`, `composer.json`, `README.md`, `PRD.md`)**:
  - Menyeragamkan URL pengembangan backend Laravel ke `http://127.0.0.1:8001` beserta konfigurasi proxy Vite dan CORS `http://localhost:5173`.

### Fixed
- **Tampilan Full-Screen (`100dvh`) & Lebar Penuh Edge-to-Edge Bottom Sheet Mobile (`ResponsiveSidebar.jsx`, `TouristList.jsx`, `SearchBar.jsx`, `MapContainer.jsx`, `LocateControl.jsx`, `index.css`)**:
  - Mengunci wrapper `html`, `body`, `#root`, `<main>`, dan peta OpenFreeMap ke `w-full h-[100dvh]` dengan `ResizeObserver` tanpa ruang kosong di tepi layar HP.
  - Menghapus celah horizontal dan celah atas pada bottom sheet mobile sehingga panel melebar penuh (`left-0 right-0 w-full`), kotak pencarian melebar penuh dengan padding dalam `px-4`, dan posisi `expanded` naik penuh ke `top: 0` (`100dvh`, `rounded-none`) menutupi atribusi peta dengan rapi.
  - Memisahkan area *drag handle* (`shrink-0`) dari daftar wisata (`overflow-y-auto flex-1`) di dalam kontainer `overflow-hidden` agar kartu dan gambar tidak bocor melewati batas atas panel saat di-scroll.
- **Tata Letak Modal Notifikasi di Atas Bottom Navbar (`NotificationDrawer.jsx`)**:
  - Merender modal notifikasi melalui `createPortal(..., document.body)` dengan batas bawah `pb-24` dan tinggi maksimum `max-h-[calc(100dvh-120px)]` agar berhenti tepat di atas floating bottom navigation bar.
  - Mengubah struktur modal menjadi `flex flex-col overflow-hidden` dengan header `"Notifikasi"` dan footer tetap diam (`shrink-0`), serta membungkus daftar kartu di dalam kontainer `flex-1 min-h-0 overflow-y-auto overscroll-contain pb-4` agar item paling bawah tetap dapat di-scroll dan terbaca utuh.

---

## [1.2.0] - 2026-11-22

### Added
- **Dokumentasi & Bukti Blackbox Testing (`docs/qa-report/`)**: Menambahkan laporan `docs/qa-report/LAPORAN-BLACKBOX-TESTING.md` (`29` skenario `BB-01` s/d `BB-29`, pass rate `100%` dengan `0` console error) beserta `31` tangkapan layar bukti visual di `docs/qa-report/screenshots/`.
- **Mikro-Animasi Marker Peta & Kartu Sidebar (`MapMarker.jsx`, `MarkerClusterGroup.jsx`, `TouristCard.jsx`, `TouristList.jsx`, `categories.js`, `index.css`)**:
  - Efek hover pin wisata `scale(1.15)` dengan elevasi `translateY(-3px)`, transisi spring `cubic-bezier(0.34, 1.56, 0.64, 1)`, peningkatan `z-index` saat hover/active, *bounce/pop* saat diklik, gelombang *pulse ring* ganda berwarna kategori pada dasar pin, serta offset popup per-anchor.
  - Efek hover kartu sidebar (`200ms ease-out`, `-translate-y-0.5`, bayangan & ring aksen tema, thumbnail `scale-105` dalam `overflow-hidden`), *tactile press* `active:scale-[0.98]`, badge status `Aktif di peta`, serta sinkronisasi dua arah (Sidebar <-> Peta termasuk auto-scroll kartu terpilih).
- **Guard Spasial pada Seeder (`TouristSpotSeeder.php`)**: Menambahkan pengecekan polygon `bogor_boundary.geojson` (`isInsideBogorBoundary()`) saat seeding GeoJSON dan CSV agar tidak memasukkan destinasi di luar Kota Bogor.

### Changed
- **Kalibrasi Koordinat Destinasi (`database.sqlite`, `tourist_spots.geojson`, `Front end/src/data/tourists.json`)**: Memperbarui koordinat *Lawang Surya Kencana* (`lawang-surya-kencana`) ke `-6.60327, 106.79891` secara serentak pada tabel `tourist_spots`, embedded JSON rute `custom_routes` (`cr-kuliner`), file GeoJSON backend, dan `tourists.json` frontend.
- **Kalkulasi Jarak Rute Custom & Sinkronisasi Build (`SavedActivityController.php`, `CustomRoutePage.jsx`, `backend/public/`)**: Menyempurnakan perhitungan jarak per segmen rute custom serta membangun ulang aset production Vite ke `backend/public/`.

### Fixed
- **Bug Marker Drift saat Zoom (`MapMarker.jsx`, `MarkerClusterGroup.jsx`, `UserLocationMarker.jsx`, `AdminLocationPickerMap.jsx`, `index.css`)**: Menghapus properti `transform` dan `transition: all` pada elemen root marker yang dikelola MapLibre, menggunakan `anchor: 'bottom'` / `'center'` dengan `subpixelPositioning: true`, serta mengisolasi animasi pada child container internal.
- **Estimasi Rute Navigasi & Rating Transit (`RoutingMachine.jsx`, `MapContainer.jsx`, `MapPopup.jsx`, `RouteMetrics.jsx`)**: Menambahkan fallback koordinat Pusat Kota Bogor saat GPS ditolak/timeout agar kalkulasi estimasi waktu dan jarak tidak tertahan di `"Menghitung..."`, serta menormalkan tampilan rating valid pada popup *Lokasi transit*.
- **Pemuatan Gambar Destinasi (`SafeImage.jsx`, `imageHelper.js`)**: Mengatasi URL blob rusak dan memperbaiki fallback foto destinasi Bogor (termasuk *Istana Kepresidenan Bogor*) agar seluruh gambar termuat normal (`broken: 0`).
- **Interaksi Klik Kartu & Marker (`App.jsx`, `useMapControls.js`)**: Memastikan klik pertama pada kartu sidebar Explore maupun marker peta langsung memunculkan popup destinasi dengan tombol `Detail >`.
- **Aksesibilitas Banner Alert (`App.jsx`)**: Mencegah komponen `aside[role="alert"]` ter-render atau fokus-able di DOM ketika tidak dalam kondisi error koneksi.
- **Stabilitas Halaman Komunitas, Tersimpan, & Profil (`ActivitiesPage.jsx`, `SavedActivitiesPage.jsx`, `ForYouPage.jsx`, `ProfilePage.jsx`)**: Memperbaiki validasi modal kosong, persistensi rute custom & status follow, serta kontrol otorisasi postingan/profil.

### Removed
- **Pembersihan Data Wisata di Luar Batas Kota Bogor (Point-in-Polygon)**:
  - **SQLite (`backend/database/database.sqlite`)**: Menghapus `6` destinasi yang terdeteksi berada di luar polygon `bogor_boundary.geojson` (*Jbound Geo Edu Park*, *Curug Leuwi Hejo*, *Curug Nangka*, *Kopi Daong*, *Situ Panjang*, dan *Kebun Raya Residence Sports Club*) beserta pengecekan orphan relasi (`saved_activities`, `custom_routes`), menyisakan **80 destinasi** di dalam Kota Bogor.
  - **Dataset Seeder & Frontend**: Menghapus `13` baris luar/Kabupaten Bogor pada `backend/database/data/tourist_spots_additional.csv` (tersisa `113` baris data), `2` entri pada `backend/database/data/tourist_spots_additional.sql`, serta `4` destinasi luar Kota Bogor pada `Front end/src/data/tourists.json` (tersisa `8` item).

---

## [1.1.0] - 2026-11-21

### Added
- **RBAC Role Pengguna (`users.role`)**: Menambahkan migrasi `2026_11_21_000001_add_role_to_users_table` untuk kolom `role` terindeks (default `'user'`) beserta backfill akun admin, helper `User::isAdmin()`, serta memperbarui `AdditionalPagesSeeder`.
- **Middleware Admin (`EnsureUserIsAdmin`)**: Menambahkan middleware alias `'admin'` pada `backend/bootstrap/app.php` untuk membatasi akses administrator pada API maupun web panel.
- **Endpoint Auth Baru**: Menambahkan `POST /api/auth/logout` (pencabutan token Sanctum aktif) dan `POST /api/auth/google/exchange` (*one-time exchange* `oauth_code` menjadi Bearer token Sanctum).
- **Konfigurasi CORS Terdedikasi (`backend/config/cors.php`)**: Mem-parsing origin dari env `FRONTEND_URL` (dengan fallback `APP_URL`) dan mengaktifkan `'supports_credentials' => true`.
- **Template & Aturan Ignore Repositori**: Menambahkan `Front end/.env.example`, `.gitignore` di root repositori (mengabaikan `.env`, `.env.*`, serta file/folder AI agents lokal `auditor.md`, `.agents/`, `.claude/`, `.cursor/`), dan mendokumentasikan `FRONTEND_URL` pada `backend/.env.example`.
- **Manajemen Token & Auto-Logout Global Frontend (`Front end/src/utils/api.js`)**: Menambahkan helper `getAuthToken`, `setAuthToken`, `getStoredUser`, `setStoredUser`, `clearAuthStorage`, `buildApiUrl`, penyisipan otomatis header `Authorization: Bearer <token>`, serta event global `sabah:auth-expired` saat status `401`/`403`.
- **Automated Security Test Suite**: Menambahkan `backend/tests/Feature/SecurityHardeningTest.php` yang menguji autentikasi, rate limiting, RBAC API/Admin web, proteksi IDOR, validasi upload file & `ImageCompressor`, anti path traversal media, serta alur Google OAuth code exchange (10 tests, 103 assertions lolos).

### Changed
- **Autentikasi Sanctum Penuh (`AuthController`)**: `login()` kini mewajibkan `password` (`required|string`), memverifikasi `Hash::check()`, dan menerbitkan token Sanctum Bearer. `register()` menetapkan role default `'user'` serta menerbitkan token Sanctum. `currentUser()` mengembalikan `$request->user()`.
- **Proteksi Rute Backend (`routes/api.php` & `routes/web.php`)**:
  - Endpoint mutasi wisata (`POST|PUT|PATCH|DELETE /api/tourists*`) kini dilindungi `['auth:sanctum', 'admin']`.
  - Grup panel admin web (`/admin*`) dilindungi `['auth', 'admin']`; `AdminAuthController` memakai guard `'web'` secara eksplisit dan menolak login non-admin.
  - Seluruh endpoint user/aktivitas/rute privat (`/api/auth/current-user`, `/api/auth/logout`, `/api/auth/update-avatar`, `/api/users/{usernameOrId}/follow`, `GET|POST /api/saved-activities`, `POST /api/custom-routes`, `POST /api/activities`, `DELETE /api/activities/{id}`) kini dilindungi `auth:sanctum`.
- **Alur Autentikasi & URL Dinamis Frontend**:
  - `App.jsx` mengganti pembacaan `?auth_data=` menjadi pertukaran `?oauth_code=` ke `POST /api/auth/google/exchange` (aman terhadap React `StrictMode`), memvalidasi sesi lewat `/api/auth/current-user`, dan mengganti URL hardcode `http://localhost:8000/admin` dengan `buildApiUrl('/admin')`.
  - `LoginModal.jsx` mewajibkan input kata sandi di mode login, menyimpan Sanctum Bearer token ke `localStorage`, dan menyertakan `origin` pada URL redirect Google OAuth.
  - `SavedActivitiesPage.jsx`, `CustomRoutePage.jsx`, `ActivitiesPage.jsx`, dan `ProfilePage.jsx` diselaraskan menggunakan `apiFetch` ber-token tanpa menyertakan payload identitas (`user_id`/`email`/`user_name`) yang dapat dipalsukan.
- **Kompatibilitas Composer PHP 8.4.0 (`backend/composer.json` & `composer.lock`)**: Mengunci `"laravel/socialite": "^5.0"` (dari `*`), menambahkan `"platform": { "php": "8.4.0" }`, serta memperbarui lockfile & dependensi vendor agar kompatibel dengan runtime PHP `8.4.0`.
- **Pembaruan Dokumentasi**: Menyelaraskan `PRD.md` dan `README.md` dengan arsitektur MapLibre GL 3D, Sanctum Bearer Token, Google OAuth Exchange, RBAC, serta setup lokal terbaru.

### Security
- **Penutupan Auth Bypass**: Menghapus fallback email `'ambalingham@gmail.com'`, *master password* `'password123'`, dan fallback auto-login klien tanpa kredensial.
- **Pembersihan Tracking File Sensitif Git**: Menghapus `Front end/.env` serta file AI agent/skills lokal dari indeks Git (`git rm --cached`) tanpa menghapus file fisiknya di mesin lokal.
- **Penutupan Celah IDOR & Kebocoran Data Pribadi**: `SavedActivityController` dan `ActivityPostController` mengambil kepemilikan data murni dari `$request->user()->id`; `ActivityPostController::destroy()` menolak penghapusan (`403`) kecuali oleh pemilik sah atau admin; `AuthController::userProfile()` menggunakan `$request->user('sanctum')` dan menyembunyikan field `email` saat diakses pengguna lain atau publik; pesan error exception mentah di `toggleFollow()` diganti dengan logging server.
- **Rate Limiting Endpoint Autentikasi**: Memasang limiter terisolasi `throttle:5,1,login`, `throttle:5,1,register`, `throttle:5,1,admin_login`, serta `throttle:10,1` pada `/api/auth/google/exchange`.
- **Hardening Upload Gambar & Anti Path Traversal**: `ActivityPostController::store()` memvalidasi `'image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:10240'` dan menghapus fallback penyimpanan string URL mentah. `ImageCompressor::compressAndSave()` memvalidasi file dengan `@getimagesize()`, menolak format tak didukung, menghapus fallback `$file->move()`/`copy()` tanpa validasi, dan melempar exception bila file bukan gambar valid. Endpoint `/api/media/{filename}` menormalkan `basename()` dan memverifikasi `realpath()` berada di dalam `public_path('images')`.
- **Pencegahan Open Redirect Google OAuth**: `GoogleAuthController` memvalidasi origin `redirect()` dan `callback()` terhadap whitelist `FRONTEND_URL`/`APP_URL`, mengenkripsi parameter `state` dengan `Crypt::encryptString()`, dan menukar *one-time* `oauth_code` (hash SHA-256) alih-alih mengirim JSON user pada URL.

### Fixed
- **Crash Runtime Capacitor (`Front end/src/utils/api.js`)**: Mendefinisikan konstanta `DEFAULT_REMOTE_BACKEND` yang sebelumnya terkomentar sehingga mencegah `ReferenceError` pada build native Capacitor.
- **Atomisitas Transaksi Database**: Membungkus operasi `create`/`update` bersama `updateSpatialPoint()` di `TouristSpotController` dan `AdminTouristSpotController` dengan `DB::transaction()` (serta meneruskan error SQL spasial pada `pgsql`/`mysql` agar memicu *rollback*), dan menambahkan validasi `'place_ids.*' => 'integer|exists:tourist_spots,id'` di `SavedActivityController::storeCustomRoute()`.
- **Sinkronisasi Guard Admin Web (`AdminAuthController`)**: Menetapkan `Auth::guard('web')` secara eksplisit agar autentikasi panel admin tidak terbentur *default guard switching* (`RequestGuard::attempt does not exist`).
- **Reliabilitas UI & Memori Frontend**: Menambahkan verifikasi `res.ok` serta *rollback state* UI pada operasi *optimistic update* di `ActivitiesPage`, `SavedActivitiesPage`, `CustomRoutePage`, dan `ProfilePage`, memperbarui `localStorage` saat avatar profil berubah, membersihkan `URL.revokeObjectURL()` setelah unggah avatar, serta memperbaiki pemanggilan conditional hook `useMatch` di `App.jsx`.
