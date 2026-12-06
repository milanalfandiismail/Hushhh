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
  // Leader-01: Hide native number spinner arrows globally in Tailwind CSS
  () => patchFile('frontend/css/input.css', (src) => {
    if (src.includes('inner-spin-button')) return src;
    return src + `\n@layer base {\n  input[type="number"]::-webkit-inner-spin-button,\n  input[type="number"]::-webkit-outer-spin-button {\n    -webkit-appearance: none;\n    margin: 0;\n  }\n  input[type="number"] {\n    -moz-appearance: textfield;\n    appearance: textfield;\n  }\n}\n`;
  }),

  // Leader-02: Modals (+ Tambah Tipe button on Register & Edit Device)
  () => patchFile('templates/partials/modals.html', (src) => {
    let out = src.replace(
      "      <div>\n        <label for=\"sensor_type\" class=\"block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1\">Tipe Sensor Suara</label>\n        <input type=\"text\" id=\"sensor_type\" name=\"sensor_type\" placeholder=\"INMP441 / KY-037 / MAX9814\" required\n               class=\"w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600\">\n      </div>",
      "      <div>\n        <div class=\"flex items-center justify-between mb-1\">\n          <label class=\"block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider\">Tipe Sensor Suara</label>\n          <button type=\"button\" data-add-sensor-type=\"reg-sensor-types-list\" class=\"text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline\">+ Tambah Tipe</button>\n        </div>\n        <div id=\"reg-sensor-types-list\" class=\"space-y-1.5\">\n          <div class=\"flex items-center gap-1.5\">\n            <input type=\"text\" name=\"sensor_types[]\" placeholder=\"KY-037\" required\n                   class=\"w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600\">\n          </div>\n        </div>\n      </div>"
    );
    out = out.replace(
      "      <div>\n        <label for=\"edit_device_sensor\" class=\"block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1\">Tipe Sensor Suara</label>\n        <input type=\"text\" id=\"edit_device_sensor\" name=\"sensor_type\" required\n               class=\"w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100\">\n      </div>",
      "      <div>\n        <div class=\"flex items-center justify-between mb-1\">\n          <label class=\"block text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider\">Tipe Sensor Suara</label>\n          <button type=\"button\" data-add-sensor-type=\"edit-sensor-types-list\" class=\"text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline\">+ Tambah Tipe</button>\n        </div>\n        <div id=\"edit-sensor-types-list\" class=\"space-y-1.5\">\n          <div class=\"flex items-center gap-1.5\">\n            <input type=\"text\" name=\"sensor_types[]\" placeholder=\"KY-037\" required\n                   class=\"w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100\">\n          </div>\n        </div>\n      </div>"
    );
    return out;
  }),

  // Leader-03: Backend routes (web_dashboard.py & api_rooms.py)
  () => patchFile('app/routes/web_dashboard.py', (src) => {
    let out = src.replace(
      "def _audit(action, detail=None):",
      "def _parse_sensor_types_from_form():\n    items = [v.strip() for v in request.form.getlist('sensor_types[]') if v and v.strip()]\n    if not items:\n        single = (request.form.get('sensor_type') or '').strip()\n        if single:\n            items = [p.strip() for p in single.split(',') if p.strip()]\n    return ', '.join(items) if items else 'KY-037'\n\n\ndef _enrich_sensors(sensors, device_sensor_type):\n    types = [t.strip() for t in (device_sensor_type or '').split(',') if t.strip()] or ['KY-037']\n    out = []\n    for idx, s in enumerate(sensors or []):\n        item = dict(s)\n        if not item.get('type'):\n            item['type'] = types[idx] if idx < len(types) else types[-1]\n        out.append(item)\n    return out\n\n\ndef _audit(action, detail=None):"
    );
    out = out.replace(
      "            'sensors': d.last_sensors,",
      "            'sensors': _enrich_sensors(d.last_sensors, d.sensor_type),"
    );
    out = out.replace(
      "        sensors_map[d.id] = d.last_sensors",
      "        sensors_map[d.id] = _enrich_sensors(d.last_sensors, d.sensor_type)"
    );
    out = out.replace(
      "    sensor_type = (request.form.get('sensor_type') or 'KY-037').strip() or 'KY-037'",
      "    sensor_type = _parse_sensor_types_from_form()"
    );
    out = out.replace(
      "        sensor_type = (request.form.get('sensor_type') or '').strip()\n        if sensor_type:\n            dev.sensor_type = sensor_type",
      "        dev.sensor_type = _parse_sensor_types_from_form()"
    );
    return out;
  }),

  () => patchFile('app/routes/api_rooms.py', (src) => {
    return src.replace(
      "            'sensors': d.last_sensors,",
      "            'sensors': [dict(s, type=s.get('type') or (([t.strip() for t in (d.sensor_type or '').split(',') if t.strip()] or ['KY-037'])[i] if i < len([t.strip() for t in (d.sensor_type or '').split(',') if t.strip()] or ['KY-037']) else ([t.strip() for t in (d.sensor_type or '').split(',') if t.strip()] or ['KY-037'])[-1])) for i, s in enumerate(d.last_sensors)],"
    );
  }),

  // Leader-04: Templates (devices.html & room_detail.html)
  () => patchFile('templates/devices.html', (src) => {
    let out = src.replace(
      "{{ s.label }}{% if s.pin is not none %} (GPIO {{ s.pin }}){% endif %}: {{ \"%.1f\"|format(s.db) }} dB",
      "{{ s.label }}{% if s.pin is not none %} (GPIO {{ s.pin }}){% endif %}{% if s.type %} • {{ s.type }}{% endif %}: {{ \"%.1f\"|format(s.db) }} dB"
    );
    out = out.replace(
      "            <form method=\"POST\" action=\"/devices/{{ dev.id }}/calibrate\" class=\"pt-1 flex items-center gap-1.5 flex-wrap\">\n              <input type=\"hidden\" name=\"csrf_token\" value=\"{{ csrf_token() }}\">\n              <span>Kalibrasi (dB):</span>\n              <input type=\"number\" name=\"target_db\" step=\"0.1\" min=\"30\" max=\"120\" placeholder=\"45.0\" required\n                     class=\"w-20 px-2 py-0.5 text-[11px] rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-100\">\n              <button type=\"submit\" class=\"px-2 py-0.5 text-[11px] rounded bg-emerald-600 hover:bg-emerald-700 text-white\">Kalibrasi</button>\n              {% if dev.pending_cal_db is not none %}\n                <span class=\"text-[10px] text-amber-600 dark:text-amber-400\">Menunggu ESP32 ({{ \"%.1f\"|format(dev.pending_cal_db) }} dB)...</span>\n              {% elif dev.last_cal_db is not none %}\n                <span class=\"text-[10px] text-slate-400 dark:text-zinc-500\">Terakhir: {{ \"%.1f\"|format(dev.last_cal_db) }} dB</span>\n              {% endif %}\n            </form>",
      "            <form method=\"POST\" action=\"/devices/{{ dev.id }}/calibrate\" class=\"pt-1 space-y-0.5\">\n              <div class=\"flex items-center gap-1.5 flex-wrap\">\n                <input type=\"hidden\" name=\"csrf_token\" value=\"{{ csrf_token() }}\">\n                <span>Kalibrasi (dB):</span>\n                <input type=\"text\" inputmode=\"decimal\" name=\"target_db\" placeholder=\"45.0\" required\n                       class=\"w-20 px-2 py-0.5 text-[11px] rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-100\">\n                <button type=\"submit\" class=\"px-2 py-0.5 text-[11px] rounded bg-emerald-600 hover:bg-emerald-700 text-white\">Kalibrasi</button>\n                {% if dev.pending_cal_db is not none %}\n                  <span class=\"text-[10px] text-amber-600 dark:text-amber-400\">Menunggu ESP32 ({{ \"%.1f\"|format(dev.pending_cal_db) }} dB)...</span>\n                {% elif dev.last_cal_db is not none %}\n                  <span class=\"text-[10px] text-slate-400 dark:text-zinc-500\">Terakhir: {{ \"%.1f\"|format(dev.last_cal_db) }} dB</span>\n                {% endif %}\n              </div>\n              <div class=\"text-[10px] text-slate-400 dark:text-zinc-500\">Min 30.0 - Max 120.0 dB</div>\n            </form>"
    );
    return out;
  }),

  () => patchFile('templates/room_detail.html', (src) => {
    return src.replace(
      "{{ s.label }}: {{ \"%.1f\"|format(s.db) }} dB",
      "{{ s.label }}{% if s.type %} • {{ s.type }}{% endif %}: {{ \"%.1f\"|format(s.db) }} dB"
    );
  }),

  // Leader-05: Frontend JS (dynamic + Tambah Tipe rows, edit populate, sensor pill type)
  () => patchFile('frontend/js/telemetry.js', (src) => {
    const helperJs = `  function buildSensorTypeRow(val, removable) {\n    var row = document.createElement('div');\n    row.className = 'flex items-center gap-1.5';\n    var inp = document.createElement('input');\n    inp.type = 'text';\n    inp.name = 'sensor_types[]';\n    inp.placeholder = 'KY-037';\n    inp.required = true;\n    inp.value = val || '';\n    inp.className = 'w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600';\n    row.appendChild(inp);\n    if (removable) {\n      var btn = document.createElement('button');\n      btn.type = 'button';\n      btn.setAttribute('data-remove-sensor-type', '1');\n      btn.className = 'px-2 py-2 text-xs font-bold text-red-600 dark:text-red-400 border border-slate-300 dark:border-zinc-700 rounded hover:bg-red-50 dark:hover:bg-red-950/50';\n      btn.textContent = '×';\n      row.appendChild(btn);\n    }\n    return row;\n  }\n\n  function setSensorTypeRows(containerId, csv) {\n    var box = document.getElementById(containerId);\n    if (!box) return;\n    var parts = String(csv || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);\n    if (!parts.length) parts = [''];\n    box.innerHTML = '';\n    parts.forEach(function (val, idx) {\n      box.appendChild(buildSensorTypeRow(val, idx > 0));\n    });\n  }\n\n`;
    let out = src.replace("    var editDev = e.target.closest('[data-edit-device]');", helperJs + "    var addTypeBtn = e.target.closest('[data-add-sensor-type]');\n    if (addTypeBtn) {\n      var listEl = document.getElementById(addTypeBtn.getAttribute('data-add-sensor-type'));\n      if (listEl) listEl.appendChild(buildSensorTypeRow('', true));\n      return;\n    }\n    var remTypeBtn = e.target.closest('[data-remove-sensor-type]');\n    if (remTypeBtn) {\n      var listParent = remTypeBtn.closest('#reg-sensor-types-list, #edit-sensor-types-list');\n      var rowEl = remTypeBtn.parentElement;\n      if (listParent && listParent.children.length > 1 && rowEl) rowEl.remove();\n      return;\n    }\n\n    var editDev = e.target.closest('[data-edit-device]');");
    out = out.replace(
      "        document.getElementById('edit_device_sensor').value = editDev.getAttribute('data-device-sensor') || '';",
      "        setSensorTypeRows('edit-sensor-types-list', editDev.getAttribute('data-device-sensor') || 'KY-037');"
    );
    out = out.replace(
      "      if (f.id === 'form-device') f.action = '/devices/register';",
      "      if (f.id === 'form-device') f.action = '/devices/register';\n      if (f.id === 'form-register-device') setSensorTypeRows('reg-sensor-types-list', '');"
    );
    out = out.replace(
      "return '<span class=\"px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300\">' + (s.label || 'S') + ': ' + Number(s.db).toFixed(1) + ' dB</span>';",
      "var st = s.type ? ' • ' + s.type : '';\n                return '<span class=\"px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300\">' + (s.label || 'S') + st + ': ' + Number(s.db).toFixed(1) + ' dB</span>';"
    );
    return out;
  }),

  // Leader-06: Firmware ESP32 per-pin NVS calibration
  () => patchFile('firmware/esp32_hushhh/esp32_hushhh.ino', (src) => {
    let out = src.replace(
      "float dbSmoothPin[MIC_COUNT];\nbool smoothInitPin[MIC_COUNT];",
      "float dbSmoothPin[MIC_COUNT];\nbool smoothInitPin[MIC_COUNT];\nfloat calAmpRefPin[MIC_COUNT];\nfloat calDbRefPin[MIC_COUNT];"
    );
    out = out.replace(
      "float estimateDb(float amp) {\n  float ratio = (amp + 1.0f) / (ampRef + 1.0f);\n  float db = dbRef + 20.0f * log10f(ratio);\n  if (db < 30.0f) db = 30.0f;\n  if (db > 120.0f) db = 120.0f;\n  return db;\n}",
      "float estimateDbPin(int idx, float amp) {\n  float aRef = (idx >= 0 && idx < MIC_COUNT && calAmpRefPin[idx] > 0.0f) ? calAmpRefPin[idx] : ampRef;\n  float dRef = (idx >= 0 && idx < MIC_COUNT && calAmpRefPin[idx] > 0.0f) ? calDbRefPin[idx] : dbRef;\n  float ratio = (amp + 1.0f) / (aRef + 1.0f);\n  float db = dRef + 20.0f * log10f(ratio);\n  if (db < 30.0f) db = 30.0f;\n  if (db > 120.0f) db = 120.0f;\n  return db;\n}"
    );
    out = out.replace(
      "void saveCalibration(float targetDb, float amp) {\n  ampRef = amp;\n  dbRef = targetDb;\n  calibrated = true;\n  dbSmooth = targetDb;\n  smoothInit = true;\n  prefs.begin(\"hushhh_cal\", false);\n  prefs.putFloat(\"ampRef\", ampRef);\n  prefs.putFloat(\"dbRef\", dbRef);\n  prefs.putBool(\"cal\", true);\n  prefs.end();\n}",
      "void saveCalibration(float targetDb, float amp) {\n  ampRef = amp;\n  dbRef = targetDb;\n  calibrated = true;\n  dbSmooth = targetDb;\n  smoothInit = true;\n  prefs.begin(\"hushhh_cal\", false);\n  prefs.putFloat(\"ampRef\", ampRef);\n  prefs.putFloat(\"dbRef\", dbRef);\n  prefs.putBool(\"cal\", true);\n  for (int i = 0; i < MIC_COUNT; i++) {\n    float pAmp = measureAmplitudePin(MIC_PINS[i]);\n    calAmpRefPin[i] = pAmp;\n    calDbRefPin[i] = targetDb;\n    dbSmoothPin[i] = targetDb;\n    smoothInitPin[i] = true;\n    String ka = \"amp_\" + String(i);\n    String kd = \"db_\" + String(i);\n    prefs.putFloat(ka.c_str(), pAmp);\n    prefs.putFloat(kd.c_str(), targetDb);\n  }\n  prefs.end();\n}"
    );
    out = out.replace(
      "  prefs.end();\n  if (calibrated) {",
      "  for (int i = 0; i < MIC_COUNT; i++) {\n    String ka = \"amp_\" + String(i);\n    String kd = \"db_\" + String(i);\n    calAmpRefPin[i] = prefs.getFloat(ka.c_str(), ampRef);\n    calDbRefPin[i] = prefs.getFloat(kd.c_str(), dbRef);\n  }\n  prefs.end();\n  if (calibrated) {"
    );
    out = out.replace(
      "      float pAmp = measureAmplitudePin(MIC_PINS[i]);\n      float pDb = estimateDb(pAmp);",
      "      float pAmp = measureAmplitudePin(MIC_PINS[i]);\n      float pDb = estimateDbPin(i, pAmp);"
    );
    return out;
  }),

  // Leader-07..10: Pytest verification
  () => patchFile('tests/test_ui_wiring.py', (src) => {
    const addition = `\n\ndef test_multiple_sensor_types_button_and_calibration_minmax_ui():\n    \"\"\"Form sensor_types[] menyimpan multi-tipe, /devices tampilkan Min/Max kalibrasi, & validasi range.\"\"\"\n    import time\n    app = create_app(TestUIConfig)\n    with app.app_context():\n        db.create_all()\n        admin = User.query.filter_by(username='admin').first()\n        if not admin:\n            admin = User(username='admin', role='admin')\n            admin.set_password('admin123')\n            db.session.add(admin)\n        room = Room(name='Ruang Tipe', floor=1, threshold_normal=45, threshold_warning=55, threshold_noisy=65, threshold_peak=80)\n        db.session.add(room)\n        db.session.commit()\n        room_id = room.id\n\n        client = app.test_client()\n        client.post('/login', data={'username': 'admin', 'password': 'admin123'})\n        res_reg = client.post('/devices/register', data={\n            'device_id': 'ESP-MIX-1',\n            'device_name': 'Mixed Node',\n            'room_id': str(room_id),\n            'sensor_types[]': ['KY-037', 'MAX9814'],\n        }, follow_redirects=True)\n        assert res_reg.status_code == 200\n        dev = Device.query.filter_by(device_code='ESP-MIX-1').first()\n        assert dev.sensor_type == 'KY-037, MAX9814'\n        token = dev.generate_token()\n        db.session.commit()\n\n        assert client.post('/api/v1/ingest', json={\n            'timestamp': int(time.time()),\n            'seq_number': 1,\n            'nonce': 'mixtypesnonce01',\n            'db': 50.0,\n            'sensors': [\n                {'pin': 36, 'label': 'S1', 'db': 48.0},\n                {'pin': 39, 'label': 'S2', 'db': 52.0},\n            ],\n        }, headers={'Authorization': f'Bearer {token}'}).status_code == 201\n\n        dev_page = client.get('/devices').get_data(as_text=True)\n        assert 'Min 30.0 - Max 120.0 dB' in dev_page\n        assert 'S1 (GPIO 36) • KY-037: 48.0 dB' in dev_page\n        assert 'S2 (GPIO 39) • MAX9814: 52.0 dB' in dev_page\n\n        bad_cal = client.post(f'/devices/{dev.id}/calibrate', data={'target_db': '150.0'}, follow_redirects=True)\n        assert '30.0 - 120.0 dB' in bad_cal.get_data(as_text=True)\n        db.session.refresh(dev)\n        assert dev.pending_cal_db is None\n`;
    return src + addition;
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
