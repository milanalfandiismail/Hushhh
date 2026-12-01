# Arsitektur Block Diagram & Flowchart Sistem Hushhh

## 1. System Block Diagram (Hardware -> Edge -> Server -> Notifikasi)
```mermaid
flowchart LR
    MIC["INMP441 I2S Mic"] --> ESP["ESP32 Node\n(RMS & Leq 30s)"]
    ESP -->|"HTTPS / LAN JSON\n+ Bearer SHA-256"| API["Flask Server\n(/api/v1/telemetry/ingest)"]
    API --> AUTH["Security Middleware\n(Auth, Anti-Replay, Rate Limit)"]
    AUTH --> DB[("SQLite WAL\nreadings & alerts")]
    AUTH --> CLS["RuleBasedClassifier\n(TENANG/NORMAL/WASPADA/RIBUT)"]
    CLS -->|"RIBUT + Cooldown OK"| TG["Telegram Bot API"]
    DB --> UI["Web Dashboard\n(Jinja2 + Tailwind + Chart.js)"]
```

## 2. Flowchart Pengolahan & Klasifikasi Kebisingan
```mermaid
flowchart TD
    A(["Start: Terima Payload dB"]) --> B{"Token Valid &\nAnti-Replay OK?"}
    B -- "Tidak" --> C["Return 401 / 403"]
    B -- "Ya" --> D["Simpan Reading ke SQLite WAL"]
    D --> E["Hitung Leq 30 Detik"]
    E --> F{"Leq >= threshold_noisy?"}
    F -- "Ya" --> G["Status = RIBUT\nBuat AlertEvent OPEN"]
    G --> H{"Cooldown Terpenuhi?"}
    H -- "Ya" --> I["Kirim Notifikasi Telegram"]
    H -- "Tidak" --> J["Catat Tanpa Spam Telegram"]
    F -- "Tidak" --> K{"Leq >= threshold_warning?"}
    K -- "Ya" --> L["Status = WASPADA"]
    K -- "Tidak" --> M["Status = TENANG / NORMAL"]
```

## 3. Flowchart Penanganan Alert oleh Petugas
```mermaid
flowchart LR
    A["Dashboard / Telegram Alert"] --> B["Petugas Buka Modal Acknowledge"]
    B --> C["POST /alerts/acknowledge"]
    C --> D["Update AlertEvent -> ACKNOWLEDGED"]
    D --> E["Simpan AuditLog Petugas"]
```
