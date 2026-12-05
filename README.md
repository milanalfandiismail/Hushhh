# Hushhh v0.0.1 — Smart Library Noise Monitoring System

Sistem pemantauan kebisingan ruang perpustakaan berbasis **IoT (ESP32 + Sensor Suara KY-037 + Aktuator LED)**, **Flask (SQLite WAL)**, **Tailwind CSS (True Neutral Dark Mode)**, dan **Notifikasi Telegram**.

## Fitur Utama
- **Ingest Telemetri Aman:** Bearer Token (SHA-256 + reveal/copy di UI), validasi anti-replay timestamp/nonce, dan pencatatan latensi perangkat (`last_latency_ms`).
- **Rule Engine Real-Time:** Klasifikasi `TENANG`, `NORMAL`, `WASPADA`, `RIBUT` dengan jendela `Leq` & `Peak` yang dapat diatur di Settings (default `5 detik`), toleransi histeresis (default `2 dB`), `Peak Emergency`, cooldown anti-spam, serta pelacakan **Nama Perangkat** pemicu alert tertinggi.
- **Kontrol Aktuator Jarak Jauh:** Mode LED per perangkat (`AUTO` / `ON` / `OFF`) dari halaman `/devices` yang langsung dieksekusi ESP32 melalui respons ingest/heartbeat.
- **Notifikasi Telegram Async:** Pengiriman pesan di background thread agar respons ingest tetap cepat, mendukung template pesan dinamis & tombol tes di `/notifications`.
- **Dashboard Web Modular:** Anti-flicker PJAX navigation, 1-second live polling di seluruh tab, grafik ruangan, serta True Neutral Dark Mode.
- **Manajemen Lengkap (CRUD):** Ruangan, Perangkat IoT (rotate/reveal/copy token + mode LED), Ambang Batas & Rule Engine, User (`admin`/`petugas` dengan guard anti self-downgrade), dan Log Audit (`UTC`/`WIB`/`WITA`/`WIT`).
- **Tri-Mode Deployment:** `OFFLINE` (LAN), `ONLINE` (Cloudflare Tunnel), dan `HYBRID`.

## Quickstart (Windows / PowerShell)

```powershell
# 1. Setup Python virtual environment & install dependencies
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt

# 2. Build local Tailwind CSS
npm install
npm run build:css

# 3. Inisialisasi database SQLite WAL (seed admin, petugas1, ruang & device default)
.\.venv\Scripts\flask --app run.py init-db

# 4. (Opsional) Buat akun baru via CLI interaktif
.\.venv\Scripts\python scripts/create_admin.py

# 5. Jalankan server Flask
.\.venv\Scripts\python run.py
```

Akses dashboard di `http://127.0.0.1:5000/login` (default seed: `admin` / `admin123` atau `petugas1` / `petugas123`).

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
- [Firmware ESP32 (KY-037 ADC1 + Kalibrasi NVS + LED Aktuator)](firmware/esp32_hushhh/README.md)
