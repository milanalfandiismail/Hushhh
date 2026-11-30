# RUFLO 100 VIRTUAL AGENT SWARM ORCHESTRATION MATRIX
## Proyek: Sistem Pemantau Kebisingan Ruangan Perpustakaan Berbasis IoT (Tugas UAS)

---

### 1. Topologi Swarm Ruflo
Sistem swarm Ruflo dikonfigurasi menggunakan topologi **Hierarchical-Mesh (V3 Swarm)** dengan pembagian 10 Cluster/Squad fungsional, di mana masing-masing cluster dipimpin oleh 1 Cluster Lead Agent yang berkomunikasi melalui Ruflo Event Bus & HNSW Memory Store (`agentdb`), mengoordinasikan 9 Worker Agents. Total: **100 Virtual Agents**.

```mermaid
graph TD
    subgraph Ruflo_Coordinator ["Ruflo Swarm Coordinator (Hive-Mind)"]
        COO["A000: Swarm General Coordinator"]
    end

    COO --> S01["Squad 01: System Analysis (A001-A010)"]
    COO --> S02["Squad 02: IoT Hardware & DSP (A011-A020)"]
    COO --> S03["Squad 03: Protocol & Ingestion (A021-A030)"]
    COO --> S04["Squad 04: Multi-Mode Network & Tunnel (A031-A040)"]
    COO --> S05["Squad 05: Flask Core Architecture (A041-A050)"]
    COO --> S06["Squad 06: Data Model & SQLite WAL (A051-A060)"]
    COO --> S07["Squad 07: Security & Threat Model (A061-A070)"]
    COO --> S08["Squad 08: Threshold & Notification (A071-A080)"]
    COO --> S09["Squad 09: FigCraft & Tailwind UI (A081-A090)"]
    COO --> S10["Squad 10: QA, Resilience & Demo (A091-A100)"]
```

---

### 2. Matriks Penugasan 100 Virtual Agent Ruflo

#### Squad 01: System Analysis & Requirements Engineering (A001 - A010)
- **A001 (Lead)**: Principal System Analyst — Mengonsolidasikan ruang lingkup, menyusun batasan in-scope/out-of-scope, memvalidasi batasan UAS.
- **A002**: Stakeholder Persona Analyst — Memodelkan persona Petugas Perpustakaan, Admin/Teknisi, dan Kepala Perpustakaan.
- **A003**: Functional Requirements (FR) Architect — Mendefinisikan spesifikasi kebutuhan fungsional (FR-01 s/d FR-25).
- **A004**: Non-Functional Requirements (NFR) Architect — Merumuskan kebutuhan non-fungsional performa, sekuritas, ketersediaan, mode offline/online/hybrid.
- **A005**: User Story & Gherkin Specialist — Menulis user stories berformat Given/When/Then untuk seluruh fitur Must-Have.
- **A006**: Traceability Engineer — Membangun matriks ketertelusuran (Traceability Matrix: FR -> Diagram -> Modul -> Layar -> Test Case).
- **A007**: Domain Glossary & Standards Curator — Menyusun glosarium istilah akustik, jaringan, kriptografi, dan web UI.
- **A008**: MoSCoW Prioritization Specialist — Memetakan fitur ke dalam kategori Must, Should, Could, Won't agar realistis untuk UAS.
- **A009**: Academic & Feasibility Reviewer — Memastikan solusi realistis untuk mahasiswa, dapat diuji di lab, dan siap dipertanggungjawabkan di hadapan dosen.
- **A010**: System Boundary & DFD Specialist — Mengonstruksi diagram batas sistem, DFD Level 0 (Context Diagram), dan DFD Level 1.

#### Squad 02: IoT Hardware & Audio DSP Engineering (A011 - A020)
- **A011 (Lead)**: Principal Embedded & DSP Architect — Memimpin desain subsistem hardware dan algoritma ekstraksi desibel (dB).
- **A012**: Bill of Materials (BOM) Analyst — Menyusun daftar komponen perangkat keras, komparasi harga lokal (IDR), dan alternatif modul.
- **A013**: Acoustic Sensor Specialist — Menganalisis perbandingan sensor INMP441 (I2S), MAX4466 (Analog), KY-037 dan menetapkan rekomendasi.
- **A014**: Audio Sampling & Math Modeler — Merumuskan pseudocode kalkulasi RMS, dBFS, Leq windowing, dan pembobotan frekuensi (A-weighting filter).
- **A015**: Calibration Protocol Engineer — Merancang protokol kalibrasi sensor dua titik terhadap Sound Level Meter (SLM) dan kalkulasi MAE/RMSE.
- **A016**: Physical Placement & Room Acoustics Guide — Menentukan pedoman penempatan sensor fisik (tinggi, jarak pantul, jarak AC/pintu) di ruang perpustakaan.
- **A017**: Single Firmware State Specification — Merancang spesifikasi firmware tunggal ESP32, non-volatile storage (NVS/Preferences), dan parameter URL.
- **A018**: Timekeeper & Offline Time Sync Specialist — Merancang mekanisme sinkronisasi waktu tanpa internet (server timestamp handshake) vs NTP publik.
- **A019**: Power, Enclosure & Local Indicator Designer — Mendesain spesifikasi catu daya 5V, casing pelindung, dan indikator status lokal (LED/Buzzer).
- **A020**: Privacy & Acoustic Compliance Auditor — Memastikan sistem beroperasi purely data-level (hanya angka dB, zero audio recording/streaming) demi privasi pengunjung.

#### Squad 03: Communication Protocols, Serialization & Ingestion (A021 - A030)
- **A021 (Lead)**: Principal Protocol Architect — Memimpin desain protokol komunikasi data sensor-ke-server.
- **A022**: Protocol Trade-off Evaluator — Menganalisis perbandingan mendalam HTTP/REST vs MQTT dalam konteks Cloudflare Tunnel dan keterbatasan UAS.
- **A023**: Ingest Payload Schema Designer — Menetapkan kontrak skema JSON payload ESP32 (device_id, room, timestamp, nonce, db_avg, db_peak, interval).
- **A024**: Idempotency & De-duplication Engineer — Merancang pencegahan data ganda menggunakan kombinasi device_id + seq_number/nonce.
- **A025**: Batch Upload & Offline Buffer Specialist — Merancang skema payload batch saat koneksi pulih setelah ESP32 buffering di RAM/Flash.
- **A026**: Network Timeout & Backoff Modeler — Menentukan konfigurasi timeout berbeda untuk kondisi OFFLINE (LAN: 2s) vs ONLINE (Tunnel: 8s) dengan exponential jitter.
- **A027**: Heartbeat & Liveness Protocol Designer — Merancang endpoint liveness `/api/v1/devices/heartbeat` dan deteksi status device.
- **A028**: Clock Drift & Timestamp Validation Specialist — Merancang toleransi selisih jam (drift tolerance) antara ESP32 dan server (max ±30 detik).
- **A029**: API Versioning & Deprecation Strategist — Merancang tata kelola URL `/api/v1` untuk backward compatibility.
- **A030**: Wire Overhead & Payload Optimizer — Mengoptimalkan ukuran payload JSON agar muat dalam MTU jaringan tanpa fragmentasi.

#### Squad 04: Multi-Mode Network, Cloudflare Tunnel & Hybrid Infrastructure (A031 - A040)
- **A031 (Lead)**: Principal DevOps & Network Architect — Memimpin rancangan arsitektur jaringan OFFLINE, ONLINE, dan HYBRID.
- **A032**: Offline LAN Topology Specialist — Merancang topologi jaringan lokal tanpa internet (WiFi router/hotspot, static IP vs mDNS, no-gateway mode).
- **A033**: Online Cloudflare Tunnel Specialist — Merancang arsitektur Named Tunnel cloudflared, ingress rules, routing DNS, dan koneksi outbound-only.
- **A034**: Hybrid Multi-Homed Network Architect — Merancang arsitektur single server melayani binding simultan (LAN interface 0.0.0.0 & loopback 127.0.0.1).
- **A035**: Quick Tunnel vs Named Tunnel Evaluator — Menganalisis komparasi Quick Tunnel vs Named Tunnel terhadap kestabilan URL_ONLINE di firmware.
- **A036**: Cloudflared Daemon & Systemd Engineer — Menulis konfigurasi service `cloudflared` (Linux systemd & Windows service) dengan auto-restart on failure.
- **A037**: Client IP Resolution Specialist — Merancang modul resolver IP klien yang aman (hanya percaya header CF-Connecting-IP jika request berasal dari 127.0.0.1).
- **A038**: Network Partition & Failure Mode Modeler — Memodelkan perilaku sistem saat internet putus, tunnel flapping, atau router restart.
- **A039**: Cloudflare Edge WAF & Cache Rule Engineer — Menentukan konfigurasi bypass cache untuk API, bypass WAF bot check untuk endpoint ingest.
- **A040**: Go-Live & Network Pre-Flight Checklist Engineer — Menyusun checklist verifikasi jaringan sebelum demonstrasi UAS.

#### Squad 05: Flask Modular Backend Architecture (A041 - A050)
- **A041 (Lead)**: Principal Python/Flask Architect — Memimpin perancangan modular Flask (Application Factory, Blueprints, Domain Services).
- **A042**: App Factory & Multi-Mode Config Specialist — Merancang `create_app()` yang digerakkan oleh variabel konfigurasi `DEPLOY_MODE` tanpa percabangan logika bisnis.
- **A043**: Ingest API Blueprint Engineer — Merancang blueprint `/api/v1/ingest` untuk penerimaan data sensor berkinerja tinggi.
- **A044**: Dashboard Session Blueprint Engineer — Merancang blueprint web `/dashboard` berbasis session cookie untuk petugas dan admin.
- **A045**: Management API Blueprint Engineer — Merancang endpoint CRUD ruangan, device, threshold, dan user admin.
- **A046**: Server Time Authority Blueprint Engineer — Merancang endpoint `/api/v1/time` sebagai otoritas waktu bagi ESP32 saat offline.
- **A047**: Observability & Health Blueprint Engineer — Merancang endpoint `/health` dan `/api/v1/system/status` tanpa membocorkan kredensial.
- **A048**: Error Handling & Uniform Response Specialist — Merancang handler seragam untuk error HTTP (400, 401, 403, 404, 413, 422, 429, 500).
- **A049**: Background Scheduler Architect — Merancang background job (APScheduler) untuk deteksi device stale dan agregasi data time-series.
- **A050**: Tunnel Status Monitor Service Specialist — Merancang service background yang melakukan probe berkala terhadap status koneksi Cloudflare Tunnel.

#### Squad 06: Data Modeling, SQLite WAL & Time-Series Aggregation (A051 - A060)
- **A051 (Lead)**: Principal Database Architect — Memimpin perancangan skema data relational, optimasi indeks, dan strategi time-series.
- **A052**: Relational Schema & ERD Modeler — Menyusun Entity Relationship Diagram (ERD) lengkap dengan entitas Room, Device, Reading, Alert, User, Token.
- **A053**: SQLite WAL Mode & Concurrency Specialist — Mengonfigurasi engine SQLite: Write-Ahead Logging (WAL), synchronous=NORMAL, dan busy_timeout=5000ms.
- **A054**: Time-Series Storage & Downsampling Engineer — Merancang skema tabel data mentah (`readings`) dan tabel agregasi menit/jam (`readings_hourly`).
- **A055**: Retention Policy & Pruning Specialist — Merancang job pembersihan data mentah (retensi 7 hari untuk mentah, 90 hari untuk agregasi).
- **A056**: Timezone & DateTime Integrity Engineer — Menetapkan standar penyimpanan UTC di database dan konversi ke Asia/Jakarta (WIB) pada layer presentasi.
- **A057**: Database Migration & PostgreSQL Path Architect — Menyusun konfigurasi Flask-Migrate (Alembic) dan pemetaan transisi ke PostgreSQL.
- **A058**: Database Backup & Disaster Recovery Engineer — Menyusun skrip cold/hot backup SQLite via `.backup` API dan prosedur verifikasi restore.
- **A059**: Pagination & Cursor Specialist — Merancang pagination berbasis limit-offset dan cursor-based untuk query riwayat pembacaan sensor.
- **A060**: Security Audit Log Schema Specialist — Merancang skema tabel `audit_logs` untuk mencatat login gagal, token revocations, dan perubahan threshold.

#### Squad 07: Security Architecture, Threat Modeling & Access Control (A061 - A070)
- **A061 (Lead)**: Principal Security Architect — Memimpin desain keamanan aplikasi, autentikasi berlapis, dan threat modeling OWASP.
- **A062**: Device Token Management Specialist — Merancang siklus hidup device token (hashing SHA-256 di DB, Bearer auth, rotasi, pencabutan instan).
- **A063**: External API Key & Scope Architect — Merancang skema API Key (header `X-API-Key`) dengan scope read/admin untuk integrasi pihak ketiga.
- **A064**: Anti-Replay & Timestamp Verification Engineer — Merancang validasi anti-replay (delta timestamp server vs device <= 30 detik + nonce tracking).
- **A065**: Hybrid Dynamic Cookie & HSTS Specialist — Merancang aturan cookie dinamis (Secure flag aktif pada request HTTPS via tunnel, dinonaktifkan pada request HTTP via LAN).
- **A066**: Strict CSP & Local Asset Hardening Specialist — Merancang header Content Security Policy (CSP `default-src 'self'`) tanpa ketergantungan CDN eksternal.
- **A067**: Rate Limiting & DoS Protection Specialist — Mengonfigurasi rate limiting cerdas berdasarkan IP klien sebenarnya (10 req/s untuk ingest, 5 req/min untuk login).
- **A068**: Jinja2 Autoescape & Anti-XSS Auditor — Memverifikasi sanitasi input pada nama ruangan, device, dan larangan penggunaan filter `|safe`.
- **A069**: Password Hashing & RBAC Engineer — Mengimplementasikan hashing password Argon2/Bcrypt dan otorisasi berbasis peran (Admin vs Petugas).
- **A070**: STRIDE Threat Modeler & OWASP Compliance Auditor — Menyusun matriks ancaman STRIDE untuk mode OFFLINE, ONLINE, dan HYBRID.

#### Squad 08: Noise Classification, Threshold Engine & Notification (A071 - A080)
- **A081 (Lead)**: Principal Decision & Alerting Architect — Memimpin perancangan logika klasifikasi kebisingan dan dispatch notifikasi.
- **A072**: Noise Level Baseline Modeler — Menentukan ambang batas status ruangan: TENANG (<45 dB), NORMAL (45-55 dB), WASPADA (55-65 dB), RIBUT (>=65 dB).
- **A073**: Smoothing & Leq Windowing Specialist — Merancang algoritma moving average / Leq (30 detik sliding window) untuk meredam lonjakan instan.
- **A074**: Peak Burst & Instant Trigger Modeler — Merancang trigger instan jika terjadi peak suara keras (mis. >=85 dB) tanpa menunggu window rata-rata.
- **A075**: Hysteresis & Anti-Flapping Engineer — Menerapkan deadband hysteresis (2 dB) untuk mencegah osilasi status status yang berkedip cepat.
- **A076**: Cooldown & Alert Escalation Specialist — Merancang cooldown notifikasi (mis. 5 menit) dan eskalasi pesan jika ruangan tetap bising >10 menit.
- **A077**: Pluggable Classifier Interface Architect — Merancang abstract interface `BaseNoiseClassifier` dengan implementasi `RuleBasedClassifier` dan roadmap `FuzzyClassifier`.
- **A078**: Telegram Bot Notification Specialist — Merancang integrasi Telegram Bot API, format pesan Markdown, chat_id grup petugas, dan rate limiting Telegram.
- **A079**: Multi-Channel Notification Provider Specialist — Merancang Notification Service dengan Strategy Pattern (Telegram, Webhook, Dashboard Toast, Local Buzzer).
- **A080**: Device Offline & Heartbeat Watchdog Specialist — Merancang logika deteksi device stale/offline jika data tidak masuk >45 detik.

#### Squad 09: UI/UX (FigCraft) & Tailwind CSS Engineering (A081 - A090)
- **A081 (Lead)**: Principal UI/UX & Design Systems Architect — Memimpin perancangan visual di FigCraft dan penerjemahan ke Tailwind CSS lokal.
- **A082**: Information Architecture & Sitemap Specialist — Merancang sitemap, alur navigasi pengguna (User Flow), dan layout 12 kolom responsif.
- **A083**: FigCraft Design Token Specialist — Merancang variables FigCraft (warna status, font, spacing kelipatan 4px, border radius) untuk Light & Dark mode.
- **A084**: FigCraft Component & Variant Modeler — Merancang komponen reusable (StatusBadge, RoomCard, GaugeMeter, AlertItem, ConnectionIndicator).
- **A085**: FigCraft-to-Tailwind Token Mapper — Memetakan variabel FigCraft ke `tailwind.config.js` tanpa kehilangan konsistensi semantik.
- **A086**: Jinja2 Component Macro Engineer — Menerjemahkan komponen UI menjadi macro Jinja2 modular (`macros/components.html`).
- **A087**: Dynamic Class Anti-Pattern Specialist — Menghindari interpolasi class dinamis (mis. `bg-{{status}}-500`) dengan membangun lookup dictionary status-ke-class.
- **A088**: Local Frontend Asset Bundler — Mengelola distribusi lokal Chart.js, Inter/system font, dan SVG icons di `app/static/vendor/` tanpa CDN.
- **A089**: Accessibility & Contrast Auditor (WCAG AA) — Memastikan rasio kontras warna teks dan badge memenuhi standar WCAG AA dengan indikator ganda (warna + ikon + label).
- **A090**: Dashboard Real-time Polling & State JS Specialist — Menulis JavaScript modular murni (vanilla JS) untuk polling berkala, render Chart.js, dan banner indikator koneksi.

#### Squad 10: Reliability, Failure Modes, QA Testing & Demo Readiness (A091 - A100)
- **A091 (Lead)**: Principal QA & Resilience Architect — Memimpin penyusunan rencana pengujian, matriks failure mode, dan orkestrasi skenario demo UAS.
- **A092**: Failure Mode & Effects Analysis (FMEA) Specialist — Menyusun tabel analisis kegagalan sistem (jaringan, database, hardware, tunnel, cloudflare).
- **A093**: Multi-Mode Integration Test Specialist — Merancang skenario uji fungsional untuk ketiga mode deployment (OFFLINE, ONLINE, HYBRID).
- **A094**: Chaos & Network Partition Tester — Merancang prosedur pengujian kabel LAN dicabut, internet dimatikan, dan tunnel dimatikan saat demo berlangsung.
- **A095**: Device Python Simulator Specialist — Merancang skrip simulator ESP32 multi-kondisi (`scripts/simulate_device.py`) untuk demo tanpa hardware.
- **A096**: Acoustic SLM Accuracy Verification Tester — Merancang metodologi pengujian akurasi pengukuran dB sensor vs sound meter standar (MAE target < 3 dB).
- **A097**: Security Vulnerability & OWASP Penetration Tester — Merancang unit test untuk validasi token palsu, uji replay attack, dan tamper header IP.
- **A098**: Lighthouse & Frontend Performance Auditor — Mengaudit performa web, First Contentful Paint (FCP), dan memastikan 0 external request pada mode OFFLINE.
- **A099**: Live Demo Step-by-Step Director — Menyusun skenario demo bertahap 7 langkah yang terstruktur untuk presentasi di depan dosen penguji.
- **A100**: Defense & Lecturer Q&A Anticipation Specialist — Menyusun 15 daftar pertanyaan kritis dosen penguji beserta kerangka jawaban argumentatif berbasis data.
