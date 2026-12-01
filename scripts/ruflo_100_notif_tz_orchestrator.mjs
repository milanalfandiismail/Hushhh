import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const agents = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  role: i < 10 ? `lead-${i + 1}` : `worker-${i + 1}`,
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
  // 1. Add TZ_OFFSETS & format_dt_tz helper in app/models/alert.py
  () => patchFile('app/models/alert.py', (s) => {
    if (s.includes('TZ_OFFSETS')) return s;
    return s.replace(
      'from datetime import datetime, timezone',
      'from datetime import datetime, timezone, timedelta'
    ).trimEnd() + `


TZ_OFFSETS = {'UTC': 0, 'WIB': 7, 'WITA': 8, 'WIT': 9}


def format_dt_tz(dt: datetime, tz_name: str = 'UTC') -> str:
    if dt is None:
        return '-'
    offset = TZ_OFFSETS.get(tz_name, 0)
    aware = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    local_dt = aware.astimezone(timezone(timedelta(hours=offset)))
    return f"{local_dt.strftime('%Y-%m-%d %H:%M:%S')} {tz_name}"
`;
  }),

  // 2. Use display_timezone in app/services/telegram.py
  () => patchFile('app/services/telegram.py', (s) => {
    if (s.includes('format_dt_tz')) return s;
    return s
      .replace(
        'from app.models.alert import AlertEvent, AppSetting',
        'from app.models.alert import AlertEvent, AppSetting, format_dt_tz'
      )
      .replace(
        "time=alert_event.started_at.strftime('%Y-%m-%d %H:%M:%S UTC'),",
        "time=format_dt_tz(alert_event.started_at, AppSetting.get_val('display_timezone', 'UTC')),"
      );
  }),

  // 3. Support timezone selection on /logs in app/routes/web_dashboard.py
  () => patchFile('app/routes/web_dashboard.py', (s) => {
    if (s.includes("display_timezone")) return s;
    let out = s.replace(
      'from app.models.alert import AlertEvent, AuditLog, AppSetting',
      'from app.models.alert import AlertEvent, AuditLog, AppSetting, TZ_OFFSETS, format_dt_tz'
    );
    return out.replace(
      `@bp.route('/logs')
@login_required
def logs():
    audit_logs = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(100).all()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('logs.html', logs=audit_logs, all_rooms=all_rooms, active_nav='logs')`,
      `@bp.route('/logs', methods=['GET', 'POST'])
@login_required
def logs():
    if request.method == 'POST':
        tz = request.form.get('timezone', 'UTC')
        if tz in TZ_OFFSETS:
            AppSetting.set_val('display_timezone', tz)
            db.session.commit()
            flash(f'Zona waktu tampilan diubah ke {tz}.', 'success')
        return redirect(url_for('web_dashboard.logs'))

    tz = AppSetting.get_val('display_timezone', 'UTC')
    audit_logs = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(50).all()
    log_rows = [{
        'time_str': format_dt_tz(row.timestamp, tz),
        'username': row.user.username if row.user else 'SYSTEM',
        'action': row.action,
    } for row in audit_logs]
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('logs.html', logs=log_rows, current_tz=tz, tz_options=list(TZ_OFFSETS.keys()), all_rooms=all_rooms, active_nav='logs')`
    );
  }),

  // 4. Clarify placeholder documentation in templates/notifications.html
  () => patchFile('templates/notifications.html', (s) => {
    const oldHint = `      <p class="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-1">
        Placeholder: {level}, {room}, {floor}, {db}, {threshold}, {time}, {status}, {url}
      </p>`;
    const newDocs = `      <div class="mt-3 p-3 rounded border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-[11px] space-y-1.5">
        <div class="font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">Panduan Placeholder Format Pesan:</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 font-mono text-slate-600 dark:text-zinc-400">
          <div><span class="text-blue-700 dark:text-blue-400">{level}</span> — Level insiden (WASPADA / RIBUT)</div>
          <div><span class="text-blue-700 dark:text-blue-400">{room}</span> — Nama ruangan sumber suara</div>
          <div><span class="text-blue-700 dark:text-blue-400">{floor}</span> — Lokasi lantai ruangan</div>
          <div><span class="text-blue-700 dark:text-blue-400">{db}</span> — Intensitas terukur (dBA)</div>
          <div><span class="text-blue-700 dark:text-blue-400">{threshold}</span> — Ambang batas ruangan (dBA)</div>
          <div><span class="text-blue-700 dark:text-blue-400">{time}</span> — Waktu kejadian (UTC/WIB/WITA/WIT)</div>
          <div><span class="text-blue-700 dark:text-blue-400">{status}</span> — Status (OPEN / ACKNOWLEDGED)</div>
          <div><span class="text-blue-700 dark:text-blue-400">{url}</span> — Alamat web dashboard</div>
        </div>
      </div>`;
    return s.includes('Panduan Placeholder Format Pesan') ? s : s.replace(oldHint, newDocs);
  }),

  // 5. Compact templates/logs.html with Timezone Selector (UTC/WIB/WITA/WIT)
  () => writeFile('templates/logs.html', `{% extends "base.html" %}
{% block content %}
<div class="space-y-6">
  <div class="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-zinc-100">Log Aktivitas Ringkas</h1>
      <p class="text-sm text-slate-500 dark:text-zinc-400">Disimpan dalam UTC di database, ditampilkan sesuai zona waktu pilihan</p>
    </div>

    <form method="POST" action="/logs" class="flex items-center gap-2 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2">
      <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
      <label for="timezone" class="text-xs font-semibold text-slate-600 dark:text-zinc-300">Zona Waktu:</label>
      <select id="timezone" name="timezone" class="px-2 py-1 text-xs font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
        {% for tz in tz_options %}
          <option value="{{ tz }}" {{ 'selected' if tz == current_tz else '' }}>{{ tz }}</option>
        {% endfor %}
      </select>
      <button type="submit" class="px-3 py-1 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded">Terapkan</button>
    </form>
  </div>

  <div class="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 uppercase">
          <tr>
            <th class="p-3">Waktu ({{ current_tz }})</th>
            <th class="p-3">User</th>
            <th class="p-3">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-zinc-800">
          {% for log in logs %}
            <tr>
              <td class="p-3 font-mono text-slate-600 dark:text-zinc-400">{{ log.time_str }}</td>
              <td class="p-3 font-mono font-semibold text-slate-900 dark:text-zinc-100">{{ log.username }}</td>
              <td class="p-3 font-mono font-bold text-blue-700 dark:text-blue-400">{{ log.action }}</td>
            </tr>
          {% else %}
            <tr><td colspan="3" class="p-6 text-center text-slate-400 dark:text-zinc-500">Belum ada log aktivitas.</td></tr>
          {% endfor %}
        </tbody>
      </table>
    </div>
  </div>
</div>
{% endblock %}
`),

  // 6. Add timezone switch test in tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_logs_timezone_switch')) return s;
    return s.trimEnd() + `

def test_logs_timezone_switch():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    resp = client.post('/logs', data={'timezone': 'WITA'}, follow_redirects=True)
    assert resp.status_code == 200
    assert b'Waktu (WITA)' in resp.data
`;
  }),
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
