# PERENCANAAN PROYEK SISTEM PEMANTAU KEBISINGAN RUANGAN PERPUSTAKAAN (TUGAS UAS)
## DOKUMEN TAHAP A - BAGIAN 1 SAMPAI 4

---

## 1. Ringkasan, Ruang Lingkup & Glosarium

### 1.1 Latar Belakang
Perpustakaan perguruan tinggi merupakan sarana vital pembelajaran yang menuntut suasana hening dan kondusif bagi civitas akademika. Kebisingan yang melebihi batas kenyamanan sering kali terjadi akibat obrolan tak terkontrol, panggilan telepon, atau aktivitas kelompok tanpa disadari oleh para pengunjung. Penertiban manual oleh petugas perpustakaan sering kali tidak efektif karena petugas tidak dapat memantau setiap sudut ruangan secara terus-menerus dan terhambat oleh sifat penilaian kebisingan yang subyektif.

Untuk mengatasi permasalahan tersebut secara objektif, dirancang **Sistem Pemantau Kebisingan Ruangan Perpustakaan Berbasis IoT (Internet of Things)**. Sistem ini memanfaatkan mikrokontroler ESP32 dan sensor mikrofon digital untuk mengukur tingkat tekanan suara (Sound Pressure Level dalam desibel / dB), memprosesnya secara matematis (RMS dan Leq), mengirimkannya ke server backend Python/Flask, serta menampilkannya secara *real-time* di dashboard web. Apabila tingkat kebisingan melampaui batas ambang yang ditentukan dalam durasi tertentu, sistem secara otomatis mengirimkan peringatan (alert) ke petugas perpustakaan melalui bot Telegram.

### 1.2 Rumusan Masalah
1. Bagaimana mengukur tingkat kebisingan ruangan perpustakaan secara objektif dan kontinu menggunakan perangkat IoT berbiaya terjangkau?
2. Bagaimana merancang arsitektur server backend tunggal yang dapat beroperasi stabil dalam tiga mode: **OFFLINE** (jaringan LAN lokal tanpa internet), **ONLINE** (akses publik aman via Cloudflare Tunnel), dan **HYBRID** (akses LAN dan internet aktif simultan pada satu server dan satu database)?
3. Bagaimana mengimplementasikan firmware tunggal pada ESP32 yang fleksibel beralih mode offline/online hanya melalui konfigurasi variabel URL tanpa perubahan kode program?
4. Bagaimana merancang antarmuka dashboard responsif dengan Tailwind CSS lokal yang bebas ketergantungan CDN eksternal agar tetap berfungsi penuh di jaringan terisolasi?

### 1.3 Tujuan & Manfaat
- **Tujuan Proyek:**
  - Mengembangkan prototipe sistem pemantauan kebisingan berbasis ESP32 dan Flask yang modular, andal, dan siap didemokan untuk evaluasi UAS.
  - Menerapkan arsitektur zero-external-dependency pada frontend (Tailwind CSS build lokal, Chart.js lokal) dan deployment fleksibel (Cloudflare Tunnel tanpa pembukaan port inbound).
- **Manfaat Proyek:**
  - **Bagi Petugas Perpustakaan:** Memperoleh notifikasi instan dan data visual objektif untuk menertibkan area bising secara terukur.
  - **Bagi Pengunjung Perpustakaan:** Menikmati suasana belajar yang lebih tenang, kondusif, dan nyaman.
  - **Bagi Mahasiswa/Pengembang:** Memahami integrasi menyeluruh IoT, backend modular, jaringan hybrid, sekuritas dasar, dan UI/UX modern yang aplikatif.

### 1.4 Batasan Sistem (Scope Definition)
| Kategori | In-Scope (Termasuk) | Out-of-Scope (Tidak Termasuk) |
|---|---|---|
| **Hardware** | ESP32 DevKit v1, Sensor Mikrofon I2S (INMP441), Catu Daya 5V USB, Indikator LED status lokal. | Desain PCB kustom, enclosure industri anti-air, audio DAC playback, baterai LiPo/UPS mandiri. |
| **Pengukuran Audio** | Ekstraksi SPL berbasis RMS, kalkulasi rata-rata Leq window 30 detik, deteksi peak instant, kalibrasi offset vs Sound Level Meter (SLM). | Perekaman suara mentah (voice recording), audio streaming, speech recognition, kompresi MP3, voice-to-text. |
| **Server & Database** | Python 3.11+ Flask (modular App Factory + Blueprint), SQLite dengan mode Write-Ahead Logging (WAL), background scheduler (APScheduler). | Microservices, broker Apache Kafka, Kubernetes cluster, multi-master replication, database cluster berbayar. |
| **Jaringan & Deployment** | Tiga mode akses (OFFLINE, ONLINE, HYBRID) dari satu codebase & satu database, Cloudflare Named Tunnel (`cloudflared`). | Port forwarding router publik, dynamic DNS (DDNS) manual, reverse proxy multi-tier berbayar, VPS cloud dedicated. |
| **Frontend** | Jinja2 templates, desain berbasis FigCraft, Tailwind CSS kompilasi lokal (tanpa CDN), Chart.js lokal, ikon SVG inline, mode Light/Dark. | SPA framework berat (React/Vue/Angular), web analytics pihak ketiga (Google Analytics), CDN font/script publik. |
| **Keamanan** | Token per-device (Bearer auth hash SHA-256), API Key untuk script eksternal, session login aman untuk dashboard, validasi anti-replay timestamp & nonce, CSP strict (`'self'`). | Single Sign-On (SSO) OAuth2/SAML enterprise, hardware cryptographic secure element, sertifikat client mTLS internal. |
| **Notifikasi** | Telegram Bot API (outbound HTTPS), notifikasi visual dashboard real-time, log notifikasi terpusat. | SMS gateway berbayar, voice call automated IVR, integrasi WhatsApp Business API berbayar. |

### 1.5 Daftar Asumsi Awal [ASUMSI]
1. `[ASUMSI]` **Mata Kuliah:** Sistem Tertanam & Internet of Things (IoT) / Pemrograman Berbasis Jaringan.
2. `[ASUMSI]` **Waktu Pengerjaan:** 4 minggu (1 bulan kalender) hingga jadwal demo UAS.
3. `[ASUMSI]` **Tim Pengembang:** 3 mahasiswa (Spesialisasi: Mahasiswa 1 - Backend & DevOps; Mahasiswa 2 - IoT Hardware & Audio; Mahasiswa 3 - Frontend UI/UX).
4. `[ASUMSI]` **Perangkat & Ruangan Demo:** 2 unit perangkat ESP32 yang memantau 2 ruangan (Ruang Baca Tenang & Ruang Diskusi/Komunal).
5. `[ASUMSI]` **Hardware Dimiliki & Budget:** 2x ESP32 DevKit, 2x INMP441 microphone module, kabel jumper, adaptor 5V; total estimasi budget perangkat keras Rp350.000.
6. `[ASUMSI]` **Lokasi Studi Kasus:** Perpustakaan Kampus Lantai 2, jam layanan operasional 08.00 - 17.00 WIB.
7. `[ASUMSI]` **Mesin Server Demo:** Laptop pengembang (OS Windows 11 / Linux Ubuntu, RAM 16GB, Python 3.11+, Node.js 20+ untuk build Tailwind). Mesin aktif terus selama demonstrasi UAS.
8. `[ASUMSI]` **Kondisi Jaringan Demo:** Menggunakan Access Point/Hotspot portabel mandiri tanpa captive portal untuk menghindari client-isolation pada WiFi kampus umum. IP server ditetapkan secara statis (DHCP reservation) di `192.168.1.100`.
9. `[ASUMSI]` **Akun & Domain Cloudflare:** Memiliki 1 akun gratis Cloudflare dan 1 domain terdaftar (mis. `perpustakaan-iot.my.id` atau top-level domain terjangkau) untuk Named Tunnel permanen.
10. `[ASUMSI]` **Perangkat Pengawas:** Smartphone petugas (Android/iOS) untuk akses remote dashboard via internet dan laptop meja sirkulasi untuk akses LAN.
11. `[ASUMSI]` **Aturan Evaluasi Dosen:** Penilaian berfokus pada fungsionalitas sistem nyata, ketahanan saat jaringan terputus (mode OFFLINE), kemudahan akses jarak jauh (mode ONLINE), dan pengujian integrasi (HYBRID).

### 1.6 Glosarium Istilah Teknis
- **dB (Decibel):** Satuan logaritmik yang menyatakan rasio intensitas daya atau tekanan suara relatif terhadap nilai referensi.
- **dBFS (Decibels relative to Full Scale):** Tingkat amplitudo audio digital di mana 0 dBFS adalah level maksimum mutlak sebelum terjadi clipping/distorsi.
- **dB(A) (A-weighted Decibels):** Pembobotan frekuensi akustik yang menyesuaikan respon telinga manusia (peka pada 1 kHz - 4 kHz dan kurang peka pada frekuensi rendah/sangat tinggi).
- **SPL (Sound Pressure Level):** Tekanan suara efektif relatif terhadap tekanan acuan ambang pendengaran manusia ($20\ \mu\text{Pa}$).
- **Leq (Equivalent Continuous Sound Level):** Rata-rata energi suara terintegrasi selama jendela waktu tertentu ($T$), merepresentasikan tingkat kebisingan kontinu yang setara.
- **Hysteresis (Deadband):** Selisih ambang batas aktivasi dan deaktivasi status untuk mencegah status berfluktuasi cepat (flapping/bouncing) di sekitar batas nilai.
- **Cooldown:** Durasi jeda minimum antar-pengiriman notifikasi agar petugas tidak dibanjiri alert (alert fatigue).
- **Ingest:** Proses penerimaan, validasi, dan penulisan aliran data telemetri sensor dari perangkat IoT ke server backend.
- **Heartbeat:** Paket sinyal periodik berukuran kecil yang dikirimkan device ke server untuk membuktikan bahwa perangkat masih hidup dan terhubung.
- **Replay Attack:** Serangan siber di mana paket data autentik yang dicegat diulangi kembali oleh pihak tidak bertanggung jawab untuk memanipulasi status sistem.
- **HMAC (Hash-based Message Authentication Code):** Mekanisme verifikasi integritas dan keaslian pesan menggunakan fungsi hash kriptografi dan kunci rahasia bersama.
- **XSS (Cross-Site Scripting):** Kerentanan injeksi kode berbahaya ke dalam halaman web yang dieksekusi di browser pengguna lain.
- **CSP (Content Security Policy):** Header HTTP proteksi browser yang membatasi asal sumber daya (skrip, gaya, gambar) yang boleh dimuat dan dieksekusi.
- **Design Token:** Variabel semantik atomik (warna, spasi, tipografi) yang mendefinisikan sistem desain antarmuka secara konsisten.
- **Tunnel (Cloudflare Tunnel):** Sambungan terenkripsi outbound yang menjembatani server lokal ke jaringan edge Cloudflare tanpa memerlukan IP publik statis atau pembukaan port inbound di router.
- **cloudflared:** Agen daemon sumber terbuka resmi dari Cloudflare yang berjalan di server lokal untuk membentuk dan mengelola tunnel.
- **Ingress Rule:** Aturan perutean di dalam konfigurasi tunnel yang memetakan nama domain publik tertentu ke service lokal (`http://localhost:PORT`).
- **Origin Server:** Server fisik lokal tempat aplikasi Flask berjalan dan melayani permintaan data yang diteruskan oleh reverse proxy.
- **Reverse Proxy:** Server perantara yang menerima permintaan dari klien luar dan meneruskannya ke satu atau beberapa backend origin.
- **mDNS (Multicast DNS):** Protokol resolusi nama domain lokal (mis. `perpustakaan.local`) di dalam satu subnet LAN tanpa membutuhkan server DNS sentral.
- **SQLite WAL (Write-Ahead Logging):** Mode operasi basis data SQLite di mana operasi penulisan dicatat ke berkas log terpisah secara sekuensial, memungkinkan pembacaan dan penulisan berlangsung bersamaan tanpa *database locking*.

### 1.7 Tabel Prioritas Fitur MoSCoW
| ID Fitur | Kategori Fitur | Deskripsi | Prioritas | Alasan & Justifikasi UAS |
|---|---|---|:---:|---|
| **FTR-01** | Ingestion & Telemetri | Penerimaan payload data dB rata-rata, dB peak, dan timestamp dari ESP32 via HTTP POST. | **Must** | Fungsi inti penerimaan data sensor IoT. |
| **FTR-02** | Multi-Mode Network | Server berjalan di mode OFFLINE (LAN), ONLINE (Cloudflare Tunnel), dan HYBRID (simultan). | **Must** | Syarat mutlak arsitektur penugasan proyek. |
| **FTR-03** | Single Firmware ESP32 | Firmware tunggal dengan variabel URL (`URL_OFFLINE`, `URL_ONLINE`, `SERVER_MODE`). | **Must** | Mencegah redundansi kode perangkat dan memudahkan demonstrasi. |
| **FTR-04** | Single Database Core | Satu database SQLite WAL melayani request dari LAN dan Tunnel secara identik. | **Must** | Memastikan konsistensi data mutlak di semua mode. |
| **FTR-05** | Rule-Based Classifier | Klasifikasi status 4 level (TENANG, NORMAL, WASPADA, RIBUT) dengan Leq windowing & hysteresis. | **Must** | Logika penentu status ruangan yang objektif dan transparan. |
| **FTR-06** | Telegram Alerting | Pengiriman pesan peringatan instan ke grup Telegram petugas saat status ruangan RIBUT. | **Must** | Kanal notifikasi utama yang cepat dan mudah diuji. |
| **FTR-07** | Local Assets Dashboard | Dashboard web responsif dengan Tailwind build lokal dan Chart.js lokal (Zero CDN). | **Must** | Memastikan dashboard beroperasi 100% pada mode OFFLINE. |
| **FTR-08** | Autentikasi Berlapis | Token per-device untuk ingest, API Key untuk script, dan session cookie untuk dashboard. | **Must** | Menjamin integritas data tanpa membocorkan kredensial ke browser. |
| **FTR-09** | Server Time Sync | Endpoint `/api/v1/time` untuk sinkronisasi waktu ESP32 saat offline tanpa NTP publik. | **Must** | Mencegah anomali anti-replay dan pencatatan riwayat saat internet mati. |
| **FTR-10** | Device Stale Detection | Background watchdog yang mendeteksi perangkat offline jika tidak melapor > 45 detik. | **Should** | Menghindari laporan palsu "ruangan tenang" saat sensor mati/rusak. |
| **FTR-11** | Historical Aggregation | Agregasi data time-series per menit dan per jam untuk efisiensi render grafik. | **Should** | Menjaga performa query SQLite dan kehalusan grafik dashboard. |
| **FTR-12** | CSV Export | Fitur unduh riwayat pengukuran kebisingan ke format CSV untuk analisis pengelola. | **Should** | Memberikan nilai tambah praktis bagi administrasi perpustakaan. |
| **FTR-13** | Dark/Light Mode UI | Pengaturan tema tampilan gelap/terang berbasis preferensi lokal petugas. | **Should** | Meningkatkan kenyamanan visual petugas di berbagai kondisi pencahayaan. |
| **FTR-14** | Dynamic Cookie HYBRID | Penentuan flag `Secure` cookie secara dinamis berdasarkan skema HTTP (LAN) vs HTTPS (Tunnel). | **Should** | Menghindari kegagalan login petugas saat membuka dashboard via LAN di mode HYBRID. |
| **FTR-15** | Alert Acknowledge | Tombol konfirmasi tindakan petugas di dashboard untuk mencatat bahwa alert telah ditangani. | **Could** | Memperjelas workflow penertiban fisik di perpustakaan. |
| **FTR-16** | Firmware URL Failover | Percobaan otomatis beralih ke URL cadangan jika URL utama gagal dijangkau N kali. | **Could** | Memperkuat resiliensi perangkat jika internet tiba-tiba putus. |
| **FTR-17** | Interactive Telegram Bot | Perintah bot dua arah (`/status`, `/ruangan`, inline button acknowledge). | **Could** | Nilai tambah demonstrasi jika sisa waktu UAS mencukupi. |
| **FTR-18** | Fuzzy Logic Classifier | Klasifikasi kebisingan berbasis himpunan fuzzy (kecepatan perubahan dB + durasi). | **Won't** | Disiapkan arsitekturnya, namun diimplementasikan pada roadmap lanjutan. |
| **FTR-19** | Audio Voice Recording | Perekaman cuplikan audio untuk verifikasi sumber suara. | **Won't** | Ditolak secara tegas demi privasi pengunjung perpustakaan & batasan memori ESP32. |
| **FTR-20** | Hardware PCB Casing 3D | Pencetakan PCB pabrikan dan casing cetak 3D komersial. | **Won't** | Di luar batas waktu dan alokasi anggaran mahasiswa untuk UAS. |

---

## 2. Analisis Kebutuhan

### 2.1 Persona & Aktor Sistem
1. **Petugas Perpustakaan (Aktor Manusia):**
   - *Tanggung Jawab:* Menjaga ketertiban dan ketenangan ruang baca, merespons peringatan kebisingan, dan memantau status ruangan melalui dashboard web atau notifikasi smartphone.
   - *Keahlian Teknis:* Pengguna komputer tingkat dasar (browsing web, mengoperasikan aplikasi pesan Telegram).
2. **Admin / Teknisi Sistem (Aktor Manusia):**
   - *Tanggung Jawab:* Mendaftarkan unit device ESP32, menerbitkan token perangkat, mengatur nilai ambang batas kebisingan per ruangan, memantau kesehatan server, dan mengonfigurasi Cloudflare Tunnel.
   - *Keahlian Teknis:* Mahasiswa teknik / teknisi IT (memahami jaringan LAN, konfigurasi environment variable, CLI dasar).
3. **Kepala Perpustakaan (Aktor Manusia - Opsional/Reviewer):**
   - *Tanggung Jawab:* Mengevaluasi laporan keteraturan ruang perpustakaan secara berkala dan menyetujui kebijakan operasional ambang batas kebisingan.
4. **Device ESP32 (Aktor Sistem):**
   - *Tanggung Jawab:* Mengambil sampel sinyal audio akustik, menghitung nilai dB, mengemas payload JSON, dan mengirimkannya ke endpoint ingest server secara periodik via protokol HTTP.
5. **Cloudflare Edge Network (Sistem Eksternal):**
   - *Tanggung Jawab:* Menjadi reverse proxy publik, mengenkripsi koneksi SSL/TLS publik, dan meneruskan trafik aman ke daemon `cloudflared` di server origin.
6. **Telegram API Gateway (Sistem Eksternal):**
   - *Tanggung Jawab:* Menerima instruksi pengiriman pesan dari notification service Flask dan meneruskannya ke aplikasi klien Telegram petugas.

### 2.2 Kebutuhan Fungsional (Functional Requirements)
| ID | Kategori | Deskripsi Kebutuhan Fungsional |
|---|---|---|
| **FR-01** | Ingest | Sistem harus menerima kiriman data telemetri berkala (dB rata-rata, dB puncak, interval, nonce) dari ESP32 melalui endpoint HTTP POST `/api/v1/ingest`. |
| **FR-02** | Ingest Auth | Sistem harus memvalidasi keaslian perangkat melalui Bearer Token pada header HTTP `Authorization` yang dicocokkan dengan hash SHA-256 di database. |
| **FR-03** | Anti-Replay | Sistem harus menolak payload data jika selisih timestamp device terhadap jam server > 30 detik atau jika kombinasi device_id + nonce telah tercatat. |
| **FR-04** | Time Sync | Sistem harus menyediakan endpoint `/api/v1/time` yang mengembalikan waktu presisi server dalam format UNIX epoch UTC untuk sinkronisasi ESP32. |
| **FR-05** | Heartbeat | Sistem harus mencatat pembaruan timestamp `last_seen` perangkat setiap kali data sensor atau paket heartbeat diterima. |
| **FR-06** | Threshold Rule | Sistem harus mengklasifikasikan status kebisingan ruangan ke dalam 4 tingkatan: TENANG, NORMAL, WASPADA, RIBUT berdasarkan ambang batas ruangan. |
| **FR-07** | Smoothing | Sistem harus menghitung rata-rata bergerak (moving average) Leq dalam jendela waktu 30 detik sebelum mengevaluasi perubahan status kebisingan. |
| **FR-08** | Instant Peak | Sistem harus langsung memicu status RIBUT jika terdeteksi nilai dB puncak (peak) melampaui batas darurat (default: >= 85 dB). |
| **FR-09** | Hysteresis | Sistem harus menerapkan ambang deadband (default: 2 dB) saat transisi penurunan status untuk mencegah fluktuasi cepat. |
| **FR-10** | Cooldown | Sistem harus menahan pengiriman notifikasi berulang untuk ruangan yang sama selama durasi cooldown aktif (default: 5 menit). |
| **FR-11** | Escalation | Sistem harus mengirimkan notifikasi eskalasi apabila status ruangan tetap berada pada level RIBUT melebihi batas waktu toleransi (default: 10 menit). |
| **FR-12** | Telegram Alert | Sistem harus mengirimkan pesan peringatan otomatis ke grup Telegram petugas saat terpicu status RIBUT atau perangkat offline. |
| **FR-13** | Fallback Alert | Sistem harus mencatat notifikasi yang gagal terkirim akibat gangguan internet ke dalam tabel database dan menampilkannya sebagai banner visual di dashboard. |
| **FR-14** | Live Dashboard | Sistem harus menampilkan data kebisingan terkini per ruangan (nilai dB, status warna, grafik tren 10 menit terakhir) pada dashboard web. |
| **FR-15** | Connection State | Dashboard harus menampilkan indikator konektivitas live (Terhubung / Data Tertunda / Tunnel Putus / Mode Aktif). |
| **FR-16** | Session Login | Sistem harus mengamankan antarmuka dashboard dengan autentikasi berbasis sesi (username & password ber-hash Argon2/Bcrypt). |
| **FR-17** | RBAC | Sistem harus membatasi akses konfigurasi (manajemen device, pengaturan threshold, reset token) hanya untuk peran `admin`. |
| **FR-18** | Device Registry | Sistem harus menyediakan antarmuka bagi admin untuk mendaftarkan device baru, melihat token sekali pakai, dan mencabut (revoke) token lama. |
| **FR-19** | Room Config | Sistem harus menyediakan antarmuka bagi admin untuk mengubah nilai batas dB (Normal, Waspada, Ribut, Peak) per ruangan secara dinamis. |
| **FR-20** | Offline Watchdog | Background scheduler harus memeriksa timestamp terakhir device setiap 15 detik dan mengubah status menjadi `OFFLINE` jika tidak ada data > 45 detik. |
| **FR-21** | Data Aggregation | Background scheduler harus mengagregasi data mentah ke tabel ringkasan per jam untuk menjaga performa kueri jangka panjang. |
| **FR-22** | CSV Export | Sistem harus menyediakan fitur ekspor data historis pembacaan sensor dalam rentang tanggal tertentu ke berkas berformat CSV. |
| **FR-23** | System Status | Sistem harus menyediakan halaman diagnosa `/dashboard/status` yang menampilkan status layanan, versi mode, dan kesehatan koneksi tunnel. |
| **FR-24** | Audit Log | Sistem harus mencatat setiap peristiwa keamanan penting (login gagal, perubahan threshold, token revoked, pergantian mode) ke dalam audit log. |
| **FR-25** | Health Check | Sistem harus menyediakan endpoint `/health` publik yang mengembalikan status operasional dasar server tanpa mengekspos informasi sensitif. |

### 2.3 Kebutuhan Non-Fungsional (Non-Functional Requirements)
| ID | Kategori | Parameter | Spesifikasi & Kriteria Penerimaan |
|---|---|---|---|
| **NFR-01** | Performa | Latensi Ingest | Waktu pemrosesan request ingest hingga data tersimpan di database < 50 ms pada beban normal. |
| **NFR-02** | Performa | Kecepatan Notifikasi | Waktu sejak kondisi ribut terdeteksi di server hingga pesan Telegram terkirim < 5 detik (mode ONLINE/HYBRID). |
| **NFR-03** | Performa | Waktu Muat Dashboard | Dashboard memuat halaman pertama (FCP) < 1.5 detik pada koneksi LAN lokal. |
| **NFR-04** | Ketersediaan | Operasi OFFLINE | Seluruh fungsi ingest, penyimpanan database, evaluasi ambang batas, dan tampilan dashboard beroperasi 100% tanpa internet. |
| **NFR-05** | Ketersediaan | Akses ONLINE | Dashboard dan endpoint ingest dapat diakses aman dari internet publik melalui Cloudflare Tunnel tanpa pembukaan port router. |
| **NFR-06** | Ketersediaan | Operasi HYBRID | Server melayani klien LAN dan klien Tunnel secara simultan dari satu instance proses dan satu database tanpa konflik. |
| **NFR-07** | Keamanan | Isolasi Aset Web | Header CSP dikonfigurasi ketat (`default-src 'self'`), melarang eksekusi skrip atau stylesheet dari domain eksternal. |
| **NFR-08** | Keamanan | Proteksi Kredensial | API Key dan Token Device tidak boleh pernah dikirimkan atau dirender di halaman HTML/JavaScript dashboard. |
| **NFR-09** | Keamanan | Header Spoofing | Header `CF-Connecting-IP` hanya dipercayai jika request berasal dari IP reverse proxy tepercaya (127.0.0.1 / loopback tunnel). |
| **NFR-10** | Keamanan | Cookie Dinamis | Atribut cookie session otomatis menyesuaikan (`Secure=True` pada HTTPS via tunnel, `Secure=False` pada HTTP via LAN di mode HYBRID). |
| **NFR-11** | Usability | Aksesibilitas Visual | Status ruangan dibedakan melalui kombinasi tiga indikator: warna standar WCAG AA (kontras >= 4.5:1), label teks eksplisit, dan ikon SVG. |
| **NFR-12** | Usability | Desain Responsif | Tampilan antarmuka beradaptasi mulus pada resolusi mobile (360px), tablet (768px), dan desktop (1280px). |
| **NFR-13** | Maintainability | Arsitektur Modular | Kode Flask tersusun atas struktur Application Factory dan Blueprints modular dengan pemisahan service layer yang jelas. |
| **NFR-14** | Reliabilitas | SQLite Concurrency | Database SQLite dikonfigurasi dengan mode WAL dan busy timeout 5000 ms untuk mencegah error `database is locked`. |
| **NFR-15** | Portabilitas | Single Firmware | Satu binary firmware ESP32 dapat beroperasi di jaringan lokal maupun internet hanya dengan mengubah variabel konfigurasi URL. |

### 2.4 User Stories & Acceptance Criteria (Fitur Must)

#### US-01: Penerimaan Data Sensor (Ingestion)
- **Sebagai** perangkat ESP32 pemantau kebisingan,
- **Saya ingin** mengirimkan data pengukuran desibel periodik ke server backend,
- **Sehingga** tingkat kebisingan ruangan perpustakaan dapat dicatat dan dianalisis secara akurat.
- **Acceptance Criteria (Gherkin):**
  - *Given* perangkat ESP32 memiliki token autentikasi yang valid dan terdaftar di server.
  - *When* ESP32 mengirimkan HTTP POST ke `/api/v1/ingest` dengan payload JSON berisi `device_id`, `room_id`, `db_avg`, `db_peak`, `timestamp`, dan `nonce`.
  - *Then* server memvalidasi token, memeriksa selisih timestamp (<= 30 detik), menyimpan data ke database, mengembalikan HTTP 201 Created dengan status `"status": "success"`, dan memperbarui timestamp `last_seen` perangkat.

#### US-02: Pengiriman Notifikasi Kebisingan
- **Sebagai** petugas perpustakaan,
- **Saya ingin** menerima notifikasi instan di Telegram saat suatu ruangan terdeteksi bising melebihi ambang batas,
- **Sehingga** saya dapat segera mendatangi ruangan tersebut untuk menertibkan pengunjung.
- **Acceptance Criteria (Gherkin):**
  - *Given* ambang batas status RIBUT untuk Ruang Baca Tenang adalah 65 dB dan durasi windowing 30 detik.
  - *When* nilai rata-rata Leq ruangan tersebut berada pada level >= 65 dB selama 30 detik berturut-turut, atau terdeteksi dB peak >= 85 dB.
  - *Then* sistem mengubah status ruangan menjadi `RIBUT`, memeriksa jeda cooldown, mengirimkan pesan alert terformat ke bot Telegram petugas yang mencantumkan nama ruangan, tingkat dB, waktu kejadian, serta tautan ke dashboard.

#### US-03: Pemantauan Dashboard Real-time Bebas Internet (OFFLINE Mode)
- **Sebagai** petugas sirkulasi perpustakaan,
- **Saya ingin** membuka dashboard web monitoring melalui browser laptop di jaringan LAN tanpa koneksi internet,
- **Sehingga** pemantauan ketenangan tetap berjalan normal saat provider internet kampus mengalami gangguan.
- **Acceptance Criteria (Gherkin):**
  - *Given* server berjalan dengan konfigurasi `DEPLOY_MODE=offline` dan laptop petugas terhubung ke WiFi router LAN yang sama.
  - *When* petugas mengakses alamat `http://192.168.1.100:5000/dashboard` di browser web.
  - *Then* halaman dashboard termuat sempurna, seluruh stylesheet Tailwind CSS, pustaka Chart.js, dan font lokal dimuat dari folder `/static` lokal (0 request ke internet), dan grafik live memperbarui data setiap 3 detik via polling lokal.

#### US-04: Akses Remote Aman via Cloudflare Tunnel (ONLINE Mode)
- **Sebagai** kepala perpustakaan atau petugas yang sedang berada di luar area kampus,
- **Saya ingin** memantau status ruangan perpustakaan melalui smartphone menggunakan koneksi data seluler publik,
- **Sehingga** saya dapat memverifikasi ketenangan ruangan dari jarak jauh tanpa membuka celah keamanan jaringan kampus.
- **Acceptance Criteria (Gherkin):**
  - *Given* server berjalan dengan `DEPLOY_MODE=online` dan daemon `cloudflared` terhubung ke Cloudflare Edge.
  - *When* pengguna mengakses URL HTTPS publik `https://perpustakaan-iot.my.id/dashboard` dari smartphone.
  - *Then* koneksi terenkripsi SSL/TLS secara otomatis oleh Cloudflare, origin server tidak membuka port inbound publik, dan pengguna berhasil login untuk melihat status ruangan real-time.

#### US-05: Operasi Simultan Satu Database (HYBRID Mode)
- **Sebagai** tim IT perpustakaan,
- **Saya ingin** server melayani akses langsung dari LAN lokal dan akses remote dari Cloudflare Tunnel secara bersamaan pada satu database,
- **Sehingga** tidak terjadi pemisahan data atau desinkronisasi riwayat kebisingan.
- **Acceptance Criteria (Gherkin):**
  - *Given* server berjalan dengan konfigurasi `DEPLOY_MODE=hybrid`, ter-bind pada `0.0.0.0:5000`.
  - *When* ESP32-A mengirim data via alamat LAN `http://192.168.1.100:5000` dan ESP32-B mengirim data via alamat tunnel `https://perpustakaan-iot.my.id`.
  - *Then* kedua data masuk ke dalam satu tabel database SQLite WAL yang sama, dan dashboard yang dibuka lewat LAN maupun internet langsung merefleksikan kedua data tersebut secara identik dan konsisten.

### 2.5 Use Case Diagram & Deskripsi Use Case Utama
```mermaid
graph LR
    subgraph Aktor_Manusia ["Pengguna Sistem"]
        Petugas["Petugas Perpustakaan"]
        Admin["Admin / Teknisi"]
    end

    subgraph Aktor_Sistem ["Perangkat & Sistem Eksternal"]
        ESP32["Device ESP32"]
        Cloudflare["Cloudflare Edge"]
        Telegram["Telegram API"]
    end

    subgraph Sistem_Hushhh ["Sistem Pemantau Kebisingan (Hushhh)"]
        UC01["UC-01: Kirim Data Ingest & Heartbeat"]
        UC02["UC-02: Sinkronisasi Waktu Server"]
        UC03["UC-03: Pantau Dashboard Real-time"]
        UC04["UC-04: Terima Notifikasi Kebisingan"]
        UC05["UC-05: Konfirmasi Peringatan (Acknowledge)"]
        UC06["UC-06: Manajemen Device & Token"]
        UC07["UC-07: Konfigurasi Ambang Batas Ruangan"]
        UC08["UC-08: Ekspor Laporan CSV"]
        UC09["UC-09: Pantau Status Sistem & Tunnel"]
        UC10["UC-10: Login & Autentikasi Pengguna"]
    end

    ESP32 --> UC01
    ESP32 --> UC02
    Petugas --> UC03
    Petugas --> UC04
    Petugas --> UC05
    Petugas --> UC10
    Admin --> UC03
    Admin --> UC06
    Admin --> UC07
    Admin --> UC08
    Admin --> UC09
    Admin --> UC10
    UC04 --> Telegram
    Cloudflare -.->|Proxy Online| UC01
    Cloudflare -.->|Proxy Online| UC03
```

---

### 2.6 Traceability Matrix Awal (FR -> Arsitektur -> Implementasi -> Pengujian)
| ID FR | Deskripsi Kebutuhan | Diagram Terkait (Bagian 4) | Modul / Service Backend | Endpoint API / Route | Layar UI Terkait | Test Case ID |
|---|---|---|---|---|---|---|
| **FR-01** | Ingest data telemetri | D01, D05, D10, D16 | `reading_service.py` | `POST /api/v1/ingest` | Dashboard (Live Gauge) | `TC-ING-01`, `TC-ING-02` |
| **FR-02** | Validasi Token Device | D11, D16, D20 | `security/tokens.py` | `POST /api/v1/ingest` | - | `TC-SEC-01`, `TC-SEC-02` |
| **FR-03** | Proteksi Anti-Replay | D10, D11, D16 | `security/anti_replay.py`| `POST /api/v1/ingest` | - | `TC-SEC-03`, `TC-SEC-04` |
| **FR-04** | Otoritas Waktu Server | D08, D16 | `blueprints/api/time.py` | `GET /api/v1/time` | - | `TC-TIM-01` |
| **FR-05** | Heartbeat & Status | D08, D14, D17 | `device_service.py` | `POST /api/v1/devices/heartbeat` | Status Sistem | `TC-DEV-01` |
| **FR-06** | Evaluasi Threshold | D12, D17 | `threshold_service.py` | Internal Service | Dashboard, Detail Ruangan | `TC-THR-01`, `TC-THR-02` |
| **FR-07** | Smoothing Leq Window | D12 | `threshold_service.py` | Internal Service | Detail Ruangan (Chart) | `TC-THR-03` |
| **FR-08** | Trigger Instant Peak | D12 | `threshold_service.py` | Internal Service | Dashboard (Alert Banner) | `TC-THR-04` |
| **FR-09** | Hysteresis (Deadband) | D12 | `threshold_service.py` | Internal Service | Detail Ruangan | `TC-THR-05` |
| **FR-10** | Cooldown Notifikasi | D12, D13 | `alert_service.py` | Internal Service | - | `TC-NOT-01` |
| **FR-11** | Eskalasi Kebisingan | D12, D13 | `alert_service.py` | Internal Service | Daftar Alert | `TC-NOT-02` |
| **FR-12** | Telegram Alerting | D01, D13, D16 | `notification_service.py`| Internal Service | - | `TC-NOT-03`, `TC-NOT-04` |
| **FR-13** | Fallback Alert Gagal | D13 | `notification_service.py`| Internal Service | Dashboard (Warning) | `TC-NOT-05` |
| **FR-14** | Live Web Dashboard | D06, D21, D23 | `blueprints/dashboard` | `GET /dashboard` | Dashboard Utama | `TC-UI-01`, `TC-UI-02` |
| **FR-15** | Indikator Konektivitas| D15, D17, D21 | `tunnel_status_service` | `GET /dashboard/stream` | Connection Banner | `TC-UI-03` |
| **FR-16** | Session Login Aman | D11, D16, D20 | `security/auth.py` | `POST /dashboard/login` | Layar Login | `TC-SEC-05`, `TC-SEC-06` |
| **FR-17** | Otorisasi RBAC Admin | D11, D16 | `security/rbac.py` | Route ber-dekorator | Manajemen Device/Room | `TC-SEC-07` |
| **FR-18** | Manajemen Device | D09, D16, D17 | `blueprints/dashboard` | `CRUD /dashboard/devices` | Layar Manajemen Device | `TC-ADM-01` |
| **FR-19** | Pengaturan Threshold | D12, D16 | `blueprints/dashboard` | `POST /dashboard/thresholds` | Layar Pengaturan | `TC-ADM-02` |
| **FR-20** | Watchdog Stale Device | D14, D17 | `device_monitor.py` | Background Job (APScheduler)| Layar Status Sistem | `TC-REL-01` |
| **FR-21** | Agregasi Data Mentah | D14, D19 | `reading_service.py` | Background Job | Detail Ruangan (Grafik) | `TC-DAT-01` |
| **FR-22** | Ekspor Riwayat CSV | D06, D19 | `blueprints/api/export` | `GET /api/v1/export/readings` | Layar Ekspor Data | `TC-DAT-02` |
| **FR-23** | Halaman Status Sistem | D07, D15, D21 | `status_service.py` | `GET /dashboard/status` | Layar Status Sistem | `TC-OPS-01` |
| **FR-24** | Audit Log Keamanan | D19, D20 | `security/audit.py` | Internal Service | Layar Status Sistem | `TC-SEC-08` |
| **FR-25** | Health Check Publik | D06, D20 | `blueprints/api/health` | `GET /health` | - | `TC-OPS-02` |

---

## 3. KPI & Kriteria Keberhasilan

Berikut adalah tabel Key Performance Indicators (KPI) terukur yang dirancang untuk menguji keberhasilan sistem pemantau kebisingan perpustakaan pada saat demonstrasi dan pengujian UAS.

| No | Parameter Metrik | Target Nilai | Status Tag | Metode Pengukuran & Alat Uji | Justifikasi Teknis & Alasan UAS |
|---|---|---|:---:|---|---|
| **KPI-01** | Latensi Notifikasi (Mode OFFLINE) | < 100 ms (Dashboard Visual) | `[ASUMSI]` | Benchmark timestamp pembuatan alert di database vs waktu render di web browser via polling lokal. | Mode OFFLINE tidak mengirim Telegram (karena tanpa internet), tetapi status dashboard wajib terbarui seketika (< 1 detik). |
| **KPI-02** | Latensi Notifikasi (Mode ONLINE/HYBRID)| < 8 detik | `[ASUMSI]` | Stopwatch/log perbandingan: waktu saat suara bising konsisten 30 detik tercapai vs waktu pesan muncul di aplikasi Telegram petugas. | Bergantung pada koneksi internet, toleransi wajar Cloudflare Tunnel (1-2s) + antrean API Telegram (1-3s). |
| **KPI-03** | Error Akurasi Pengukuran dB (MAE) | MAE < 3.0 dB | `[ASUMSI]` | Perbandingan 20 titik sampel nilai dB sensor INMP441 vs Sound Level Meter (SLM) terkalibrasi pada rentang 40-85 dB. | Mikrofon digital murah tanpa ruang anechoic memiliki deviasi wajar 2-3 dB; nilai relatif sudah sangat memadai untuk deteksi bising. |
| **KPI-04** | Keberhasilan Pengiriman Data Ingest | > 99.0% | `[ASUMSI]` | Perhitungan rasio paket berhasil: `(Total Ingest Diterima / Total Paket Dikirim ESP32) * 100%` selama uji ketahanan 1 jam di WiFi stabil. | Memastikan buffer memori dan timeout ESP32 menangani fluktuasi sinyal radio tanpa kehilangan data signifikan. |
| **KPI-05** | Waktu Deteksi Device Offline | <= 45 detik | `[ASUMSI]` | Mencabut daya ESP32 secara manual dan mengukur waktu hingga status di dashboard berubah dari `ONLINE` menjadi `OFFLINE`. | Background watchdog memeriksa setiap 15 detik dengan batas toleransi data terakhir > 30 detik ($15 + 30 = 45$ detik). |
| **KPI-06** | Uptime Sistem Selama Sesi Demo | 100.0% (Zero Crash) | `[ASUMSI]` | Pengujian kelangsungan proses Flask dan `cloudflared` tanpa restart tak terencana selama sesi presentasi 30 menit. | Syarat mutlak kelancaran demonstrasi di depan dosen penguji. |
| **KPI-07** | Waktu Pemulihan Jalur Online (Reconnection)| <= 15 detik | `[ASUMSI]` | Memutuskan koneksi internet laptop selama 30 detik lalu menyambungkan kembali; mengukur waktu hingga status Tunnel kembali `CONNECTED`. | Daemon `cloudflared` memiliki mekanisme automatic backoff exponential reconnect ke edge Cloudflare. |
| **KPI-08** | Waktu Pergantian URL Device (Offline <-> Online)| <= 10 detik | `[ASUMSI]` | Mengubah variabel `SERVER_MODE` di konfigurasi NVS ESP32 via serial/portal konfigurasi hingga device mengirim data ke URL baru. | Membuktikan fleksibilitas firmware tunggal tanpa proses kompilasi ulang kode firmware. |
| **KPI-09** | Tingkat False Alarm Kebisingan | < 1 kejadian / jam | `[ASUMSI]` | Memantau sistem di ruang hening selama 1 jam dengan ambang batas normal tanpa gangguan suara buatan. | Algoritma Leq windowing 30 detik dan deadband 2 dB secara efektif meredam lonjakan instan sesaat (mis. buku jatuh). |
| **KPI-10** | Waktu Muat Awal Dashboard (FCP) | < 1.5 detik | `[ASUMSI]` | Pengukuran Google Chrome DevTools / Lighthouse Performance audit pada jaringan LAN lokal. | Seluruh aset frontend berukuran kecil dan dilayani secara lokal dari memori cache browser. |
| **KPI-11** | Skor Lighthouse (Accessibility) | >= 90 / 100 | `[ASUMSI]` | Audit otomatis Google Lighthouse terhadap halaman dashboard utama dan halaman detail ruangan. | Memastikan kepatuhan kontras warna WCAG AA, navigasi keyboard, dan atribut ARIA untuk petugas. |
| **KPI-12** | Ukuran Bundel CSS Tailwind Produksi | < 50 KB (minified) | `[ASUMSI]` | Pengecekan ukuran berkas fisik `app/static/css/dist.css` hasil kompilasi Tailwind CLI tanpa class sampah. | Tailwind CSS membuang seluruh class yang tidak terpakai (Purge/Content scan) sehingga sangat ringan. |
| **KPI-13** | Request ke Domain Eksternal (Mode OFFLINE) | Tepat 0 Request | `[ASUMSI]` | Memeriksa tab Network pada DevTools browser saat dashboard dibuka di mode OFFLINE (koneksi internet terputus). | Memenuhi keputusan final: zero CDN dependency, mematuhi CSP `default-src 'self'`. |

---

## 4. Arsitektur & Diagram Sistem (23 Diagram Lengkap)

### Indeks 23 Diagram Arsitektur
| No Diagram | Kategori | Nama Diagram & Fokus | Kebutuhan Terkait |
|:---:|---|---|---|
| **D01** | Arsitektur | Block Diagram Arsitektur Sistem Menyeluruh | FR-01, FR-06, FR-12, NFR-04, NFR-05, NFR-06 |
| **D02** | Arsitektur | Topologi Jaringan Mode OFFLINE (LAN Lokal) | FR-01, FR-04, NFR-04, NFR-07 |
| **D03** | Arsitektur | Topologi Jaringan Mode ONLINE (Cloudflare Tunnel) | FR-01, NFR-05, NFR-08, NFR-09 |
| **D04** | Arsitektur | Topologi Jaringan Mode HYBRID (Simultan LAN + Tunnel) | FR-01, NFR-06, NFR-10, NFR-15 |
| **D05** | Arsitektur | DFD Level 0 (Context Diagram) & DFD Level 1 | FR-01 s/d FR-25 |
| **D06** | Arsitektur | Arsitektur Modul Flask (Layered Blueprints & Services) | NFR-13, NFR-14 |
| **D07** | Arsitektur | Deployment Diagram (Gunicorn, Cloudflared, SQLite, Aset) | NFR-04, NFR-05, NFR-06 |
| **D08** | Flowchart | Flowchart Sisi Device ESP32 (Siklus Pengukuran & Ingest) | FR-01, FR-03, FR-04, NFR-15 |
| **D09** | Flowchart | Flowchart Provisioning, Konfigurasi URL & Kalibrasi Device | FR-02, NFR-15 |
| **D10** | Flowchart | Flowchart Server Ingestion Pipeline | FR-01, FR-02, FR-03, NFR-01 |
| **D11** | Flowchart | Flowchart Autentikasi & Otorisasi Berlapis | FR-02, FR-16, FR-17, NFR-08 |
| **D12** | Flowchart | Flowchart Evaluasi Ambang Batas Kebisingan | FR-06, FR-07, FR-08, FR-09, FR-10 |
| **D13** | Flowchart | Flowchart Notification Dispatching & Fallback | FR-10, FR-11, FR-12, FR-13, NFR-02 |
| **D14** | Flowchart | Flowchart Watchdog Device Offline & Agregasi Data | FR-05, FR-20, FR-21 |
| **D15** | Flowchart | Flowchart Pemilihan Mode & Inisialisasi Tunnel | NFR-04, NFR-05, NFR-06 |
| **D16** | Interaksi | Sequence Diagram: Siklus Ingest, Alert & Manajemen | FR-01, FR-02, FR-12, FR-14, FR-18 |
| **D17** | State Machine | State Machine: Ruangan, Device, Alert, Token & Tunnel | FR-06, FR-10, FR-18, FR-20 |
| **D18** | Interaksi | Use Case Diagram Sistem Menyeluruh | FR-01 s/d FR-25 |
| **D19** | Data | Entity Relationship Diagram (ERD) & Skema Data | NFR-14, FR-01, FR-18, FR-19, FR-24 |
| **D20** | Keamanan | Trust Boundary Diagram & Kontrol Keamanan Berlapis | NFR-07, NFR-08, NFR-09, NFR-10 |
| **D21** | UI/UX | Sitemap & User Navigation Flow | FR-14, FR-16, FR-18, FR-19, FR-23 |
| **D22** | Perencanaan | Gantt Chart Timeline Pengerjaan Proyek 4 Minggu | NFR-13 |
| **D23** | Frontend | Pipeline Desain-ke-Kode (FigCraft -> Tailwind -> Jinja2) | NFR-07, NFR-11, NFR-12 |

---

### Bagian 4.A: Diagram Arsitektur & Aliran Data

#### Diagram 01: Block Diagram Sistem Menyeluruh
```mermaid
graph TB
    subgraph Edge_Hardware ["Lapisan Sensor & Perangkat Edge"]
        Mic["Sensor Mikrofon Digital I2S (INMP441)"]
        ESP["Mikrokontroler ESP32<br/>(Single Firmware Engine)"]
        NVS[("NVS Storage<br/>URL_OFFLINE / URL_ONLINE")]
        Mic -->|Sinyal I2S Digital| ESP
        NVS <-->|Baca/Tulis Konfigurasi| ESP
    end

    subgraph Network_Transport ["Jaringan & Transport"]
        RouterLAN["Router WiFi / Hotspot LAN Lokal"]
        CF_Cloud["Cloudflare Edge Network<br/>(SSL/TLS Termination)"]
    end

    subgraph Host_Server ["Mesin Host Server (Origin)"]
        CF_Daemon["Daemon cloudflared<br/>(Outbound Tunnel Client)"]
        
        subgraph Flask_Core ["Aplikasi Server Flask (Modular)"]
            ProxyFixMod["ProxyFix & IP Resolver"]
            Blueprints["API & Dashboard Blueprints"]
            Services["Domain Services (Ingest, Threshold, Alert)"]
            Scheduler["Background Scheduler (APScheduler)"]
        end
        
        SQLite[("Database SQLite WAL<br/>(Satu DB Terpusat)")]
        StaticAssets["Static Vendor Assets<br/>(Tailwind CSS, Chart.js Lokal)"]
    end

    subgraph Notification_Clients ["Kanal Notifikasi & Antarmuka Klien"]
        TelegramCloud["Telegram Bot API Gateway"]
        PetugasPhone["Smartphone Petugas (Telegram App)"]
        PetugasBrowser["Browser Web Petugas & Admin"]
    end

    %% Jalur Komunikasi
    ESP -->|Koneksi HTTP Port 5000| RouterLAN
    RouterLAN -->|Akses Langsung LAN| Flask_Core
    RouterLAN -->|Akses Internet Outbound| CF_Cloud
    
    CF_Cloud -->|Encrypted Quick/Named Tunnel| CF_Daemon
    CF_Daemon -->|Forward ke 127.0.0.1:5000| ProxyFixMod
    
    ProxyFixMod --> Blueprints
    Blueprints --> Services
    Services <--> SQLite
    Scheduler <--> SQLite
    Scheduler --> Services
    Blueprints --> StaticAssets
    
    Services -->|Kirim Alert HTTPS| TelegramCloud
    TelegramCloud --> PetugasPhone
    
    PetugasBrowser -->|Akses HTTP via LAN| RouterLAN
    PetugasBrowser -->|Akses HTTPS via Tunnel| CF_Cloud
```

#### Diagram 02: Topologi Jaringan Mode OFFLINE (LAN Lokal Tanpa Internet)
```mermaid
graph LR
    subgraph LAN_Isolated ["Jaringan Terisolasi LAN (Subnet: 192.168.1.0/24)"]
        AP["WiFi Router / Hotspot Lokal<br/>(Tanpa Akses Internet/WAN)"]
        
        DeviceA["ESP32 Ruang Baca<br/>IP: 192.168.1.101"]
        DeviceB["ESP32 Ruang Diskusi<br/>IP: 192.168.1.102"]
        
        ServerHost["Laptop Server (Origin)<br/>IP Tetap: 192.168.1.100<br/>Port: 5000 (HTTP)"]
        
        ClientLaptop["Laptop Sirkulasi Petugas<br/>IP: 192.168.1.105"]
        ClientTablet["Tablet Petugas LAN<br/>IP: 192.168.1.106"]
    end

    DeviceA -->|HTTP POST Payload<br/>http://192.168.1.100:5000/api/v1/ingest| AP
    DeviceB -->|HTTP POST Payload<br/>http://192.168.1.100:5000/api/v1/ingest| AP
    
    AP --> ServerHost
    
    ClientLaptop -->|Buka Dashboard HTTP<br/>http://192.168.1.100:5000/dashboard| AP
    ClientTablet -->|Buka Dashboard HTTP<br/>http://192.168.1.100:5000/dashboard| AP
```

#### Diagram 03: Topologi Jaringan Mode ONLINE (Cloudflare Named Tunnel)
```mermaid
graph TD
    subgraph External_Internet ["Jaringan Publik / Internet"]
        MobileClient["Smartphone Petugas<br/>(Koneksi Seluler 4G/5G)"]
        ESP_Remote["ESP32 Sensor<br/>(WiFi Publik / Tethering)"]
        CF_Edge["Cloudflare Global Anycast Edge<br/>(https://perpustakaan-iot.my.id)"]
    end

    subgraph Internal_Origin ["Mesin Host Server Lokal (Tanpa Port Forwarding)"]
        Firewall["Firewall Lokal Host<br/>(Blokir Port Inbound Publik)"]
        DaemonCF["cloudflared Service<br/>(Koneksi Outbound ke Cloudflare)"]
        FlaskServer["Server Flask<br/>(Bind: 127.0.0.1:5000)"]
        DB[(SQLite WAL)]
    end

    subgraph Telegram_Service ["Layanan Telegram Eksternal"]
        TG_API["Telegram Bot Server"]
        TG_App["Aplikasi Telegram Petugas"]
    end

    ESP_Remote -->|HTTPS POST ke Domain Publik| CF_Edge
    MobileClient -->|HTTPS Akses Dashboard| CF_Edge
    
    DaemonCF -->|Outbound HTTPS Tunnel Connection| CF_Edge
    CF_Edge -.->|Tunnel Data Stream| DaemonCF
    
    DaemonCF -->|Reverse Proxy ke Localhost| FlaskServer
    FlaskServer <--> DB
    FlaskServer -->|Outbound Alert HTTPS| TG_API
    TG_API --> TG_App
```

#### Diagram 04: Topologi Jaringan Mode HYBRID (Akses Simultan Satu Database)
```mermaid
graph TB
    subgraph Dual_Inbound_Path ["Dua Jalur Akses Masuk Simultan"]
        subgraph Jalur_LAN ["Jalur 1: Akses Fisik LAN Lokal"]
            ESP_LAN["ESP32-A (Ruang Baca)<br/>Variabel: URL_OFFLINE"]
            Petugas_LAN["Petugas di Meja Sirkulasi<br/>(Laptop via LAN)"]
        end

        subgraph Jalur_Tunnel ["Jalur 2: Akses Remote Internet"]
            ESP_WAN["ESP32-B (Ruang Diskusi)<br/>Variabel: URL_ONLINE"]
            Petugas_WAN["Kepala Perpustakaan<br/>(HP via Internet Seluler)"]
        end
    end

    RouterLocal["Router / Switch LAN Kampus"]
    CF_Network["Cloudflare Edge Anycast Network"]
    
    subgraph Single_Server_Box ["SATU SERVER & SATU DATABASE (HYBRID HOST)"]
        CF_Agent["cloudflared daemon<br/>(Ingress ke 127.0.0.1:5000)"]
        
        subgraph Unified_Flask ["Aplikasi Flask Tunggal (Bind: 0.0.0.0:5000)"]
            IP_Filter["Resolver IP Klien Dinamis<br/>(CF-Connecting-IP vs Socket Peer)"]
            Auth_Engine["Layer Autentikasi Tunggal<br/>(Token, API Key, Session Cookie)"]
            Business_Logic["Business Logic & Threshold Engine"]
        end
        
        Shared_DB[("SATU DATABASE SQLITE (WAL MODE)<br/>Tabel readings & alerts identik")]
    end

    %% Wiring Jalur LAN
    ESP_LAN -->|HTTP: 192.168.1.100:5000| RouterLocal
    Petugas_LAN -->|HTTP: 192.168.1.100:5000| RouterLocal
    RouterLocal -->|Koneksi Direct Socket LAN| Unified_Flask

    %% Wiring Jalur Online
    ESP_WAN -->|HTTPS: domain.my.id| CF_Network
    Petugas_WAN -->|HTTPS: domain.my.id| CF_Network
    CF_Network <==|Secure Outbound Tunnel| CF_Agent
    CF_Agent -->|Internal Loopback 127.0.0.1| Unified_Flask

    Unified_Flask --> Shared_DB
```

#### Diagram 05: Data Flow Diagram (DFD) Level 0 & Level 1
```mermaid
graph TD
    subgraph DFD_Level_0 ["DFD Level 0 - Context Diagram"]
        D_ESP["ESP32 Sensor"] -->|Telemetri dB + Nonce + Timestamp| P_Sys["0.0 Sistem Pemantau Kebisingan Perpustakaan"]
        P_Sys -->|Unix Timestamp Waktu Server| D_ESP
        
        P_Sys -->|Pesan Peringatan Bising / Device Offline| D_TG["Telegram Bot Gateway"]
        
        D_Petugas["Petugas / Admin"] -->|Kredensial Login / Acknowledge / Parameter| P_Sys
        P_Sys -->|Dashboard Visual / Status Koneksi / Notifikasi| D_Petugas
    end
```

```mermaid
graph TD
    subgraph DFD_Level_1 ["DFD Level 1 - Dekomposisi Proses"]
        E_ESP["ESP32"] -->|Data Telemetri Mentah| P1["1.0 Ingestion & Verifikasi Autentikasi"]
        P1 -->|Data Valid| DS_Readings[("D1: Tabel Readings")]
        P1 -->|Log Heartbeat| DS_Devices[("D2: Tabel Devices")]
        
        DS_Readings -->|Data Jendela 30s| P2["2.0 Evaluasi Threshold & Status Ruangan"]
        DS_Rooms[("D3: Tabel Rooms")] -->|Nilai Batas Ambang| P2
        
        P2 -->|Status Berubah / RIBUT| P3["3.0 Pengelolaan Alert & Notifikasi"]
        P3 -->|Catat Event Alert| DS_Alerts[("D4: Tabel Alert Events")]
        P3 -->|Payload Pesan Alert| E_Telegram["Telegram Bot API"]
        
        P4["4.0 Background Watchdog & Agregasi"] <-->|Cek Timeout Last Seen| DS_Devices
        P4 -->|Trigger Device Stale Alert| P3
        P4 <-->|Hitung Agregasi Jam| DS_Readings
        P4 -->|Simpan Agregasi| DS_Hourly[("D5: Tabel Readings Hourly")]
        
        E_User["Petugas / Admin"] -->|Kredensial Login| P5["5.0 Manajemen Sesi & Kontrol Pengguna"]
        P5 <-->|Verifikasi Hash Password| DS_Users[("D6: Tabel Users")]
        
        P6["6.0 Penyajian Dashboard & Pelaporan"] <--> DS_Readings
        P6 <--> DS_Alerts
        P6 <--> DS_Rooms
        P6 -->|Render Web UI / Ekspor CSV| E_User
    end
```

#### Diagram 06: Diagram Arsitektur Modul Flask (Layered Architecture)
```mermaid
classDiagram
    direction TB
    class AppFactory {
        +create_app(config_name) Flask
        +register_blueprints(app)
        +register_extensions(app)
        +register_error_handlers(app)
    }

    class ConfigLayer {
        +DEPLOY_MODE : str
        +BIND_ADDRESS : str
        +PUBLIC_BASE_URL : str
        +LOCAL_BASE_URL : str
        +TRUSTED_PROXY_CIDRS : list
        +SECRET_KEY : str
        +DATABASE_URI : str
    }

    class SecurityMiddleware {
        +resolve_client_ip(request) str
        +require_device_token(f)
        +require_api_key(f)
        +require_session_role(role)
        +verify_anti_replay(device, timestamp, nonce) bool
        +apply_security_headers(response)
    }

    class PresentationBlueprints {
        +api_ingest_bp
        +api_time_bp
        +api_export_bp
        +dashboard_web_bp
        +system_status_bp
    }

    class DomainServices {
        +ReadingService
        +ThresholdService
        +AlertService
        +NotificationService
        +DeviceMonitorService
        +TunnelStatusService
    }

    class NoiseClassifierInterface {
        <<interface>>
        +evaluate(room_id, current_db, peak_db, history_window) RoomStatus
    }

    class RuleBasedClassifier {
        +evaluate(...) RoomStatus
        -calculate_leq(window) float
        -apply_hysteresis(prev_status, leq) RoomStatus
    }

    class NotificationProviderInterface {
        <<interface>>
        +send(title, message, metadata) bool
    }

    class TelegramNotificationProvider {
        +send(...) bool
    }

    class LocalNotificationProvider {
        +send(...) bool
    }

    class DataModels {
        +Device
        +Room
        +Reading
        +ReadingHourly
        +AlertEvent
        +User
        +AuditLog
    }

    AppFactory ..> ConfigLayer : Membaca Profil
    AppFactory ..> PresentationBlueprints : Mendaftarkan
    PresentationBlueprints ..> SecurityMiddleware : Diproteksi oleh
    PresentationBlueprints --> DomainServices : Memanggil Logika
    DomainServices --> NoiseClassifierInterface : Menggunakan
    DomainServices --> NotificationProviderInterface : Menggunakan
    NoiseClassifierInterface <|.. RuleBasedClassifier : Implementasi
    NotificationProviderInterface <|.. TelegramNotificationProvider : Implementasi
    NotificationProviderInterface <|.. LocalNotificationProvider : Implementasi
    DomainServices --> DataModels : Kueri & Transaksi
```

#### Diagram 07: Deployment Diagram Multi-Mode
```mermaid
graph TB
    subgraph Client_Tier ["Client Tier (Browser & Perangkat IoT)"]
        Browser_LAN["Web Browser Petugas (LAN)"]
        Browser_WAN["Web Browser Smartphone (Internet)"]
        ESP_Device["ESP32 Sensor Unit"]
    end

    subgraph Edge_Tier ["Edge / Cloud Tier"]
        CF_Edge_Prox["Cloudflare Edge Proxy (Anycast)<br/>WAF Rules + SSL Termination"]
        TG_Cloud_Server["Telegram Server Gateway"]
    end

    subgraph Host_Server_Tier ["Host Deployment Environment (Laptop/PC Demo)"]
        subgraph Process_Cloudflared ["Daemon Service: cloudflared"]
            CF_Service["cloudflared tunnel run perpustakaan-tunnel"]
        end

        subgraph Process_WSGI ["WSGI Web Application Server"]
            Gunicorn["Gunicorn WSGI Master Process (Python 3.11+)<br/>Workers: 2 Sync / Gevent Workers"]
            FlaskCoreApp["Flask App Instance (App Factory)"]
            SchedulerProc["APScheduler Background Thread"]
        end

        subgraph Storage_Tier ["Local Persistent Storage"]
            SQLiteFile[("hushhh_production.db<br/>(SQLite Engine with WAL Enabled)")]
            WALFile[("hushhh_production.db-wal")]
            LogFile["logs/hushhh_audit.log<br/>(Rotating File Log)"]
            StaticFolder["app/static/<br/>css/dist.css, vendor/chart.js, icons/"]
        end
    end

    Browser_LAN -->|HTTP Port 5000| Gunicorn
    ESP_Device -->|HTTP Port 5000 (Mode OFFLINE/HYBRID)| Gunicorn
    ESP_Device -->|HTTPS Port 443 (Mode ONLINE)| CF_Edge_Prox
    Browser_WAN -->|HTTPS Port 443 (Mode ONLINE/HYBRID)| CF_Edge_Prox

    CF_Edge_Prox <==|Encrypted HTTP/2 or QUIC Tunnel| CF_Service
    CF_Service -->|HTTP Localhost 127.0.0.1:5000| Gunicorn
    
    Gunicorn --> FlaskCoreApp
    FlaskCoreApp --> SchedulerProc
    FlaskCoreApp <--> SQLiteFile
    SQLiteFile <--> WALFile
    FlaskCoreApp --> LogFile
    FlaskCoreApp --> StaticFolder
    
    FlaskCoreApp -->|Outbound HTTPS Webhook| TG_Cloud_Server
```

---

### Bagian 4.B: Flowchart Proses Sistem

#### Diagram 08: Flowchart Sisi Device ESP32
```mermaid
flowchart TD
    Start([Mulai Booting ESP32]) --> LoadNVS["Baca Variabel Konfigurasi dari NVS:<br/>WIFI_SSID, WIFI_PASS, URL_OFFLINE, URL_ONLINE, SERVER_MODE, DEVICE_TOKEN"]
    LoadNVS --> InitI2S["Inisialisasi Port I2S Audio & Sensor INMP441"]
    InitI2S --> ConnectWiFi["Koneksikan ke WiFi Access Point"]
    
    ConnectWiFi --> CheckWiFi{WiFi Terhubung?}
    CheckWiFi -- Tidak --> RetryWiFi["Tunggu 5 Detik & Coba Lagi"] --> ConnectWiFi
    CheckWiFi -- Ya --> DetermineURL{"Evaluasi SERVER_MODE"}
    
    DetermineURL -- "OFFLINE" --> SetOffline["Target URL = URL_OFFLINE (http://...)"]
    DetermineURL -- "ONLINE" --> SetOnline["Target URL = URL_ONLINE (https://...)"]
    DetermineURL -- "HYBRID" --> CheckPref{"Prioritas URL Aktif?"}
    CheckPref -- LAN --> SetOffline
    CheckPref -- WAN --> SetOnline

    SetOffline --> TimeSync["Request Sinkronisasi Jam ke /api/v1/time"]
    SetOnline --> TimeSync

    TimeSync --> SamplingLoop["Ambil Sampel Audio I2S (Window 1 Detik)<br/>Hitung Nilai RMS, dB, dan Peak"]
    SamplingLoop --> CheckBuffer{"Ada Data Tertunda di Buffer Flash?"}
    
    CheckBuffer -- Ya --> PrepareBatch["Siapkan Payload Batch (Maks 10 Data)"]
    CheckBuffer -- Tidak --> PrepareSingle["Siapkan Payload JSON Tunggal (dB, Peak, Nonce, Time)"]
    
    PrepareBatch --> SendHTTP["Kirim HTTP POST ke Endpoint Ingest"]
    PrepareSingle --> SendHTTP
    
    SendHTTP --> EvalResponse{"Response HTTP Server?"}
    EvalResponse -- "201 Created" --> ClearBuffer["Hapus Data Terkirim dari Buffer / Geser Sequence"]
    ClearBuffer --> DelayInterval["Delay Interval Pengiriman (mis. 3 Detik)"] --> SamplingLoop
    
    EvalResponse -- "Gagal / Timeout" --> SaveBuffer["Simpan Data ke Ring Buffer Memori (Maks 50 Titik)"]
    SaveBuffer --> CheckFailover{"Failover URL Diaktifkan? [Could]"}
    CheckFailover -- Ya --> ToggleURL["Ganti Sementara ke URL Alternatif"] --> DelayInterval
    CheckFailover -- Tidak --> DelayInterval
```

#### Diagram 09: Flowchart Provisioning & Kalibrasi Device
```mermaid
flowchart TD
    PStart([Mulai Provisioning Device Baru]) --> AdminLogin["Admin Login ke Dashboard Web"]
    AdminLogin --> CreateDev["Buat Entitas Device Baru (Tentukan Nama & Ruangan)"]
    CreateDev --> GenToken["Server Generate Token Rahasia (Raw Token Ditampilkan Sekali)"]
    GenToken --> SaveHash["Server Simpan SHA-256 Hash Token ke Database"]
    
    SaveHash --> FlashConfig["Admin Memasukkan Konfigurasi ke ESP32:<br/>(Via Serial Monitor / Web Portal Captive)"]
    FlashConfig --> InputParams["Input: DEVICE_ID, DEVICE_TOKEN, WIFI_SSID, PASS,<br/>URL_OFFLINE, URL_ONLINE, SERVER_MODE"]
    
    InputParams --> CalibStep["Tahap Kalibrasi Sensor Suara"]
    CalibStep --> PlaceSLM["Letakkan Sound Level Meter (SLM) Referensi Berdampingan"]
    PlaceSLM --> GenTone["Nyalakan Sumber Suara Stabil (mis. Pink Noise 60 dB & 75 dB)"]
    
    GenTone --> CompareRead["Bandingkan Pembacaan Raw ESP32 vs Pembacaan SLM"]
    CompareRead --> CalcOffset["Hitung Nilai Offset Kalibrasi: Offset = dB_SLM - dB_Raw"]
    CalcOffset --> StoreOffset["Simpan Offset ke NVS ESP32 / Pengaturan Ruangan Server"]
    
    StoreOffset --> TestSend["Lakukan Uji Kirim Data Telemetri Pertama"]
    TestSend --> VerifyDashboard{"Apakah Data Muncul di Dashboard?"}
    VerifyDashboard -- Ya --> ProvisionSuccess([Provisioning & Kalibrasi Berhasil Selesai])
    VerifyDashboard -- Tidak --> DebugNet["Periksa Jaringan, Token, dan Alamat URL Server"] --> FlashConfig
```

#### Diagram 10: Flowchart Server Ingestion Pipeline
```mermaid
flowchart TD
    RecvReq([Terima HTTP POST /api/v1/ingest]) --> ResolveIP["Panggil Client IP Resolver:<br/>Cek Asal Koneksi (Loopback 127.0.0.1 vs LAN Socket)"]
    ResolveIP --> CheckRateLimit{"Cek Batas Rate Limit IP & Device"}
    
    CheckRateLimit -- Terlampaui --> Ret429["Return HTTP 429 Too Many Requests"]
    CheckRateLimit -- Lolos --> CheckHeaderAuth{"Header Authorization Bearer Ada?"}
    
    CheckHeaderAuth -- Tidak --> Ret401["Return HTTP 401 Unauthorized"]
    CheckHeaderAuth -- Ya --> HashToken["Hitung SHA-256 dari Token yang Dikirim"]
    
    HashToken --> QueryDevice{"Cari Device Berdasarkan Token Hash"}
    QueryDevice -- Tidak Ditemukan / Revoked --> Ret401
    QueryDevice -- Aktif --> ParseJSON{"Validasi Struktur JSON Payload"}
    
    ParseJSON -- Format Tidak Sesuai --> Ret400["Return HTTP 400 Bad Request"]
    ParseJSON -- Valid --> CheckAntiReplay{"Validasi Anti-Replay:<br/>1. Selisih Jam Server vs Device <= 30s?<br/>2. Kombinasi Nonce Belum Terpakai?"}
    
    CheckAntiReplay -- "Gagal (Replay/Drift)" --> Ret403["Return HTTP 403 Forbidden (Replay Terdeteksi)"]
    CheckAntiReplay -- Lolos --> ValidateRange{"Validasi Rentang Nilai dB:<br/>(30.0 dB <= db_avg <= 120.0 dB)"}
    
    ValidateRange -- Di Luar Nalar --> Ret422["Return HTTP 422 Unprocessable Entity"]
    ValidateRange -- Valid --> SaveDB["Tulis Data ke Tabel `readings` (SQLite WAL)"]
    
    SaveDB --> UpdateDevice["Perbarui Timestamp `last_seen` Device ke Waktu Sekarang"]
    UpdateDevice --> TriggerAsync["Kirim Event ke Threshold Evaluation Service"]
    TriggerAsync --> Ret201([Return HTTP 201 Created {"status": "success"}])
```

#### Diagram 11: Flowchart Autentikasi & Otorisasi Berlapis
```mermaid
flowchart TD
    Incoming([Permintaan HTTP Masuk ke Server]) --> ClassifyPath{"Klasifikasi Path URL"}
    
    ClassifyPath -- "/api/v1/ingest & /devices/heartbeat" --> DevAuth["Skema 1: Token Device (Bearer Token)"]
    ClassifyPath -- "/api/v1/export & Script Eksternal" --> KeyAuth["Skema 2: API Key (Header X-API-Key)"]
    ClassifyPath -- "/dashboard/*" --> SessAuth["Skema 3: Session Cookie Dashboard"]
    ClassifyPath -- "/health & /static/*" --> PublicAccess["Akses Terbuka Publik (Tanpa Autentikasi)"]
    
    DevAuth --> CheckTokenHash{"Cocokkan SHA-256(Token) dengan Database"}
    CheckTokenHash -- Tidak Cocok --> Err401A["HTTP 401: Token Device Tidak Valid"]
    CheckTokenHash -- Cocok --> AllowDev["Izinkan Akses Ingestion Telemetri"]
    
    KeyAuth --> CheckKeyHash{"Cocokkan SHA-256(API Key) dengan Database"}
    CheckKeyHash -- Tidak Cocok --> Err401B["HTTP 401: API Key Tidak Valid"]
    CheckKeyHash -- Cocok --> CheckScope{"Periksa Scope API Key (Read / Admin)"}
    CheckScope -- Scope Kurang --> Err403A["HTTP 403: Scope Tidak Mencukupi"]
    CheckScope -- Scope Sesuai --> AllowKey["Izinkan Akses Endpoint Eksternal"]
    
    SessAuth --> CheckSession{"Session Cookie Valid & Belum Kedaluwarsa?"}
    CheckSession -- Tidak --> RedirectLogin["Redirect ke Halaman /dashboard/login"]
    CheckSession -- Ya --> CheckRouteRole{"Route Membutuhkan Hak Admin?"}
    CheckRouteRole -- "Ya & Role != Admin" --> Err403B["Tampilkan Halaman 403 Forbidden"]
    CheckRouteRole -- "Sesuai (Admin / Petugas)" --> AllowUI["Izinkan Akses Halaman Dashboard"]
```

#### Diagram 12: Flowchart Evaluasi Ambang Batas Kebisingan
```mermaid
flowchart TD
    EStart([Menerima Data Pembacaan Baru]) --> FetchParams["Ambil Pengaturan Ambang Batas Ruangan:<br/>dB_Normal, dB_Waspada, dB_Ribut, dB_Peak, Cooldown, Hysteresis"]
    FetchParams --> CheckInstantPeak{"Apakah dB_Peak >= Batas Peak Darurat (mis. 85 dB)?"}
    
    CheckInstantPeak -- Ya --> SetStatusRibut["Tetapkan Status Sementara = RIBUT (Peak Trigger)"]
    CheckInstantPeak -- Tidak --> CalcLeq["Hitung Rata-rata Bergerak Leq (Jendela 30 Detik)"]
    
    CalcLeq --> EvalLevel{"Evaluasi Nilai Leq"}
    EvalLevel -- "Leq < dB_Normal" --> SetTenang["Status Terhitung = TENANG"]
    EvalLevel -- "dB_Normal <= Leq < dB_Waspada" --> SetNormal["Status Terhitung = NORMAL"]
    EvalLevel -- "dB_Waspada <= Leq < dB_Ribut" --> SetWaspada["Status Terhitung = WASPADA"]
    EvalLevel -- "Leq >= dB_Ribut" --> SetRibutLeq["Status Terhitung = RIBUT"]
    
    SetStatusRibut --> ApplyHysteresis
    SetTenang --> ApplyHysteresis
    SetNormal --> ApplyHysteresis
    SetWaspada --> ApplyHysteresis
    SetRibutLeq --> ApplyHysteresis["Terapkan Logika Hysteresis (Deadband 2 dB):<br/>Jika Status Turun, dB Harus Turun Melebihi (Batas - 2 dB)"]
    
    ApplyHysteresis --> CheckStateChange{"Apakah Status Akhir Berbeda dari Status Sebelumnya?"}
    CheckStateChange -- Tidak --> CheckOngoingNoise{"Status Tetap RIBUT?"}
    
    CheckOngoingNoise -- Ya --> CheckEscalation{"Durasi Bising > 10 Menit & Belum Dieskalasi?"}
    CheckEscalation -- Ya --> TriggerEscalationAlert["Picu Notifikasi ESKALASI Peringatan"] --> EndEval([Selesai])
    CheckEscalation -- Tidak --> EndEval
    CheckOngoingNoise -- Tidak --> EndEval
    
    CheckStateChange -- Ya --> UpdateRoomState["Perbarui Status Ruangan di Database"]
    UpdateRoomState --> IsNewRibut{"Apakah Status Baru = RIBUT?"}
    
    IsNewRibut -- Ya --> CheckCooldown{"Apakah Periode Cooldown Masih Aktif?"}
    CheckCooldown -- Ya --> LogSuppressed["Catat Alert Tertekan (Suppressed by Cooldown)"] --> EndEval
    CheckCooldown -- Tidak --> TriggerNewAlert["Buat Rekod Alert Baru (Status: OPEN) & Picu Pengiriman Notifikasi"] --> EndEval
    
    IsNewRibut -- Tidak --> WasOldRibut{"Apakah Status Sebelumnya Adalah RIBUT?"}
    WasOldRibut -- Ya --> TriggerResolved["Picu Notifikasi Opsi: Ruangan Sudah Kembali Tenang"] --> EndEval
    WasOldRibut -- Tidak --> EndEval
```

#### Diagram 13: Flowchart Notification Dispatching & Fallback
```mermaid
flowchart TD
    NStart([Event Pemicu Notifikasi Masuk]) --> FormatMsg["Format Templat Pesan:<br/>(Nama Ruang, Nilai dB, Waktu, Durasi, Tautan Dashboard)"]
    FormatMsg --> ChooseURL{"Pilih Tautan Dashboard Sesuai Mode:"}
    ChooseURL -- Mode ONLINE / HYBRID --> UsePublicURL["Sertakan PUBLIC_BASE_URL (https://...)"]
    ChooseURL -- Mode OFFLINE --> UseLocalURL["Sertakan LOCAL_BASE_URL (http://192.168...)"]
    
    UsePublicURL --> CheckInternet{"Apakah Server Terhubung ke Internet?"}
    UseLocalURL --> CheckInternet
    
    CheckInternet -- "Tidak (Mode OFFLINE)" --> FallbackLocal["Aktifkan Jalur Notifikasi Offline:<br/>1. Simpan Alert ke DB (Status: UNNOTIFIED)<br/>2. Tampilkan Pop-up Banner di Dashboard Web<br/>3. Nyalakan Buzzer/LED Lokal Ruangan"] --> NEnd([Selesai])
    
    CheckInternet -- "Ya (ONLINE / HYBRID)" --> CallTelegram["Kirim Request HTTP POST ke Telegram Bot API"]
    CallTelegram --> EvalTGResponse{"Response Telegram API?"}
    
    EvalTGResponse -- "200 OK" --> LogSuccess["Catat Notifikasi Sukses Terkirim di `notification_logs`"] --> UpdateCooldown["Perbarui Timestamp Cooldown Ruangan"] --> NEnd
    
    EvalTGResponse -- "429 Rate Limit" --> WaitRetry["Tunggu Retry-After Header (Exponential Backoff)"] --> CallTelegram
    
    EvalTGResponse -- "Gagal Jaringan / Timeout" --> RetryCount{"Sudah Retry 3 Kali?"}
    RetryCount -- Belum --> Backoff["Tunggu 2^N Detik"] --> CallTelegram
    RetryCount -- Sudah --> LogFailed["Tandai Notifikasi GAGAL di Database"] --> FallbackLocal
```

#### Diagram 14: Flowchart Watchdog Device Offline & Agregasi Data
```mermaid
flowchart TD
    subgraph Job_Watchdog ["Job 1: Pemantau Device Offline (Tiap 15 Detik)"]
        WStart([Mulai Eksekusi Watchdog]) --> GetDevices["Ambil Seluruh Device Berstatus 'ONLINE'"]
        GetDevices --> LoopDev{"Loop Tiap Device"}
        
        LoopDev --> CheckDiff["Hitung Selisih: Waktu Sekarang - last_seen"]
        CheckDiff --> IsStale{"Apakah Selisih > 45 Detik?"}
        
        IsStale -- Ya --> MarkOffline["Ubah Status Device Menjadi 'OFFLINE'"]
        MarkOffline --> CreateOfflineAlert["Buat Notifikasi Peringatan: 'Perangkat Ruang X Tidak Terhubung'"]
        CreateOfflineAlert --> DispatchAlert["Kirim Alert via Telegram / Dashboard"]
        DispatchAlert --> NextDev["Lanjut ke Device Berikutnya"]
        
        IsStale -- Tidak --> NextDev
        NextDev --> LoopDev
        LoopDev -- Selesai --> WEnd([Selesai Siklus Watchdog])
    end

    subgraph Job_Agregasi ["Job 2: Agregasi Time-Series (Tiap Jam)"]
        AStart([Mulai Agregasi Jam Baru]) --> GetRaw["Kueri Seluruh Data `readings` 1 Jam Terakhir"]
        GetRaw --> CalcMetrics["Hitung Nilai Min, Max, Avg, dan Leq per Ruangan"]
        CalcMetrics --> InsertHourly["Simpan ke Tabel `readings_hourly`"]
        InsertHourly --> PruneOld["Pembersihan Data: Hapus Data Mentah > 7 Hari"]
        PruneOld --> AEnd([Selesai Siklus Agregasi])
    end
```

#### Diagram 15: Flowchart Pemilihan Mode & Inisialisasi Tunnel
```mermaid
flowchart TD
    MStart([Mulai Inisialisasi Server Flask]) --> ReadEnv["Baca Variabel DEPLOY_MODE dari Environment / .env"]
    ReadEnv --> ModeSwitch{"Evaluasi DEPLOY_MODE"}
    
    ModeSwitch -- "offline" --> InitOffline["Atur BIND_ADDRESS = 0.0.0.0 (Akses LAN)<br/>Nonaktifkan ProxyFix<br/>Cookie: Secure=False<br/>HSTS: Disabled"]
    InitOffline --> StartFlask["Jalankan Server Flask/Gunicorn"] --> Ready([Server Siap Melayani])
    
    ModeSwitch -- "online" --> InitOnline["Atur BIND_ADDRESS = 127.0.0.1 (Hanya Loopback)<br/>Aktifkan ProxyFix(x_for=1, x_proto=1)<br/>Cookie: Secure=True<br/>HSTS: Enabled"]
    InitOnline --> CheckTunnelType{"Tipe Tunnel?"}
    
    CheckTunnelType -- "Named Tunnel (Rekomendasi)" --> RunNamed["Jalankan: cloudflared tunnel run perpustakaan-tunnel"]
    CheckTunnelType -- "Quick Tunnel" --> RunQuick["Jalankan: cloudflared tunnel --url http://localhost:5000"]
    
    RunNamed --> VerifyTunnel{"Tunnel Terhubung ke Cloudflare Edge?"}
    RunQuick --> VerifyTunnel
    
    VerifyTunnel -- Ya --> StartFlask
    VerifyTunnel -- Tidak --> LogTunnelErr["Catat Error Tunnel & Status DEGRADED"] --> FallbackPrompt{"Jaringan Lokal Tersedia?"}
    FallbackPrompt -- Ya --> RollbackOffline["Peringatan: Alihkan ke Mode OFFLINE"] --> InitOffline
    FallbackPrompt -- Tidak --> Abort([Gagal Start])
    
    ModeSwitch -- "hybrid" --> InitHybrid["Atur BIND_ADDRESS = 0.0.0.0 (Terima LAN & Tunnel)<br/>Aktifkan Dynamic ProxyFix & Dynamic Cookie Resolver<br/>(Secure=True jika skema HTTPS, Secure=False jika HTTP)"]
    InitHybrid --> RunNamed
```

---

### Bagian 4.C: Diagram Interaksi & Perilaku Sistem

#### Diagram 16: Sequence Diagram Ingest, Alerting & Session Lifecycle
```mermaid
sequenceDiagram
    autonumber
    actor ESP as Device ESP32
    participant Srv as Flask Server (/api/v1/ingest)
    participant DB as SQLite Database
    participant TG as Telegram Bot API
    actor User as Petugas / Admin
    participant UI as Dashboard Web Browser

    Note over ESP, Srv: 1. Siklus Ingest & Evaluasi Kebisingan (Mode ONLINE / OFFLINE)
    ESP->>Srv: POST /api/v1/ingest (Bearer Token, db_avg=68.5, peak=86.0, nonce, time)
    Srv->>Srv: Verifikasi Hash Token & Cek Anti-Replay (Delta Time <= 30s)
    Srv->>DB: INSERT INTO readings (...) & UPDATE devices SET last_seen=NOW
    Srv-->>ESP: 201 Created {"status": "success"}
    
    Srv->>Srv: Evaluasi Threshold: Leq >= 65 dB (Status: RIBUT)
    Srv->>DB: INSERT INTO alert_events (room_id, status='OPEN', level='RIBUT')
    
    alt Mode ONLINE / HYBRID (Internet Tersedia)
        Srv->>TG: POST /sendMessage (Ruang Baca Bising: 68.5 dB, Link Dashboard)
        TG-->>Srv: 200 OK (Message Delivered)
    else Mode OFFLINE (Tanpa Internet)
        Srv->>DB: UPDATE alert_events SET notified=FALSE
    end

    Note over User, UI: 2. Siklus Pemantauan & Acknowledge di Dashboard
    User->>UI: Buka URL Dashboard (/dashboard)
    UI->>Srv: GET /dashboard (Session Cookie)
    Srv->>DB: SELECT status, readings FROM rooms JOIN readings...
    DB-->>Srv: Return Data Terkini
    Srv-->>UI: Render HTML Jinja2 + Data JSON
    
    User->>UI: Klik Tombol "Acknowledge" pada Alert Aktif
    UI->>Srv: POST /dashboard/alerts/12/ack (CSRF Token)
    Srv->>DB: UPDATE alert_events SET status='ACKNOWLEDGED', ack_by=User
    Srv-->>UI: 200 OK (Badge Alert Berubah Menjadi Kuning)
```

#### Diagram 17: State Machine Sistem (Ruangan, Device, Alert, Token, Tunnel)
```mermaid
stateDiagram-v2
    [*] --> Status_Ruangan

    state Status_Ruangan {
        [*] --> TENANG : Booting Awal
        TENANG --> NORMAL : Leq >= 45 dB
        NORMAL --> WASPADA : Leq >= 55 dB
        WASPADA --> RIBUT : Leq >= 65 dB / Peak >= 85 dB
        
        RIBUT --> WASPADA : Leq < 63 dB (Deadband 2 dB)
        WASPADA --> NORMAL : Leq < 53 dB (Deadband 2 dB)
        NORMAL --> TENANG : Leq < 43 dB (Deadband 2 dB)
    }

    state Status_Device {
        [*] --> OFFLINE : Perangkat Terdaftar
        OFFLINE --> ONLINE : Kirim Data / Heartbeat Pertama
        ONLINE --> STALE : Tidak Ada Data > 30 Detik
        STALE --> OFFLINE : Tidak Ada Data > 45 Detik
        STALE --> ONLINE : Data Baru Diterima
    }

    state Status_Alert {
        [*] --> OPEN : Pemicu RIBUT Aktif
        OPEN --> ACKNOWLEDGED : Petugas Klik Konfirmasi
        OPEN --> RESOLVED : Status Ruangan Kembali Tenang (Otomatis)
        ACKNOWLEDGED --> RESOLVED : Status Ruangan Kembali Tenang
        RESOLVED --> [*]
    }

    state Status_Token {
        [*] --> ACTIVE : Diterbitkan oleh Admin
        ACTIVE --> ROTATED : Token Baru Diterbitkan
        ACTIVE --> REVOKED : Dibatalkan Manual oleh Admin
        ROTATED --> REVOKED
        REVOKED --> [*]
    }

    state Status_Tunnel {
        [*] --> DOWN : Service cloudflared Belum Aktif
        DOWN --> CONNECTED : Koneksi Edge Terbentuk
        CONNECTED --> DEGRADED : Ping Latensi Tinggi / Paket Drop
        DEGRADED --> CONNECTED : Jaringan Stabil Kembali
        DEGRADED --> DOWN : Internet Terputus Total
        CONNECTED --> DOWN : Internet Terputus
    }
```

#### Diagram 18: Use Case Diagram Rinci
```mermaid
graph TD
    subgraph Aktor ["Aktor Pengguna & Sistem"]
        Petugas["Petugas Perpustakaan"]
        Admin["Admin Sistem"]
        Device["Perangkat ESP32"]
        Cloudflare["Cloudflare Tunnel"]
    end

    subgraph Modul_Ingestion ["Modul Ingestion & Sinkronisasi"]
        UC01["Ingest Telemetri Sensor"]
        UC02["Sinkronisasi Waktu Server"]
        UC03["Kirim Heartbeat Berkala"]
    end

    subgraph Modul_Monitoring ["Modul Monitoring & Alerting"]
        UC04["Lihat Dashboard Live Ruangan"]
        UC05["Lihat Riwayat & Grafik Analisis"]
        UC06["Terima Alert Kebisingan"]
        UC07["Acknowledge Alert Aktif"]
    end

    subgraph Modul_Administrasi ["Modul Administrasi & Keamanan"]
        UC08["Login & Manajemen Sesi"]
        UC09["Pendaftaran & Rotasi Token Device"]
        UC10["Konfigurasi Ambang Batas Ruangan"]
        UC11["Ekspor Data ke Format CSV"]
        UC12["Pantau Status Layanan & Tunnel"]
    end

    Device --> UC01
    Device --> UC02
    Device --> UC03

    Petugas --> UC04
    Petugas --> UC05
    Petugas --> UC06
    Petugas --> UC07
    Petugas --> UC08

    Admin --> UC04
    Admin --> UC05
    Admin --> UC07
    Admin --> UC08
    Admin --> UC09
    Admin --> UC10
    Admin --> UC11
    Admin --> UC12

    Cloudflare -.->|Proxying Akses Jarak Jauh| UC01
    Cloudflare -.->|Proxying Akses Dashboard| UC04
```

---

### Bagian 4.D: Diagram Data & Keamanan

#### Diagram 19: Entity Relationship Diagram (ERD) Skema Database
```mermaid
erDiagram
    ROOMS ||--o{ DEVICES : hosts
    ROOMS ||--o{ READINGS : logs
    ROOMS ||--o{ READINGS_HOURLY : aggregates
    ROOMS ||--o{ ALERT_EVENTS : triggers
    DEVICES ||--o{ READINGS : sends
    DEVICES ||--o{ DEVICE_TOKENS : owns
    USERS ||--o{ ALERT_EVENTS : acknowledges
    USERS ||--o{ AUDIT_LOGS : performs

    ROOMS {
        integer id PK
        string name "Unique, mis. Ruang Baca Tenang"
        string description
        float threshold_normal "Default: 45.0"
        float threshold_warning "Default: 55.0"
        float threshold_noisy "Default: 65.0"
        float threshold_peak "Default: 85.0"
        integer cooldown_minutes "Default: 5"
        datetime created_at
    }

    DEVICES {
        integer id PK
        string device_code "Unique, mis. ESP32-R01"
        string name
        integer room_id FK
        string status "ONLINE | STALE | OFFLINE"
        datetime last_seen
        float firmware_version
        datetime created_at
    }

    DEVICE_TOKENS {
        integer id PK
        integer device_id FK
        string token_hash "SHA-256 Hex Hash"
        string status "ACTIVE | REVOKED | ROTATED"
        datetime created_at
        datetime revoked_at
    }

    READINGS {
        integer id PK
        integer device_id FK
        integer room_id FK
        float db_avg "Leq Jendela Ingest"
        float db_peak "Nilai Puncak Suara"
        integer seq_number "Anti-duplicate counter"
        string nonce "Random String"
        datetime measured_at "UTC Timestamp"
        datetime received_at "UTC Server Timestamp"
    }

    READINGS_HOURLY {
        integer id PK
        integer room_id FK
        datetime hour_bucket "UTC Waktu Jam"
        float db_min
        float db_max
        float db_avg
        float db_leq
        integer total_samples
    }

    ALERT_EVENTS {
        integer id PK
        integer room_id FK
        string status "OPEN | ACKNOWLEDGED | RESOLVED"
        string level "WASPADA | RIBUT"
        float trigger_db
        datetime started_at
        datetime acknowledged_at
        integer acknowledged_by FK
        datetime resolved_at
        boolean telegram_sent
    }

    USERS {
        integer id PK
        string username "Unique"
        string password_hash "Argon2 / Bcrypt"
        string role "admin | petugas"
        boolean is_active
        datetime last_login
        datetime created_at
    }

    AUDIT_LOGS {
        integer id PK
        integer user_id FK "Nullable"
        string ip_address "Resolved Client IP"
        string action "LOGIN_FAILED | TOKEN_REVOKED | dsb"
        string details "Keterangan JSON / Text"
        datetime created_at
    }
```

#### Diagram 20: Trust Boundary Diagram & Kontrol Keamanan Berlapis
```mermaid
graph TB
    subgraph Untrusted_Zone ["ZONA 1: TIDAK TEPERCAYA (Publik / LAN Bersama)"]
        Attacker["Potensial Penyerang<br/>(Sniffing / Tampering / Replay)"]
        PublicUser["Pengunjung Perpustakaan (WiFi Publik)"]
        IoT_Hardware["Perangkat ESP32 Fisik"]
    end

    subgraph SemiTrusted_Zone ["ZONA 2: SEMI-TEPERCAYA (Cloudflare Edge Network)"]
        CF_DDoS["Proteksi DDoS & WAF"]
        CF_SSL["Terminasi SSL/TLS Publik (HTTPS)"]
        CF_Header["Injeksi Header Asli (CF-Connecting-IP)"]
    end

    subgraph Perimeter_Security ["PERIMETER KEAMANAN & TITIK KONTROL (Boundary Filter)"]
        Ctrl1["Kontrol 1: Firewall Origin (Loopback Only di ONLINE / LAN Only di HYBRID)"]
        Ctrl2["Kontrol 2: Dynamic Client IP Resolver (Tolak Header Palsu)"]
        Ctrl3["Kontrol 3: Rate Limiting & DoS Throttling"]
        Ctrl4["Kontrol 4: Token Hash Verification & Anti-Replay Nonce"]
        Ctrl5["Kontrol 5: Strict CSP (default-src 'self') & Anti-XSS Autoescape"]
        Ctrl6["Kontrol 6: Dynamic Cookie Flags (Secure=True di HTTPS, False di HTTP LAN)"]
    end

    subgraph Trusted_Zone ["ZONA 3: TEPERCAYA (Aplikasi Flask & Penyimpanan Lokal)"]
        Flask_Engine["Flask Core Framework (App Factory)"]
        Service_Logic["Domain Service Layer"]
        DB_Storage[("Database SQLite WAL File System")]
        Secret_Env[("Environment Variables (.env / Secrets)")]
    end

    Untrusted_Zone -->|Akses Jalur Internet| SemiTrusted_Zone
    Untrusted_Zone -->|Akses Jalur Fisik LAN| Perimeter_Security
    SemiTrusted_Zone -->|Trafik Terowongan Outbound cloudflared| Perimeter_Security
    
    Perimeter_Security --> Flask_Engine
    Flask_Engine --> Service_Logic
    Service_Logic <--> DB_Storage
    Flask_Engine <..> Secret_Env
```

---

### Bagian 4.E: UI, Desain-ke-Kode & Perencanaan

#### Diagram 21: Sitemap & User Flow Navigasi Antarmuka
```mermaid
graph TD
    Landing["Halaman Root (/)"] --> CheckAuth{"Pemeriksaan Sesi Login"}
    
    CheckAuth -- Belum Login --> PageLogin["/dashboard/login<br/>(Form Login Username & Password)"]
    PageLogin --> ActionLogin["Validasi Kredensial & Role"]
    ActionLogin -- Gagal --> PageLogin
    ActionLogin -- Berhasil --> PageDashboard
    
    CheckAuth -- Sudah Login --> PageDashboard["/dashboard<br/>(Dashboard Utama: Ringkasan Ruangan)"]
    
    subgraph Dashboard_Views ["Area Antarmuka Dashboard"]
        PageDashboard --> NavDetail["/dashboard/rooms/{id}<br/>(Detail Ruangan: Grafik Live, Riwayat & Event)"]
        PageDashboard --> NavAlerts["/dashboard/alerts<br/>(Daftar Alert Kebisingan & Filter Status)"]
        
        NavAlerts --> ActionAck["Tombol: Acknowledge Alert"]
        
        subgraph Admin_Only_Area ["Khusus Role: Admin"]
            PageDashboard --> NavDevices["/dashboard/devices<br/>(Manajemen Perangkat & Penerbitan Token)"]
            PageDashboard --> NavConfig["/dashboard/settings<br/>(Pengaturan Ambang Batas & Notifikasi)"]
            PageDashboard --> NavStatus["/dashboard/status<br/>(Status Kesehatan Sistem, Mode & Tunnel)"]
            PageDashboard --> NavExport["/dashboard/export<br/>(Ekspor Data Laporan Sensor ke CSV)"]
        end
    end
    
    NavDevices --> ActionRegDev["Registrasi Device & Salin Token"]
    NavConfig --> ActionSaveThresh["Simpan Perubahan Threshold dB"]
    NavStatus --> ActionPing["Uji Latensi & Cek Log Koneksi"]
    
    PageDashboard --> ActionLogout["Logout -> Hapus Sesi"] --> PageLogin
```

#### Diagram 22: Gantt Chart Timeline Pengerjaan Proyek 4 Minggu
```mermaid
gantt
    title Jadwal Pelaksanaan Proyek IoT Pemantau Kebisingan (4 Minggu)
    dateFormat  YYYY-MM-DD
    section Fase 1: Perencanaan & Arsitektur
    Spesifikasi Kebutuhan & Desain Database    :done, f1_1, 2026-12-01, 4d
    Desain UI/UX di FigCraft & Token Mapping   :done, f1_2, 2026-12-03, 4d
    Rancang Arsitektur Mode & Setup Repository :done, f1_3, 2026-12-05, 3d

    section Fase 2: Implementasi Inti (Mode OFFLINE)
    Skeleton Flask App Factory & Database SQLite:active, f2_1, 2026-12-08, 4d
    Spesifikasi & Simulator Device ESP32       :active, f2_2, 2026-12-10, 4d
    Pipeline Ingestion, Auth Token & Anti-Replay: f2_3, 2026-12-12, 4d
    Build Tailwind CSS Lokal & Template Jinja2 : f2_4, 2026-12-14, 5d
    Milestone 1: Mode OFFLINE Berjalan Penuh   :milestone, m1, 2026-12-17, 0d

    section Fase 3: Integrasi ONLINE & HYBRID
    Instalasi & Setup Cloudflare Named Tunnel  : f3_1, 2026-12-18, 3d
    Integrasi Telegram Bot & Dynamic Resolver   : f3_2, 2026-12-20, 4d
    Dynamic Cookie HYBRID & Hardening Keamanan : f3_3, 2026-12-23, 3d
    Milestone 2: Mode ONLINE & HYBRID Sukses    :milestone, m2, 2026-12-25, 0d

    section Fase 4: Pengujian, QA & Persiapan Demo
    Uji Akurasi Sensor dB vs SLM Terkalibrasi   : f4_1, 2026-12-26, 3d
    Pengujian Matriks Kegagalan & Chaos Test    : f4_2, 2026-12-27, 3d
    Simulasi Skenario Demo UAS 7 Langkah        : f4_3, 2026-12-29, 2d
    Geladi Bersih & Penyiapan Plan B            : f4_4, 2026-12-30, 2d
    Milestone 3: Presentasi & Demo UAS          :milestone, m3, 2026-12-31, 0d
```

#### Diagram 23: Diagram Pipeline Desain-ke-Kode (FigCraft -> Tailwind -> Jinja2)
```mermaid
graph LR
    subgraph Design_Stage ["1. Perancangan UI (FigCraft)"]
        Variables["Design Tokens / Variables<br/>(Warna Status, Spacing kelipatan 4, Font)"]
        Components["Komponen Reusable<br/>(StatusBadge, RoomCard, GaugeMeter)"]
        Variants["Mode Variant<br/>(Light Mode & Dark Mode)"]
        Variables --> Components
        Variants --> Components
    end

    subgraph Translation_Stage ["2. Penerjemahan Token & Konfigurasi"]
        TailwindConfig["tailwind.config.js<br/>(Pemetaan Warna Semantik & Breakpoints)"]
        InputCSS["frontend/src/input.css<br/>(@tailwind base, components, utilities)"]
        ComponentsMacro["app/templates/macros/components.html<br/>(Macro Jinja2 per Komponen)"]
    end

    subgraph Build_Stage ["3. Kompilasi Lokal (Tailwind Standalone / CLI)"]
        BuildCmd["Tailwind CLI Compilation<br/>tailwindcss -i input.css -o dist.css --minify"]
        StaticDist["app/static/css/dist.css<br/>(Berkas CSS Bersih Tanpa Class Sampah)"]
    end

    subgraph Runtime_Serving ["4. Penyajian Runtime Flask"]
        JinjaTemplate["Template Halaman Jinja2<br/>(base.html, dashboard.html)"]
        StaticDist --> JinjaTemplate
        ComponentsMacro --> JinjaTemplate
        VendorAssets["app/static/vendor/<br/>(Chart.js Lokal, Ikon SVG Lokal)"] --> JinjaTemplate
        JinjaTemplate --> BrowserClient["Web Browser Petugas<br/>(100% Lokal, CSP 'self', Zero CDN)"]
    end

    Components -->|Ekspor Referensi HTML/CSS| ComponentsMacro
    Variables -->|Petakan Token| TailwindConfig
    TailwindConfig --> BuildCmd
    InputCSS --> BuildCmd
    BuildCmd --> StaticDist
```
