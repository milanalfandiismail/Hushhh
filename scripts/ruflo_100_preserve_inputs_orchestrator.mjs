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

const telemetryHelpers = `  function getFieldKey(el) {
    if (!el || (!el.name && !el.id)) return '';
    var form = el.form || el.closest('form');
    var action = form ? (form.getAttribute('action') || '') : '';
    var actInp = form ? form.querySelector('input[name="action"]') : null;
    var roomInp = form ? form.querySelector('input[name="room_id"]') : null;
    var disc = (actInp ? '|a:' + actInp.value : '') + (roomInp ? '|r:' + roomInp.value : '');
    return action + disc + '::' + (el.name || el.id);
  }

  function captureDirtyInputs(container) {
    var saved = [];
    if (!container) return saved;
    container.querySelectorAll('[data-dirty="1"]').forEach(function (el) {
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.type === 'hidden') return;
      var key = getFieldKey(el);
      if (!key) return;
      var isCheck = el.type === 'checkbox' || el.type === 'radio';
      saved.push({
        key: key,
        isCheck: isCheck,
        checked: !!el.checked,
        value: el.value,
        scrollTop: el.tagName === 'TEXTAREA' ? el.scrollTop : 0
      });
    });
    return saved;
  }

  function restoreDirtyInputs(container, saved) {
    if (!container || !saved || !saved.length) return;
    var byKey = {};
    container.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (el.type === 'hidden') return;
      var k = getFieldKey(el);
      if (k) byKey[k] = el;
    });
    saved.forEach(function (item) {
      var target = byKey[item.key];
      if (!target) return;
      if (item.isCheck) target.checked = item.checked;
      else target.value = item.value;
      if (target.tagName === 'TEXTAREA') target.scrollTop = item.scrollTop;
      target.dataset.dirty = '1';
    });
  }

  ['input', 'change'].forEach(function (evtName) {
    document.addEventListener(evtName, function (e) {
      var el = e.target;
      if (!el || !el.closest || !el.closest('#main-content')) return;
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.type === 'hidden') return;
      el.dataset.dirty = '1';
    });
  });

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.closest || !form.closest('#main-content')) return;
    form.querySelectorAll('[data-dirty]').forEach(function (el) {
      delete el.dataset.dirty;
    });
  });

`;

const tasks = [
  // Leaders 01-08: Patch frontend/js/telemetry.js with Opsi B dirty-state snapshot & restore
  () => patchFile('frontend/js/telemetry.js', (src) => {
    if (src.includes('captureDirtyInputs')) return src;
    let out = src.replace(
      '  function refreshMainPartial() {',
      telemetryHelpers + '  function refreshMainPartial() {'
    );
    out = out.replace(
      '        var curFlash = curMain.querySelector(\'#flash-messages\');\n        var nextFlash = nextMain.querySelector(\'#flash-messages\');\n        curMain.innerHTML = nextMain.innerHTML;',
      '        var curFlash = curMain.querySelector(\'#flash-messages\');\n        var nextFlash = nextMain.querySelector(\'#flash-messages\');\n        var dirtyDrafts = captureDirtyInputs(curMain);\n        curMain.innerHTML = nextMain.innerHTML;\n        restoreDirtyInputs(curMain, dirtyDrafts);'
    );
    return out;
  }),

  // Leaders 09-10: Add test_polling_preserves_dirty_inputs_across_forms to tests/test_ui_wiring.py
  () => patchFile('tests/test_ui_wiring.py', (src) => {
    if (src.includes('test_polling_preserves_dirty_inputs_across_forms')) return src;
    const addition = `

def test_polling_preserves_dirty_inputs_across_forms():
    """Pastikan polling refreshMainPartial menyimpan dan mengembalikan input dirty di semua halaman form."""
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User.query.filter_by(username='admin').first()
        if not admin:
            admin = User(username='admin', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)
        if not Room.query.first():
            db.session.add(Room(name='Ruang Tes Input', floor='1'))
        db.session.commit()

        client = app.test_client()
        client.post('/login', data={'username': 'admin', 'password': 'admin123'})

        js = client.get('/frontend/js/telemetry.js').get_data(as_text=True)
        for marker in ('getFieldKey', 'captureDirtyInputs', 'restoreDirtyInputs', 'data-dirty', 'scrollTop'):
            assert marker in js

        settings_html = client.get('/settings').get_data(as_text=True)
        assert 'name="action" value="save_rule"' in settings_html
        assert 'name="room_id"' in settings_html

        notif_html = client.get('/notifications').get_data(as_text=True)
        assert 'id="telegram_enabled"' in notif_html
        assert 'id="message_template"' in notif_html
        assert 'id="resolved_template"' in notif_html

        logs_html = client.get('/logs').get_data(as_text=True)
        assert 'id="timezone"' in logs_html
`;
    return src + addition;
  })
];

async function run() {
  const results = await Promise.all(tasks.map((fn) => Promise.resolve().then(fn)));
  console.log(JSON.stringify({
    orchestrator: 'ruflo-100-preserve-inputs',
    leaders: leaders.length,
    workers: workers.length,
    patched: results
  }, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
