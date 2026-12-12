# Arsitektur Block Diagram & Flowchart Sistem Hushhh

Dokumentasi arsitektur end-to-end untuk **Hushhh (Smart Library Noise Monitoring System)** pada mode jaringan **HYBRID** (`LAN` + `Cloudflare Tunnel`), konfigurasi **2 sensor KY-037** (`GPIO 36, GPIO 39`), **LED indikator bawaan ESP32** (`GPIO 2`), dan **Speaker TTS I2S MAX98357A** (`SPEAKER_MODE = 2`: `BCLK 26`, `LRC 25`, `DOUT 22`).

## 1. System Block Diagram (Input -> Proses -> Output -> Komunikasi -> Server -> UI)

```mermaid
flowchart LR
    MIC["Input: 2x Sensor Suara KY-037\n(ADC1 GPIO 36 & GPIO 39)"] --> ESP["Proses: ESP32 DevKit\n(Sampling 50ms, EMA 0.15, Kalibrasi NVS)"]
    ESP -->|"led_on (AUTO/ON/OFF)"| LED["Output 1: LED Bawaan ESP32\n(GPIO 2)"]
    ESP -->|"Audio I2S + Cache LittleFS"| SPK["Output 2: Speaker TTS MAX98357A\n(BCLK 26, LRC 25, DOUT 22)"]
    ESP <-->|"Wi-Fi HTTP/HTTPS JSON & WAV\nMode HYBRID (LAN / CF Tunnel)"| API["Komunikasi: Flask API\n(/api/v1/ingest, /time, /tts)"]
    API --> AUTH["Security Middleware\n(Bearer SHA-256, NonceCache, Rate Limit)"]
    AUTH --> AVG["Agregasi Multi-Sensor & DB\n(SQLite WAL: readings, alerts, devices)"]
    AVG --> CLS["RuleBasedClassifier\n(Leq 5s, Peak Emergency, Histeresis 2 dB, Cooldown Detik)"]
    CLS -->|"OPEN / Eskalasi / Resolved"| TG["Async Telegram Bot API\n(Thread + DB Template)"]
    CLS -->|"Alert TTS / Manual Broadcast"| TTS["TTS WAV Engine\n(gTTS+ffmpeg / SAPI / espeak-ng / Beep)"]
    TTS -->|"tts_url + tts_cacheable"| API
    DB_UI["Web Dashboard\n(Jinja2 + Tailwind + PJAX + 1s Polling)"] <--> AVG
    DB_UI -->|"Kendali LED, Speaker, Cal, Broadcast TTS"| AVG
    DB_UI --> LOGS["AuditLog & Timezone\n(UTC / WIB / WITA / WIT)"]
```

## 2. Flowchart Firmware ESP32 (Akuisisi Multi-Sensor, Kalibrasi & TTS LittleFS)

```mermaid
flowchart TD
    S(["Start / Boot ESP32"]) --> INIT["Init Serial 115200, ADC1 12-bit (GPIO 36, 39),\nLED GPIO 2 LOW, Load Kalibrasi NVS, Mount LittleFS"]
    INIT --> WIFI["Hubungkan Wi-Fi & Sync Waktu\n(NTP UTC, Fallback GET /api/v1/time)"]
    WIFI --> CHK{"Wi-Fi Terhubung?"}
    CHK -- "Tidak" --> RECONN["WiFi.reconnect() + Delay 1s"] --> CHK
    CHK -- "Ya" --> SER{"Ada Perintah Serial\ncal <dB> (30-120)?"}
    SER -- "Ya" --> CAL1["Ukur Amplitudo & Simpan NVS Per-Pin"] --> SMP
    SER -- "Tidak" --> SMP{"Interval >= 50 ms?"}
    SMP -- "Ya" --> ADC["Baca 300 Sampel ADC1 GPIO 36 & 39\nHitung estimateDbPin + EMA (alpha=0.15)"] --> SEND
    SMP -- "Tidak" --> SEND{"Interval >= 1000 ms?"}
    SEND -- "Tidak" --> CHK
    SEND -- "Ya" --> POST["Kirim POST /api/v1/ingest\n(timestamp, seq_number, nonce, db, latency_ms, sensors[])"]
    POST --> RLED["Set LED GPIO 2 Sesuai led_on"]
    RLED --> RCAL{"Ada cal_target_db\ndi Respons?"}
    RCAL -- "Ya" --> CAL2["Ukur Amplitudo & Simpan Kalibrasi NVS"] --> RTTS
    RCAL -- "Tidak" --> RTTS{"Ada tts_url\ndi Respons?"}
    RTTS -- "Tidak" --> CHK
    RTTS -- "Ya" --> CACHE{"tts_cacheable &\nFile LittleFS Valid?"}
    CACHE -- "Ya" --> PLAY["Putar WAV dari LittleFS via I2S\n(BCLK 26, LRC 25, DOUT 22)"] --> CHK
    CACHE -- "Tidak" --> DL["Prune Cache (Maks 4) & Unduh GET /api/v1/tts/<id>\nSimpan /tts_<key>.wav atau /tts_temp.wav"]
    DL --> PLAY2["Putar WAV via I2S & Hapus /tts_temp.wav\njika Non-Cacheable"] --> CHK
```

## 3. Flowchart Server Ingest, Rule Engine, TTS & Notifikasi

```mermaid
flowchart TD
    A(["Terima POST /api/v1/ingest"]) --> B{"Token SHA-256, Rate Limit,\n& Anti-Replay Nonce Valid?"}
    B -- "Tidak" --> C["Tolak 401 / 403 / 429 atau Abaikan Item Replay"]
    B -- "Ya" --> D["Hitung db_avg & db_peak dari sensors[]\nSimpan Reading + sensors_json + latency_ms ke SQLite WAL"]
    D --> E["Hitung Leq & Peak (Jendela 5s / Settings)"]
    E --> F{"Peak >= threshold_peak?"}
    F -- "Ya" --> G["Status = RIBUT (Peak Emergency)"]
    F -- "Tidak" --> H{"Leq >= threshold_noisy\natau threshold_warning?"}
    H -- "Ya" --> I["Status = RIBUT atau WASPADA"]
    H -- "Tidak" --> J["Cek Histeresis (2 dB)\nJika Turun -> TENANG/NORMAL & Auto-RESOLVED"]
    G & I --> K{"Belum Ada Alert OPEN\n& Lewat cooldown_seconds?"}
    K -- "Ya" --> L["Buat AlertEvent OPEN + Catat device_id Pemicu"]
    K -- "Tidak" --> M{"Ada Alert OPEN &\nEskalasi WASPADA -> RIBUT?"}
    M -- "Ya" --> N["Update Level = RIBUT (Bypass Cooldown TTS)"]
    M -- "Tidak" --> O["Update trigger_db/device_id Tanpa Spam Notif"]
    L & N --> P["Kirim Telegram Alert Async (Thread)"]
    L & N --> Q["Generate WAV (gTTS / SAPI / espeak / Beep)\nAntrekan pending_tts_id ke Device Speaker Aktif"]
    J -->|"Jika Auto-RESOLVED"| R["Kirim Telegram Resolved Async (Thread)"]
    P & Q & O & R --> S["Hitung led_on (AUTO/ON/OFF) + cal_target_db + tts_url\nKirim Respons JSON HTTP 201 ke ESP32"]
```

## 4. Flowchart Penanganan Alert & Manajemen Web CRUD (Mode HYBRID)

```mermaid
flowchart TD
    L["GET /login"] --> P["POST /login (PRG + CSRF + Session Cookie Dinamis)"]
    P -- "Valid" --> D["Dashboard (PJAX + 1s Polling + Dark/Light No-Flash)"]
    P -- "Gagal" --> L
    D --> M1["/rooms: Detail Per-Sensor, Grafik Chart.js, CRUD Ruangan"]
    D --> M2["/devices: CRUD Node, Multi-Sensor, Token, Kalibrasi Remote,\nKontrol LED (AUTO/ON/OFF) & Speaker (ON/OFF)"]
    D --> M3["/alerts: Daftar Insiden -> Modal Acknowledge ->\nUpdate AlertEvent (ACKNOWLEDGED)"]
    D --> M4["Modal Text To Speech (/tts/send):\nBroadcast Manual ke Semua / Ruangan / Device"]
    D --> M5["/settings: Jendela Leq, Histeresis dB, Ambang & cooldown_seconds"]
    D --> M6["/notifications: Bot Token, Chat ID, Template Alert/Resolved & Tes"]
    D --> M7["/users (Admin): CRUD User + Guard Anti Self-Downgrade"]
    M1 & M2 & M3 & M4 & M5 & M6 & M7 --> AL[("AuditLog SQLite WAL")]
    AL --> LG["/logs (UTC / WIB / WITA / WIT)"]
```

## 5. Tabel Koneksi Pin Hardware Aktual

| Komponen | Pin Modul | Pin ESP32 | Tegangan | Peran |
|---|---|---|---|---|
| KY-037 #1 (Sensor Suara 1) | `AO` | `GPIO 36 (VP / ADC1)` | `3.3V` | Input analog suara kanal 1 |
| KY-037 #2 (Sensor Suara 2) | `AO` | `GPIO 39 (VN / ADC1)` | `3.3V` | Input analog suara kanal 2 |
| KY-037 #1 & #2 | `VCC` / `GND` | `3V3` / `GND` | `3.3V` | Catu daya sensor analog |
| LED Indikator Bawaan | Anoda (Internal) | `GPIO 2` | `3.3V` | Aktuator visual `AUTO` / `ON` / `OFF` |
| MAX98357A I2S Amplifier | `BCLK` | `GPIO 26` | `3.3V` | Bit Clock audio I2S (`SPEAKER_MODE=2`) |
| MAX98357A I2S Amplifier | `LRC` | `GPIO 25` | `3.3V` | Left/Right Word Select audio I2S |
| MAX98357A I2S Amplifier | `DIN` | `GPIO 22` | `3.3V` | Data audio I2S dari `SPEAKER_I2S_DOUT` |
| MAX98357A I2S Amplifier | `VIN` / `GND` | `5V (VIN)` / `GND` | `5V` (atau `3.3V`) | Catu daya amplifier & speaker |

