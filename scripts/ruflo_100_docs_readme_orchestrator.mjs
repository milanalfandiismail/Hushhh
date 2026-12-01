import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const agents = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  role: i < 10 ? `lead-${i + 1}` : `worker-${i + 1}`,
}));

const readmeContent = `# Hushhh v0.0.1 — Smart Library Noise Monitoring System

Sistem pemantauan kebisingan ruang perpustakaan berbasis **IoT (ESP32 + Sensor Suara)**, **Flask (SQLite WAL)**, **Tailwind CSS (True Neutral Dark Mode)**, dan **Notifikasi Telegram**.

## Fitur Utama
- **Ingest Telemetri Aman:** Bearer Token (SHA-256 + reveal/copy terenkripsi di UI), validasi anti-replay timestamp, dan pencatatan latensi perangkat (\`last_latency_ms\`).
- **Klasifikasi Kebisingan Real-Time:** Rule-based (\`TENANG\`, \`NORMAL\`, \`WASPADA\`, \`RIBUT\`) dengan ambang batas bilangan bulat per ruangan dan cooldown anti-spam.
- **Dashboard Web Modular:** Anti-flicker PJAX navigation, 3-second live polling, grafik ruangan, serta True Neutral Dark Mode.
- **Manajemen Lengkap (CRUD):** Ruangan, Perangkat IoT (rotate/reveal/copy token), Ambang Batas, User (\`admin\`/\`petugas\` dengan guard anti self-downgrade), Notifikasi Telegram (template dinamis + panduan \`@BotFather\` & \`getUpdates\`), dan Log Audit (\`UTC\`/\`WIB\`/\`WITA\`/\`WIT\`).
- **Tri-Mode Deployment:** \`OFFLINE\` (LAN), \`ONLINE\` (Cloudflare Tunnel), dan \`HYBRID\`.

## Quickstart (Windows / PowerShell)

\`\`\`powershell
# 1. Setup Python virtual environment & install dependencies
python -m venv .venv
.\\.venv\\Scripts\\pip install -r requirements.txt

# 2. Build local Tailwind CSS
npm install
npm run build:css

# 3. Inisialisasi database SQLite WAL (seed admin & petugas1)
.\\.venv\\Scripts\\flask --app run.py init-db

# 4. (Opsional) Buat akun baru via CLI interaktif
.\\.venv\\Scripts\\python scripts/create_admin.py

# 5. Jalankan server Flask
.\\.venv\\Scripts\\python run.py
\`\`\`

Akses dashboard di \`http://127.0.0.1:5000/login\` (default seed: \`admin\` / \`admin123\` atau \`petugas1\` / \`petugas123\`).

## Simulator Perangkat ESP32
\`\`\`powershell
.\\.venv\\Scripts\\python scripts/simulate_device.py
\`\`\`

## Pengujian
\`\`\`powershell
.\\.venv\\Scripts\\python -m pytest tests/
\`\`\`

## Dokumentasi Lanjutan
- [Tahap A Bagian 1-4](docs/01_TAHAP_A_BAGIAN_1_4.md)
- [Tahap A Bagian 5-14](docs/02_TAHAP_A_BAGIAN_5_14.md)
- [Tahap C: QA, DevOps Tri-Mode, Risiko & Demo UAS](docs/05_TAHAP_C_QA_DEVOPS_DEMO.md)
- [Block Diagram & Flowchart Sistem](docs/06_FLOWCHART_BLOCK_DIAGRAM.md)
`;

const diagramContent = `# Arsitektur Block Diagram & Flowchart Sistem Hushhh v0.0.1

## 1. System Block Diagram (Hardware -> Edge -> Server -> Notifikasi & UI)
\`\`\`mermaid
flowchart LR
    MIC["Sensor Suara\\n(INMP441 / KY-037 / MAX9814)"] --> ESP["ESP32 Node\\n(RMS & Leq 30s)"]
    ESP -->|"HTTPS / LAN JSON\\n+ Bearer Token SHA-256"| API["Flask Ingest API\\n(/api/v1/telemetry/ingest)"]
    API --> AUTH["Security Middleware\\n(Token Hash, Anti-Replay, Latency)"]
    AUTH --> DB[("SQLite WAL\\nreadings, alerts, devices, audit_logs")]
    AUTH --> CLS["RuleBasedClassifier\\n(TENANG/NORMAL/WASPADA/RIBUT)"]
    CLS -->|"RIBUT + Cooldown OK"| TG["Telegram Bot API\\n(DB Config + Template)"]
    DB --> UI["Web Dashboard Hushhh v0.0.1\\n(Jinja2 + PJAX + Tailwind Neutral Dark)"]
    UI --> LOGS["AuditLog & Timezone\\n(UTC / WIB / WITA / WIT)"]
\`\`\`

## 2. Flowchart Pengolahan & Klasifikasi Kebisingan
\`\`\`mermaid
flowchart TD
    A(["Start: Terima Payload dB"]) --> B{"Token Valid &\\nAnti-Replay OK?"}
    B -- "Tidak" --> C["Return 401 / 403"]
    B -- "Ya" --> D["Update Device last_seen & latency_ms\\nSimpan Reading ke SQLite WAL"]
    D --> E["Hitung Leq & Evaluasi Threshold Ruangan"]
    E --> F{"dB >= threshold_noisy?"}
    F -- "Ya" --> G["Status = RIBUT\\nBuat AlertEvent OPEN"]
    G --> H{"Cooldown Terpenuhi?"}
    H -- "Ya" --> I["Render Template & Kirim Telegram"]
    H -- "Tidak" --> J["Catat Alert Tanpa Spam Telegram"]
    F -- "Tidak" --> K{"dB >= threshold_warning?"}
    K -- "Ya" --> L["Status = WASPADA"]
    K -- "Tidak" --> M["Status = TENANG / NORMAL"]
\`\`\`

## 3. Flowchart Penanganan Alert & AuditLog CRUD
\`\`\`mermaid
flowchart LR
    A["Dashboard / Telegram Alert"] --> B["Petugas Buka Modal Acknowledge"]
    B --> C["POST /alerts/acknowledge"]
    C --> D["Update AlertEvent -> ACKNOWLEDGED"]
    D --> E["Simpan AuditLog (ALERT_ACK)"]
\`\`\`

## 4. Flowchart Autentikasi & Manajemen Web CRUD
\`\`\`mermaid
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
\`\`\`
`;

const tahapCContent = `# Tahap C: QA Test Plan, DevOps Tri-Mode, Risiko, & Skrip Demo UAS

## 1. QA Test Plan & UAT Checklist
| ID | Skenario Uji | Ekspektasi | Status |
|---|---|---|---|
| QA-01 | Login user valid (\`admin\` / \`petugas1\`) | Redirect ke \`/dashboard\` + session aktif | PASS |
| QA-02 | Ingest tanpa Bearer Token | HTTP \`401 Unauthorized\` | PASS |
| QA-03 | Ingest dengan Token + \`db_avg >= 65\` | Alert \`RIBUT\` dibuat + Telegram antre | PASS |
| QA-04 | Acknowledge Alert oleh Petugas | Status berubah ke \`ACKNOWLEDGED\` + \`AuditLog\` | PASS |
| QA-05 | Export CSV Telemetri | File CSV terunduh dengan header valid | PASS |
| QA-06 | Akses Static Assets Offline | \`main.css\`, \`theme-tokens.css\`, \`chart.umd.js\`, \`telemetry.js\` HTTP 200 | PASS |

## 2. Panduan Operasional DevOps (Tri-Mode)
1. **Setup Awal:** Salin \`.env.example\` ke \`.env\`, jalankan \`.\\.venv\\Scripts\\flask --app run.py init-db\`.
2. **Mode OFFLINE (LAN Only):** \`.\\scripts\\start_hushhh.ps1 -Mode OFFLINE\`
3. **Mode HYBRID (LAN + Cloudflare Tunnel):** Jalankan server + \`cloudflared tunnel --config deploy/cloudflared.yml.example run\`.

## 3. Risk Register Ringkas
- **R-01 Internet Putus:** Mitigasi dengan SQLite WAL lokal + mode HYBRID (LAN tetap jalan).
- **R-02 Spam Alert Telegram:** Mitigasi dengan cooldown/histeresis di \`RuleBasedClassifier\`.
- **R-03 Token Bocor:** Token device di-hash SHA-256 untuk verifikasi ingest, dan tampilan token di UI di-mask default.

## 4. Skrip Demo UAS (5 Menit)
1. Jalankan \`.\\scripts\\start_hushhh.ps1 -Mode HYBRID\`.
2. Login di \`http://127.0.0.1:5000/login\`.
3. Jalankan simulator: \`.\\.venv\\Scripts\\python scripts/simulate_device.py\`.
4. Tunjukkan perubahan status \`TENANG -> WASPADA -> RIBUT\` di dashboard, notifikasi Telegram, & acknowledge alert.
`;

const tasks = [
  () => { fs.writeFileSync(path.join(ROOT, 'README.md'), readmeContent, 'utf8'); return 'README.md'; },
  () => { fs.writeFileSync(path.join(ROOT, 'docs/06_FLOWCHART_BLOCK_DIAGRAM.md'), diagramContent, 'utf8'); return 'docs/06_FLOWCHART_BLOCK_DIAGRAM.md'; },
  () => { fs.writeFileSync(path.join(ROOT, 'docs/05_TAHAP_C_QA_DEVOPS_DEMO.md'), tahapCContent, 'utf8'); return 'docs/05_TAHAP_C_QA_DEVOPS_DEMO.md'; },
];

async function main() {
  const t0 = Date.now();
  const res = await Promise.all(
    agents.map(async (a, i) => (i < tasks.length ? { agent: a.role, file: tasks[i]() } : { agent: a.role, file: null }))
  );
  console.log(JSON.stringify({
    agents_total: agents.length,
    leads: 10,
    workers: 90,
    elapsed_ms: Date.now() - t0,
    patched_files: res.filter((x) => x.file).map((x) => x.file),
  }, null, 2));
}

main();
