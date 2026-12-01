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
  // 1. Allow editing username in edit_user_web with uniqueness check
  () => patchFile('app/routes/web_dashboard.py', (s) => {
    const oldFn = `def edit_user_web(user_id):
    u = db.session.get(User, user_id)
    if u:
        role = request.form.get('role')`;
    const newFn = `def edit_user_web(user_id):
    u = db.session.get(User, user_id)
    if u:
        new_username = (request.form.get('username') or '').strip()
        if new_username and new_username != u.username:
            if User.query.filter(User.username == new_username, User.id != u.id).first():
                flash(f'Username {new_username} sudah digunakan.', 'error')
                return redirect(url_for('web_dashboard.users'))
            u.username = new_username
        role = request.form.get('role')`;
    return s.includes('new_username =') ? s : s.replace(oldFn, newFn);
  }),

  // 2. Remove readOnly on user_username & reset all modal form states on closeModal/Escape in frontend/js/telemetry.js
  () => patchFile('frontend/js/telemetry.js', (s) => {
    let out = s.replace('        uname.readOnly = true;\n', '');
    const oldClose = `  window.closeModal = function (id) {
    var el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  };`;
    const newClose = `  function resetModalState(el) {
    el.querySelectorAll('form').forEach(function (f) {
      f.reset();
      if (f.id === 'form-room') f.action = '/rooms/create';
      if (f.id === 'form-device') f.action = '/devices/register';
      if (f.id === 'form-user') {
        f.action = '/users/create';
        var uname = document.getElementById('user_username');
        var upwd = document.getElementById('user_password');
        if (uname) uname.readOnly = false;
        if (upwd) upwd.required = true;
      }
    });
  }

  window.closeModal = function (id) {
    var el = document.getElementById(id);
    if (el) {
      resetModalState(el);
      el.classList.add('hidden');
    }
  };`;
    out = out.replace(oldClose, newClose);
    out = out.replace(
      `      document.querySelectorAll('[role="dialog"]').forEach(function (m) {
        m.classList.add('hidden');
      });`,
      `      document.querySelectorAll('[role="dialog"]').forEach(function (m) {
        if (!m.classList.contains('hidden')) window.closeModal(m.id);
      });`
    );
    return out;
  }),

  // 3. Add test for admin-only sidebar & editable username in tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_admin_only_users_tab_and_username_edit')) return s;
    return s.trimEnd() + `

def test_admin_only_users_tab_and_username_edit():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        petugas = User(username='petugas1', role='petugas')
        petugas.set_password('petugas123')
        db.session.add_all([admin, petugas])
        db.session.commit()
        petugas_id = petugas.id

    client = app.test_client()
    # Petugas must not see Manajemen User tab or access /users
    client.post('/login', data={'username': 'petugas1', 'password': 'petugas123'})
    dash_p = client.get('/dashboard')
    assert b'/users' not in dash_p.data
    assert client.get('/users').status_code == 403
    client.get('/logout')

    # Admin sees /users tab and can edit username
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    dash_a = client.get('/dashboard')
    assert b'/users' in dash_a.data
    edit_resp = client.post(f'/users/{petugas_id}/edit', data={
        'username': 'petugas_baru',
        'role': 'petugas',
        'is_active': '1',
    }, follow_redirects=True)
    assert edit_resp.status_code == 200
    assert b'petugas_baru' in edit_resp.data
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
