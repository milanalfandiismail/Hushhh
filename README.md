# Hushhh v0.0.1 — Smart Library Noise Monitoring System

Sistem pemantauan kebisingan ruang perpustakaan berbasis **IoT (ESP32 + Sensor Suara KY-037/I2S + Aktuator LED & Speaker TTS)**, **Flask (SQLite WAL)**, **Tailwind CSS (True Neutral Dark Mode)**, dan **Notifikasi Telegram**.

## Fitur Utama
- **Ingest Telemetri Aman:** Bearer Token (SHA-256 + reveal/copy di UI), validasi anti-replay timestamp/nonce, dan pencatatan latensi perangkat (`last_latency_ms`).
- **Rule Engine Real-Time:** Klasifikasi `TENANG`, `NORMAL`, `WASPADA`, `RIBUT` dengan jendela `Leq` & `Peak` yang dapat diatur di `/settings` (default `5 detik`), toleransi histeresis (default `2 dB`), `Peak Emergency`, cooldown dalam satuan **detik** (`cooldown_seconds`, default `30 detik`), serta pelacakan **Nama Perangkat** pemicu alert tertinggi.
- **Speaker TTS Otomatis & Broadcast Manual:** Peringatan suara Bahasa Indonesia (`gTTS` + `pydub` + `ffmpeg`, fallback Windows SAPI / `espeak-ng` / beep) ke ESP32 (DAC/I2S) yang mengikuti `cooldown_seconds` ruangan, otomatis bypass cooldown saat eskalasi `WASPADA` → `RIBUT`, serta mendukung mute/unmute per perangkat di `/devices`.
- **Kontrol Aktuator Jarak Jauh:** Mode LED per perangkat (`AUTO` / `ON` / `OFF`) dari halaman `/devices` yang langsung dieksekusi ESP32 melalui respons ingest/heartbeat.
- **Notifikasi Telegram Async:** Pengiriman pesan di background thread agar respons ingest tetap cepat, mendukung template pesan dinamis & tombol tes di `/notifications`.
- **Dashboard Web Modular:** Anti-flicker PJAX navigation, 1-second live polling di seluruh tab, grafik ruangan, serta True Neutral Dark Mode.
- **Manajemen Lengkap (CRUD):** Ruangan, Perangkat IoT (rotate/reveal/copy token + mode LED + speaker), Ambang Batas & Rule Engine, User (`admin`/`petugas` dengan guard anti self-downgrade), dan Log Audit (`UTC`/`WIB`/`WITA`/`WIT`).
- **Tri-Mode Deployment:** `OFFLINE` (LAN), `ONLINE` (Cloudflare Tunnel), dan `HYBRID`.

## Dependensi Sistem (Wajib untuk Audio TTS)

Server men-generate audio WAV 16 kHz mono secara bertahap dengan urutan prioritas:
1. **`gTTS` + `pydub` + `ffmpeg`** *(direkomendasikan — suara Bahasa Indonesia natural, butuh internet)*
2. **`Windows SAPI`** *(otomatis di Windows jika `gTTS`/`pydub`/`ffmpeg` belum tersedia)*
3. **`espeak-ng` / `espeak`** *(fallback offline di Linux/Ubuntu)*
4. **Beep fallback (`_fallback_beep.wav`)** *(jika semua engine di atas tidak tersedia)*

Pasang dependensi sistem sesuai OS Anda (paket Python `gTTS`, `pydub`, dan `audioop-lts` untuk Python 3.13+ sudah tercantum di `requirements.txt`):

- **Windows (PowerShell):**
  ```powershell
  winget install Gyan.FFmpeg
  ```
  *(Restart terminal setelah install agar `ffmpeg` terbaca di `PATH`.)*

- **Ubuntu / Linux (Production):**
  ```bash
  sudo apt update
  sudo apt install -y ffmpeg espeak-ng
  ```

> **Catatan Cache TTS (`instance/tts_cache/`):** Folder dan file `.wav` dibuat otomatis oleh server saat pertama kali terjadi alert `WASPADA`/`RIBUT` atau saat mengirim TTS manual dari dashboard. Jika sebelumnya sudah ada file `.wav` lama (misal hasil Windows SAPI/espeak) dan Anda baru saja memasang `ffmpeg` / paket `gTTS`, hapus file di `instance/tts_cache/*.wav` agar server men-generate ulang suara `gTTS`.

## Quickstart (Windows / PowerShell)

```powershell
# 1. Setup Python virtual environment & install dependencies
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt

# 2. (Opsional tapi disarankan) Buat file .env dari template
Copy-Item .env.example .env

# 3. (Opsional) Build ulang Tailwind CSS hanya jika Anda mengubah class HTML/CSS
# File frontend/css/main.css sudah tersedia di repository
npm install
npm run build:css

# 4. Jalankan server Flask (otomatis membuat/migrasi database & akun admin awal)
.\.venv\Scripts\python run.py
```

Akses dashboard di `http://127.0.0.1:5000/login` (akun awal otomatis: `admin` / `admin123`; ruangan, perangkat, dan user petugas dibuat langsung melalui dashboard).

## Quickstart Production (Ubuntu / Linux)

```bash
git pull origin main
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp -n .env.example .env
# Pastikan FLASK_ENV=production dan FLASK_DEBUG=0 di .env, lalu jalankan:
.venv/bin/python run.py
```

## Konfigurasi `.env` & Mode Production vs Debug

Sebelum menjalankan server (baik di Windows maupun Ubuntu), salin `.env.example` menjadi `.env`:
- **Windows (PowerShell):** `Copy-Item .env.example .env`
- **Ubuntu / Linux:** `cp .env.example .env`

Isi utama `.env`:
- `SECRET_KEY`: kunci rahasia session & CSRF (ganti dengan string acak yang panjang saat deploy).
- `FLASK_ENV` & `FLASK_DEBUG`: mengatur mode server (`production` atau `development`/`debug`).
- `DEPLOY_MODE`: mode jaringan (`OFFLINE`, `ONLINE`, atau `HYBRID`).
- *(Catatan: token Telegram & Chat ID tidak perlu diisi di `.env` — langsung atur di halaman web `/notifications` karena disimpan permanen di SQLite).*

**Cara membedakan & mengganti mode:**
- **Mode Production** (disarankan untuk server / Ubuntu):
  ```ini
  FLASK_ENV=production
  FLASK_DEBUG=0
  ```
  Saat `python run.py` dijalankan, di terminal akan muncul `Debug mode: off` (tanpa auto-reloader & tanpa debugger interaktif).
- **Mode Debug / Development** (untuk ngoding & testing lokal):
  ```ini
  FLASK_ENV=development
  FLASK_DEBUG=1
  ```
  Saat `python run.py` dijalankan, di terminal akan muncul `Debug mode: on` (auto-reload aktif saat file diubah). Jika file `.env` tidak dibuat sama sekali, server tetap berjalan dengan nilai default (`debug=on`).

## Simulator Perangkat ESP32
```powershell
.\.venv\Scripts\python scripts/simulate_device.py
```

## Pengujian
```powershell
.\.venv\Scripts\python -m pytest tests/
```

## Dokumentasi Diagram & Firmware
- [Block Diagram & Flowchart Sistem](docs/06_FLOWCHART_BLOCK_DIAGRAM.md)
- [Firmware ESP32 (KY-037 ADC1 + Kalibrasi NVS + LED & Speaker TTS)](firmware/esp32_hushhh/README.md)
