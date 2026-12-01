# Hushhh v0.0.1 — Smart Library Noise Monitoring System

Sistem pemantauan kebisingan ruang perpustakaan berbasis **IoT (ESP32 + Sensor Suara)**, **Flask (SQLite WAL)**, **Tailwind CSS (True Neutral Dark Mode)**, dan **Notifikasi Telegram**.

## Fitur Utama
- **Ingest Telemetri Aman:** Bearer Token (SHA-256 + reveal/copy terenkripsi di UI), validasi anti-replay timestamp, dan pencatatan latensi perangkat (`last_latency_ms`).
- **Klasifikasi Kebisingan Real-Time:** Rule-based (`TENANG`, `NORMAL`, `WASPADA`, `RIBUT`) dengan ambang batas bilangan bulat per ruangan dan cooldown anti-spam.
- **Dashboard Web Modular:** Anti-flicker PJAX navigation, 3-second live polling, grafik ruangan, serta True Neutral Dark Mode.
- **Manajemen Lengkap (CRUD):** Ruangan, Perangkat IoT (rotate/reveal/copy token), Ambang Batas, User (`admin`/`petugas` dengan guard anti self-downgrade), Notifikasi Telegram (template dinamis + panduan `@BotFather` & `getUpdates`), dan Log Audit (`UTC`/`WIB`/`WITA`/`WIT`).
- **Tri-Mode Deployment:** `OFFLINE` (LAN), `ONLINE` (Cloudflare Tunnel), dan `HYBRID`.

## Quickstart (Windows / PowerShell)

```powershell
# 1. Setup Python virtual environment & install dependencies
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt

# 2. Build local Tailwind CSS
npm install
npm run build:css

# 3. Inisialisasi database SQLite WAL (seed admin & petugas1)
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

## Dokumentasi Lanjutan
- [Tahap A Bagian 1-4](docs/01_TAHAP_A_BAGIAN_1_4.md)
- [Tahap A Bagian 5-14](docs/02_TAHAP_A_BAGIAN_5_14.md)
- [Tahap C: QA, DevOps Tri-Mode, Risiko & Demo UAS](docs/05_TAHAP_C_QA_DEVOPS_DEMO.md)
- [Block Diagram & Flowchart Sistem](docs/06_FLOWCHART_BLOCK_DIAGRAM.md)
