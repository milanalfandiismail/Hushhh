# Tahap C: QA Test Plan, DevOps Tri-Mode, Risiko, & Skrip Demo UAS

## 1. QA Test Plan & UAT Checklist
| ID | Skenario Uji | Ekspektasi | Status |
|---|---|---|---|
| QA-01 | Login user valid (`admin` / `petugas1`) | Redirect ke `/dashboard` + session aktif | PASS |
| QA-02 | Ingest tanpa Bearer Token | HTTP `401 Unauthorized` | PASS |
| QA-03 | Ingest dengan Token + `db_avg >= 65` | Alert `RIBUT` dibuat + Telegram antre | PASS |
| QA-04 | Acknowledge Alert oleh Petugas | Status berubah ke `ACKNOWLEDGED` + `AuditLog` | PASS |
| QA-05 | Export CSV Telemetri | File CSV terunduh dengan header valid | PASS |
| QA-06 | Akses Static Assets Offline | `main.css`, `theme-tokens.css`, `chart.umd.js`, `telemetry.js` HTTP 200 | PASS |

## 2. Panduan Operasional DevOps (Tri-Mode)
1. **Setup Awal:** Salin `.env.example` ke `.env`, jalankan `.\.venv\Scripts\flask --app run.py init-db`.
2. **Mode OFFLINE (LAN Only):** `.\scripts\start_hushhh.ps1 -Mode OFFLINE`
3. **Mode HYBRID (LAN + Cloudflare Tunnel):** Jalankan server + `cloudflared tunnel --config deploy/cloudflared.yml.example run`.

## 3. Risk Register Ringkas
- **R-01 Internet Putus:** Mitigasi dengan SQLite WAL lokal + mode HYBRID (LAN tetap jalan).
- **R-02 Spam Alert Telegram:** Mitigasi dengan cooldown/histeresis di `RuleBasedClassifier`.
- **R-03 Token Bocor:** Token device di-hash SHA-256 untuk verifikasi ingest, dan tampilan token di UI di-mask default.

## 4. Skrip Demo UAS (5 Menit)
1. Jalankan `.\scripts\start_hushhh.ps1 -Mode HYBRID`.
2. Login di `http://127.0.0.1:5000/login`.
3. Jalankan simulator: `.\.venv\Scripts\python scripts/simulate_device.py`.
4. Tunjukkan perubahan status `TENANG -> WASPADA -> RIBUT` di dashboard, notifikasi Telegram, & acknowledge alert.
