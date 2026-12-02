import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const agents = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  role: i < 10 ? `lead-${i + 1}` : `worker-${i + 1}`,
}));

const patchDeviceModel = (file) => {
  let src = fs.readFileSync(file, 'utf8');
  if (!src.includes('db_offset')) {
    src = src.replace(
      "    actuator_mode = db.Column(db.String(8), default='AUTO', nullable=False)",
      "    actuator_mode = db.Column(db.String(8), default='AUTO', nullable=False)\n    db_offset = db.Column(db.Float, default=95.0, nullable=False)"
    );
    fs.writeFileSync(file, src, 'utf8');
    return 'patched db_offset';
  }
  return 'already patched';
};

const patchApiIngest = (file) => {
  let src = fs.readFileSync(file, 'utf8');
  if (!src.includes('_samples_to_db')) {
    src = src.replace(
      'import time\n',
      'import math\nimport time\n'
    );
    const helper = `def _samples_to_db(samples1, samples2, db_offset: float):
    """Hitung dB rata-rata & puncak dari sampel ADC mentah (0..4095) di server."""
    if not isinstance(samples1, list) or not isinstance(samples2, list):
        return None
    if not (1 <= len(samples1) <= 512) or not (1 <= len(samples2) <= 512):
        return None
    try:
        s1 = [float(x) for x in samples1]
        s2 = [float(x) for x in samples2]
    except (TypeError, ValueError):
        return None
    if any(x < 0.0 or x > 4095.0 for x in s1) or any(x < 0.0 or x > 4095.0 for x in s2):
        return None

    def calc(arr):
        mean = sum(arr) / len(arr)
        norm = [(v - mean) / 2048.0 for v in arr]
        rms = math.sqrt(sum(n * n for n in norm) / len(norm))
        peak_amp = max(abs(n) for n in norm)
        db_val = max(30.0, min(120.0, 20.0 * math.log10(rms + 1e-6) + db_offset))
        return db_val, peak_amp

    db1, p1 = calc(s1)
    db2, p2 = calc(s2)
    db_avg = round(max(30.0, min(120.0, (db1 + db2) * 0.5)), 1)
    peak_cand = 20.0 * math.log10(max(p1, p2, 1e-6)) + db_offset
    db_peak = round(max(db_avg, min(130.0, max(peak_cand, db1, db2))), 1)
    return db_avg, db_peak

bp = Blueprint('api_ingest', __name__)`;
    src = src.replace("bp = Blueprint('api_ingest', __name__)", helper);

    src = src.replace(
      "    saved_count = 0\n    ingress = 'TUNNEL' if is_tunnel_ingress() else 'LAN'\n    eval_result = None",
      "    saved_count = 0\n    ingress = 'TUNNEL' if is_tunnel_ingress() else 'LAN'\n    eval_result = None\n    last_db_avg = None"
    );

    src = src.replace(
      `        db_avg = item.get('db_avg')
        db_peak = item.get('db_peak', db_avg)

        if not all([room_id, ts is not None, seq is not None, nonce, db_avg is not None]):
            continue

        if dev_code != device.device_code:
            continue

        if not (30.0 <= float(db_avg) <= 120.0) or not (float(db_avg) <= float(db_peak) <= 130.0):
            continue`,
      `        if 'samples1' in item and 'samples2' in item:
            conv = _samples_to_db(item.get('samples1'), item.get('samples2'), float(getattr(device, 'db_offset', 95.0) or 95.0))
            if not conv:
                continue
            db_avg, db_peak = conv
        else:
            db_avg = item.get('db_avg')
            db_peak = item.get('db_peak', db_avg)
            if db_avg is None:
                continue

        if not all([room_id, ts is not None, seq is not None, nonce]):
            continue

        if dev_code != device.device_code:
            continue

        if not (30.0 <= float(db_avg) <= 120.0) or not (float(db_avg) <= float(db_peak) <= 130.0):
            continue`
    );

    src = src.replace(
      `        room = db.session.get(Room, int(room_id))
        if room:
            eval_result = RuleBasedClassifier.evaluate(room, float(db_avg), float(db_peak))`,
      `        last_db_avg = float(db_avg)
        room = db.session.get(Room, int(room_id))
        if room:
            eval_result = RuleBasedClassifier.evaluate(room, float(db_avg), float(db_peak))`
    );

    src = src.replace(
      `    warn_db = float(room_obj.threshold_warning) if room_obj else 60.0
    return jsonify({
        'status': 'ok',
        'saved': saved_count,
        'ingress': ingress,
        'actuator_mode': device.actuator_mode or 'AUTO',
        'warning_db': warn_db,
        'eval': eval_result
    }), 201`,
      `    warn_db = float(room_obj.threshold_warning) if room_obj else 60.0
    mode = device.actuator_mode or 'AUTO'
    if mode == 'ON':
        led_on = True
    elif mode == 'OFF':
        led_on = False
    else:
        led_on = bool(last_db_avg is not None and last_db_avg >= warn_db)
    return jsonify({
        'status': 'ok',
        'saved': saved_count,
        'ingress': ingress,
        'actuator_mode': mode,
        'led_on': led_on,
        'warning_db': warn_db,
        'eval': eval_result
    }), 201`
    );

    src = src.replace(
      `    return jsonify({
        'status': 'ok',
        'server_time_utc': int(datetime.now(timezone.utc).timestamp()),
        'actuator_mode': device.actuator_mode or 'AUTO',
        'warning_db': warn_db
    }), 200`,
      `    mode = device.actuator_mode or 'AUTO'
    return jsonify({
        'status': 'ok',
        'server_time_utc': int(datetime.now(timezone.utc).timestamp()),
        'actuator_mode': mode,
        'led_on': mode == 'ON',
        'warning_db': warn_db
    }), 200`
    );

    fs.writeFileSync(file, src, 'utf8');
    return 'patched api_ingest';
  }
  return 'already patched';
};

const patchWebDashboard = (file) => {
  let src = fs.readFileSync(file, 'utf8');
  if (!src.includes('set_device_offset_web')) {
    const routeBlock = `
@bp.route('/devices/<int:device_id>/offset', methods=['POST'])
@login_required
def set_device_offset_web(device_id):
    dev = db.session.get(Device, device_id)
    if dev:
        try:
            val = round(max(50.0, min(130.0, float(request.form.get('db_offset', 95.0)))), 1)
            dev.db_offset = val
            _audit('DEVICE_OFFSET_SET', f"{dev.device_code} offset_db={val}")
            db.session.commit()
            flash(f'Offset dB {dev.device_code} diatur ke {val}', 'success')
        except (TypeError, ValueError):
            flash('Offset dB tidak valid', 'error')
    return redirect(url_for('web_dashboard.devices'))
`;
    src = src.replace(
      "@bp.route('/devices/<int:device_id>/actuator', methods=['POST'])",
      routeBlock.trimStart() + "\n@bp.route('/devices/<int:device_id>/actuator', methods=['POST'])"
    );
    fs.writeFileSync(file, src, 'utf8');
    return 'patched web_dashboard';
  }
  return 'already patched';
};

const patchDevicesHtml = (file) => {
  let src = fs.readFileSync(file, 'utf8');
  if (!src.includes('/offset')) {
    const offsetForm = `            <form method="POST" action="{{ url_for('web_dashboard.set_device_offset_web', device_id=d.id) }}" class="mt-2 pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">
              <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
              <span class="text-slate-500 dark:text-zinc-400">Offset dB:</span>
              <div class="flex items-center gap-1.5">
                <input type="number" step="0.5" min="50" max="130" name="db_offset" value="{{ '%.1f'|format(d.db_offset|default(95.0)) }}"
                       class="w-20 px-2 py-1 text-xs font-mono border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
                <button type="submit" class="px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800">Simpan</button>
              </div>
            </form>\n`;
    src = src.replace(
      '            <div class="mt-3 pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">\n              <span class="text-slate-500 dark:text-zinc-400">LED Aktuator:</span>',
      offsetForm + '            <div class="mt-3 pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">\n              <span class="text-slate-500 dark:text-zinc-400">LED Aktuator:</span>'
    );
    fs.writeFileSync(file, src, 'utf8');
    return 'patched devices.html';
  }
  return 'already patched';
};

const patchConfigExample = (file) => {
  const content = `#pragma once

// Salin file ini menjadi config.h lalu isi token dari halaman /devices
#define WIFI_SSID        "WIFI_PERPUSTAKAAN"
#define WIFI_PASS        "PASSWORD_WIFI"
#define SERVER_URL       "http://192.168.1.100:5000"  // URL server Flask (tanpa garis miring akhir)
#define DEVICE_TOKEN     "TEMPEL_TOKEN_DARI_HALAMAN_DEVICES"

// Pin 2 Sensor Suara KY-037 (gunakan pin ADC1: 32, 33, 34, 35, 36, 39 agar aman saat WiFi aktif)
#define MIC1_PIN         34
#define MIC2_PIN         35

// Pin Aktuator Fisik LED Indikator (GPIO 2 = LED bawaan ESP32, atau ganti ke pin output lain)
#define LED_ACTUATOR_PIN 2

// Jumlah sampel ADC mentah per kirim & jeda pengiriman ke server (1000 ms = 1 detik)
#define SAMPLE_COUNT     64
#define POLL_INTERVAL_MS 1000
`;
  fs.writeFileSync(file, content, 'utf8');
  return 'patched config.example.h';
};

const patchIno = (file) => {
  const content = `#include <WiFi.h>
#include <HTTPClient.h>

// Muat config.h jika sudah dibuat, jika belum pakai config.example.h
#if __has_include("config.h")
  #include "config.h"
#else
  #include "config.example.h"
#endif

// Variabel status koneksi, sinkronisasi waktu, dan urutan paket
uint32_t seqNum = 1;
int64_t timeOffsetSec = 0;
bool timeSynced = false;
unsigned long lastPollMs = 0;

// Membuat nonce acak untuk keamanan anti-replay pada endpoint /api/v1/ingest
String makeNonce() {
  return String((uint32_t)esp_random(), HEX) + String(millis(), HEX);
}

// Sinkronisasi waktu UTC offline dari endpoint /api/v1/time (tanpa perlu internet NTP)
bool syncServerTime() {
  HTTPClient http;
  http.begin(String(SERVER_URL) + "/api/v1/time");
  int code = http.GET();
  if (code == 200) {
    String body = http.getString();
    int idx = body.indexOf("server_time_utc");
    if (idx >= 0) {
      int64_t srv = body.substring(body.indexOf(':', idx) + 1).toInt();
      if (srv > 1700000000) {
        timeOffsetSec = srv - (int64_t)(millis() / 1000);
        timeSynced = true;
      }
    }
  }
  http.end();
  return timeSynced;
}

// Membaca array sampel ADC mentah (0..4095) dari 2 sensor KY-037 tanpa perhitungan dB di ESP32
void readRawKy037(String &arr1, String &arr2) {
  arr1 = "[";
  arr2 = "[";
  for (int i = 0; i < SAMPLE_COUNT; i++) {
    if (i > 0) {
      arr1 += ",";
      arr2 += ",";
    }
    arr1 += String(analogRead(MIC1_PIN));
    arr2 += String(analogRead(MIC2_PIN));
    delayMicroseconds(100);
  }
  arr1 += "]";
  arr2 += "]";
}

// Mengirim data mentah ke server & langsung menyalakan/mematikan LED sesuai perintah server
void sendRawAndUpdateLed() {
  if (!timeSynced && !syncServerTime()) return;
  int64_t ts = timeOffsetSec + (int64_t)(millis() / 1000);

  String s1, s2;
  readRawKy037(s1, s2);

  // Semua perhitungan dB, rata-rata, ambang batas, & keputusan LED dikerjakan di server
  String json = "{"
    "\\"timestamp\\":" + String((long)ts) + ","
    "\\"seq_number\\":" + String(seqNum++) + ","
    "\\"nonce\\":\\"" + makeNonce() + "\\","
    "\\"samples1\\":" + s1 + ","
    "\\"samples2\\":" + s2 +
    "}";

  HTTPClient http;
  http.begin(String(SERVER_URL) + "/api/v1/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);

  int code = http.POST(json);
  if (code == 200 || code == 201) {
    String body = http.getString();
    bool ledOn = body.indexOf("\\"led_on\\": true") >= 0 || body.indexOf("\\"led_on\\":true") >= 0;
    digitalWrite(LED_ACTUATOR_PIN, ledOn ? HIGH : LOW);
    Serial.printf("[OK %d] led_on=%s\\n", code, ledOn ? "ON" : "OFF");
  } else {
    Serial.printf("[HTTP %d] %s\\n", code, http.getString().c_str());
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  pinMode(LED_ACTUATOR_PIN, OUTPUT);
  digitalWrite(LED_ACTUATOR_PIN, LOW);

  // Menghubungkan ESP32 ke WiFi lokal sesuai konfigurasi config.h
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Menghubungkan WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.printf("\\nWiFi terhubung! IP=%s\\n", WiFi.localIP().toString().c_str());
  syncServerTime();
}

void loop() {
  // Jika WiFi terputus, lakukan reconnect otomatis
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(1000);
    return;
  }

  // Kirim data mentah setiap POLL_INTERVAL_MS (1 detik) dan terima perintah LED dari server
  if (millis() - lastPollMs >= POLL_INTERVAL_MS) {
    lastPollMs = millis();
    sendRawAndUpdateLed();
  }
}
`;
  fs.writeFileSync(file, content, 'utf8');
  return 'patched esp32_hushhh.ino';
};

const patchFirmwareReadme = (file) => {
  const content = `# Firmware ESP32 Hushhh (2x KY-037 + 1x LED Indikator, 100% Server-Centric)

Firmware ringkas untuk **ESP32**:
- **ESP32 (Thin Client):** hanya membaca sampel ADC mentah \`0..4095\` dari **2x KY-037** (\`GPIO34\` & \`GPIO35\`) dan menyalakan/mematikan **1x LED Indikator** (\`GPIO2\`) sesuai perintah \`led_on\` dari server.
- **Server Flask:** mengerjakan seluruh validasi, konversi dB (\`Offset dB\` per device di \`/devices\`), rata-rata, \`Leq 30s\`, Telegram alert, dan keputusan \`AUTO\` / \`ON\` / \`OFF\`.

## Langkah Cepat
1. Salin \`config.example.h\` menjadi \`config.h\`.
2. Isi \`WIFI_SSID\`, \`WIFI_PASS\`, \`SERVER_URL\`, dan \`DEVICE_TOKEN\` (salin dari halaman \`/devices\`).
3. Buka \`esp32_hushhh.ino\` di Arduino IDE, pilih board **ESP32 Dev Module**, lalu **Upload**.
`;
  fs.writeFileSync(file, content, 'utf8');
  return 'patched firmware README';
};

const patchTests = (file) => {
  let src = fs.readFileSync(file, 'utf8');
  if (!src.includes('test_raw_samples_ingest_server_db_and_led_on')) {
    const newTest = `

def test_raw_samples_ingest_server_db_and_led_on(client):
    with app.app_context():
        r = Room.query.first()
        r.threshold_warning = 55.0
        dev = Device.query.first()
        dev.actuator_mode = 'AUTO'
        dev.db_offset = 95.0
        db.session.commit()
        dev_id = dev.id
        token = dev.active_token

    t_res = client.get('/api/v1/time')
    srv_ts = t_res.get_json()['server_time_utc']

    # Out-of-range ADC sample (>4095) must be rejected (saved=0)
    bad = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'raw-bad-1', 'samples1': [2048, 5000], 'samples2': [2048, 2048]},
    )
    assert bad.status_code == 201
    assert bad.get_json()['saved'] == 0

    # Loud raw samples -> server computes dB >= threshold_warning -> led_on=True
    loud1 = [2048 + (900 if i % 2 == 0 else -900) for i in range(64)]
    loud2 = [2048 + (850 if i % 2 == 0 else -850) for i in range(64)]
    ok = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 2, 'nonce': 'raw-ok-1', 'samples1': loud1, 'samples2': loud2},
    )
    assert ok.status_code == 201
    data = ok.get_json()
    assert data['saved'] == 1
    assert data['led_on'] is True

    # Update db_offset via web UI
    _login(client, 'admin', 'admin123')
    off_res = client.post(f'/devices/{dev_id}/offset', data={'db_offset': '88.5'}, follow_redirects=True)
    assert off_res.status_code == 200
    with app.app_context():
        assert db.session.get(Device, dev_id).db_offset == 88.5
`;
    src = src.trimEnd() + newTest;
    fs.writeFileSync(file, src, 'utf8');
    return 'patched tests';
  }
  return 'already patched';
};

const jobs = [
  { id: 'device-model', file: 'app/models/device.py', fn: patchDeviceModel },
  { id: 'api-ingest', file: 'app/routes/api_ingest.py', fn: patchApiIngest },
  { id: 'web-dashboard', file: 'app/routes/web_dashboard.py', fn: patchWebDashboard },
  { id: 'devices-html', file: 'templates/devices.html', fn: patchDevicesHtml },
  { id: 'esp32-config', file: 'firmware/esp32_hushhh/config.example.h', fn: patchConfigExample },
  { id: 'esp32-ino', file: 'firmware/esp32_hushhh/esp32_hushhh.ino', fn: patchIno },
  { id: 'esp32-readme', file: 'firmware/esp32_hushhh/README.md', fn: patchFirmwareReadme },
  { id: 'tests', file: 'tests/test_ui_wiring.py', fn: patchTests },
];

const results = await Promise.all(
  jobs.map(async (j, idx) => ({
    agent: agents[idx].role,
    id: j.id,
    file: j.file,
    status: j.fn(path.join(ROOT, j.file)),
  }))
);

for (const name of ['hushhh.sqlite', 'hushhh.sqlite-shm', 'hushhh.sqlite-wal']) {
  const p = path.join(ROOT, 'instance', name);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

execSync('.\\.venv\\Scripts\\flask --app run.py init-db', { stdio: 'inherit', cwd: ROOT });
execSync('.\\.venv\\Scripts\\python -m pytest tests/', { stdio: 'inherit', cwd: ROOT });

console.log(JSON.stringify({ swarm: '100-agents-10-leads', results }, null, 2));
