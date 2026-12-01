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
  // 1. Create templates/login.html (1:1 FigCraft 01_Login_Session, Swiss/Editorial, Dark Mode, Zero inline JS)
  () => writeFile('templates/login.html', `<!DOCTYPE html>
<html lang="id" class="h-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{ title|default('Login Petugas') }} — Hushhh Acoustic Telemetry</title>
  <link rel="stylesheet" href="{{ url_for('static', filename='css/main.css') }}">
  <link rel="stylesheet" href="{{ url_for('static', filename='css/theme-tokens.css') }}">
</head>
<body class="min-h-full flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 font-sans">
  <div class="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden">
    <div class="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
      <div>
        <span class="font-mono text-[11px] font-bold uppercase tracking-widest text-blue-700 dark:text-blue-400">Hushhh Telemetry</span>
        <h1 class="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">Masuk Panel Pemantauan</h1>
      </div>
      <button type="button" id="theme-toggle" aria-label="Ganti Tema Tampilan"
              class="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
        <span class="dark:hidden">Dark</span>
        <span class="hidden dark:inline">Light</span>
      </button>
    </div>

    <div class="p-6 space-y-4">
      {% with messages = get_flashed_messages(with_categories=true) %}
        {% if messages %}
          {% for category, msg in messages %}
            <div class="p-3 rounded border text-xs font-medium bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300" role="alert">
              {{ msg }}
            </div>
          {% endfor %}
        {% endif %}
      {% endwith %}

      <form method="POST" action="{{ url_for('auth.login', next=request.args.get('next')) }}" class="space-y-4">
        <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
        <div>
          <label for="username" class="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">Username</label>
          <input type="text" id="username" name="username" required autofocus autocomplete="username" placeholder="admin"
                 class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600">
        </div>
        <div>
          <label for="password" class="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">Password</label>
          <input type="password" id="password" name="password" required autocomplete="current-password" placeholder="••••••••"
                 class="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600">
        </div>
        <button type="submit"
                class="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors">
          Masuk ke Dashboard &rarr;
        </button>
      </form>
    </div>

    <div class="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex justify-between">
      <span>Perpustakaan Pusat</span>
      <span>Session Auth + CSRF</span>
    </div>
  </div>
  <script src="{{ url_for('static', filename='js/telemetry.js') }}"></script>
</body>
</html>
`),

  // 2. Fix app/routes/auth.py to render login.html and redirect authenticated users to dashboard
  () => patchFile('app/routes/auth.py', (s) => {
    let out = s.replace(
      "return redirect(url_for('security_health.health'))",
      "return redirect(url_for('web_dashboard.dashboard'))"
    );
    out = out.replace(
      "return render_template('base.html', title=\"Login Petugas Perpustakaan\")",
      "return render_template('login.html', title=\"Login Petugas Perpustakaan\")"
    );
    return out;
  }),

  // 3. Show actual logged-in user in templates/partials/navbar.html
  () => patchFile('templates/partials/navbar.html', (s) => {
    let out = s.replace(
      "{{ current_user_name|default('Budi Santoso') }}",
      "{{ current_user.username if current_user.is_authenticated else 'Tamu' }}"
    );
    out = out.replace(
      "{{ current_user_role|default('Admin') }}",
      "{{ current_user.role if current_user.is_authenticated else 'GUEST' }}"
    );
    return out;
  }),

  // 4. Add Dark Mode persistence & #theme-toggle listener in frontend/js/telemetry.js
  () => patchFile('frontend/js/telemetry.js', (s) => {
    if (s.includes('hushhh_theme')) return s;
    const themeCode = `
  (function initTheme() {
    var root = document.documentElement;
    if (localStorage.getItem('hushhh_theme') === 'dark') {
      root.classList.add('dark');
    }
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        var isDark = root.classList.toggle('dark');
        localStorage.setItem('hushhh_theme', isDark ? 'dark' : 'light');
      });
    }
  })();
`;
    return s.replace('(function () {', '(function () {\n' + themeCode);
  }),

  // 5. Add login/logout & dark-mode toggle tests to tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (s) => {
    if (s.includes('test_login_renders_form_and_logout_works')) return s;
    return s.trimEnd() + `

def test_login_renders_form_and_logout_works():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    res = client.get('/login')
    assert res.status_code == 200
    assert b'name="username"' in res.data
    assert b'name="password"' in res.data
    assert b'id="theme-toggle"' in res.data

    login_res = client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    assert login_res.status_code == 302
    assert '/dashboard' in login_res.headers['Location']

    logout_res = client.get('/logout')
    assert logout_res.status_code == 302
    assert '/login' in logout_res.headers['Location']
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
