# Arsitektur Block Diagram & Flowchart Sistem Hushhh v0.0.1

## 1. System Block Diagram (Input -> Proses -> Output -> Komunikasi -> Server -> UI)
```mermaid
flowchart LR
    MIC["Input: Multi-Sensor Suara\n(N x KY-037 ADC1 / MIC_PINS[])"] --> ESP["Proses: ESP32 Node\n(Estimasi dB/Sensor + Kalibrasi NVS)"]
    ESP -->|"Kendali led_on"| LED["Output: LED Aktuator\n(GPIO2: AUTO / ON / OFF)"]
    ESP <-->|"Wi-Fi HTTP/S JSON\nSensors[] + led_on + cal_target_db"| API["Komunikasi: Flask Ingest API\n(/api/v1/ingest)"]
    API --> AUTH["Security Middleware\n(Token Hash, Anti-Replay, Latency)"]
    AUTH --> AVG["Agregasi Multi-Sensor Server\n(db_avg = Rata-rata, db_peak = Max)"]
    AVG --> DB[("SQLite WAL\nreadings + sensors_json, alerts, devices")]
    AVG --> CLS["RuleBasedClassifier\n(Leq 5s, Histeresis 2 dB, Eskalasi & Resolve)"]
    CLS -->|"OPEN + Cooldown OK"| TG["Async Telegram Bot API\n(Thread + DB Template)"]
    DB --> UI["Antarmuka: Web Dashboard v0.0.1\n(Jinja2 + PJAX + 1s Polling + Neutral Dark)"]
    UI --> LOGS["AuditLog & Timezone\n(UTC / WIB / WITA / WIT)"]
```

## 2. Flowchart Pengolahan, Klasifikasi, & Aktuator LED
```mermaid
flowchart TD
    A(["Start: ESP32 Kirim dB tiap 1 detik"]) --> B{"Token Valid &\nAnti-Replay OK?"}
    B -- "Tidak" --> C["Return 401 / 403"]
    B -- "Ya" --> D["Hitung Avg & Peak dari sensors[] di Server\nSimpan Reading + sensors_json ke SQLite WAL"]
    D --> E["Hitung Leq & Peak (Jendela 5s / Settings)"]
    E --> F{"Peak >= threshold_peak?"}
    F -- "Ya" --> G["Status = RIBUT (Peak Emergency)"]
    F -- "Tidak" --> H{"Leq >= threshold_noisy / warning?"}
    H -- "Ya" --> I["Status = RIBUT / WASPADA\nCatat AlertEvent + device_id pemicu"]
    H -- "Tidak" --> J["Cek Histeresis (2 dB)\nTurun -> NORMAL & Auto-RESOLVED"]
    G & I --> K{"Alert Baru / Eskalasi\nWASPADA->RIBUT?"}
    K -- "Ya" --> L["Kirim Telegram Async (Template Alert)"]
    K -- "Tidak" --> M["Update Peak/Device Pemicu Tanpa Spam"]
    J -->|"Jika Auto-RESOLVED"| LR["Kirim Telegram Async (Template Resolved)"]
    G & I & J --> N["Hitung led_on + cal_target_db (jika ada)\nKirim ke ESP32 di Response 201"]
```

## 3. Flowchart Penanganan Alert & AuditLog CRUD
```mermaid
flowchart LR
    A["Alert OPEN (Tercatat Nama Perangkat Pemicu)"] --> B["Petugas Buka Modal Acknowledge"]
    B --> C["POST /alerts/acknowledge"]
    C --> D["Update AlertEvent -> ACKNOWLEDGED"]
    D --> E["Simpan AuditLog (ALERT_ACK)"]
```

## 4. Flowchart Autentikasi & Manajemen Web CRUD
```mermaid
flowchart TD
    L["GET /login"] --> P["POST /login (PRG + auth_error)"]
    P -- "Valid" --> D["Dashboard (PJAX + 1s Polling)"]
    P -- "Gagal" --> L
    D --> M1["/rooms: Detail, Grafik, & CRUD Ruangan"]
    D --> M2["/devices: CRUD Node, Multi-Sensor, Kalibrasi Remote, LED, Token"]
    D --> M3["/settings: Rule Global (Leq & Histeresis) + Ambang"]
    D --> M4["/users (Admin): CRUD User + Guard Self-Downgrade"]
    D --> M5["/notifications: Bot Token, Chat ID, Template Alert & Resolved, Tes"]
    M1 & M2 & M3 & M4 & M5 --> AL[("AuditLog SQLite WAL")]
    AL --> LG["/logs (UTC / WIB / WITA / WIT)"]
```
