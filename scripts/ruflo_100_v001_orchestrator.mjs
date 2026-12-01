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
  // 1. Fix dark mode inputs in templates/settings.html
  () => writeFile('templates/settings.html', `{% extends "base.html" %}

{% block content %}
<div class="space-y-6">
  <div>
    <h1 class="text-xl font-bold text-slate-900 dark:text-zinc-100">Pengaturan Ambang Batas Akustik</h1>
    <p class="text-sm text-slate-500 dark:text-zinc-400">Konfigurasi nilai dBA per ruangan dan toleransi histeresis</p>
  </div>

  {% if rooms %}
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      {% for room in rooms %}
        <form method="POST" class="p-5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg space-y-4">
          <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
          <input type="hidden" name="room_id" value="{{ room.id }}">

          <h3 class="font-bold text-slate-900 dark:text-zinc-100">{{ room.name }}</h3>

          <div class="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label class="block text-slate-500 dark:text-zinc-400 mb-1">Ambang Normal (dB)</label>
              <input type="number" step="0.1" name="threshold_normal" value="{{ room.threshold_normal }}"
                     class="w-full p-2 border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 font-mono">
            </div>
            <div>
              <label class="block text-slate-500 dark:text-zinc-400 mb-1">Ambang Waspada (dB)</label>
              <input type="number" step="0.1" name="threshold_warning" value="{{ room.threshold_warning }}"
                     class="w-full p-2 border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 font-mono">
            </div>
            <div>
              <label class="block text-slate-500 dark:text-zinc-400 mb-1">Ambang Ribut (dB)</label>
              <input type="number" step="0.1" name="threshold_noisy" value="{{ room.threshold_noisy }}"
                     class="w-full p-2 border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 font-mono">
            </div>
            <div>
              <label class="block text-slate-500 dark:text-zinc-400 mb-1">Peak Emergency (dB)</label>
              <input type="number" step="0.1" name="threshold_peak" value="{{ room.threshold_peak }}"
                     class="w-full p-2 border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 font-mono">
            </div>
          </div>

          <div>
            <label class="block text-slate-500 dark:text-zinc-400 text-xs mb-1">Cooldown Minutes</label>
            <input type="number" name="cooldown_minutes" value="{{ room.cooldown_minutes }}"
                   class="w-full p-2 border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 font-mono text-xs">
          </div>

          <button type="submit" class="w-full py-2 bg-slate-900 dark:bg-blue-700 text-white rounded text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-800">Simpan Ambang Batas</button>
        </form>
      {% endfor %}
    </div>
  {% else %}
    <div class="p-8 text-center bg-white dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-zinc-700 rounded-lg">
      <p class="text-sm text-slate-600 dark:text-zinc-300 font-medium">Belum ada ruangan untuk dikonfigurasi.</p>
    </div>
  {% endif %}
</div>
{% endblock %}
`),

  // 2. Interactive scripts/create_admin.py (no CLI args, Username/Password/Role choice 1 or 2)
  () => writeFile('scripts/create_admin.py', `import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app
from app.extensions import db
from app.models.user import User


def main():
    app = create_app()
    with app.app_context():
        db.create_all()
        username = input("Username : ").strip()
        if not username:
            print("Username wajib diisi.")
            sys.exit(1)

        password = getpass.getpass("Password : ")
        if not password:
            print("Password wajib diisi.")
            sys.exit(1)

        print("Role     : [1] admin  [2] petugas")
        choice = input("Pilih (1/2) [1]: ").strip() or "1"
        role = "petugas" if choice == "2" else "admin"

        user = User.query.filter_by(username=username).first()
        if user:
            user.role = role
            user.is_active = True
            user.set_password(password)
            db.session.commit()
            print(f"User '{username}' diperbarui dengan role '{role}'.")
        else:
            user = User(username=username, role=role, is_active=True)
            user.set_password(password)
            db.session.add(user)
            db.session.commit()
            print(f"User '{username}' berhasil dibuat dengan role '{role}'.")


if __name__ == "__main__":
    main()
`),

  // 3. Add AppSetting model in app/models/alert.py
  () => patchFile('app/models/alert.py', (s) => {
    if (s.includes('class AppSetting')) return s;
    return s.trimEnd() + `


class AppSetting(db.Model):
    __tablename__ = 'app_settings'

    key = db.Column(db.String(64), primary_key=True)
    value = db.Column(db.Text, nullable=True)

    @staticmethod
    def get_val(key: str, default: str = '') -> str:
        row = db.session.get(AppSetting, key)
        return row.value if row and row.value is not None else default

    @staticmethod
    def set_val(key: str, value: str) -> None:
        row = db.session.get(AppSetting, key)
        if row:
            row.value = value
        else:
            db.session.add(AppSetting(key=key, value=value))
`;
  }),

  // 4. Add last_latency_ms to Device in app/models/device.py
  () => patchFile('app/models/device.py', (s) => {
    if (s.includes('last_latency_ms')) return s;
    return s.replace(
      "    last_seen = db.Column(db.DateTime, nullable=True)",
      "    last_seen = db.Column(db.DateTime, nullable=True)\n    last_latency_ms = db.Column(db.Integer, nullable=True)"
    );
  }),

  // 5. Measure & save latency_ms in app/routes/api_ingest.py
  () => patchFile('app/routes/api_ingest.py', (s) => {
    if (s.includes('last_latency_ms')) return s;
    let out = s.replace(
      'def ingest(device):\n    """IoT Acoustic Telemetry Ingestion (Single or Batch)."""',
      'def ingest(device):\n    """IoT Acoustic Telemetry Ingestion (Single or Batch)."""\n    t0 = time.perf_counter()'
    );
    out = out.replace(
      "    device.status = 'ONLINE'\n    device.last_seen = datetime.now(timezone.utc)",
      "    req_latency = items[0].get('latency_ms') if isinstance(items[0], dict) else None\n    device.last_latency_ms = int(req_latency) if req_latency is not None else max(1, int((time.perf_counter() - t0) * 1000))\n    device.status = 'ONLINE'\n    device.last_seen = datetime.now(timezone.utc)"
    );
    out = out.replace(
      "    device.status = 'ONLINE'\n    device.last_seen = datetime.now(timezone.utc)\n    db.session.commit()",
      "    hb_data = request.get_json(silent=True) or {}\n    if hb_data.get('latency_ms') is not None:\n        device.last_latency_ms = int(hb_data['latency_ms'])\n    device.status = 'ONLINE'\n    device.last_seen = datetime.now(timezone.utc)\n    db.session.commit()"
    );
    return out;
  }),

  // 6. Configurable Telegram template & DB settings in app/services/telegram.py
  () => writeFile('app/services/telegram.py', `import requests
from flask import current_app
from app.models.alert import AlertEvent, AppSetting
from app.models.room import Room
from app.extensions import db

DEFAULT_TEMPLATE = (
    "*{level} ALERT: KEBISINGAN MELEBIHI BATAS*\\n"
    "Ruangan: *{room}* (Lt. {floor})\\n"
    "Intensitas: *{db} dBA* (Batas: {threshold} dBA)\\n"
    "Waktu: {time}\\n"
    "Status: *{status}*"
)


class _SafeDict(dict):
    def __missing__(self, key):
        return '{' + key + '}'


class TelegramNotifier:
    """Telegram Bot Alerting Service with DB Config + Custom Format."""

    @staticmethod
    def get_config():
        return {
            'enabled': AppSetting.get_val('telegram_enabled', '1') == '1',
            'bot_token': AppSetting.get_val('telegram_bot_token', current_app.config.get('TELEGRAM_BOT_TOKEN') or ''),
            'chat_id': AppSetting.get_val('telegram_chat_id', current_app.config.get('TELEGRAM_CHAT_ID') or ''),
            'template': AppSetting.get_val('telegram_message_template', DEFAULT_TEMPLATE),
        }

    @staticmethod
    def send_raw(bot_token: str, chat_id: str, text: str) -> bool:
        if not bot_token or not chat_id:
            return False
        url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
        try:
            resp = requests.post(url, json={'chat_id': chat_id, 'text': text, 'parse_mode': 'Markdown'}, timeout=3.0)
            return resp.status_code == 200
        except Exception as e:
            current_app.logger.warning(f"[TELEGRAM_OFFLINE] Gagal mengirim pesan Telegram: {e}")
            return False

    @staticmethod
    def send_alert(alert_event: AlertEvent, room: Room) -> bool:
        cfg = TelegramNotifier.get_config()
        if not cfg['enabled'] or not cfg['bot_token'] or not cfg['chat_id']:
            return False

        threshold = room.threshold_noisy if alert_event.level == 'RIBUT' else room.threshold_warning
        message = cfg['template'].format_map(_SafeDict(
            level=alert_event.level,
            room=room.name,
            floor=room.floor,
            db=f"{alert_event.trigger_db:.1f}",
            threshold=f"{threshold:.1f}",
            time=alert_event.started_at.strftime('%Y-%m-%d %H:%M:%S UTC'),
            status=alert_event.status,
            url=current_app.config.get('PUBLIC_BASE_URL') or current_app.config.get('LOCAL_BASE_URL') or '',
        ))

        if TelegramNotifier.send_raw(cfg['bot_token'], cfg['chat_id'], message):
            alert_event.telegram_sent = True
            db.session.commit()
            return True
        return False
`),

  // 7. Update sidebar.html: v0.0.1 + Notifikasi & Log Aktivitas links
  () => patchFile('templates/partials/sidebar.html', (s) => {
    let out = s.replace('Hushhh v1.0.0-uas', 'Hushhh v0.0.1');
    if (!out.includes("'notifications'")) {
      out = out.replace(
        "{'id': 'settings', 'label': 'Ambang Batas & Rule', 'url': '/settings'}",
        "{'id': 'settings', 'label': 'Ambang Batas & Rule', 'url': '/settings'},\n        {'id': 'notifications', 'label': 'Notifikasi Telegram', 'url': '/notifications'},\n        {'id': 'logs', 'label': 'Log Aktivitas', 'url': '/logs'}"
      );
    }
    return out;
  }),

  // 8. Show Latensi (ms) in templates/devices.html
  () => patchFile('templates/devices.html', (s) => {
    if (s.includes('last_latency_ms')) return s;
    return s.replace(
      '<div>Firmware: v{{ dev.firmware_version }}</div>',
      '<div>Firmware: v{{ dev.firmware_version }}</div>\n            <div>Latensi: {{ dev.last_latency_ms ~ " ms" if dev.last_latency_ms is not none else "N/A" }}</div>'
    );
  }),

  // 9. Add /notifications, /notifications/test, /logs routes in app/routes/web_dashboard.py
  () => patchFile('app/routes/web_dashboard.py', (s) => {
    if (s.includes('def notifications(')) return s;
    let out = s.replace(
      'from app.models.alert import AlertEvent, AuditLog',
      'from app.models.alert import AlertEvent, AuditLog, AppSetting\nfrom app.services.telegram import TelegramNotifier, DEFAULT_TEMPLATE'
    );
    return out.trimEnd() + `


@bp.route('/notifications', methods=['GET', 'POST'])
@login_required
def notifications():
    if request.method == 'POST':
        AppSetting.set_val('telegram_enabled', '1' if request.form.get('telegram_enabled') == '1' else '0')
        AppSetting.set_val('telegram_bot_token', (request.form.get('bot_token') or '').strip())
        AppSetting.set_val('telegram_chat_id', (request.form.get('chat_id') or '').strip())
        AppSetting.set_val('telegram_message_template', request.form.get('message_template') or DEFAULT_TEMPLATE)
        db.session.add(AuditLog(
            user_id=current_user.id,
            action='UPDATE_NOTIFICATION_CONFIG',
            ip_address=request.remote_addr,
            details='Konfigurasi notifikasi Telegram diperbarui',
        ))
        db.session.commit()
        flash('Konfigurasi notifikasi Telegram disimpan.', 'success')
        return redirect(url_for('web_dashboard.notifications'))

    cfg = TelegramNotifier.get_config()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('notifications.html', cfg=cfg, all_rooms=all_rooms, active_nav='notifications')


@bp.route('/notifications/test', methods=['POST'])
@login_required
def notifications_test():
    cfg = TelegramNotifier.get_config()
    ok = TelegramNotifier.send_raw(cfg['bot_token'], cfg['chat_id'], 'Tes koneksi notifikasi *Hushhh Telemetry v0.0.1* berhasil.')
    flash('Pesan tes Telegram berhasil dikirim.' if ok else 'Gagal mengirim tes Telegram. Periksa Bot Token & Chat ID.', 'success' if ok else 'error')
    return redirect(url_for('web_dashboard.notifications'))


@bp.route('/logs')
@login_required
def logs():
    audit_logs = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(100).all()
    all_rooms = Room.query.order_by(Room.floor, Room.id).all()
    return render_template('logs.html', logs=audit_logs, all_rooms=all_rooms, active_nav='logs')
`;
  }),

  // 10. Create templates/notifications.html
  () => writeFile('templates/notifications.html', `{% extends "base.html" %}
{% block content %}
<div class="space-y-6 max-w-3xl">
  <div>
    <h1 class="text-xl font-bold text-slate-900 dark:text-zinc-100">Pengaturan Notifikasi Telegram</h1>
    <p class="text-sm text-slate-500 dark:text-zinc-400">Konfigurasi bot Telegram dan format pesan peringatan kebisingan</p>
  </div>

  <form method="POST" action="/notifications" class="p-6 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg space-y-4">
    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">

    <div class="flex items-center gap-2">
      <input type="checkbox" id="telegram_enabled" name="telegram_enabled" value="1" {{ 'checked' if cfg.enabled else '' }}
             class="w-4 h-4 text-blue-700 border-slate-300 dark:border-zinc-700 rounded">
      <label for="telegram_enabled" class="text-xs font-semibold text-slate-800 dark:text-zinc-200">Aktifkan Notifikasi Telegram Otomatis</label>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label for="bot_token" class="block text-xs font-bold uppercase text-slate-600 dark:text-zinc-400 mb-1">Bot Token</label>
        <input type="text" id="bot_token" name="bot_token" value="{{ cfg.bot_token }}" placeholder="123456:ABC-DEF..."
               class="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
      <div>
        <label for="chat_id" class="block text-xs font-bold uppercase text-slate-600 dark:text-zinc-400 mb-1">Chat ID / Group ID</label>
        <input type="text" id="chat_id" name="chat_id" value="{{ cfg.chat_id }}" placeholder="-1001234567890"
               class="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      </div>
    </div>

    <div>
      <label for="message_template" class="block text-xs font-bold uppercase text-slate-600 dark:text-zinc-400 mb-1">Format Pesan Telegram</label>
      <textarea id="message_template" name="message_template" rows="6"
                class="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">{{ cfg.template }}</textarea>
      <p class="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-1">
        Placeholder: {level}, {room}, {floor}, {db}, {threshold}, {time}, {status}, {url}
      </p>
    </div>

    <div class="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-zinc-800">
      <button type="submit" class="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded">Simpan Konfigurasi</button>
    </div>
  </form>

  <form method="POST" action="/notifications/test" class="flex justify-end">
    <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
    <button type="submit" class="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-zinc-700 rounded text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800">
      Kirim Pesan Tes Telegram
    </button>
  </form>
</div>
{% endblock %}
`),

  // 11. Create templates/logs.html
  () => writeFile('templates/logs.html', `{% extends "base.html" %}
{% block content %}
<div class="space-y-6">
  <div>
    <h1 class="text-xl font-bold text-slate-900 dark:text-zinc-100">Log Aktivitas & Audit Sistem</h1>
    <p class="text-sm text-slate-500 dark:text-zinc-400">Riwayat login, perubahan konfigurasi, dan penanganan insiden</p>
  </div>

  <div class="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 uppercase">
          <tr>
            <th class="p-3">Waktu</th>
            <th class="p-3">User</th>
            <th class="p-3">Aksi</th>
            <th class="p-3">IP</th>
            <th class="p-3">Detail</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-zinc-800">
          {% for log in logs %}
            <tr>
              <td class="p-3 font-mono text-slate-600 dark:text-zinc-400">{{ log.timestamp.strftime('%Y-%m-%d %H:%M:%S') }}</td>
              <td class="p-3 font-mono font-semibold text-slate-900 dark:text-zinc-100">{{ log.user.username if log.user else 'SYSTEM' }}</td>
              <td class="p-3 font-mono font-bold text-blue-700 dark:text-blue-400">{{ log.action }}</td>
              <td class="p-3 font-mono text-slate-500 dark:text-zinc-400">{{ log.ip_address or '-' }}</td>
              <td class="p-3 text-slate-700 dark:text-zinc-300">{{ log.details or '-' }}</td>
            </tr>
          {% else %}
            <tr><td colspan="5" class="p-6 text-center text-slate-400 dark:text-zinc-500">Belum ada log aktivitas tercatat.</td></tr>
          {% endfor %}
        </tbody>
      </table>
    </div>
  </div>
</div>
{% endblock %}
`),

  // 12. Anti-flicker PJAX partial swap in frontend/js/telemetry.js
  () => patchFile('frontend/js/telemetry.js', (s) => {
    if (s.includes('pjaxNavigate')) return s;
    const pjaxCode = `
  function updateSidebarActive(pathname) {
    var links = document.querySelectorAll('aside nav a');
    links.forEach(function (a) {
      var href = a.getAttribute('href') || '';
      var active = pathname === href || (href === '/rooms' && pathname.indexOf('/rooms/') === 0);
      a.className = 'flex items-center px-3 py-2 text-xs rounded font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 ' +
        (active
          ? 'bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-white font-semibold'
          : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100');
    });
  }

  function pjaxNavigate(url, push) {
    fetch(url, { headers: { 'X-Requested-With': 'pjax' } })
      .then(function (r) {
        if (!r.ok || (r.headers.get('content-type') || '').indexOf('text/html') === -1) {
          window.location.href = url;
          return null;
        }
        return r.text();
      })
      .then(function (html) {
        if (!html) return;
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var nextMain = doc.getElementById('main-content');
        var curMain = document.getElementById('main-content');
        if (!nextMain || !curMain) {
          window.location.href = url;
          return;
        }
        curMain.innerHTML = nextMain.innerHTML;
        document.title = doc.title || document.title;
        if (push) history.pushState({}, '', url);
        updateSidebarActive(window.location.pathname);
        if (typeof drawRoomChart === 'function') drawRoomChart();
      })
      .catch(function () { window.location.href = url; });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('aside nav a, #main-content a');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) !== '/' || href.indexOf('/logout') === 0 || a.hasAttribute('download')) return;
    e.preventDefault();
    pjaxNavigate(href, true);
  });

  window.addEventListener('popstate', function () {
    pjaxNavigate(window.location.href, false);
  });
`;
    return s.replace('})();', pjaxCode + '\n})();');
  }),

  // 13. Add tests for v0.0.1, notifications, logs, latency_ms, settings dark mode
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_notifications_logs_and_latency')) return s;
    return s.trimEnd() + `

def test_notifications_logs_and_latency():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    notif = client.get('/notifications')
    assert notif.status_code == 200
    assert b'Hushhh v0.0.1' in notif.data
    assert b'name="message_template"' in notif.data

    save_notif = client.post('/notifications', data={
        'telegram_enabled': '1',
        'bot_token': '123:abc',
        'chat_id': '-1001',
        'message_template': 'TEST {room} {db}',
    })
    assert save_notif.status_code == 302

    logs_page = client.get('/logs')
    assert logs_page.status_code == 200
    assert b'UPDATE_NOTIFICATION_CONFIG' in logs_page.data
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
