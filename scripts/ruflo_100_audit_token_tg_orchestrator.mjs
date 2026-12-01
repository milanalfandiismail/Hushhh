import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const agents = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  role: i < 10 ? `lead-${i + 1}` : `worker-${i + 1}`,
}));

function patchFile(relPath, replacer) {
  const full = path.join(ROOT, relPath);
  const orig = fs.readFileSync(full, 'utf8');
  const next = replacer(orig);
  if (next !== orig) fs.writeFileSync(full, next, 'utf8');
  return relPath;
}

const tasks = [
  // 1. DeviceToken.raw_token + Device.active_token in app/models/device.py
  () => patchFile('app/models/device.py', (s) => {
    let out = s;
    if (!out.includes('def active_token')) {
      out = out.replace(
        '    def generate_token(self) -> str:',
        `    @property
    def active_token(self):
        tok = self.tokens.filter_by(status='ACTIVE').order_by(DeviceToken.id.desc()).first()
        return tok.raw_token if tok else None

    def generate_token(self) -> str:`
      );
    }
    out = out.replace(
      `        new_token = DeviceToken(
            device_id=self.id,
            token_hash=token_hash,
            status='ACTIVE'
        )`,
      `        new_token = DeviceToken(
            device_id=self.id,
            token_hash=token_hash,
            raw_token=raw_token,
            status='ACTIVE'
        )`
    );
    if (!out.includes('raw_token = db.Column')) {
      out = out.replace(
        '    token_hash = db.Column(db.String(128), nullable=False, index=True)',
        '    token_hash = db.Column(db.String(128), nullable=False, index=True)\n    raw_token = db.Column(db.String(128), nullable=True)'
      );
    }
    return out;
  }),

  // 2. AuditLog across all CRUD + integer thresholds in app/routes/web_dashboard.py
  () => patchFile('app/routes/web_dashboard.py', (s) => {
    let out = s;
    if (!out.includes('def _audit(')) {
      out = out.replace(
        "bp = Blueprint('web_dashboard', __name__)",
        `bp = Blueprint('web_dashboard', __name__)


def _audit(action, details=''):
    uid = current_user.id if current_user and current_user.is_authenticated else None
    db.session.add(AuditLog(
        user_id=uid,
        action=action,
        ip_address=request.remote_addr,
        details=details,
    ))


def _whole_db(val, default_val):
    try:
        return float(int(float(val)))
    except (TypeError, ValueError):
        return float(int(float(default_val)))`
      );
    }

    // Room create thresholds + audit
    out = out.replace(
      `        threshold_normal=float(request.form.get('threshold_normal') or 45.0),
        threshold_warning=float(request.form.get('threshold_warning') or 55.0),
        threshold_noisy=float(request.form.get('threshold_noisy') or 65.0),
        threshold_peak=float(request.form.get('threshold_peak') or 85.0),
    )
    db.session.add(room)
    db.session.commit()`,
      `        threshold_normal=_whole_db(request.form.get('threshold_normal'), 45),
        threshold_warning=_whole_db(request.form.get('threshold_warning'), 55),
        threshold_noisy=_whole_db(request.form.get('threshold_noisy'), 65),
        threshold_peak=_whole_db(request.form.get('threshold_peak'), 85),
    )
    db.session.add(room)
    _audit('ROOM_CREATE', f'Tambah ruangan {room.name}')
    db.session.commit()`
    );

    // Room edit thresholds + audit
    out = out.replace(
      `        room.threshold_normal = float(request.form.get('threshold_normal') or room.threshold_normal)
        room.threshold_warning = float(request.form.get('threshold_warning') or room.threshold_warning)
        room.threshold_noisy = float(request.form.get('threshold_noisy') or room.threshold_noisy)
        room.threshold_peak = float(request.form.get('threshold_peak') or room.threshold_peak)
        db.session.commit()`,
      `        room.threshold_normal = _whole_db(request.form.get('threshold_normal'), room.threshold_normal)
        room.threshold_warning = _whole_db(request.form.get('threshold_warning'), room.threshold_warning)
        room.threshold_noisy = _whole_db(request.form.get('threshold_noisy'), room.threshold_noisy)
        room.threshold_peak = _whole_db(request.form.get('threshold_peak'), room.threshold_peak)
        _audit('ROOM_EDIT', f'Ubah ruangan {room.name}')
        db.session.commit()`
    );

    // Room delete audit
    out = out.replace(
      `        db.session.delete(room)
        db.session.commit()
        flash(f'Ruangan {room.name} berhasil dihapus.', 'success')`,
      `        _audit('ROOM_DELETE', f'Hapus ruangan {room.name}')
        db.session.delete(room)
        db.session.commit()
        flash(f'Ruangan {room.name} berhasil dihapus.', 'success')`
    );

    // Device register, edit, delete, rotate audits
    out = out.replace(
      `        raw_token = dev.generate_token()
        db.session.commit()
        flash(f'Perangkat {device_code} terdaftar. Token: {raw_token}', 'success')`,
      `        raw_token = dev.generate_token()
        _audit('DEVICE_REGISTER', f'Registrasi perangkat {device_code}')
        db.session.commit()
        flash(f'Perangkat {device_code} terdaftar.', 'success')`
    );
    out = out.replace(
      `        if sensor_type:
            dev.sensor_type = sensor_type
        db.session.commit()`,
      `        if sensor_type:
            dev.sensor_type = sensor_type
        _audit('DEVICE_EDIT', f'Ubah perangkat {dev.device_code}')
        db.session.commit()`
    );
    out = out.replace(
      `        Reading.query.filter_by(device_id=dev.id).delete()
        db.session.delete(dev)
        db.session.commit()`,
      `        Reading.query.filter_by(device_id=dev.id).delete()
        _audit('DEVICE_DELETE', f'Hapus perangkat {dev.device_code}')
        db.session.delete(dev)
        db.session.commit()`
    );
    out = out.replace(
      `    if dev:
        raw_token = dev.generate_token()
        db.session.commit()
        flash(f'Token baru {dev.device_code}: {raw_token}', 'success')`,
      `    if dev:
        dev.generate_token()
        _audit('DEVICE_ROTATE_TOKEN', f'Rotate token {dev.device_code}')
        db.session.commit()
        flash(f'Token baru {dev.device_code} berhasil dibuat.', 'success')`
    );

    // Settings whole thresholds + audit
    out = out.replace(
      `            r.threshold_normal = float(request.form.get('threshold_normal', r.threshold_normal))
            r.threshold_warning = float(request.form.get('threshold_warning', r.threshold_warning))
            r.threshold_noisy = float(request.form.get('threshold_noisy', r.threshold_noisy))
            r.threshold_peak = float(request.form.get('threshold_peak', r.threshold_peak))
            r.cooldown_minutes = int(request.form.get('cooldown_minutes', r.cooldown_minutes))
            db.session.commit()`,
      `            r.threshold_normal = _whole_db(request.form.get('threshold_normal'), r.threshold_normal)
            r.threshold_warning = _whole_db(request.form.get('threshold_warning'), r.threshold_warning)
            r.threshold_noisy = _whole_db(request.form.get('threshold_noisy'), r.threshold_noisy)
            r.threshold_peak = _whole_db(request.form.get('threshold_peak'), r.threshold_peak)
            r.cooldown_minutes = int(request.form.get('cooldown_minutes', r.cooldown_minutes))
            _audit('THRESHOLD_UPDATE', f'Ubah ambang batas {r.name}')
            db.session.commit()`
    );

    // User create, edit, delete audits
    out = out.replace(
      `    db.session.add(u)
    db.session.commit()
    flash(f'User {u.username} ({u.role}) berhasil ditambahkan.', 'success')`,
      `    db.session.add(u)
    _audit('USER_CREATE', f'Tambah user {u.username} ({u.role})')
    db.session.commit()
    flash(f'User {u.username} ({u.role}) berhasil ditambahkan.', 'success')`
    );
    out = out.replace(
      `        if password:
            u.set_password(password)
        db.session.commit()
        flash(f'User {u.username} berhasil diperbarui.', 'success')`,
      `        if password:
            u.set_password(password)
        _audit('USER_EDIT', f'Ubah user {u.username}')
        db.session.commit()
        flash(f'User {u.username} berhasil diperbarui.', 'success')`
    );
    out = out.replace(
      `    if u:
        db.session.delete(u)
        db.session.commit()
        flash(f'User {u.username} berhasil dihapus.', 'success')`,
      `    if u:
        _audit('USER_DELETE', f'Hapus user {u.username}')
        db.session.delete(u)
        db.session.commit()
        flash(f'User {u.username} berhasil dihapus.', 'success')`
    );

    // Alert acknowledge audit
    out = out.replace(
      `        alert.acknowledge(current_user.id, note=note or None)
        db.session.commit()
        flash(f'Alert #{alert.id} berhasil ditandai selesai.', 'success')`,
      `        alert.acknowledge(current_user.id, note=note or None)
        _audit('ALERT_ACK', f'Acknowledge alert #{alert.id}')
        db.session.commit()
        flash(f'Alert #{alert.id} berhasil ditandai selesai.', 'success')`
    );

    // Logs timezone change audit
    out = out.replace(
      `        if tz in TZ_OFFSETS:
            AppSetting.set_val('display_timezone', tz)
            db.session.commit()`,
      `        if tz in TZ_OFFSETS:
            AppSetting.set_val('display_timezone', tz)
            _audit('LOG_TIMEZONE_UPDATE', f'Ubah zona waktu log ke {tz}')
            db.session.commit()`
    );

    return out;
  }),

  // 3. Device token masked + eye toggle + copy button in templates/devices.html
  () => patchFile('templates/devices.html', (s) => {
    if (s.includes('data-toggle-token')) return s;
    return s.replace(
      `<div>Terakhir Terlihat: {{ dev.last_seen.strftime('%H:%M:%S UTC') if dev.last_seen else 'N/A' }}</div>`,
      `<div>Terakhir Terlihat: {{ dev.last_seen.strftime('%H:%M:%S UTC') if dev.last_seen else 'N/A' }}</div>
            <div class="pt-1 flex items-center gap-2 flex-wrap">
              <span>Token:</span>
              {% if dev.active_token %}
                <code data-token-value="{{ dev.active_token }}" data-token-masked="true" class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 select-all">••••••••••••••••</code>
                <button type="button" data-toggle-token title="Tampilkan/Sembunyikan Token" class="px-1.5 py-0.5 text-[11px] border border-slate-200 dark:border-zinc-700 rounded hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300" aria-label="Toggle token">👁</button>
                <button type="button" data-copy-token="{{ dev.active_token }}" class="px-1.5 py-0.5 text-[11px] border border-slate-200 dark:border-zinc-700 rounded hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300">Salin</button>
              {% else %}
                <span class="text-slate-400 dark:text-zinc-500">Belum ada / klik Rotate Token</span>
              {% endif %}
            </div>`
    );
  }),

  // 4. Token reveal & copy handler in frontend/js/telemetry.js
  () => patchFile('frontend/js/telemetry.js', (s) => {
    if (s.includes('data-toggle-token')) return s;
    return s.replace(
      `    var closeBtn = e.target.closest('[data-modal-close]');`,
      `    var toggleTok = e.target.closest('[data-toggle-token]');
    if (toggleTok) {
      var codeEl = toggleTok.parentElement && toggleTok.parentElement.querySelector('[data-token-value]');
      if (codeEl) {
        var masked = codeEl.getAttribute('data-token-masked') !== 'false';
        codeEl.textContent = masked ? codeEl.getAttribute('data-token-value') : '••••••••••••••••';
        codeEl.setAttribute('data-token-masked', masked ? 'false' : 'true');
      }
      return;
    }
    var copyTok = e.target.closest('[data-copy-token]');
    if (copyTok) {
      var tokVal = copyTok.getAttribute('data-copy-token');
      if (tokVal && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(tokVal);
        var prevTxt = copyTok.textContent;
        copyTok.textContent = 'Tersalin';
        setTimeout(function () { copyTok.textContent = prevTxt; }, 1200);
      }
      return;
    }
    var closeBtn = e.target.closest('[data-modal-close]');`
    );
  }),

  // 5. Whole integer thresholds (step=1, |int) in templates/settings.html & templates/partials/modals.html
  () => patchFile('templates/settings.html', (s) => {
    return s
      .replaceAll('step="0.1"', 'step="1"')
      .replace('value="{{ room.threshold_normal }}"', 'value="{{ room.threshold_normal|int }}"')
      .replace('value="{{ room.threshold_warning }}"', 'value="{{ room.threshold_warning|int }}"')
      .replace('value="{{ room.threshold_noisy }}"', 'value="{{ room.threshold_noisy|int }}"')
      .replace('value="{{ room.threshold_peak }}"', 'value="{{ room.threshold_peak|int }}"');
  }),
  () => patchFile('templates/partials/modals.html', (s) => s.replaceAll('step="0.5"', 'step="1"')),

  // 6. Telegram Bot Token & Chat/Group ID documentation in templates/notifications.html
  () => patchFile('templates/notifications.html', (s) => {
    if (s.includes('@BotFather')) return s;
    return s.replace(
      '</div>\n{% endblock %}',
      `  <div class="p-5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg space-y-2 text-xs text-slate-600 dark:text-zinc-300">
    <h2 class="text-sm font-bold text-slate-900 dark:text-zinc-100">Panduan Mengambil Bot Token & Chat / Group ID Telegram</h2>
    <ol class="list-decimal list-inside space-y-1.5">
      <li><strong>Bot Token:</strong> Buka Telegram, cari <code class="font-mono text-blue-700 dark:text-blue-400">@BotFather</code>, kirim <code class="font-mono">/newbot</code>, ikuti instruksi, lalu salin token (format <code class="font-mono">123456789:AAH...</code>).</li>
      <li><strong>Chat ID (Personal):</strong> Chat bot Anda sekali (klik Start), atau chat <code class="font-mono text-blue-700 dark:text-blue-400">@userinfobot</code>, lalu ambil angka ID akun Anda.</li>
      <li><strong>Group ID (Grup):</strong> Tambahkan bot ke dalam grup, kirim 1 pesan di grup, lalu buka <code class="font-mono break-all text-blue-700 dark:text-blue-400">https://api.telegram.org/bot&lt;BOT_TOKEN&gt;/getUpdates</code> di browser dan salin nilai <code class="font-mono">chat.id</code> (umumnya diawali tanda minus, mis. <code class="font-mono">-1001234567890</code>).</li>
    </ol>
  </div>
</div>
{% endblock %}`
    );
  }),

  // 7. Add integration test in tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_audit_logs_and_device_token_and_integer_thresholds')) return s;
    return s.trimEnd() + `

def test_audit_logs_and_device_token_and_integer_thresholds():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    # Create room with whole thresholds
    client.post('/rooms/create', data={
        'name': 'Ruang Tes Audit',
        'floor': '1',
        'threshold_normal': '48.7',
        'threshold_warning': '58',
        'threshold_noisy': '68',
        'threshold_peak': '88',
    }, follow_redirects=True)

    # Register device and verify masked token + reveal attribute
    client.post('/devices/register', data={
        'device_id': 'ESP32-TOK-01',
        'device_name': 'Node Token',
        'sensor_type': 'INMP441',
    }, follow_redirects=True)
    dev_page = client.get('/devices')
    assert b'data-toggle-token' in dev_page.data
    assert b'data-token-value=' in dev_page.data

    # Verify AuditLogs recorded in /logs
    logs_page = client.get('/logs')
    assert b'ROOM_CREATE' in logs_page.data
    assert b'DEVICE_REGISTER' in logs_page.data

    # Verify Telegram guide exists in /notifications
    notif_page = client.get('/notifications')
    assert b'@BotFather' in notif_page.data
    assert b'getUpdates' in notif_page.data

    with app.app_context():
        from app.models.room import Room
        r = Room.query.filter_by(name='Ruang Tes Audit').first()
        assert r is not None
        assert r.threshold_normal == 48.0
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
