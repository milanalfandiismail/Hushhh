import fs from 'fs';
import path from 'path';

const root = process.cwd();

// 100 Virtual Agents: 10 Orchestrator Leaders coordinating 90 Parallel Workers (9 workers per leader)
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
  // Group 1 (Leader-01): Models (Device + Reading)
  () => patchFile('app/models/device.py', (src) => {
    let out = src;
    if (!out.includes('import json')) {
      out = out.replace('import secrets\n', 'import json\nimport secrets\n');
    }
    out = out.replace(
      "    db_offset = db.Column(db.Float, default=95.0, nullable=False)  # 'ONLINE', 'OFFLINE', 'ANOMALY'\n",
      "    db_offset = db.Column(db.Float, default=95.0, nullable=False)  # 'ONLINE', 'OFFLINE', 'ANOMALY'\n" +
      "    pending_cal_db = db.Column(db.Float, nullable=True)\n" +
      "    last_cal_db = db.Column(db.Float, nullable=True)\n" +
      "    last_sensors_json = db.Column(db.Text, nullable=True)\n"
    );
    out = out.replace(
      "    @property\n    def active_token(self):",
      "    @property\n    def last_sensors(self):\n        if not self.last_sensors_json:\n            return []\n        try:\n            data = json.loads(self.last_sensors_json)\n            return data if isinstance(data, list) else []\n        except Exception:\n            return []\n\n    @property\n    def active_token(self):"
    );
    return out;
  }),

  () => patchFile('app/models/reading.py', (src) => {
    return src.replace(
      "    ingress_path = db.Column(db.String(16), default='LAN', nullable=False) # 'LAN' or 'TUNNEL'\n",
      "    ingress_path = db.Column(db.String(16), default='LAN', nullable=False) # 'LAN' or 'TUNNEL'\n    sensors_json = db.Column(db.Text, nullable=True)\n"
    );
  }),

  // Group 2 (Leader-02): Auto-Init & Auto-Seed (admin/admin123 only)
  () => patchFile('app/__init__.py', (src) => {
    const helper = `\ndef ensure_database_ready(app):\n    """Auto-create SQLite tables and seed only the default admin account if empty."""\n    from app.models.user import User\n    with app.app_context():\n        db.create_all()\n        if User.query.first() is None:\n            admin = User(username='admin', role='admin')\n            admin.set_password('admin123')\n            db.session.add(admin)\n            db.session.commit()\n\n`;
    let out = src.replace(
      "    @app.template_filter('format_tz')\n    def format_tz_filter(dt):\n        return format_dt_tz(dt, AppSetting.get_val('display_timezone', 'UTC'))\n\n    return app",
      "    @app.template_filter('format_tz')\n    def format_tz_filter(dt):\n        return format_dt_tz(dt, AppSetting.get_val('display_timezone', 'UTC'))\n\n    if not app.config.get('TESTING'):\n        ensure_database_ready(app)\n\n    return app"
    );
    return out + helper;
  }),

  () => patchFile('run.py', (src) => {
    return src.replace(
      "from app import create_app\nfrom app.extensions import db\nfrom app.models.user import User\nfrom app.models.room import Room\nfrom app.models.device import Device\nfrom app.models.alert import AppSetting",
      "from app import create_app, ensure_database_ready"
    ).replace(
      /def init_db\(\):[\s\S]*?click\.echo\("Database initialization and seed complete!"\)/,
      `def init_db():\n    """Initialize database tables and seed default admin account if empty."""\n    ensure_database_ready(app)\n    click.echo("Database initialization and seed complete!")`
    );
  }),

  // Group 3 (Leader-03): Multi-Sensor Ingest & Remote Calibration Opsi A
  () => patchFile('app/routes/api_ingest.py', (src) => {
    let out = src;
    if (!out.includes('import json')) {
      out = out.replace('import math\n', 'import json\nimport math\n');
    }
    out = out.replace(
      "        offset = float(getattr(device, 'db_offset', 95.0) or 95.0)\n        if 'channels' in item:",
      "        offset = float(getattr(device, 'db_offset', 95.0) or 95.0)\n        sensors_payload = None\n        if isinstance(item.get('sensors'), list) and len(item.get('sensors')) >= 1:\n            parsed_sensors = []\n            for idx_s, s in enumerate(item.get('sensors')):\n                if not isinstance(s, dict) or s.get('db') is None:\n                    parsed_sensors = []\n                    break\n                try:\n                    s_db = round(float(s.get('db')), 1)\n                except (TypeError, ValueError):\n                    parsed_sensors = []\n                    break\n                if not (30.0 <= s_db <= 120.0):\n                    parsed_sensors = []\n                    break\n                parsed_sensors.append({\n                    'pin': s.get('pin'),\n                    'label': str(s.get('label') or f'S{idx_s + 1}')[:24],\n                    'db': s_db,\n                })\n            if not parsed_sensors:\n                continue\n            s_vals = [x['db'] for x in parsed_sensors]\n            db_avg = round(sum(s_vals) / len(s_vals), 1)\n            db_peak = round(max(s_vals), 1)\n            sensors_payload = json.dumps(parsed_sensors)\n        elif 'channels' in item:"
    );
    out = out.replace(
      "            measured_at=datetime.fromtimestamp(int(ts), tz=timezone.utc),\n            ingress_path=ingress\n        )",
      "            measured_at=datetime.fromtimestamp(int(ts), tz=timezone.utc),\n            ingress_path=ingress,\n            sensors_json=sensors_payload,\n        )"
    );
    out = out.replace(
      "        db.session.add(reading)\n        saved_count += 1",
      "        db.session.add(reading)\n        if sensors_payload is not None:\n            device.last_sensors_json = sensors_payload\n        saved_count += 1"
    );
    out = out.replace(
      "    device.status = 'ONLINE'\n    device.last_seen = datetime.now(timezone.utc)\n    db.session.commit()",
      "    cal_target_db = device.pending_cal_db\n    if cal_target_db is not None:\n        device.last_cal_db = float(cal_target_db)\n        device.pending_cal_db = None\n    device.status = 'ONLINE'\n    device.last_seen = datetime.now(timezone.utc)\n    db.session.commit()"
    );
    out = out.replace(
      "        'led_on': led_on,\n        'warning_db': warn_db\n    }), 201",
      "        'led_on': led_on,\n        'warning_db': warn_db,\n        **({'cal_target_db': float(cal_target_db)} if cal_target_db is not None else {})\n    }), 201"
    );
    return out;
  }),

  // Group 4 (Leader-04): API Rooms & Web Dashboard Routes
  () => patchFile('app/routes/api_rooms.py', (src) => {
    return src.replace(
      "            'latest_db': round(lr.db_avg, 1) if lr else None,\n            'time_str': format_dt_tz(d.last_seen, tz_name) if d.last_seen else 'N/A',",
      "            'latest_db': round(lr.db_avg, 1) if lr else None,\n            'sensors': d.last_sensors,\n            'time_str': format_dt_tz(d.last_seen, tz_name) if d.last_seen else 'N/A',"
    );
  }),

  () => patchFile('app/routes/web_dashboard.py', (src) => {
    let out = src.replace(
      "            'latest_db': round(lr.db_avg, 1) if lr else None,\n            'last_seen': d.last_seen,",
      "            'latest_db': round(lr.db_avg, 1) if lr else None,\n            'sensors': d.last_sensors,\n            'last_seen': d.last_seen,"
    );
    out = out.replace(
      "    latest_db_map = {}\n    for d in all_devices:\n        lr = Reading.query.filter_by(device_id=d.id).order_by(Reading.measured_at.desc()).first()\n        latest_db_map[d.id] = round(lr.db_avg, 1) if lr else None\n    return render_template('devices.html', devices=all_devices, latest_db_map=latest_db_map, rooms=all_rooms, all_rooms=all_rooms, active_nav='devices')",
      "    latest_db_map = {}\n    sensors_map = {}\n    for d in all_devices:\n        lr = Reading.query.filter_by(device_id=d.id).order_by(Reading.measured_at.desc()).first()\n        latest_db_map[d.id] = round(lr.db_avg, 1) if lr else None\n        sensors_map[d.id] = d.last_sensors\n    return render_template('devices.html', devices=all_devices, latest_db_map=latest_db_map, sensors_map=sensors_map, rooms=all_rooms, all_rooms=all_rooms, active_nav='devices')"
    );
    out = out.replace(
      "@bp.route('/devices/<int:device_id>/offset', methods=['POST'])",
      "@bp.route('/devices/<int:device_id>/calibrate', methods=['POST'])\n@login_required\ndef calibrate_device_web(device_id):\n    \"\"\"Antrekan target kalibrasi dB remote ke ESP32 (Opsi A).\"\"\"\n    dev = db.session.get(Device, device_id)\n    if dev:\n        try:\n            target_db = round(float(request.form.get('target_db')), 1)\n            if not (30.0 <= target_db <= 120.0):\n                raise ValueError('range')\n            dev.pending_cal_db = target_db\n            _audit('DEVICE_CALIBRATE_QUEUE', f'{dev.device_code} cal_target_db={target_db}')\n            db.session.commit()\n            flash(f'Kalibrasi {dev.device_code} ke {target_db} dB dijadwalkan (akan diterapkan ESP32).', 'success')\n        except (TypeError, ValueError):\n            flash('Nilai target kalibrasi harus antara 30.0 - 120.0 dB.', 'error')\n    return redirect(url_for('web_dashboard.devices'))\n\n\n@bp.route('/devices/<int:device_id>/offset', methods=['POST'])"
    );
    return out;
  }),

  // Group 5 (Leader-05): Templates & Telemetry JS
  () => patchFile('templates/devices.html', (src) => {
    let out = src.replace(
      "            <div>Sensor: {{ dev.sensor_type }}</div>\n            <div>dB Terakhir: {{ \"%.1f dB\"|format(latest_db_map[dev.id]) if latest_db_map is defined and latest_db_map.get(dev.id) is not none else \"N/A\" }}</div>",
      "            {% set dev_sensors = sensors_map.get(dev.id, []) if sensors_map is defined else [] %}\n            <div class=\"flex items-center gap-2 flex-wrap\">\n              <span>Sensor: {{ dev.sensor_type }}</span>\n              <span class=\"px-1.5 py-0.5 text-[10px] rounded bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-blue-400\">{{ dev_sensors|length }} Sensor Aktif</span>\n            </div>\n            {% if dev_sensors %}\n              <div class=\"flex flex-wrap gap-1 pt-0.5\">\n                {% for s in dev_sensors %}\n                  <span class=\"px-1.5 py-0.5 text-[10px] rounded bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300\">{{ s.label }}{% if s.pin is not none %} (GPIO {{ s.pin }}){% endif %}: {{ \"%.1f\"|format(s.db) }} dB</span>\n                {% endfor %}\n              </div>\n            {% endif %}\n            <div>dB Rata-rata Terakhir: {{ \"%.1f dB\"|format(latest_db_map[dev.id]) if latest_db_map is defined and latest_db_map.get(dev.id) is not none else \"N/A\" }}</div>"
    );
    out = out.replace(
      "            <div class=\"pt-1 flex items-center gap-1.5 flex-wrap\">\n              <span>LED Aktuator:</span>",
      "            <form method=\"POST\" action=\"/devices/{{ dev.id }}/calibrate\" class=\"pt-1 flex items-center gap-1.5 flex-wrap\">\n              <input type=\"hidden\" name=\"csrf_token\" value=\"{{ csrf_token() }}\">\n              <span>Kalibrasi (dB):</span>\n              <input type=\"number\" name=\"target_db\" step=\"0.1\" min=\"30\" max=\"120\" placeholder=\"45.0\" required\n                     class=\"w-20 px-2 py-0.5 text-[11px] rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-100\">\n              <button type=\"submit\" class=\"px-2 py-0.5 text-[11px] rounded bg-emerald-600 hover:bg-emerald-700 text-white\">Kalibrasi</button>\n              {% if dev.pending_cal_db is not none %}\n                <span class=\"text-[10px] text-amber-600 dark:text-amber-400\">Menunggu ESP32 ({{ \"%.1f\"|format(dev.pending_cal_db) }} dB)...</span>\n              {% elif dev.last_cal_db is not none %}\n                <span class=\"text-[10px] text-slate-400 dark:text-zinc-500\">Terakhir: {{ \"%.1f\"|format(dev.last_cal_db) }} dB</span>\n              {% endif %}\n            </form>\n            <div class=\"pt-1 flex items-center gap-1.5 flex-wrap\">\n              <span>LED Aktuator:</span>"
    );
    return out;
  }),

  () => patchFile('templates/room_detail.html', (src) => {
    return src.replace(
      "          <div class=\"p-3 rounded border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 flex items-center justify-between gap-3\">\n            <div>\n              <div class=\"font-mono text-xs font-bold text-slate-900 dark:text-zinc-100\">{{ d.device_code }}</div>\n              <div class=\"text-[11px] text-slate-500 dark:text-zinc-400\">{{ d.name }} • {{ d.status }}</div>\n            </div>\n            <div class=\"text-right\">\n              <div class=\"font-mono text-sm font-bold text-blue-700 dark:text-blue-400\">{{ \"%.1f dB\"|format(d.latest_db) if d.latest_db is not none else \"--.- dB\" }}</div>\n              <div class=\"font-mono text-[10px] text-slate-400 dark:text-zinc-500\">{{ (d.last_seen | format_tz) if d.last_seen else 'N/A' }}</div>\n            </div>\n          </div>",
      "          <div class=\"p-3 rounded border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 space-y-2\">\n            <div class=\"flex items-center justify-between gap-3\">\n              <div>\n                <div class=\"font-mono text-xs font-bold text-slate-900 dark:text-zinc-100\">{{ d.device_code }} <span class=\"text-[10px] font-normal text-blue-600 dark:text-blue-400\">({{ d.sensors|length }} sensor)</span></div>\n                <div class=\"text-[11px] text-slate-500 dark:text-zinc-400\">{{ d.name }} • {{ d.status }}</div>\n              </div>\n              <div class=\"text-right\">\n                <div class=\"font-mono text-sm font-bold text-blue-700 dark:text-blue-400\">{{ \"%.1f dB\"|format(d.latest_db) if d.latest_db is not none else \"--.- dB\" }}</div>\n                <div class=\"font-mono text-[10px] text-slate-400 dark:text-zinc-500\">{{ (d.last_seen | format_tz) if d.last_seen else 'N/A' }}</div>\n              </div>\n            </div>\n            {% if d.sensors %}\n              <div class=\"flex flex-wrap gap-1\">\n                {% for s in d.sensors %}\n                  <span class=\"px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300\">{{ s.label }}: {{ \"%.1f\"|format(s.db) }} dB</span>\n                {% endfor %}\n              </div>\n            {% endif %}\n          </div>"
    );
  }),

  () => patchFile('frontend/js/telemetry.js', (src) => {
    return src.replace(
      "            devGrid.innerHTML = payload.devices.map(function (d) {\n              var dbTxt = d.latest_db !== null && d.latest_db !== undefined ? Number(d.latest_db).toFixed(1) + ' dB' : '--.- dB';\n              return '<div class=\"p-3 rounded border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 flex items-center justify-between gap-3\">' +\n                '<div><div class=\"font-mono text-xs font-bold text-slate-900 dark:text-zinc-100\">' + d.device_code + '</div><div class=\"text-[11px] text-slate-500 dark:text-zinc-400\">' + d.name + ' • ' + d.status + '</div></div>' +\n                '<div class=\"text-right\"><div class=\"font-mono text-sm font-bold text-blue-700 dark:text-blue-400\">' + dbTxt + '</div><div class=\"font-mono text-[10px] text-slate-400 dark:text-zinc-500\">' + (d.time_str || 'N/A') + '</div></div>' +\n              '</div>';\n            }).join('');",
      "            devGrid.innerHTML = payload.devices.map(function (d) {\n              var dbTxt = d.latest_db !== null && d.latest_db !== undefined ? Number(d.latest_db).toFixed(1) + ' dB' : '--.- dB';\n              var sList = Array.isArray(d.sensors) ? d.sensors : [];\n              var pills = sList.length ? '<div class=\"flex flex-wrap gap-1\">' + sList.map(function (s) {\n                return '<span class=\"px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300\">' + (s.label || 'S') + ': ' + Number(s.db).toFixed(1) + ' dB</span>';\n              }).join('') + '</div>' : '';\n              return '<div class=\"p-3 rounded border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 space-y-2\">' +\n                '<div class=\"flex items-center justify-between gap-3\">' +\n                  '<div><div class=\"font-mono text-xs font-bold text-slate-900 dark:text-zinc-100\">' + d.device_code + ' <span class=\"text-[10px] font-normal text-blue-600 dark:text-blue-400\">(' + sList.length + ' sensor)</span></div><div class=\"text-[11px] text-slate-500 dark:text-zinc-400\">' + d.name + ' • ' + d.status + '</div></div>' +\n                  '<div class=\"text-right\"><div class=\"font-mono text-sm font-bold text-blue-700 dark:text-blue-400\">' + dbTxt + '</div><div class=\"font-mono text-[10px] text-slate-400 dark:text-zinc-500\">' + (d.time_str || 'N/A') + '</div></div>' +\n                '</div>' + pills +\n              '</div>';\n            }).join('');"
    );
  }),

  // Group 6 (Leader-06): Firmware ESP32 (Multi-sensor dinamis + Remote Calibration Opsi A)
  () => patchFile('firmware/esp32_hushhh/esp32_hushhh.ino', (src) => {
    let out = src.replace(
      "float dbSmooth = 40.0f;\nbool smoothInit = false;",
      "float dbSmooth = 40.0f;\nbool smoothInit = false;\nfloat dbSmoothPin[MIC_COUNT];\nbool smoothInitPin[MIC_COUNT];"
    );
    out = out.replace(
      "void sendDbToServer(float dbRaw, float dbVal) {",
      "void sendDbToServer(float dbRaw, float dbVal) {"
    );
    out = out.replace(
      "  String json = \"{\"\n    \"\\\"timestamp\\\":\" + String((long)ts) + \",\"\n    \"\\\"seq_number\\\":\" + String(seqNum++) + \",\"\n    \"\\\"nonce\\\":\\\"\" + makeNonce() + \"\\\",\"\n    \"\\\"db\\\":\" + String(dbVal, 1) +\n    \"}\";",
      "  String sensorsJson = \"[\";\n  for (int i = 0; i < MIC_COUNT; i++) {\n    if (i > 0) sensorsJson += \",\";\n    float pinDb = smoothInitPin[i] ? dbSmoothPin[i] : dbVal;\n    sensorsJson += \"{\\\"pin\\\":\" + String(MIC_PINS[i]) + \",\\\"label\\\":\\\"S\" + String(i + 1) + \"\\\",\\\"db\\\":\" + String(pinDb, 1) + \"}\";\n  }\n  sensorsJson += \"]\";\n\n  String json = \"{\"\n    \"\\\"timestamp\\\":\" + String((long)ts) + \",\"\n    \"\\\"seq_number\\\":\" + String(seqNum++) + \",\"\n    \"\\\"nonce\\\":\\\"\" + makeNonce() + \"\\\",\"\n    \"\\\"db\\\":\" + String(dbVal, 1) + \",\"\n    \"\\\"sensors\\\":\" + sensorsJson +\n    \"}\";"
    );
    out = out.replace(
      "    bool ledOn = body.indexOf(\"\\\"led_on\\\": true\") >= 0 || body.indexOf(\"\\\"led_on\\\":true\") >= 0;\n    digitalWrite(LED_ACTUATOR_PIN, ledOn ? HIGH : LOW);",
      "    bool ledOn = body.indexOf(\"\\\"led_on\\\": true\") >= 0 || body.indexOf(\"\\\"led_on\\\":true\") >= 0;\n    digitalWrite(LED_ACTUATOR_PIN, ledOn ? HIGH : LOW);\n    int calIdx = body.indexOf(\"\\\"cal_target_db\\\":\");\n    if (calIdx >= 0) {\n      float targetDb = body.substring(calIdx + 16).toFloat();\n      if (targetDb >= 30.0f && targetDb <= 120.0f) {\n        float amp = measureAmplitudeAvg();\n        saveCalibration(targetDb, amp);\n        for (int i = 0; i < MIC_COUNT; i++) {\n          dbSmoothPin[i] = targetDb;\n          smoothInitPin[i] = true;\n        }\n        Serial.printf(\"[CAL-REMOTE] Terkalibrasi dari server: %.1f dB (Amp=%.0f)\\n\", targetDb, amp);\n      }\n    }"
    );
    out = out.replace(
      "  if (now - lastSampleMs >= 200) {\n    lastSampleMs = now;\n    float amp = measureAmplitudeAvg();\n    lastDbRaw = estimateDb(amp);\n    if (!smoothInit) {\n      dbSmooth = lastDbRaw;\n      smoothInit = true;\n    } else {\n      dbSmooth = SMOOTHING_ALPHA * lastDbRaw + (1.0f - SMOOTHING_ALPHA) * dbSmooth;\n    }\n  }",
      "  if (now - lastSampleMs >= 200) {\n    lastSampleMs = now;\n    float sumDb = 0.0f;\n    for (int i = 0; i < MIC_COUNT; i++) {\n      float pAmp = measureAmplitudePin(MIC_PINS[i]);\n      float pDb = estimateDb(pAmp);\n      if (!smoothInitPin[i]) {\n        dbSmoothPin[i] = pDb;\n        smoothInitPin[i] = true;\n      } else {\n        dbSmoothPin[i] = SMOOTHING_ALPHA * pDb + (1.0f - SMOOTHING_ALPHA) * dbSmoothPin[i];\n      }\n      sumDb += dbSmoothPin[i];\n    }\n    lastDbRaw = sumDb / (float)MIC_COUNT;\n    if (!smoothInit) {\n      dbSmooth = lastDbRaw;\n      smoothInit = true;\n    } else {\n      dbSmooth = SMOOTHING_ALPHA * lastDbRaw + (1.0f - SMOOTHING_ALPHA) * dbSmooth;\n    }\n  }"
    );
    return out;
  }),

  // Group 7 (Leader-07): Docs (Block Diagram, README, Firmware README)
  () => patchFile('docs/06_FLOWCHART_BLOCK_DIAGRAM.md', (src) => {
    let out = src;
    out = out.replace(
      "    MIC[\"Input: Sensor Suara\\n(2x KY-037 ADC1 / MIC_PINS[])\"] --> ESP[\"Proses: ESP32 Node\\n(Amplitudo -> dB + Kalibrasi NVS)\"]\n    ESP -->|\"Kendali led_on\"| LED[\"Output: LED Aktuator\\n(GPIO2: AUTO / ON / OFF)\"]\n    ESP -->|\"Wi-Fi HTTP/S JSON\\n+ Bearer Token SHA-256\"| API[\"Komunikasi: Flask Ingest API\\n(/api/v1/ingest)\"]\n    API --> AUTH[\"Security Middleware\\n(Token Hash, Anti-Replay, Latency)\"]\n    AUTH --> DB[(\"SQLite WAL\\nreadings, alerts, devices, audit_logs\")]\n    AUTH --> CLS[\"RuleBasedClassifier\\n(Leq 5s, Histeresis 2 dB, Peak Emergency)\"]",
      "    MIC[\"Input: Multi-Sensor Suara\\n(N x KY-037 ADC1 / MIC_PINS[])\"] --> ESP[\"Proses: ESP32 Node\\n(Estimasi dB/Sensor + Kalibrasi NVS)\"]\n    ESP -->|\"Kendali led_on\"| LED[\"Output: LED Aktuator\\n(GPIO2: AUTO / ON / OFF)\"]\n    ESP <-->|\"Wi-Fi HTTP/S JSON\\nSensors[] + led_on + cal_target_db\"| API[\"Komunikasi: Flask Ingest API\\n(/api/v1/ingest)\"]\n    API --> AUTH[\"Security Middleware\\n(Token Hash, Anti-Replay, Latency)\"]\n    AUTH --> AVG[\"Agregasi Multi-Sensor Server\\n(db_avg = Rata-rata, db_peak = Max)\"]\n    AVG --> DB[(\"SQLite WAL\\nreadings + sensors_json, alerts, devices\")]\n    AVG --> CLS[\"RuleBasedClassifier\\n(Leq 5s, Histeresis 2 dB, Eskalasi & Resolve)\"]"
    );
    out = out.replace(
      "    B -- \"Ya\" --> D[\"Update Device last_seen & latency_ms\\nSimpan Reading ke SQLite WAL\"]",
      "    B -- \"Ya\" --> D[\"Hitung Avg & Peak dari sensors[] di Server\\nSimpan Reading + sensors_json ke SQLite WAL\"]"
    );
    out = out.replace(
      "    H -- \"Tidak\" --> J[\"Cek Histeresis (2 dB)\\nTurun -> NORMAL & Auto-RESOLVED\"]\n    G & I --> K{\"Alert Baru & Cooldown OK?\"}\n    K -- \"Ya\" --> L[\"Kirim Telegram Async (Daemon Thread)\"]\n    K -- \"Tidak\" --> M[\"Update Peak/Device Pemicu Tanpa Spam\"]\n    G & I & J --> N[\"Hitung led_on (AUTO / ON / OFF)\\nKirim ke ESP32 di Response 201\"]",
      "    H -- \"Tidak\" --> J[\"Cek Histeresis (2 dB)\\nTurun -> NORMAL & Auto-RESOLVED\"]\n    G & I --> K{\"Alert Baru / Eskalasi\\nWASPADA->RIBUT?\"}\n    K -- \"Ya\" --> L[\"Kirim Telegram Async (Template Alert)\"]\n    K -- \"Tidak\" --> M[\"Update Peak/Device Pemicu Tanpa Spam\"]\n    J -->|\"Jika Auto-RESOLVED\"| LR[\"Kirim Telegram Async (Template Resolved)\"]\n    G & I & J --> N[\"Hitung led_on + cal_target_db (jika ada)\\nKirim ke ESP32 di Response 201\"]"
    );
    out = out.replace(
      "    D --> M2[\"/devices: CRUD Node, LED AUTO/ON/OFF, Token\"]",
      "    D --> M2[\"/devices: CRUD Node, Multi-Sensor, Kalibrasi Remote, LED, Token\"]"
    );
    out = out.replace(
      "    D --> M5[\"/notifications: Bot Token, Chat ID, Template, Tes\"]",
      "    D --> M5[\"/notifications: Bot Token, Chat ID, Template Alert & Resolved, Tes\"]"
    );
    return out;
  }),

  () => patchFile('README.md', (src) => {
    let out = src;
    out = out.replace(
      "# 4. Inisialisasi database SQLite WAL (seed admin, petugas1, ruang & device default)\n.\\.venv\\Scripts\\flask --app run.py init-db\n\n# 5. (Opsional) Buat akun baru via CLI interaktif\n.\\.venv\\Scripts\\python scripts/create_admin.py\n\n# 6. Jalankan server Flask\n.\\.venv\\Scripts\\python run.py\n```\n\nAkses dashboard di `http://127.0.0.1:5000/login` (default seed: `admin` / `admin123` atau `petugas1` / `petugas123`).",
      "# 4. Jalankan server Flask (otomatis membuat database & akun admin awal)\n.\\.venv\\Scripts\\python run.py\n```\n\nAkses dashboard di `http://127.0.0.1:5000/login` (akun awal otomatis: `admin` / `admin123`; ruangan, perangkat, dan user petugas dibuat langsung melalui dashboard)."
    );
    return out;
  }),

  () => patchFile('firmware/esp32_hushhh/README.md', (src) => {
    let out = src;
    out = out.replace(
      "- **Input Sensor (`MIC_PINS[]`):** mendukung 1 atau lebih pin ADC1 (`VP=36`, `VN=39`, `34`, `35`, `32`, `33`).\n- **Kalibrasi Serial & NVS:** perintah `cal <dB>` di Serial Monitor (`115200 baud`) menyimpan referensi amplitudo ke NVS (`Preferences`) agar pembacaan `dB` akurat tanpa re-upload kode.\n- **Telemetri 1 Detik:** ESP32 menghitung estimasi `db` dan mengirim `{\"db\", \"timestamp\", \"seq_number\", \"nonce\"}` ke `POST /api/v1/ingest` setiap `POLL_INTERVAL_MS` (1000 ms).",
      "- **Input Multi-Sensor (`MIC_PINS[]`):** mendukung 1 hingga N pin sensor secara dinamis; tiap sensor dibaca dan dikirim rinciannya (`sensors[]`), lalu dirata-ratakan di server.\n- **Kalibrasi Remote Web & Serial (NVS):** bisa dikalibrasi langsung dari halaman `/devices` di dashboard (`cal_target_db` dikirim lewat response `/api/v1/ingest`) atau lewat perintah `cal <dB>` di Serial Monitor (`115200 baud`), lalu disimpan permanen ke NVS (`Preferences`).\n- **Telemetri 1 Detik:** ESP32 menghitung estimasi dB per sensor dan mengirim `{\"db\", \"sensors\", \"timestamp\", \"seq_number\", \"nonce\"}` ke `POST /api/v1/ingest` setiap `POLL_INTERVAL_MS` (1000 ms)."
    );
    return out;
  }),

  // Group 8 (Leader-08..10): Pytest tests for Multi-Sensor, Remote Calibration & Auto-Init
  () => patchFile('tests/test_ui_wiring.py', (src) => {
    const addition = `\n\ndef test_auto_init_seeds_only_admin_user(tmp_path):\n    \"\"\"ensure_database_ready membuat tabel & hanya seed 1 user admin/admin123.\"\"\"\n    from app import create_app, ensure_database_ready\n    from app.config import Config\n    from app.models.user import User\n    from app.models.room import Room\n    from app.models.device import Device\n\n    db_file = tmp_path / 'auto_init.sqlite'\n    class TestAutoCfg(Config):\n        TESTING = True\n        DB_PATH = str(db_file)\n        SQLALCHEMY_DATABASE_URI = f'sqlite:///{db_file}'\n        WTF_CSRF_ENABLED = False\n        CSRF_ENABLED = False\n\n    app = create_app(TestAutoCfg)\n    ensure_database_ready(app)\n    with app.app_context():\n        users = User.query.all()\n        assert len(users) == 1\n        assert users[0].username == 'admin'\n        assert users[0].check_password('admin123')\n        assert Room.query.count() == 0\n        assert Device.query.count() == 0\n\n\ndef test_multisensor_ingest_unlimited_and_remote_calibration(client):\n    \"\"\"Multi-sensor (10 sensor tanpa batas) dirata-ratakan di server & kalibrasi remote Opsi A.\"\"\"\n    from app.extensions import db\n    from app.models.user import User\n    from app.models.room import Room\n    from app.models.device import Device\n    from app.models.reading import Reading\n\n    admin = User.query.filter_by(username='admin').first()\n    if not admin:\n        admin = User(username='admin', role='admin')\n        admin.set_password('admin123')\n        db.session.add(admin)\n    room = Room(name='Ruang Multi', floor=2, threshold_normal=45, threshold_warning=55, threshold_noisy=65, threshold_peak=80)\n    db.session.add(room)\n    db.session.flush()\n    dev = Device(device_code='ESP-MULTI-1', name='Multi Node', sensor_type='KY-037', room_id=room.id)\n    db.session.add(dev)\n    db.session.flush()\n    token = dev.generate_token()\n    db.session.commit()\n\n    client.post('/login', data={'username': 'admin', 'password': 'admin123'})\n    cal_res = client.post(f'/devices/{dev.id}/calibrate', data={'target_db': '46.5'}, follow_redirects=True)\n    assert cal_res.status_code == 200\n\n    sensors = [{'pin': 30 + i, 'label': f'S{i+1}', 'db': 40.0 + i} for i in range(10)]\n    res = client.post('/api/v1/ingest', json={\n        'timestamp': int(time.time()),\n        'seq_number': 1,\n        'nonce': 'multi10calnonce1',\n        'db': 40.0,\n        'sensors': sensors,\n    }, headers={'Authorization': f'Bearer {token}'})\n    assert res.status_code == 201\n    body = res.get_json()\n    assert body.get('cal_target_db') == 46.5\n\n    r_row = Reading.query.filter_by(device_id=dev.id).first()\n    assert r_row.db_avg == 44.5\n    assert r_row.db_peak == 49.0\n    db.session.refresh(dev)\n    assert dev.pending_cal_db is None\n    assert dev.last_cal_db == 46.5\n    assert len(dev.last_sensors) == 10\n\n    room_api = client.get(f'/api/v1/rooms/{room.id}/readings')\n    assert room_api.status_code == 200\n    assert len(room_api.get_json()['devices'][0]['sensors']) == 10\n`;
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
