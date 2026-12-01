import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const agents = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  role: i < 10 ? `lead-${i + 1}` : `worker-${i + 1}`,
  desk: `desk-${String(i + 1).padStart(3, '0')}`,
}));

function writeFile(relPath, content) {
  const full = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  return relPath;
}

function patchFile(relPath, replacer) {
  const full = path.join(ROOT, relPath);
  const orig = fs.readFileSync(full, 'utf8');
  const next = replacer(orig);
  if (next !== orig) fs.writeFileSync(full, next, 'utf8');
  return relPath;
}

const tasks = [
  // 1. Fix modal ID mismatch in templates/macros/components.html
  () => patchFile('templates/macros/components.html', (s) =>
    s.replace("openModal('modal-acknowledge'", "openModal('modal-ack-alert'")
  ),

  // 2. Add CSRF hidden input to modals in templates/partials/modals.html
  () => patchFile('templates/partials/modals.html', (s) => {
    let out = s;
    if (!out.includes('name="csrf_token"') && out.includes('id="form-register-device"')) {
      out = out.replace(
        '<form id="form-register-device" method="POST" action="/devices/register" class="space-y-4">',
        '<form id="form-register-device" method="POST" action="/devices/register" class="space-y-4">\n    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">'
      );
    }
    if (out.includes('id="form-ack-alert"') && !out.includes('<form id="form-ack-alert" method="POST" action="/alerts/acknowledge" class="space-y-4">\n    <input type="hidden" name="csrf_token"')) {
      out = out.replace(
        '<form id="form-ack-alert" method="POST" action="/alerts/acknowledge" class="space-y-4">',
        '<form id="form-ack-alert" method="POST" action="/alerts/acknowledge" class="space-y-4">\n    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">'
      );
    }
    return out;
  }),

  // 3. Add Registrasi Perangkat button in templates/devices.html
  () => patchFile('templates/devices.html', (s) => {
    if (s.includes("openModal('modal-register-device')")) return s;
    return s.replace(
      '      <p class="text-sm text-slate-500">Pengawasan node sensor akustik INMP441 terpasang</p>\n    </div>\n  </div>',
      '      <p class="text-sm text-slate-500">Pengawasan node sensor akustik INMP441 terpasang</p>\n    </div>\n    <button type="button" onclick="openModal(\'modal-register-device\')" class="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">+ Registrasi Perangkat</button>\n  </div>'
    );
  }),

  // 4. Add Chart.js canvas to templates/room_detail.html
  () => patchFile('templates/room_detail.html', (s) => {
    if (s.includes('id="roomNoiseChart"')) return s;
    return s.replace(
      '  <div class="bg-white border rounded-lg overflow-hidden">',
      '  <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">\n    <h3 class="text-sm font-semibold mb-3">Grafik Tren Kebisingan (dBA)</h3>\n    <canvas id="roomNoiseChart" data-room-id="{{ room.id }}" height="120"></canvas>\n  </div>\n\n  <div class="bg-white border rounded-lg overflow-hidden">'
    );
  }),

  // 5. Add POST /devices/register and POST /alerts/acknowledge in app/routes/web_dashboard.py
  () => patchFile('app/routes/web_dashboard.py', (s) => {
    if (s.includes("def register_device_web")) return s;
    const addition = `
@bp.route('/devices/register', methods=['POST'])
@login_required
def register_device_web():
    device_code = (request.form.get('device_id') or '').strip()
    mac_address = (request.form.get('mac_address') or '').strip()
    room_id = request.form.get('room_id')
    sensor_type = request.form.get('sensor_type', 'INMP441_I2S')
    if device_code and not Device.query.filter_by(device_code=device_code).first():
        dev = Device(
            device_code=device_code,
            name=f"Node {device_code}",
            mac_address=mac_address or None,
            room_id=int(room_id) if room_id else None,
            sensor_type=sensor_type,
            status='OFFLINE',
        )
        db.session.add(dev)
        db.session.flush()
        raw_token = dev.generate_token()
        db.session.commit()
        flash(f'Perangkat {device_code} terdaftar. Token: {raw_token}', 'success')
    else:
        flash('Device ID tidak valid atau sudah terdaftar.', 'error')
    return redirect(url_for('web_dashboard.devices'))

@bp.route('/alerts/acknowledge', methods=['POST'])
@login_required
def acknowledge_alert_web():
    from datetime import datetime, timezone
    alert_id = request.form.get('alert_id')
    notes = (request.form.get('action_notes') or '').strip()
    if alert_id and alert_id.isdigit():
        alert = db.session.get(AlertEvent, int(alert_id))
        if alert:
            alert.status = 'ACKNOWLEDGED'
            alert.acknowledged_at = datetime.now(timezone.utc)
            alert.acknowledged_by = current_user.id
            db.session.add(AuditLog(
                user_id=current_user.id,
                action='ACK_ALERT',
                target_type='AlertEvent',
                target_id=str(alert.id),
                ip_address=request.remote_addr,
                details=notes or 'Diakui via dashboard web',
            ))
            db.session.commit()
            flash(f'Alert #{alert.id} berhasil diakui.', 'success')
    return redirect(url_for('web_dashboard.alerts'))
`;
    return s.trimEnd() + '\n' + addition;
  }),

  // 6. Add roomNoiseChart initialization in frontend/js/telemetry.js
  () => patchFile('frontend/js/telemetry.js', (s) => {
    if (s.includes('roomNoiseChart')) return s;
    const chartHook = `
  var chartCanvas = document.getElementById('roomNoiseChart');
  if (chartCanvas && typeof window.Chart === 'function') {
    var roomId = chartCanvas.getAttribute('data-room-id');
    fetch('/api/v1/rooms/' + roomId + '/readings?limit=20', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.readings)) return;
        new window.Chart(chartCanvas, {
          type: 'line',
          data: {
            labels: payload.readings.map(function (x) { return x.timestamp; }),
            datasets: [{ label: 'dBA', data: payload.readings.map(function (x) { return x.db_avg; }), borderColor: '#1d4ed8' }]
          }
        });
      })
      .catch(function () {});
  }
`;
    return s.replace('})();', chartHook + '})();');
  }),

  // 7. Create frontend/css/input.css for local Tailwind CLI build
  () => writeFile('frontend/css/input.css', `@tailwind base;
@tailwind components;
@tailwind utilities;
`),

  // 8. Create docs/06_FLOWCHART_BLOCK_DIAGRAM.md (System Block Diagram + Flowcharts)
  () => writeFile('docs/06_FLOWCHART_BLOCK_DIAGRAM.md', `# Arsitektur Block Diagram & Flowchart Sistem Hushhh

## 1. System Block Diagram (Hardware -> Edge -> Server -> Notifikasi)
\`\`\`mermaid
flowchart LR
    MIC["INMP441 I2S Mic"] --> ESP["ESP32 Node\\n(RMS & Leq 30s)"]
    ESP -->|"HTTPS / LAN JSON\\n+ Bearer SHA-256"| API["Flask Server\\n(/api/v1/telemetry/ingest)"]
    API --> AUTH["Security Middleware\\n(Auth, Anti-Replay, Rate Limit)"]
    AUTH --> DB[("SQLite WAL\\nreadings & alerts")]
    AUTH --> CLS["RuleBasedClassifier\\n(TENANG/NORMAL/WASPADA/RIBUT)"]
    CLS -->|"RIBUT + Cooldown OK"| TG["Telegram Bot API"]
    DB --> UI["Web Dashboard\\n(Jinja2 + Tailwind + Chart.js)"]
\`\`\`

## 2. Flowchart Pengolahan & Klasifikasi Kebisingan
\`\`\`mermaid
flowchart TD
    A(["Start: Terima Payload dB"]) --> B{"Token Valid &\\nAnti-Replay OK?"}
    B -- "Tidak" --> C["Return 401 / 403"]
    B -- "Ya" --> D["Simpan Reading ke SQLite WAL"]
    D --> E["Hitung Leq 30 Detik"]
    E --> F{"Leq >= threshold_noisy?"}
    F -- "Ya" --> G["Status = RIBUT\\nBuat AlertEvent OPEN"]
    G --> H{"Cooldown Terpenuhi?"}
    H -- "Ya" --> I["Kirim Notifikasi Telegram"]
    H -- "Tidak" --> J["Catat Tanpa Spam Telegram"]
    F -- "Tidak" --> K{"Leq >= threshold_warning?"}
    K -- "Ya" --> L["Status = WASPADA"]
    K -- "Tidak" --> M["Status = TENANG / NORMAL"]
\`\`\`

## 3. Flowchart Penanganan Alert oleh Petugas
\`\`\`mermaid
flowchart LR
    A["Dashboard / Telegram Alert"] --> B["Petugas Buka Modal Acknowledge"]
    B --> C["POST /alerts/acknowledge"]
    C --> D["Update AlertEvent -> ACKNOWLEDGED"]
    D --> E["Simpan AuditLog Petugas"]
\`\`\`
`),

  // 9. Create tests/test_ui_wiring.py
  () => writeFile('tests/test_ui_wiring.py', `from app import create_app
from app.extensions import db
from app.models.user import User
from app.models.room import Room
from app.models.alert import AlertEvent


def test_ui_modal_and_routes_wiring():
    app = create_app()
    app.config['TESTING'] = True
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
    app.config['DB_PATH'] = ':memory:'

    with app.app_context():
        db.create_all()
        user = User(username='petugas_ui', role='STAFF')
        user.set_password('secret123')
        room = Room(name='Ruang Uji UI', floor=1)
        db.session.add_all([user, room])
        db.session.commit()

        alert = AlertEvent(room_id=room.id, level='RIBUT', trigger_db=72.0, status='OPEN')
        db.session.add(alert)
        db.session.commit()
        alert_id = alert.id
        room_id = room.id

    client = app.test_client()
    client.post('/login', data={'username': 'petugas_ui', 'password': 'secret123'})

    # Verify devices page has modal trigger & register form works
    dev_page = client.get('/devices')
    assert b"openModal('modal-register-device')" in dev_page.data
    reg = client.post('/devices/register', data={
        'device_id': 'ESP32-UI-01',
        'mac_address': 'AA:BB:CC:DD:EE:01',
        'room_id': str(room_id),
        'sensor_type': 'INMP441_I2S',
    }, follow_redirects=True)
    assert reg.status_code == 200
    assert b'ESP32-UI-01' in reg.data

    # Verify room_detail has chart canvas
    detail = client.get(f'/rooms/{room_id}')
    assert b'id="roomNoiseChart"' in detail.data

    # Verify alert acknowledge route works
    ack = client.post('/alerts/acknowledge', data={
        'alert_id': str(alert_id),
        'action_notes': 'Sudah ditegur petugas',
    }, follow_redirects=True)
    assert ack.status_code == 200
    assert b'ACKNOWLEDGED' in ack.data
`),
];

async function main() {
  const t0 = Date.now();
  const out = await Promise.all(
    agents.map(async (a, i) => (i < tasks.length ? { agent: a.role, file: tasks[i]() } : { agent: a.role, file: null }))
  );
  console.log(JSON.stringify({
    agents_total: agents.length,
    leads: 10,
    workers: 90,
    elapsed_ms: Date.now() - t0,
    patched_files: out.filter((x) => x.file).map((x) => x.file),
  }, null, 2));
}

main();
