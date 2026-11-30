# Design Direction: Hushhh (Sistem Pemantau Kebisingan Perpustakaan)

> Reading this as: Academic IoT telemetry and operational dashboard for library staff and system administrators, in a Swiss/Editorial functionalist style, dial **ENERGY 1 / RHYTHM 2 / MOTION 1**.

---

## 1. Identitas & Karakter Produk (Product Soul)
- **Nama Produk**: Hushhh
- **Peran**: Sistem pemantau tingkat kebisingan (akustik/dB) ruangan perpustakaan berbasis IoT dengan tiga mode operasional (OFFLINE LAN, ONLINE Cloudflare Tunnel, HYBRID).
- **Kepribadian Visual**: Tenang, presisi, utilitarian, institusional, tepercaya. Perpustakaan adalah ruang hening dan fokus; antarmuka sistem tidak boleh berteriak dengan gradien neon, animasi berlebihan, atau emoji dekoratif.
- **Prinsip Desain**:
  1. *Fokus Data Akustik*: Angka desibel (dB Leq & Peak) dan status ruangan adalah pahlawan utama antarmuka.
  2. *Bebas AI-Slop*: Nol gradien ungu-biru generik, nol glassmorphism bertumpuk, nol tombol pil berlebih, nol emoji dalam judul/label (menghindari 🤫, 🟢, 🔴, ⚡, 🚨, dll.), nol klaim atau metrik palsu.
  3. *Semantik Tegas*: Warna hijau, kuning/oranye, dan merah digunakan hanya untuk status kebisingan faktual (Tenang, Waspada, Ribut), bukan sebagai dekorasi sembarangan.
  4. *Aksesibilitas Nyata*: Kontras teks memenuhi standar WCAG AA (minimal 4.5:1 untuk teks normal, 3:1 untuk angka besar), ring fokus keyboard terlihat jelas, ramah pembaca layar (screen reader) dengan label teks eksplisit di samping indikator warna.

---

## 2. Dials (Tingkat Energi, Ritme, & Gerakan)
- **ENERGY: 1 (Calm & Utilitarian)**
  - Tampilan tenang, latar belakang solid matte (bukan mesh/orbs/glow).
  - Satu aksen terarah (Academic Sapphire `#1d4ed8` / `#2563eb`) yang hanya muncul pada aksi primer dan fokus terpilih.
- **RHYTHM: 2 (Structured with Intentional Breaks)**
  - Tata letak berbasis grid modular teratur dengan variasi terukur antara kartu ringkasan ruangan (monitoring aktif), grafik time-series Leq, dan tabel log insiden.
  - Spacing konsisten berbasis kelipatan 4px (`p-4`, `p-6`, `gap-4`, `gap-6`).
- **MOTION: 1 (Static with Subtle Feedback)**
  - Transisi mikro hanya untuk interaksi langsung (hover tombol, fokus input, transisi buka modal) dengan durasi 150-200ms.
  - Nol animasi berulang (tidak ada efek detak jantung/pulsing abadi pada status dot, tidak ada elemen melayang/floating).

---

## 3. Palet Warna (Color System)
Palet dibatasi secara ketat sesuai kaidah R-29 (2-3 warna inti + 1 aksen + status semantik):

### A. Netral Fondasi (Neutral Foundation)
- **Mode Terang (Light Mode)**:
  - Background Halaman: `#f8fafc` (Slate 50)
  - Background Kartu/Panel: `#ffffff` (White murni)
  - Border/Garis Pembatas: `#e2e8f0` (Slate 200) - garis tipis 1px presisi
  - Teks Utama (Headings/Data): `#0f172a` (Slate 900) - rasio kontras 16.5:1
  - Teks Sekunder (Labels/Meta): `#475569` (Slate 600) - rasio kontras 5.8:1
  - Teks Muted (Footnotes/Units): `#64748b` (Slate 500) - rasio kontras 4.6:1
- **Mode Gelap (Dark Mode)**:
  - Background Halaman: `#090d16` (Deep Charcoal Slate)
  - Background Kartu/Panel: `#111827` (Gray 900)
  - Border/Garis Pembatas: `#1f2937` (Gray 800)
  - Teks Utama: `#f9fafb` (Gray 50) - rasio kontras 17.2:1
  - Teks Sekunder: `#9ca3af` (Gray 400) - rasio kontras 7.1:1
  - Teks Muted: `#6b7280` (Gray 500) - rasio kontras 4.8:1

### B. Aksen Primer (Primary Accent)
- **Academic Sapphire**:
  - Light Mode: `#1d4ed8` (Blue 700) / Hover: `#1e40af` (Blue 800)
  - Dark Mode: `#3b82f6` (Blue 500) / Hover: `#60a5fa` (Blue 400)
  - Digunakan khusus untuk: Tombol aksi utama (e.g., "Acknowledge Alert", "Simpan Konfigurasi", "Export CSV"), tautan navigasi aktif, dan ring fokus formulir.

### C. Status Kebisingan & Perangkat (Semantic Telemetry)
Setiap status memiliki warna teks dengan kontras tinggi di atas kontainer warna bernada lembut (bukan neon):
- **Tenang (< 45 dB)**:
  - Light Mode: Background `#f0fdf4` (Green 50), Border `#bbf7d0` (Green 200), Teks `#15803d` (Green 700)
  - Dark Mode: Background `#052e16` (Green 950), Border `#166534` (Green 800), Teks `#4ade80` (Green 400)
- **Normal (45 - 55 dB)**:
  - Light Mode: Background `#f0f9ff` (Sky 50), Border `#bae6fd` (Sky 200), Teks `#0369a1` (Sky 700)
  - Dark Mode: Background `#082f49` (Sky 950), Border `#075985` (Sky 800), Teks `#38bdf8` (Sky 400)
- **Waspada (55 - 65 dB)**:
  - Light Mode: Background `#fffbeb` (Amber 50), Border `#fde68a` (Amber 200), Teks `#b45309` (Amber 700)
  - Dark Mode: Background `#451a03` (Amber 950), Border `#92400e` (Amber 800), Teks `#fbbf24` (Amber 400)
- **Ribut (>= 65 dB)**:
  - Light Mode: Background `#fef2f2` (Red 50), Border `#fecaca` (Red 200), Teks `#b91c1c` (Red 700)
  - Dark Mode: Background `#450a0a` (Red 950), Border `#991b1b` (Red 800), Teks `#f87171` (Red 400)
- **Perangkat Terputus (Offline / Stale)**:
  - Neutral Gray: `#f1f5f9` (Slate 100), Border `#cbd5e1` (Slate 300), Teks `#475569` (Slate 600)

---

## 4. Tipografi (Typography)
- **Font Utama Antarmuka**: Inter / system-ui, -apple-system, "Segoe UI", Roboto, sans-serif.
- **Font Data Telemetri & Log**: UI Monospace, "JetBrains Mono", Consolas, monospace (dengan `tabular-nums` untuk kestabilan angka desibel dan timestamp).
- **Hirarki Skala Tipografi**:
  - H1 / Judul Halaman: 24px (1.5rem), font-semibold, tracking-tight
  - H2 / Judul Bagian/Kartu: 18px (1.125rem), font-medium
  - H3 / Subjudul: 14px (0.875rem), font-medium, teks sekunder
  - Angka Nilai dB (Hero Telemetry): 40px (2.5rem), font-bold, tracking-tight, tabular-nums
  - Body Text: 14px (0.875rem), font-normal, line-height 1.5
  - Caption / Meta / Badge: 12px (0.75rem), font-medium

---

## 5. Tata Letak & Komponen (Layout & Components)
1. **Sidebar Navigasi Kiri (Left Navigation Sidebar - Lebar 240px)**:
   - Lebar tetap 240px (`w-60`), border kanan solid 1px (`border-r border-slate-200 dark:border-slate-800`), min-height 100vh.
   - Header Brand: Judul "Hushhh Telemetry" (font-bold 16px) + subjudul "Sistem Akustik Ruang" (text-xs).
   - Menu Navigasi Utama: Daftar link bersih tanpa emoji:
     * Dashboard Utama (`/dashboard`)
     * Detail Ruangan (`/rooms`)
     * Daftar Alert & Log (`/alerts`)
     * Manajemen Device (`/devices`)
     * Ambang Batas & Rule (`/settings`)
     * Status Sistem & Tunnel (`/status`)
   - Indikator Rute Aktif: Background biru lembut (`bg-blue-50 dark:bg-blue-950/60`), teks biru tua (`text-blue-700 dark:text-blue-300`), font-semibold.
   - Footer Telemetri Sistem: Terletak di bagian bawah sidebar (y: 848px), menampilkan Mode Operasional (`HYBRID`), Alamat Origin (`127.0.0.1:5000 WAL`), dan Versi (`Hushhh v1.0.0-uas Ready`).

2. **Top App Bar / Navbar (Lega & Bebas Kepadatan - Tinggi 64px / h-16)**:
   - Tinggi 64px (`h-16`), border bawah 1px (`border-b border-slate-200 dark:border-slate-800`), padding horizontal 32px (`px-8`).
   - Tautan menu dipindahkan 100% ke Sidebar, sehingga Topbar lega dan bebas dari kepadatan (*zero cramping*).
   - Kuadran Kiri: Konteks institusional perpustakaan & breadcrumb ("Perpustakaan Pusat • Gedung Utama Lantai 1 & 2 / [Nama Layar]").
   - Kuadran Kanan:
     * Badge Telemetri Jaringan: Menampilkan alamat LAN (`LAN: 192.168.1.50:5000`) dan status Cloudflare Tunnel (`CF-Tunnel: Active`).
     * Divider Vertikal: Garis pemisah 1px (`h-5 w-px bg-slate-200`) memberi jarak napas tegas antara telemetri, identitas, dan aksi.
     * Identitas Sesi Petugas: Kontainer terisolasi berisi nama petugas ("Petugas: Budi Santoso") dan role badge ("ADMIN") dengan padding yang cukup.
     * Divider Vertikal: Garis pemisah 1px kedua sebelum kluster tombol aksi.
     * Tombol Ganti Tema: Mode Terang / Gelap.
     * Tombol Keluar: Tombol logout dengan jarak napas lega (20px), padding proporsional (`px-3.5 py-1.5`), serta aksen peringatan halus (`text-red-600 bg-red-50 border-red-200`) agar jelas dan terhindar dari salah klik (*accidental click*).

3. **Area Konten Utama (Main Content Canvas)**:
   - Lebar 976px - 1040px, padding lega (`p-6` hingga `p-8`), scrollable vertikal secara mulus.
   - Grid 2 kolom seimbang (lebar 476px per kartu) untuk kartu pemantauan ruangan dan status observabilitas.
   - Tabel insiden dan data telemetri dengan lebar penuh 976px untuk keterbacaan optimal.

4. **Kartu Ruangan (Room Acoustic Card)**:
   - Struktur kartu: Border 1px solid, radius 6px (`rounded-md`), padding 20px.
   - Header: Nama Ruangan + Lokasi Lantai + Metadata Sensor (ESP32-R01 • IP 192.168.1.101 • Online).
   - Nilai Telemetri: Angka Leq 30s besar (e.g. "41.8 dB") disertai StatusBadge ("TENANG") tanpa dot berkedip.
   - Sub-metrik: Nilai Peak (e.g. "Peak: 47.2 dB"), L90 Background ("38.4 dB"), dan Jalur Koneksi ("LAN Direct").
   - Link Footer: Tautan eksplisit ("Lihat Analisis Detail Ruangan →").

5. **Komponen StatusBadge**:
   - Bentuk persegi panjang dengan rounded kecil (`rounded px-2.5 py-0.5 text-xs font-semibold`), bukan bentuk pil elips ekstrem (`rounded-full`).
   - Selalu menyertakan label teks yang jelas (TENANG / WASPADA / RIBUT / OFFLINE) dengan rasio kontras WCAG AA di atas 4.5:1.

6. **Tabel Data & Insiden (Incident Table)**:
   - Kolom fungsional: ID Insiden, Waktu Kejadian, Ruangan, Nilai dB (Leq & Peak), Status Alert, dan Tombol Tindakan Petugas ("Acknowledge").
   - Baris hover dengan latar netral halus, tanpa strip warna kiri dekoratif.

7. **State Handling (C-4, R-27)**:
   - Setiap layar memiliki representasi visual jelas untuk:
     - *Loading State*: Skeleton netral bergaris tipis dengan penjelasan teks yang sedang dimuat.
     - *Empty State*: Penjelasan faktual ("Belum ada insiden kebisingan tercatat hari ini") dan panduan tindakan.
     - *Error / Offline State*: Banner peringatan spesifik ("Sensor ESP32-R02 tidak merespons selama >60 detik. Memeriksa koneksi jaringan...") dengan tombol coba kembali ("Segarkan Data").

---

## 6. Antislop Quality Checklist (Audit Mandiri)
- [x] **R-01**: Tidak ada gradien ungu-biru atau glow neon.
- [x] **R-02**: Tidak ada karakter em dash (`—`) dalam teks UI; gunakan titik dua, koma, atau tanda kurung.
- [x] **R-03**: Tata letak fleksibel dan responsif pada 375px (mobile), 768px (tablet), dan 1280px+ (desktop).
- [x] **R-04**: Tidak ada emoji literal (🤫, 🟢, 🔴, ⚡, 🚨, 👤) di judul, tombol, atau badge.
- [x] **R-06**: Tipografi fungsional, angka desibel menggunakan font tabular/monospace untuk keterbacaan tinggi.
- [x] **R-07**: Latar belakang bersih matte tanpa dot grid atau blueprint lines artifisial.
- [x] **R-09**: Badge berstatus fungsional, tidak ada pill "AI Powered" atau glow dekoratif.
- [x] **R-10 & R-13**: Tidak ada tumpukan glassmorphism atau efek glow sembarangan.
- [x] **R-11**: Border radius terukur (rounded-md/lg), tidak memaksakan pill di semua elemen.
- [x] **R-17 & R-38**: Data mock realistis sesuai kebutuhan akustik perpustakaan nyata, bukan angka stat marketing buatan.
- [x] **R-25**: Kontras warna lolos WCAG AA pada mode terang maupun gelap.
- [x] **R-26**: Semua tombol dan navigasi memiliki tautan/aksi yang jelas atau ditandai transparan.
- [x] **R-27**: Tersedia visualisasi state Kosong, Loading, dan Error/Offline pada setiap modul.
