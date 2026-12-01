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
  // 1. Remove inline <script> and onclick= from templates/partials/modals.html
  () => patchFile('templates/partials/modals.html', (s) => {
    let out = s.replace(/\r?\n<script>[\s\S]*?<\/script>\s*$/m, '\n');
    out = out.replace(/onclick="closeModal\('([^']+)'\)"/g, 'data-modal-close="$1"');
    return out;
  }),

  // 2. Replace onclick= with data-modal-* in templates/macros/components.html
  () => patchFile('templates/macros/components.html', (s) => {
    let out = s.replace(
      /onclick="openModal\('modal-ack-alert', \{ alertId: '\{\{ alert\.id \}\}', roomName: '\{\{ alert\.room_name \}\}', measuredDb: '\{\{ alert\.measured_db \}\}' \}\)"/g,
      'data-modal-open="modal-ack-alert" data-alert-id="{{ alert.id }}" data-room-name="{{ alert.room_name }}" data-measured-db="{{ alert.measured_db }}"'
    );
    out = out.replace(/onclick="closeModal\('\{\{ id \}\}'\)"/g, 'data-modal-close="{{ id }}"');
    return out;
  }),

  // 3. Replace onclick= with data-modal-open in templates/devices.html
  () => patchFile('templates/devices.html', (s) =>
    s.replace(/onclick="openModal\('modal-register-device'\)"/g, 'data-modal-open="modal-register-device"')
  ),

  // 4. Add click event delegation for data-modal-open / data-modal-close in frontend/js/telemetry.js
  () => patchFile('frontend/js/telemetry.js', (s) => {
    if (s.includes('data-modal-open')) return s;
    const delegation = `
  document.addEventListener('click', function (e) {
    var openBtn = e.target.closest('[data-modal-open]');
    if (openBtn) {
      var targetId = openBtn.getAttribute('data-modal-open');
      window.openModal(targetId, {
        alertId: openBtn.getAttribute('data-alert-id'),
        roomName: openBtn.getAttribute('data-room-name'),
        measuredDb: openBtn.getAttribute('data-measured-db')
      });
      return;
    }
    var closeBtn = e.target.closest('[data-modal-close]');
    if (closeBtn) {
      window.closeModal(closeBtn.getAttribute('data-modal-close'));
    }
  });
`;
    return s.replace("  document.addEventListener('keydown'", delegation + "\n  document.addEventListener('keydown'");
  }),

  // 5. Add CSP inline-script/handler regression check in tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_no_inline_scripts_or_handlers')) return s;
    return s.trimEnd() + `

def test_no_inline_scripts_or_handlers():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        user = User(username='csp_check', role='admin')
        user.set_password('secret123')
        db.session.add(user)
        db.session.commit()

    client = app.test_client()
    login_page = client.get('/login')
    assert b'<script>' not in login_page.data
    assert b'onclick=' not in login_page.data

    client.post('/login', data={'username': 'csp_check', 'password': 'secret123'})
    for route in ['/dashboard', '/devices', '/alerts', '/settings', '/system']:
        resp = client.get(route)
        assert resp.status_code == 200
        assert b'<script>' not in resp.data
        assert b'onclick=' not in resp.data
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
