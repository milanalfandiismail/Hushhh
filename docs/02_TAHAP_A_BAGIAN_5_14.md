# PERENCANAAN PROYEK SISTEM PEMANTAU KEBISINGAN RUANGAN PERPUSTAKAAN (TUGAS UAS)
## DOKUMEN TAHAP A - BAGIAN 5 SAMPAI 14

---

## 5. Spesifikasi Hardware & Pengukuran

### 5.1 Bill of Materials (BOM) Lengkap
Berikut adalah estimasi biaya komponen perangkat keras untuk demonstrasi 2 unit node pemantau kebisingan (2 ruangan):

| No | Komponen / Modul | Spesifikasi Teknis | Kuantitas | Estimasi Harga Satuan (IDR) | Total Estimasi (IDR) | Alternatif Komponen |
|:---:|---|---|:---:|:---:|:---:|---|
| 1 | **Mikrokontroler ESP32** | ESP32 DevKit v1 (30 Pin, Dual Core, WiFi + BLE, 4MB Flash) | 2 unit | Rp65.000 | Rp130.000 | ESP32-WROOM-32D / ESP32-S3 |
| 2 | **Sensor Mikrofon Digital** | INMP441 Omnidirectional Digital I2S Microphone | 2 unit | Rp25.000 | Rp50.000 | ICS-43434 (I2S) / MAX4466 (Analog) |
| 3 | **Catu Daya (Power Adapter)** | Adaptor USB 5V 1A / 2A (Standar Charger Smartphone) | 2 unit | Rp20.000 | Rp40.000 | Power bank 5V / Port USB Laptop Host |
| 4 | **Kabel Daya & Pemrograman**| Micro USB to USB-A Cable (Data & Power, 1 meter) | 2 unit | Rp10.000 | Rp20.000 | Kabel USB bawaan smartphone |
| 5 | **Indikator Lokal** | LED Diffused 5mm (Hijau, Kuning, Merah) + Resistor 220Ω | 6 set | Rp1.500 | Rp9.000 | Modul RGB LED NeoPixel WS2812B |
| 6 | **Prototyping Board & Jumper**| Breadboard Mini 400 Titik + Paket Kabel Jumper F-F/M-F | 2 set | Rp18.000 | Rp36.000 | PCB Lubang Matrix (Soldered) |
| 7 | **Enclosure / Casing Prototipe**| Kotak Plastik Proyek Transparan X2 (10x6x3 cm) berlubang akustik | 2 unit | Rp12.500 | Rp25.000 | Casing Cetak 3D PLA / Kotak Kardus Modifikasi |
| **Total**| **Estimasi Budget Total Hardware** | | | | **Rp310.000** | *Sesuai batasan budget mahasiswa [ASUMSI]* |

### 5.2 Perbandingan & Pemilihan Sensor Mikrofon
| Parameter Evaluasi | INMP441 (Rekomendasi Utama) | MAX4466 (Analog dengan Op-Amp) | KY-037 / LM393 (Sound Detection) |
|---|---|---|---|
| **Jenis Antarmuka** | **I2S (Inter-IC Sound) Digital** | **Analog (Output Tegangan 0-3.3V)** | **Analog & Digital Threshold (Komparator)** |
| **Kebutuhan ADC ESP32** | **Tidak Butuh** (Sampling terintegrasi di IC sensor) | Sangat Bergantung pada ADC Internal ESP32 | Sangat Bergantung pada ADC Internal ESP32 |
| **Masalah ADC Non-linearitas**| **Bebas Masalah** (ADC ESP32 terkenal non-linear) | Terdistorsi parah di tegangan <0.5V dan >2.8V | Terdistorsi parah di tegangan ekstrem |
| **Imunitas Derau Listrik (Noise)**| **Sangat Tinggi** (Sinyal digital biner PCM) | Rendah (Rentan crosstalk dari RF WiFi ESP32) | Sangat Rendah (Terganggu derau suplai daya) |
| **Rentang Frekuensi Audio**| 60 Hz – 15 kHz (Cakupan vokal manusia sangat baik)| 20 Hz – 20 kHz | Rentang sempit, sensitivitas tidak rata |
| **Konsumsi Daya** | ~1.4 mA | ~0.5 mA | ~4 mA |
| **Rekomendasi UAS** | **Sangat Direkomendasikan [REKOMENDASI]** | Cadangan jika stok I2S habis | **DILARANG DIGUNAKAN** (Hanya komparator on/off) |

> **Alasan Pemilihan INMP441:** INMP441 menggunakan antarmuka I2S murni yang mengirimkan data audio digital terkuantisasi (24-bit PCM) langsung ke memori ESP32 via DMA (Direct Memory Access). Hal ini sepenuhnya menghindari kelemahan fatal ADC analog internal ESP32 yang memiliki masalah non-linearitas parah dan derau listrik induksi akibat transmisi radio WiFi.

### 5.3 Kalkulasi Nilai dB dari Sampel Audio (Algoritma & Pseudocode)
Nilai audio digital dari INMP441 diproses menggunakan rumus *Root Mean Square* (RMS) per jendela waktu 1 detik ($N = 16.000$ sampel pada sample rate 16 kHz):

1. **Kalkulasi Nilai RMS (Root Mean Square):**
   $$V_{\text{RMS}} = \sqrt{\frac{1}{N} \sum_{i=1}^{N} (s[i] - \text{DC\_offset})^2}$$
2. **Kalkulasi dBFS (Decibels relative to Full Scale):**
   $$\text{dBFS} = 20 \log_{10} \left( \frac{V_{\text{RMS}}}{V_{\text{MAX}}} \right)$$
   *(Di mana $V_{\text{MAX}} = 2^{23} - 1$ untuk kuantisasi audio 24-bit).*
3. **Kalkulasi Estimasi Sound Pressure Level (SPL dB):**
   $$\text{dB}_{\text{SPL}} = \text{dBFS} + \text{Calibration\_Offset}$$
4. **Kalkulasi Rata-rata Kontinu Setara (Leq Jendela $T$ detik):**
   $$L_{\text{eq}, T} = 10 \log_{10} \left( \frac{1}{K} \sum_{k=1}^{K} 10^{\frac{\text{dB}_k}{10}} \right)$$

```python
# Pseudocode Ekstraksi dB pada Firmware ESP32
KONSTANTA SAMPLE_RATE = 16000
KONSTANTA BUFFER_SIZE = 16000 # 1 detik sampel
KONSTANTA CALIBRATION_OFFSET = 93.5 # Diperoleh dari kalibrasi SLM

FUNGSI hitung_decibel(sampel_audio):
    total_kuadrat = 0.0
    dc_offset = hitung_rata_rata(sampel_audio)
    
    UNTUK SETIAP sampel DALAM sampel_audio:
        sampel_bersih = sampel - dc_offset
        total_kuadrat += (sampel_bersih * sampel_bersih)
        
    rms = AKAR(total_kuadrat / PANJANG(sampel_audio))
    JIKA rms <= 0:
        KEMBALIKAN 30.0 # Batas kebisingan minimum ruangan hening
        
    db_raw = 20 * LOG10(rms / 8388607.0) # 2^23 - 1
    db_spl = db_raw + CALIBRATION_OFFSET
    
    # Batasi pada rentang realistis lingkungan perpustakaan
    db_terkalibrasi = MAX(30.0, MIN(120.0, db_spl))
    KEMBALIKAN db_terkalibrasi
```

### 5.4 Prosedur Kalibrasi Sensor terhadap Sound Level Meter (SLM)
1. **Peralatan:** 1 unit Sound Level Meter (SLM) digital terkalibrasi (atau aplikasi smartphone SLM bersertifikasi seperti NIOSH Sound Level Meter pada perangkat iPhone) dan 1 unit ESP32 + INMP441.
2. **Setup Lingkungan:** Letakkan sensor INMP441 dan mikrofon SLM berdampingan pada jarak tepat 1 meter dari speaker sumber suara.
3. **Pengujian Multi-Titik:**
   - **Titik 1 (Ruang Hening):** Ukur kebisingan latar belakang (~40 dB). Catat selisih $\Delta_1 = \text{SLM}_1 - \text{Raw}_1$.
   - **Titik 2 (Suara Sedang):** Putar *pink noise* atau rekaman percakapan pada tingkat ~60 dB. Catat selisih $\Delta_2 = \text{SLM}_2 - \text{Raw}_2$.
   - **Titik 3 (Suara Keras):** Putar suara pada tingkat ~75 dB. Catat selisih $\Delta_3 = \text{SLM}_3 - \text{Raw}_3$.
4. **Kalkulasi Offset Rata-Rata:**
   $$\text{Calibration\_Offset} = \frac{\Delta_1 + \Delta_2 + \Delta_3}{3}$$
5. **Evaluasi Error Akurasi (Mean Absolute Error / MAE):**
   $$\text{MAE} = \frac{1}{M} \sum_{j=1}^{M} |\text{dB}_{\text{ESP32}}[j] - \text{dB}_{\text{SLM}}[j]|$$
   *Target: $\text{MAE} < 3.0\ \text{dB}$ [ASUMSI].*
6. **Kejujuran Akademik:** Mahasiswa harus menjelaskan kepada dosen penguji bahwa sensor mikrofon MEMS digital murah (INMP441) tanpa filter analog fisik dan tanpa ruang uji *anechoic* memberikan nilai **SPL relatif**, bukan nilai instrumen kelas industri (IEC 61672 Class 1). Namun untuk tujuan pendeteksian pola kebisingan perpustakaan, nilai relatif ini sangat konsisten dan memadai.

### 5.5 Panduan Penempatan Fisik Sensor di Perpustakaan
- **Ketinggian Pemasangan:** Pasang sensor pada ketinggian 1.2 hingga 1.5 meter dari lantai (setara dengan ketinggian telinga manusia saat duduk membaca di meja perpustakaan).
- **Penghindaran Sumber Derau Semu (False Noise):**
  - Pasang minimal berjarak 3 meter dari lubang hembusan pendingin udara (AC / diffuser HVAC) untuk mencegah turbulensi angin pada membran mikrofon.
  - Pasang minimal berjarak 2 meter dari engsel pintu keluar-masuk utama.
- **Cakupan Ruangan:** 1 unit sensor efektif memantau area seluas radius $5 - 8$ meter (kira-kira 4 hingga 6 meja baca kelompok). Untuk ruang baca besar (>50 m²), gunakan 2 unit sensor dan server akan mengagregasi status ruangan berdasarkan nilai maksimum/rata-rata sensor.

### 5.6 Spesifikasi Perilaku Firmware Tunggal (Single Firmware Spec)
Firmware ESP32 dibuat **hanya satu binary**. Perilaku fleksibel online/offline murni diatur oleh variabel konfigurasi:

1. **Variabel Konfigurasi di Non-Volatile Storage (NVS / Preferences):**
   - `DEVICE_ID` (string, mis. `"ESP32-R01"`)
   - `DEVICE_TOKEN` (string rahasia 32 karakter)
   - `WIFI_SSID` dan `WIFI_PASS`
   - `URL_OFFLINE` (string, mis. `"http://192.168.1.100:5000/api/v1/ingest"`)
   - `URL_ONLINE` (string, mis. `"https://perpustakaan-iot.my.id/api/v1/ingest"`)
   - `SERVER_MODE` (enum: `"OFFLINE"` | `"ONLINE"` | `"HYBRID"`)
   - `SEND_INTERVAL_SEC` (integer, default: 3 detik)
2. **Penanganan Skema URL & Validasi TLS:**
   - **Skema `http://` (OFFLINE/LAN):** Firmware menggunakan koneksi plain HTTP tanpa overhead TLS untuk efisiensi memori RAM dan kecepatan siklus sampling.
   - **Skema `https://` (ONLINE/Tunnel):** Firmware menggunakan WiFiClientSecure.
     - *Pilihan Validasi TLS:* Menggunakan **Bundel CA Root Publik Mozilla terkompresi** (`setCACert()`) atau setInsecure (`setInsecure()`) [PERLU DICEK].
     - *Trade-off:* Certificate pinning berisiko gagal saat Cloudflare merotasi sertifikat SSL edge otomatis (setiap 3 bulan), sedangkan memuat full CA memakan memori RAM ~40 KB. Untuk tugas UAS, disarankan menggunakan CA Root Cloudflare/Let's Encrypt atau mode validasi standar [REVIEW].
3. **Otoritas Waktu Tanpa Internet (Offline Time Synchronization):**
   - Saat boot di mode OFFLINE, protokol NTP publik (mis. `pool.ntp.org`) dipastikan **gagal**.
   - Solusi: Firmware melakukan HTTP GET ke endpoint server `/api/v1/time`. Response JSON menyertakan Unix timestamp presisi server: `{"server_time_utc": 1796049000}`.
   - Firmware mengalibrasikan Real-Time Clock (RTC) internal ESP32 dengan nilai tersebut. Dengan demikian, semua paket data selanjutnya memiliki timestamp yang sinkron terhadap server, sehingga validasi anti-replay berjalan sempurna tanpa internet.
4. **Alamat Server di LAN: IP Tetap vs mDNS [REVIEW]:**
   - *IP Tetap / DHCP Reservation:* Direkomendasikan untuk stabilitas UAS (`http://192.168.1.100:5000`).
   - *mDNS (`http://perpustakaan.local:5000`):* Menghindari keharusan menghafal IP, namun dukungan mDNS pada router murah sering kali tidak stabil atau memicu latensi resolusi 1-2 detik per request.
5. **Mekanisme Resiliensi Firmware:**
   - **Ring Buffer RAM/Flash:** Jika request HTTP gagal/timeout, data disimpan dalam buffer melingkar (kapasitas 50 titik data). Saat koneksi pulih, data dikirim secara batch.
   - **Hardware Watchdog Timer (WDT):** Diaktifkan dengan timeout 10 detik. Jika task sampling membeku, ESP32 me-restart otomatis.
6. **Failover Otomatis Antar URL: [Could]:**
   - Default: URL aktif ditentukan mutlak oleh variabel `SERVER_MODE`.
   - Logika Failover (Opsional): Jika URL aktif gagal mengirim data sebanyak 5 kali berturut-turut, firmware mencoba beralih ke URL alternatif selama 2 menit sebelum mencoba kembali ke URL utama.

### 5.7 Catu Daya, Casing & Privasi
- **Catu Daya:** Menggunakan regulator tegangan onboard ESP32 (AMS1117 3.3V) dengan kapasitor decoupling 100µF tambahan pada jalur daya sensor untuk meredam derau riak tegangan.
- **Indikator Fisik:** 3 LED warna: Hijau (Tenang/Normal), Kuning (Waspada), Merah (Bising/Error).
- **Prinsip Privasi Mutlak:** Firmware hanya menghitung amplitudo dan langsung membuang *buffer audio PCM* dari memori RAM. Tidak ada audio yang disimpan ke Flash ESP32 dan tidak ada rekaman suara yang dikirimkan melalui jaringan.

---

## 6. Protokol Komunikasi

### 6.1 Perbandingan HTTP(S) REST vs MQTT
| Kriteria Evaluasi | HTTP(S) REST API (Pilihan Utama) | MQTT (Message Queuing Telemetry Transport) |
|---|---|---|
| **Kebutuhan Broker Eksternal**| **Tidak Perlu** (Flask langsung bertindak sebagai server) | **Wajib Memasang Broker** (mis. Eclipse Mosquitto) |
| **Kecocokan Cloudflare Tunnel**| **Sangat Native & Mulus** (Protokol HTTP/1.1 & HTTP/2) | Butuh konfigurasi khusus (Cloudflare TCP Tunnel / WebSockets) |
| **Kompleksitas Kode Mahasiswa**| Sederhana (library baku `requests` / `urllib` / `Flask`) | Menengah (butuh library MQTT client, reconnection loop) |
| **Autentikasi & Header** | Standar HTTP (`Authorization: Bearer`, `X-API-Key`) | Kredensial username/password broker atau mTLS |
| **Dukungan Dashboard Web** | Native via Polling / SSE ke Flask | Butuh WebSockets bridge (MQTT over WS) |
| **Rekomendasi UAS** | **SANGAT DIREKOMENDASIKAN [REVIEW]** | Alternatif untuk pengembangan lanjutan (Won't) |

### 6.2 Tata Kelola Versi & Idempotensi
- **Versioning:** Semua endpoint data menggunakan prefiks `/api/v1/`.
- **Idempotency & Anti-Duplikasi:** Setiap payload sensor menyertakan `nonce` (string acak unik 8 karakter) dan `seq_number` (penghitung sekuensial integer). Jika server menerima paket dengan pasangan `(device_id, nonce)` yang sudah tercatat dalam 10 menit terakhir, server mengabaikan penulisan duplikat dan langsung mengembalikan respons `200 OK` tanpa memicu evaluasi status ulang.
- **Batch Ingest:** Format endpoint `/api/v1/ingest` mendukung payload objek tunggal maupun array JSON berisi hingga 10 rekod data tertunda hasil buffering offline.

### 6.3 Timeout, Retry & Exponential Backoff
- **Konfigurasi Timeout Client ESP32:**
  - Kondisi OFFLINE (LAN): Timeout koneksi 2.0 detik.
  - Kondisi ONLINE (Tunnel): Timeout koneksi 8.0 detik.
- **Backoff:** Jika pengiriman gagal, jeda pengiriman berikutnya dilipatgandakan: $t_{\text{wait}} = \min(30, 2^n \times 1.5)$ detik ditambah *jitter* acak $\pm 0.5$ detik untuk mencegah fenomena *thundering herd*.
- **Batas Ukuran Payload:** Payload ingest dibatasi maksimum 16 KB pada layer web server Flask.

---

## 7. Mode Akses & Deployment: OFFLINE, ONLINE, HYBRID

### 7.1 Definisi Mode & Matriks Perbandingan
| Parameter | Mode OFFLINE | Mode ONLINE | Mode HYBRID |
|---|---|---|---|
| **Alamat URL Akses** | `http://192.168.1.100:5000` | `https://perpustakaan-iot.my.id` | LAN: `http://192.168...` & Online: `https://...` |
| **Protokol Transport** | HTTP (Plain Text) | HTTPS (TLS v1.3 via Cloudflare Edge) | HTTP di LAN & HTTPS di Tunnel Simultan |
| **Ketergantungan Internet**| **Nol (0% Internet)** | Wajib Terhubung Internet | Internet untuk Tunnel, LAN Bebas Internet |
| **Aksesibilitas Pengguna**| Hanya Perangkat di WiFi/LAN Sama | Siapa Saja via Internet Publik | Klien LAN & Remote Internet Sekaligus |
| **Latensi Respons Ingest** | Sangat Rendah (< 10 ms) | Rendah – Menengah (~50 - 150 ms) | Sesuai Jalur Masuk Masing-Masing |
| **Kapan Digunakan** | Demo isolasi internet / darurat offline | Akses mobile / petugas di luar kampus | **Operasional Ideal Harian & Demo UAS** |

> **Perbandingan Pemilihan Cloudflare Tunnel:**
> Dibandingkan *Port Forwarding* (yang mengharuskan IP publik statis dan mengekspos port router ke pemindaian bot berbahaya) atau menyewa *VPS Cloud* (yang berbiaya bulanan dan memerlukan sinkronisasi database dua arah), **Cloudflare Named Tunnel** dipilih karena 100% gratis, membentuk koneksi outbound terenkripsi tanpa membuka port inbound, menyediakan sertifikat SSL gratis otomatis, dan memungkinkan server tetap berada di laptop fisik mahasiswa.

### 7.2 Satu Server, Satu Database (Single Source of Truth)
Pada mode **HYBRID**, sistem TIDAK menjalankan dua aplikasi terpisah atau dua basis data berbeda.
- Server Flask melakukan bind ke antarmuka `0.0.0.0:5000`.
- Daemon `cloudflared` meneruskan trafik tunnel dari internet ke `127.0.0.1:5000`.
- Komputer dan ESP32 di jaringan lokal mengirim request langsung ke `192.168.1.100:5000`.
- Kedua jalur ini bermuara pada satu proses Flask tunggal dan menulis ke berkas basis data SQLite yang sama persis (`hushhh_production.db`). Tidak ada replikasi, tidak ada risiko *split-brain*, dan pembaruan data langsung terlihat secara konsisten oleh seluruh klien.

### 7.3 Quick Tunnel vs Named Tunnel [REVIEW]
- **Quick Tunnel (`cloudflared tunnel --url ...`):** Tidak membutuhkan akun atau nama domain. Menghasilkan URL acak sementara (mis. `random-xyz.trycloudflare.com`).
  - *Kelemahan Fatal:* Setiap kali daemon di-restart, URL berubah. Hal ini tidak cocok untuk ESP32 karena variabel `URL_ONLINE` pada firmware harus ikut diubah setiap kali URL berganti.
- **Named Tunnel (Rekomendasi Utama):** Memerlukan akun Cloudflare dan domain terdaftar. Memiliki ID tunnel tetap dan di-routing ke subdomain permanen (mis. `perpustakaan-iot.my.id`). URL tidak pernah berubah selamanya.
- *Estimasi Biaya Domain [PERLU DICEK]:* Domain ekstensi `.my.id` atau `.biz.id` di registrar lokal Indonesia berkisar antara Rp12.000 hingga Rp15.000 per tahun.

### 7.4 Panduan Setup Cloudflared
1. **Instalasi CLI cloudflared:**
   ```bash
   # Windows (via winget / scoop)
   winget install --id Cloudflare.cloudflared
   
   # Linux Ubuntu / Debian
   curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
   echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared jammy main' | sudo tee /etc/apt/sources.list.d/cloudflared.list
   sudo apt-get update && sudo apt-get install cloudflared
   ```
2. **Login & Pembuatan Tunnel:**
   ```bash
   cloudflared tunnel login
   cloudflared tunnel create perpustakaan-tunnel
   # Catat Tunnel ID dan lokasi credentials file JSON yang dihasilkan
   ```
3. **Konfigurasi Berkas Ingress (`~/.cloudflared/config.yml`):**
   ```yaml
   tunnel: <TUNNEL_UUID_PLACEHOLDER>
   credentials-file: /path/to/<TUNNEL_UUID_PLACEHOLDER>.json

   ingress:
     - hostname: perpustakaan-iot.my.id
       service: http://127.0.0.1:5000
     - service: http_status:404
   ```
4. **Routing DNS & Menjalankan Service:**
   ```bash
   cloudflared tunnel route dns perpustakaan-tunnel perpustakaan-iot.my.id
   
   # Menjalankan sebagai background service otomatis
   sudo cloudflared service install
   sudo systemctl start cloudflared
   ```

### 7.5 Konfigurasi Flask per Mode & Aturan Cookie HYBRID
| Variabel Konfigurasi | Mode OFFLINE | Mode ONLINE | Mode HYBRID |
|---|---|---|---|
| `DEPLOY_MODE` | `offline` | `online` | `hybrid` |
| `BIND_ADDRESS` | `0.0.0.0` | `127.0.0.1` | `0.0.0.0` |
| `PUBLIC_BASE_URL` | (Kosong) | `https://perpustakaan-iot.my.id` | `https://perpustakaan-iot.my.id` |
| `LOCAL_BASE_URL` | `http://192.168.1.100:5000` | (Kosong) | `http://192.168.1.100:5000` |
| `TRUSTED_PROXY_CIDRS` | `[]` | `['127.0.0.1/32']` | `['127.0.0.1/32']` |
| `SESSION_COOKIE_SECURE`| `False` | `True` | **Dinamis (Per-Permintaan)** |

> **Aturan Khusus HYBRID untuk Cookie Session & HSTS [REVIEW]:**
> Jika flag cookie session di-hardcode `Secure=True`, maka petugas yang login melalui laptop meja sirkulasi via LAN (`http://192.168.1.100:5000`) akan gagal login karena browser menolak menyimpan cookie `Secure` pada koneksi plain HTTP.
> **Solusi Arsitektur:** Pada mode HYBRID, dibuat middleware `after_request` dinamis:
> - Jika permintaan masuk memiliki `request.is_secure` bernilai `True` (diteruskan dari Cloudflare Tunnel dengan skema HTTPS), set cookie dengan atribut `Secure=True; SameSite=Lax`. Tambahkan header `Strict-Transport-Security (HSTS)`.
> - Jika permintaan masuk berasal langsung dari soket LAN (`http://`), set cookie dengan `Secure=False; SameSite=Lax` dan jangan pernah menyertakan header HSTS agar koneksi LAN tidak diblokir oleh browser.

### 7.6 Pengaturan Sisi Cloudflare Edge
- **Bypass WAF / Bot Management untuk Path Ingestion:** Buat aturan *Custom WAF Rule* di Cloudflare Dashboard: Jika URI path diawali `/api/v1/ingest`, lewati pemeriksaan Managed Challenge/JS Challenge agar transmisi otomatis dari ESP32 tidak terblokir.
- **Cache Rules:** Matikan cache (Bypass Cache) untuk semua request ke `/api/*` dan `/dashboard/*` agar data yang diterima browser selalu *fresh*.
- **Cloudflare Access (Zero Trust) [REVIEW] [PERLU DICEK]:** Dapat digunakan untuk mengunci halaman admin `/dashboard/devices` dengan autentikasi email OTP, namun lewati bypass service token untuk rute ingest IoT.

### 7.7 Perilaku Polling vs SSE (Server-Sent Events) [REVIEW]
- Cloudflare Tunnel memiliki batas *idle timeout* default sebesar 100 detik untuk koneksi streaming HTTP.
- Server-Sent Events (SSE) memerlukan penanganan *keepalive heartbeat* (komentar `:ping\n\n` tiap 15 detik) dan mengikat satu worker thread gunicorn secara terus-menerus.
- **Rekomendasi UAS:** Gunakan **Periodic Polling via JavaScript (setiap 3 detik)** sebagai mekanisme default. Polling terbukti sangat stabil, tidak menguras worker gunicorn, dan otomatis pulih tanpa logika penanganan reconnect yang rumit jika WiFi berganti.

### 7.8 Perilaku Sistem Saat Terjadi Gangguan (Resilience Matrix)
- **Internet Lokasi Putus:**
  - Mode OFFLINE: Berjalan 100% normal tanpa dampak.
  - Mode ONLINE: Akses jarak jauh terputus.
  - Mode HYBRID: Akses LAN tetap berfungsi normal, dashboard menampilkan banner kuning `"Internet Terputus - Beroperasi Lokal"`, notifikasi Telegram diantrikan.
- **Daemon `cloudflared` Crash:** Service systemd/Windows otomatis me-restart daemon dalam 5 detik. Dashboard lokal tetap melayani tanpa gangguan.

### 7.9 Matriks Skenario Uji Per Mode (Testing Matrix)
1. Uji ESP32 -> Server via LAN (OFFLINE).
2. Uji ESP32 -> Server via Cloudflare Tunnel (ONLINE).
3. Uji Dashboard dibuka dari laptop di LAN lokal.
4. Uji Dashboard dibuka dari smartphone via data seluler 4G/5G.
5. Uji Simultan HYBRID: ESP32-A mengirim via LAN dan ESP32-B mengirim via Tunnel; verifikasi data tersimpan di satu tabel database yang sama.
6. Uji Pemutusan Tunnel saat demo: Dashboard LAN harus tetap aktif tanpa reload error.
7. Uji Pergantian Variabel URL pada ESP32 tanpa melakukan kompilasi ulang firmware.
8. Uji Penolakan Header IP Palsu (`X-Forwarded-For`) dari jaringan LAN.

---

## 8. Kontrak API

### 8.1 Tabel Spesifikasi Endpoint
| Method | Endpoint Path | Autentikasi | Parameter / Payload | Response Code & Body | Deskripsi & Rate Limit |
|---|---|---|---|---|---|
| **POST** | `/api/v1/ingest` | Token Device (`Bearer <token>`) | JSON Telemetri (Tunggal / Array) | `201 Created` / `400` / `401` / `403` / `429` | Ingestion data dB sensor. Limit: 10 req/s. |
| **POST** | `/api/v1/devices/heartbeat` | Token Device (`Bearer <token>`) | `{"device_id": "ESP32-R01"}` | `200 OK {"status": "alive"}` | Sinyal deteksi liveness. Limit: 1 req/s. |
| **GET** | `/api/v1/time` | Publik (Tanpa Auth) | Tidak ada | `200 OK {"server_time_utc": 1796049000}` | Sinkronisasi waktu device. Limit: 5 req/s. |
| **GET** | `/api/v1/rooms` | Session Cookie / API Key | Tidak ada | `200 OK [{"id": 1, "name": "...", ...}]` | Ambil status seluruh ruangan. |
| **GET** | `/api/v1/rooms/{id}/readings` | Session Cookie / API Key | `limit`, `since`, `aggregate` | `200 OK {"data": [...], "count": 50}` | Riwayat grafik kebisingan. Limit: 60 req/m. |
| **GET** | `/api/v1/alerts` | Session Cookie / API Key | `status`, `room_id`, `limit` | `200 OK [{"id": 10, "status": "OPEN"}]` | Daftar event alert kebisingan. |
| **POST** | `/api/v1/alerts/{id}/ack`| Session Cookie (Admin/Petugas)| CSRF Token | `200 OK {"status": "acknowledged"}` | Konfirmasi penanganan alert. |
| **POST** | `/api/v1/devices` | Session Cookie (Khusus Admin)| `{"name": "...", "room_id": 1}` | `201 Created {"token": "<raw_token>"}` | Daftarkan device baru. |
| **POST** | `/api/v1/devices/{id}/rotate`| Session Cookie (Khusus Admin)| CSRF Token | `200 OK {"new_token": "<token>"}` | Rotasi token device yang bocor. |
| **GET** | `/api/v1/export/readings` | Session Cookie / API Key | `start_date`, `end_date`, `format` | File CSV Attachment (`text/csv`) | Unduh riwayat rekaman data sensor. |
| **GET** | `/api/v1/system/status` | Session Cookie (Admin/Petugas)| Tidak ada | `200 OK {"mode": "hybrid", "tunnel": "UP"}`| Pemantauan status kesehatan server. |
| **GET** | `/health` | Publik (Tanpa Auth) | Tidak ada | `200 OK {"status": "ok"}` | Liveness probe (Zero Sensitive Info). |

### 8.2 Contoh Payload JSON Ingest & Aturan Validasi
```json
{
  "device_id": "ESP32-R01",
  "room_id": 1,
  "timestamp": 1796049000,
  "seq_number": 1042,
  "nonce": "k9X1mZ7p",
  "db_avg": 64.8,
  "db_peak": 82.1,
  "interval_sec": 3,
  "firmware_ver": "1.0.0",
  "rssi": -62
}
```

**Aturan Validasi Server:**
1. `device_id`: String alfanumerik, panjang 3-32 karakter. Wajib terdaftar di tabel `devices`.
2. `timestamp`: Integer UTC. Wajib berada dalam rentang $|\text{waktu\_server} - \text{timestamp}| \le 30$ detik.
3. `seq_number` & `nonce`: Kombinasi belum pernah diterima dalam jendela 10 menit terakhir (anti-replay).
4. `db_avg`: Float dalam rentang $30.0 \le \text{db\_avg} \le 120.0$.
5. `db_peak`: Float dalam rentang $\text{db\_avg} \le \text{db\_peak} \le 130.0$.

---

## 9. Model Data

### 9.1 Data Dictionary
- **`rooms`**: Menyimpan data identitas ruangan dan parameter ambang batas kebisingan.
  - `id` (INTEGER PK), `name` (VARCHAR(64) UNIQUE), `description` (TEXT), `threshold_normal` (FLOAT DEFAULT 45.0), `threshold_warning` (FLOAT DEFAULT 55.0), `threshold_noisy` (FLOAT DEFAULT 65.0), `threshold_peak` (FLOAT DEFAULT 85.0), `cooldown_minutes` (INTEGER DEFAULT 5), `created_at` (DATETIME).
- **`devices`**: Menyimpan unit perangkat keras ESP32 yang terpasang.
  - `id` (INTEGER PK), `device_code` (VARCHAR(32) UNIQUE), `name` (VARCHAR(64)), `room_id` (INTEGER FK), `status` (VARCHAR(16) DEFAULT 'OFFLINE'), `last_seen` (DATETIME), `firmware_version` (VARCHAR(16)), `created_at` (DATETIME).
- **`device_tokens`**: Menyimpan hash kredensial token autentikasi device.
  - `id` (INTEGER PK), `device_id` (INTEGER FK), `token_hash` (VARCHAR(64) INDEX), `status` (VARCHAR(16) DEFAULT 'ACTIVE'), `created_at` (DATETIME), `revoked_at` (DATETIME NULL).
- **`readings`**: Menyimpan data mentah time-series hasil pengukuran sensor.
  - `id` (INTEGER PK AUTOINCREMENT), `device_id` (INTEGER FK), `room_id` (INTEGER FK), `db_avg` (FLOAT), `db_peak` (FLOAT), `seq_number` (INTEGER), `nonce` (VARCHAR(16)), `measured_at` (DATETIME INDEX), `received_at` (DATETIME), `ingress_path` (VARCHAR(16) - 'LAN' / 'TUNNEL').
- **`readings_hourly`**: Tabel agregasi performa per jam.
  - `id` (INTEGER PK), `room_id` (INTEGER FK), `hour_bucket` (DATETIME INDEX), `db_min` (FLOAT), `db_max` (FLOAT), `db_avg` (FLOAT), `db_leq` (FLOAT), `total_samples` (INTEGER).
- **`alert_events`**: Menyimpan siklus hidup insiden kebisingan.
  - `id` (INTEGER PK), `room_id` (INTEGER FK), `status` (VARCHAR(16) DEFAULT 'OPEN'), `level` (VARCHAR(16)), `trigger_db` (FLOAT), `started_at` (DATETIME), `acknowledged_at` (DATETIME NULL), `acknowledged_by` (INTEGER FK NULL), `resolved_at` (DATETIME NULL), `telegram_sent` (BOOLEAN DEFAULT FALSE).
- **`users`**: Kredensial akun web dashboard.
  - `id` (INTEGER PK), `username` (VARCHAR(32) UNIQUE), `password_hash` (VARCHAR(255)), `role` (VARCHAR(16) - 'admin' / 'petugas'), `is_active` (BOOLEAN DEFAULT TRUE), `created_at` (DATETIME).

### 9.2 Optimasi SQLite WAL & Jalur Migrasi ke PostgreSQL
- **Konfigurasi Mesin SQLite:**
  ```sql
  PRAGMA journal_mode = WAL;        -- Memungkinkan pembacaan non-blocking saat transaksi penulisan berlangsung
  PRAGMA synchronous = NORMAL;     -- Keseimbangan optimal antara integritas data dan kecepatan penulisan disk
  PRAGMA busy_timeout = 5000;      -- Menunggu antrean kunci hingga 5000 ms sebelum melemparkan error database locked
  PRAGMA foreign_keys = ON;        -- Menjamin integritas referensial relasi tabel
  ```
- **Kapan Harus Migrasi ke PostgreSQL?**
  Jika sistem diperluas untuk memantau > 20 ruangan (> 20 device) dengan frekuensi kirim < 1 detik, atau jika dibutuhkan arsitektur multi-server dengan load balancing, SQLite dapat digantikan oleh PostgreSQL dengan mengganti string koneksi `DATABASE_URI` pada `.env` tanpa mengubah kode aplikasi Flask (memanfaatkan ORM SQLAlchemy).

---

## 10. Keamanan (Simple & Correct)

### 10.1 Manajemen Kredensial & Autentikasi
1. **Token Device:** Dihasilkan secara acak kriptografi (`secrets.token_urlsafe(32)`). Hanya ditampilkan sekali ke admin saat pembuatan, lalu disimpan dalam database hanya dalam bentuk hash **SHA-256**. Perangkat mengirimkannya via header `Authorization: Bearer <token>`.
2. **Session Dashboard:** Menggunakan cookie bertanda `HttpOnly` dan `SameSite=Lax`. Flag `Secure` diatur secara dinamis per-skema koneksi (aktif pada HTTPS, nonaktif pada HTTP LAN).
3. **Penyembunyian API Key:** Browser/dashboard TIDAK PERNAH memegang API Key. Klien browser berinteraksi menggunakan session cookie yang diproteksi token CSRF pada setiap operasi modifikasi data (POST/PUT/DELETE).

### 10.2 Header IP Klien & Pencegahan Spoofing
- Server Flask memproses header `CF-Connecting-IP` **HANYA JIKA** koneksi fisik masuk berasal dari loopback `127.0.0.1` (yang menandakan request diteruskan oleh daemon `cloudflared` lokal).
- Jika request datang dari antarmuka LAN lokal (`192.168.1.x`), server mengabaikan header `X-Forwarded-For` atau `CF-Connecting-IP` untuk mencegah penyerang lokal memalsukan IP mereka guna mengelabui sistem rate limiting dan audit logging.

### 10.3 Matriks Ancaman Keamanan (STRIDE Threat Model)
| Kategori STRIDE | Potensi Ancaman | Mode Terdampak | Dampak Risiko | Mitigasi yang Diimplementasikan |
|---|---|:---:|---|---|
| **Spoofing** | Penyerang menyamar sebagai sensor ESP32 untuk mengirim data palsu | Semua | Status ruangan termanipulasi | Token per-device (SHA-256 hash) + validasi ID device di DB. |
| **Tampering** | Data paket diubah saat melintasi jaringan | OFFLINE (LAN) | Nilai dB diubah penyerang | Isolasi jaringan WiFi dengan WPA2-Personal + validasi rentang logis nilai dB. |
| **Repudiation** | Petugas menyangkal telah mengabaikan atau meng-acknowledge alert | Semua | Tidak ada akuntabilitas | Pencatatan `acknowledged_by` dan tabel `audit_logs` persisten. |
| **Information Disclosure** | Kredensial token / data bocor ke pihak luar | ONLINE | Akses ilegal ke server | TLS 1.3 via Cloudflare Edge, masking token di log, CSP `'self'`. |
| **Denial of Service (DoS)** | Penyerang membanjiri request ke endpoint ingest | ONLINE / LAN | Server overload / database locked | In-memory rate limiting per-IP & per-token (10 req/s) + SQLite WAL mode. |
| **Elevation of Privilege** | Petugas biasa mengubah nilai ambang batas atau token | Semua | Konfigurasi sistem rusak | RBAC decorator (`@require_role('admin')`) pada route manajemen. |

---

## 11. Logika Ambang Batas Kebisingan (Rule-Based)

### 11.1 Level Status & Ambang Batas Default
| Level Status | Rentang dB (Default) | Warna Indikator UI | Keterangan & Kondisi Ruang Perpustakaan [ASUMSI] |
|:---:|:---:|:---:|---|
| **TENANG** | $< 45.0\ \text{dB}$ | **Hijau (Emerald)** | Suasana ideal perpustakaan, hanya bisikan pelan atau suara hening membaca. |
| **NORMAL** | $45.0 - 54.9\ \text{dB}$ | **Biru (Sky)** | Suara wajar langkah kaki, ketikan keyboard laptop, atau gesekan kertas buku. |
| **WASPADA** | $55.0 - 64.9\ \text{dB}$ | **Kuning (Amber)** | Percakapan pelan yang mulai mengganggu konsentrasi pengunjung di sekitarnya. |
| **RIBUT** | $\ge 65.0\ \text{dB}$ | **Merah (Rose)** | Percakapan keras, gelak tawa, panggilan telepon, atau suara bising yang melanggar tata tertib. |

### 11.2 Pseudocode Klasifikasi & Hysteresis
```python
# Logika Classifier Kebisingan
AMBANG_DEADBAND = 2.0 # 2 dB Hysteresis

FUNGSI evaluasi_status(prev_status, leq_30s, db_peak, room_cfg):
    # 1. Pengecekan Lonjakan Seketika (Instant Peak Trigger)
    JIKA db_peak >= room_cfg.threshold_peak:
        KEMBALIKAN "RIBUT" # Pemicu darurat langsung tanpa menunggu window Leq
        
    # 2. Evaluasi Nilai Rata-rata Leq
    status_baru = "TENANG"
    JIKA leq_30s >= room_cfg.threshold_noisy:
        status_baru = "RIBUT"
    SELAIN_JIKA leq_30s >= room_cfg.threshold_warning:
        status_baru = "WASPADA"
    SELAIN_JIKA leq_30s >= room_cfg.threshold_normal:
        status_baru = "NORMAL"
        
    # 3. Penerapan Hysteresis pada Penurunan Status
    JIKA prev_status == "RIBUT" DAN status_baru != "RIBUT":
        JIKA leq_30s >= (room_cfg.threshold_noisy - AMBANG_DEADBAND):
            KEMBALIKAN "RIBUT" # Tahan status agar tidak flapping
            
    JIKA prev_status == "WASPADA" DAN status_baru == "NORMAL":
        JIKA leq_30s >= (room_cfg.threshold_warning - AMBANG_DEADBAND):
            KEMBALIKAN "WASPADA" # Tahan status
            
    KEMBALIKAN status_baru
```

---

## 12. Notifikasi

### 12.1 Integrasi Telegram Bot (Kanal Utama)
- **Setup Bot:** Dibuat via `@BotFather` di Telegram, menghasilkan `TELEGRAM_BOT_TOKEN`.
- **Grup Petugas:** Seluruh petugas dimasukkan ke dalam satu grup Telegram koordinasi, dengan `TELEGRAM_CHAT_ID` berawalan tanda minus (mis. `-1001234567890`).
- **Format Pesan Markdown:**
  ```text
  🚨 PERINGATAN KEBISINGAN PERPUSTAKAAN 🚨
  Ruangan: Ruang Baca Tenang (Lt. 2)
  Tingkat Kebisingan: 68.4 dB (Leq) | Peak: 86.1 dB
  Status: RIBUT (Ambang Batas: >= 65.0 dB)
  Waktu Kejadian: 14:25:10 WIB
  Durasi Bising: 45 detik konsisten
  
  Segera lakukan penertiban pengunjung di lokasi.
  Pantau Dashboard: https://perpustakaan-iot.my.id/dashboard/rooms/1
  ```
- **Penanganan Kondisi OFFLINE:** Ketika server tidak memiliki sambungan keluar ke internet, request pengiriman pesan Telegram akan ditangkap oleh exception handler, ditandai sebagai `telegram_sent = False` di database, dan langsung dialihkan ke notifikasi visual di web dashboard lokal.

### 12.2 Perbandingan Kanal Alternatif [REVIEW]
| Kanal Notifikasi | Kemudahan Implementasi | Biaya Layanan | Keandalan | Berjalan Tanpa Internet? | Rekomendasi UAS |
|---|---|---|---|:---:|---|
| **Telegram Bot** | Sangat Mudah (HTTP POST) | **Gratis** | Sangat Tinggi | Tidak (Butuh Internet) | **Pilihan Utama [REKOMENDASI]** |
| **Dashboard Toast / Banner** | Sangat Mudah (Web JS) | **Gratis** | 100% Lokal | **Ya (100% Offline)** | **Wajib Diimplementasikan** |
| **Buzzer / LED Fisik Lokal** | Mudah (GPIO ESP32) | Sangat Murah | Seketika | **Ya (100% Offline)** | **Fitur Pendamping Hardware** |
| **WhatsApp Gateway (Fonnte)**| Menengah | Ada Batas Gratis | Bergantung Vendor Pihak Ketiga | Tidak | Kurang Cocok (Batas kuota) |
| **Email SMTP** | Mudah | Gratis | Lambat (Delay 1-5 menit) | Tidak | Kurang Cocok (Tidak real-time) |
| **Web Push Notification** | Sulit (Service Worker/VAPID)| Gratis | Menengah | Tidak (Perlu gateway push) | Terlalu Kompleks untuk UAS |

---

## 13. Failure Mode & Recovery (FMEA Matrix)

| ID | Komponen Terganggu | Deskripsi Kegagalan | Dampak ke Sistem | Metode Deteksi | Perilaku Sistem (Graceful Degradation) | Prosedur Pemulihan (Recovery) |
|---|---|---|---|---|---|---|
| **FM-01** | WiFi AP / Jaringan LAN | Sinyal WiFi putus / router mati | ESP32 tidak bisa kirim data ke server | ESP32 gagal `WiFi.status()` | ESP32 menyimpan data ke flash ring buffer lokal (maks 50 data). | Otomatis reconnect WiFi; upload data batch saat tersambung. |
| **FM-02** | Internet Kampus | Internet mati total di lokasi demo | Akses remote & Telegram down | `cloudflared` log `context deadline exceeded` | **Mode OFFLINE tetap berjalan 100% normal**; alert dialihkan ke banner web. | Sistem pulih otomatis seketika koneksi internet tersambung kembali. |
| **FM-03** | Server Laptop Host | Laptop mati / crash / restart | Seluruh sistem monitoring terhenti | Status ESP32 menunjukkan HTTP Connection Refused | ESP32 masuk mode buffering offline dan mencoba reconnect tiap 5 detik. | Jalankan script startup service; verifikasi integritas file SQLite. |
| **FM-04** | Database SQLite | File `.db` terkunci (database locked)| Request ingest gagal (500 Error) | Exception log SQLAlchemy `sqlite3.OperationalError` | Server mencoba kembali (retry 3x) berkat `busy_timeout=5000ms`. | Aktifkan mode WAL (`PRAGMA journal_mode=WAL;`). |
| **FM-05** | Sensor INMP441 Rusak | Jalur I2S terlepas / data 0 terus | Pembacaan dB macet di 0.0 atau 120.0 | Deteksi anomali: nilai identik selama 10x berturut-turut | Server menandai status sensor `ANOMALY` dan mengirim notifikasi teknisi. | Periksa kabel jumper hardware; ganti modul sensor cadangan. |
| **FM-06** | Jam ESP32 Desinkronisasi | Baterai RTC mati / NTP gagal offline | Timestamp selisih jauh (>30s) | Ingest ditolak: `403 Anti-Replay Failed` | Firmware membaca waktu dari endpoint server `/api/v1/time`. | Sinkronkan jam ESP32 otomatis via HTTP GET ke server sebelum kirim data. |
| **FM-07** | Daemon `cloudflared` Mati | Proses tunnel terhenti mendadak | URL publik menghasilkan Cloudflare Error 502/530 | Background monitor mendeteksi status tunnel `DOWN` | Server lokal LAN tetap melayani; status sistem mencatat degradasi tunnel. | Systemd / Windows service otomatis me-restart daemon `cloudflared`. |
| **FM-08** | Token Device Bocor | Token diketahui pihak tidak berhak | Penyerang berpotensi spam data palsu | Lonjakan frekuensi ingest tidak wajar dari IP baru | Admin melakukan pencabutan (*revoke*) token secara instan via dashboard. | Klik "Rotate Token" di dashboard; masukkan token baru ke ESP32. |
| **FM-09** | Cookie Secure di LAN HYBRID | Petugas login via HTTP di LAN gagal | Petugas meja sirkulasi tidak bisa login | Browser menolak menyimpan cookie session | Middleware dinamis otomatis melepas flag `Secure` pada koneksi plain HTTP. | Pastikan middleware `resolve_cookie_flags()` terpasang di Flask. |

---

## 14. Desain UI/UX (FigCraft) & Implementasi Frontend (Tailwind Lokal)

### 14.1 Pemetaan Design Token (FigCraft ke Tailwind CSS)
| Kategori Token | Variabel FigCraft | Class Tailwind CSS (Light Mode) | Class Tailwind CSS (Dark Mode) |
|---|---|---|---|
| **Warna Status: TENANG** | `status-calm` | `bg-emerald-50 text-emerald-700 border-emerald-200` | `dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800` |
| **Warna Status: NORMAL** | `status-normal` | `bg-sky-50 text-sky-700 border-sky-200` | `dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800` |
| **Warna Status: WASPADA** | `status-warning`| `bg-amber-50 text-amber-700 border-amber-200` | `dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800` |
| **Warna Status: RIBUT** | `status-noisy` | `bg-rose-50 text-rose-700 border-rose-200` | `dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800` |
| **Background Dasar** | `bg-surface` | `bg-slate-50` | `dark:bg-slate-900` |
| **Background Kartu** | `bg-card` | `bg-white shadow-sm border-slate-200` | `dark:bg-slate-800 dark:border-slate-700` |
| **Tipografi Utama** | `font-family` | `font-sans (Inter / System Native UI)` | `font-sans (Inter / System Native UI)` |
| **Radius Sudut** | `radius-default`| `rounded-xl (12px)` | `rounded-xl (12px)` |

### 14.2 Jebakan Class Dinamis & Penanganannya
> [!CAUTION]
> **Jebakan Class Dinamis Tailwind CSS:**
> Tailwind menggunakan static regex scanner saat kompilasi. Kode seperti `bg-{{ status }}-500` **TIDAK AKAN PERNAH DITEMUKAN** oleh compiler Tailwind, sehingga CSS warnanya tidak akan diikutsertakan ke dalam berkas `dist.css`, yang berakibat tampilan badge status menjadi polos/rusak!

**Solusi Arsitektur:** Buat *Lookup Dictionary* atau Jinja2 macro yang memetakan status secara eksplisit ke pasangan utility class lengkap:
```html
{# app/templates/macros/components.html #}
{% macro status_badge(status) %}
  {% if status == 'TENANG' %}
    <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800">
      <svg class="w-2 h-2 fill-current" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg>
      Tenang
    </span>
  {% elif status == 'NORMAL' %}
    <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800">
      <svg class="w-2 h-2 fill-current" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg>
      Normal
    </span>
  {% elif status == 'WASPADA' %}
    <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800">
      <svg class="w-2 h-2 fill-current" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg>
      Waspada
    </span>
  {% else %}
    <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800 animate-pulse">
      <svg class="w-2 h-2 fill-current" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg>
      Ribut
    </span>
  {% endif %}
{% endmacro %}
```

### 14.3 Pipeline Build Tailwind CSS Standalone vs npm [REVIEW]
- **Tailwind Standalone CLI (Rekomendasi Utama untuk UAS):** Berupa satu berkas executable binary tunggal (tersedia untuk Windows `.exe` dan Linux).
  - *Keuntungan:* Komputer demo sama sekali TIDAK MEMBUTUHKAN instalasi Node.js atau `npm`. Sangat memangkas beban instalasi mahasiswa.
- **Perintah Build:**
  ```bash
  # Mode Watch (Saat Pengembangan)
  ./tailwindcss -i frontend/src/input.css -o app/static/css/dist.css --watch
  
  # Mode Produksi (Kompilasi Minified)
  ./tailwindcss -i frontend/src/input.css -o app/static/css/dist.css --minify
  ```
- **Commit Berkas CSS [REVIEW]:** Berkas `app/static/css/dist.css` **WAJIB DI-COMMIT** ke dalam repositori Git. Hal ini menjamin bahwa saat kode di-clone ke laptop penguji atau laptop demo, aplikasi Flask langsung dapat dijalankan tanpa perlu melakukan tahapan kompilasi CSS ulang.

### 14.4 Struktur Template & Manajemen Aset Lokal
- Folder `app/static/vendor/chart.js/`: Menyimpan pustaka `chart.umd.js` (Chart.js v4.4.1 terunduh lokal) [PERLU DICEK].
- Folder `app/static/fonts/`: Menggunakan system native font stack (`system-ui, -apple-system, "Segoe UI", Roboto`) untuk meniadakan unduhan berkas font eksternal.
- Folder `app/static/icons/`: Seluruh ikon antarmuka (dashboard, volume, alert, server, user) disajikan sebagai SVG inline atau SVG sprite lokal.
- Tidak ada satu pun tag `<script>` atau `<link>` yang merujuk ke CDN eksternal (`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, atau `fonts.googleapis.com`). Hal ini menjamin terpenuhinya header CSP `default-src 'self'`.
