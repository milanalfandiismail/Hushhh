# Arsitektur Block Diagram & Flowchart Sistem Hushhh v0.0.1

## 1. System Block Diagram (Hardware -> Edge -> Server -> Notifikasi & UI)
```mermaid
flowchart LR
    MIC["Sensor Suara\n(INMP441 / KY-037 / MAX9814)"] --> ESP["ESP32 Node\n(RMS & Leq 30s)"]
    ESP -->|"HTTPS / LAN JSON\n+ Bearer Token SHA-256"| API["Flask Ingest API\n(/api/v1/telemetry/ingest)"]
    API --> AUTH["Security Middleware\n(Token Hash, Anti-Replay, Latency)"]
    AUTH --> DB[("SQLite WAL\nreadings, alerts, devices, audit_logs")]
    AUTH --> CLS["RuleBasedClassifier\n(TENANG/NORMAL/WASPADA/RIBUT)"]
    CLS -->|"RIBUT + Cooldown OK"| TG["Telegram Bot API\n(DB Config + Template)"]
    DB --> UI["Web Dashboard Hushhh v0.0.1\n(Jinja2 + PJAX + Tailwind Neutral Dark)"]
    UI --> LOGS["AuditLog & Timezone\n(UTC / WIB / WITA / WIT)"]
```

## 2. Flowchart Pengolahan & Klasifikasi Kebisingan
```mermaid
flowchart TD
    A(["Start: Terima Payload dB"]) --> B{"Token Valid &\nAnti-Replay OK?"}
    B -- "Tidak" --> C["Return 401 / 403"]
    B -- "Ya" --> D["Update Device last_seen & latency_ms\nSimpan Reading ke SQLite WAL"]
    D --> E["Hitung Leq & Evaluasi Threshold Ruangan"]
    E --> F{"dB >= threshold_noisy?"}
    F -- "Ya" --> G["Status = RIBUT\nBuat AlertEvent OPEN"]
    G --> H{"Cooldown Terpenuhi?"}
    H -- "Ya" --> I["Render Template & Kirim Telegram"]
    H -- "Tidak" --> J["Catat Alert Tanpa Spam Telegram"]
    F -- "Tidak" --> K{"dB >= threshold_warning?"}
    K -- "Ya" --> L["Status = WASPADA"]
    K -- "Tidak" --> M["Status = TENANG / NORMAL"]
```

## 3. Flowchart Penanganan Alert & AuditLog CRUD
```mermaid
flowchart LR
    A["Dashboard / Telegram Alert"] --> B["Petugas Buka Modal Acknowledge"]
    B --> C["POST /alerts/acknowledge"]
    C --> D["Update AlertEvent -> ACKNOWLEDGED"]
    D --> E["Simpan AuditLog (ALERT_ACK)"]
```

## 4. Flowchart Autentikasi & Manajemen Web CRUD
```mermaid
flowchart TD
    L["GET /login"] --> P["POST /login (PRG + auth_error)"]
    P -- "Valid" --> D["Dashboard (PJAX + 3s Polling)"]
    P -- "Gagal" --> L
    D --> M1["/rooms: CRUD Ruangan & Threshold Bulat"]
    D --> M2["/devices: CRUD Node + Reveal/Copy/Rotate Token"]
    D --> M3["/users (Admin): CRUD User + Guard Anti Self-Downgrade"]
    D --> M4["/notifications: Bot Token, Chat/Group ID, Template, Tes"]
    M1 & M2 & M3 & M4 --> AL[("AuditLog SQLite WAL")]
    AL --> LG["/logs (UTC / WIB / WITA / WIT)"]
```
