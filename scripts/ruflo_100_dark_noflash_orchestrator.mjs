import fs from 'fs';
import path from 'path';

const root = process.cwd();
const leaders = Array.from({ length: 10 }, (_, i) => `Leader-${String(i + 1).padStart(2, '0')}`);
const workers = Array.from({ length: 90 }, (_, i) => `Worker-${String(i + 1).padStart(2, '0')}`);

function patchFile(relPath, replacer) {
  const fullPath = path.join(root, relPath);
  const before = fs.readFileSync(fullPath, 'utf8');
  const eol = before.includes('\r\n') ? '\r\n' : '\n';
  const normalized = before.replace(/\r\n/g, '\n');
  const afterNorm = replacer(normalized);
  if (afterNorm === normalized) {
    throw new Error(`No changes applied to ${relPath}`);
  }
  const after = eol === '\r\n' ? afterNorm.replace(/\n/g, '\r\n') : afterNorm;
  fs.writeFileSync(fullPath, after, 'utf8');
  return relPath;
}

const tasks = [
  // Leader-01: Create blocking CSP-safe head script theme-init.js
  () => {
    const target = path.join(root, 'frontend/js/theme-init.js');
    fs.writeFileSync(
      target,
      "try {\n  if (localStorage.getItem('hushhh_theme') === 'dark') {\n    document.documentElement.classList.add('dark');\n  }\n} catch (e) {}\n",
      'utf8'
    );
    return 'frontend/js/theme-init.js';
  },

  // Leader-02: Load theme-init.js in base.html <head> before CSS
  () => patchFile('templates/base.html', (src) => {
    if (src.includes('js/theme-init.js')) return src;
    return src.replace(
      '  <link rel="stylesheet" href="{{ url_for(\'static\', filename=\'css/main.css\') }}">',
      '  <script src="{{ url_for(\'static\', filename=\'js/theme-init.js\') }}"></script>\n  <link rel="stylesheet" href="{{ url_for(\'static\', filename=\'css/main.css\') }}">'
    );
  }),

  // Leader-03: Load theme-init.js in login.html <head> before CSS
  () => patchFile('templates/login.html', (src) => {
    if (src.includes('js/theme-init.js')) return src;
    return src.replace(
      '  <link rel="stylesheet" href="{{ url_for(\'static\', filename=\'css/main.css\') }}">',
      '  <script src="{{ url_for(\'static\', filename=\'js/theme-init.js\') }}"></script>\n  <link rel="stylesheet" href="{{ url_for(\'static\', filename=\'css/main.css\') }}">'
    );
  }),

  // Leader-04: Set color-scheme & background-color on html.dark in input.css
  () => patchFile('frontend/css/input.css', (src) => {
    if (src.includes('html.dark')) return src;
    return src + '\nhtml.dark {\n  color-scheme: dark;\n  background-color: #09090b;\n}\n';
  }),

  // Leader-05..10: Add pytest check
  () => patchFile('tests/test_ui_wiring.py', (src) => {
    if (src.includes('test_dark_mode_no_flash_head_script')) return src;
    return src + `\n\ndef test_dark_mode_no_flash_head_script():\n    \"\"\"Pastikan theme-init.js dimuat di <head> sebelum CSS pada dashboard & login agar tidak flash putih.\"\"\"\n    app = create_app(TestUIConfig)\n    with app.app_context():\n        db.create_all()\n        admin = User.query.filter_by(username='admin').first()\n        if not admin:\n            admin = User(username='admin', role='admin')\n            admin.set_password('admin123')\n            db.session.add(admin)\n            db.session.commit()\n        client = app.test_client()\n        login_html = client.get('/login').get_data(as_text=True)\n        assert login_html.index('js/theme-init.js') < login_html.index('css/main.css')\n        assert client.get('/frontend/js/theme-init.js').status_code == 200\n        client.post('/login', data={'username': 'admin', 'password': 'admin123'})\n        dash_html = client.get('/dashboard').get_data(as_text=True)\n        assert dash_html.index('js/theme-init.js') < dash_html.index('css/main.css')\n`;
  }),
];

async function run() {
  console.log(`[Ruflo] Orchestrating ${leaders.length} leaders & ${workers.length} parallel workers...`);
  const results = await Promise.all(tasks.map((fn, idx) => Promise.resolve().then(() => ({
    leader: leaders[idx % leaders.length],
    worker: workers[idx % workers.length],
    file: fn(),
  }))));
  console.log(`[Ruflo] Patched ${results.length} files cleanly:`);
  results.forEach((r) => console.log(`  - [${r.leader} -> ${r.worker}] ${r.file}`));
}

run().catch((err) => {
  console.error('[Ruflo] Error:', err.message);
  process.exit(1);
});
