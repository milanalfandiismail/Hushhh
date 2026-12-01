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
  // 1. PRG + auth_error category + clear _flashes on logout in app/routes/auth.py
  () => patchFile('app/routes/auth.py', (s) => {
    let out = s.replace(
      'from flask import Blueprint, request, render_template, redirect, url_for, flash, jsonify',
      'from flask import Blueprint, request, render_template, redirect, url_for, flash, jsonify, session'
    );
    out = out.replace(
      "        flash('Username atau password tidak valid.', 'error')",
      "        flash('Username atau password tidak valid.', 'auth_error')\n        return redirect(url_for('auth.login', next=request.args.get('next')))"
    );
    out = out.replace(
      '    logout_user()',
      "    session.pop('_flashes', None)\n    logout_user()"
    );
    return out;
  }),

  // 2. Filter only auth_error in templates/login.html
  () => patchFile('templates/login.html', (s) => {
    return s
      .replace('{% with messages = get_flashed_messages(with_categories=true) %}', "{% with messages = get_flashed_messages(category_filter=['auth_error']) %}")
      .replace('{% for category, msg in messages %}', '{% for msg in messages %}');
  }),

  // 3. Render & consume dashboard flashes inside #main-content in templates/base.html
  () => patchFile('templates/base.html', (s) => {
    if (s.includes('get_flashed_messages')) return s;
    const flashBlock = `      {% with messages = get_flashed_messages(with_categories=true) %}
        {% if messages %}
          <div class="mb-4 space-y-2">
            {% for category, msg in messages %}
              {% if category != 'auth_error' %}
                <div class="p-3 rounded border text-xs font-mono {{ 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300' if category == 'error' else 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300' }}" role="alert">
                  {{ msg }}
                </div>
              {% endif %}
            {% endfor %}
          </div>
        {% endif %}
      {% endwith %}

      {% block content %}{% endblock %}`;
    return s.replace('      {% block content %}{% endblock %}', flashBlock);
  }),

  // 4. Add regression test in tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_login_flash_isolation_and_prg_reset')) return s;
    return s.trimEnd() + `

def test_login_flash_isolation_and_prg_reset():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    # Non-auth flash (e.g. token) must NOT appear on /login
    with client.session_transaction() as sess:
        sess['_flashes'] = [('success', 'Token baru ESP32-R01: SECRET_TOKEN')]
    login_page = client.get('/login')
    assert b'Token baru ESP32-R01' not in login_page.data

    # Failed POST /login uses PRG redirect and resets error on refresh
    bad = client.post('/login', data={'username': 'admin', 'password': 'wrong'})
    assert bad.status_code == 302
    first_get = client.get('/login')
    assert b'Username atau password tidak valid.' in first_get.data
    refresh_get = client.get('/login')
    assert b'Username atau password tidak valid.' not in refresh_get.data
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
