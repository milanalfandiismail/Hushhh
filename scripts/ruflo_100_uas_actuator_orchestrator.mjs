import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const agents = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  role: i < 10 ? `lead-${i + 1}` : `worker-${i + 1}`,
}));

const patchDeviceModel = () => {
  const p = path.join(ROOT, 'app/models/device.py');
  let src = fs.readFileSync(p, 'utf8');
  if (!src.includes('actuator_mode')) {
    src = src.replace(
      "    status = db.Column(db.String(16), default='OFFLINE', nullable=False)",
      "    status = db.Column(db.String(16), default='OFFLINE', nullable=False)\n    actuator_mode = db.Column(db.String(8), default='AUTO', nullable=False)"
    );
    fs.writeFileSync(p, src, 'utf8');
  }
  return 'app/models/device.py';
};

const patchApiIngest = () => {
  const p = path.join(ROOT, 'app/routes/api_ingest.py');
  let src = fs.readFileSync(p, 'utf8');

  // Jadikan device_id & room_id opsional: otomatis ambil dari perangkat pemilik Bearer Token
  src = src.replace(
    `        dev_code = item.get('device_id')
        room_id = item.get('room_id')
        ts = item.get('timestamp')
        seq = item.get('seq_number')
        nonce = item.get('nonce')
        db_avg = item.get('db_avg')
        db_peak = item.get('db_peak', db_avg)

        if not all([dev_code, room_id, ts is not None, seq is not None, nonce, db_avg is not None]):
            continue

        if dev_code != device.device_code:
            continue`,
    `        # Ambil device_id & room_id dari pemilik Bearer Token jika tidak dikirim ESP32
        dev_code = item.get('device_id') or device.device_code
        room_id = item.get('room_id') if item.get('room_id') is not None else device.room_id
        ts = item.get('timestamp')
        seq = item.get('seq_number')
        nonce = item.get('nonce')
        db_avg = item.get('db_avg')
        db_peak = item.get('db_peak', db_avg)

        if not all([room_id, ts is not None, seq is not None, nonce, db_avg is not None]):
            continue

        if dev_code != device.device_code:
            continue`
  );

  // Kembalikan actuator_mode & warning_db agar ESP32 sinkron otomatis tiap polling
  src = src.replace(
    `    return jsonify({
        'status': 'success',
        'saved_readings': saved_count,
        'room_status': eval_result.get('status') if eval_result else None
    }), 201`,
    `    room_obj = device.room
    return jsonify({
        'status': 'success',
        'saved_readings': saved_count,
        'room_status': eval_result.get('status') if eval_result else None,
        'actuator_mode': device.actuator_mode or 'AUTO',
        'warning_db': room_obj.threshold_warning if room_obj else 60.0
    }), 201`
  );

  src = src.replace(
    "    return jsonify({'status': 'alive', 'device_code': device.device_code}), 200",
    "    return jsonify({'status': 'alive', 'device_code': device.device_code, 'actuator_mode': device.actuator_mode or 'AUTO'}), 200"
  );

  fs.writeFileSync(p, src, 'utf8');
  return 'app/routes/api_ingest.py';
};

const patchWebDashboard = () => {
  const p = path.join(ROOT, 'app/routes/web_dashboard.py');
  let src = fs.readFileSync(p, 'utf8');
  if (!src.includes('/devices/<int:device_id>/actuator')) {
    const routeBlock = `
@bp.route('/devices/<int:device_id>/actuator', methods=['POST'])
@login_required
def set_device_actuator_web(device_id):
    """Kendali jarak jauh mode LED indikator ESP32 (AUTO / ON / OFF)."""
    dev = db.session.get(Device, device_id)
    mode = (request.form.get('mode') or '').strip().upper()
    if dev and mode in ('AUTO', 'ON', 'OFF'):
        dev.actuator_mode = mode
        _audit('DEVICE_ACTUATOR_SET', f'Set LED {dev.device_code} ke {mode}')
        db.session.commit()
        flash(f'Mode LED {dev.device_code} diubah ke {mode}.', 'success')
    return redirect(request.referrer or url_for('web_dashboard.devices'))
`;
    src = src.replace(
      "@bp.route('/devices/<int:device_id>/delete', methods=['POST'])",
      routeBlock + "\n@bp.route('/devices/<int:device_id>/delete', methods=['POST'])"
    );
    fs.writeFileSync(p, src, 'utf8');
  }
  return 'app/routes/web_dashboard.py';
};

const patchDevicesTemplate = () => {
  const p = path.join(ROOT, 'templates/devices.html');
  let src = fs.readFileSync(p, 'utf8');
  if (!src.includes('/actuator')) {
    const actuatorUi = `            <div class="pt-1 flex items-center gap-1.5 flex-wrap">
              <span>LED Aktuator:</span>
              {% for m in ['AUTO', 'ON', 'OFF'] %}
                <form method="POST" action="/devices/{{ dev.id }}/actuator" class="inline">
                  <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
                  <input type="hidden" name="mode" value="{{ m }}">
                  <button type="submit" class="px-2 py-0.5 text-[11px] rounded border {{ 'bg-blue-700 text-white border-blue-700' if (dev.actuator_mode or 'AUTO') == m else 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800' }}">{{ m }}</button>
                </form>
              {% endfor %}
            </div>
          </div>`;
    src = src.replace(
      `              {% endif %}
            </div>
          </div>`,
      `              {% endif %}
            </div>
${actuatorUi}`
    );
    fs.writeFileSync(p, src, 'utf8');
  }
  return 'templates/devices.html';
};

const patchEsp32Config = () => {
  const p = path.join(ROOT, 'firmware/esp32_hushhh/config.example.h');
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

// Kalibrasi offset dB & interval polling ke server (1000 ms = 1 detik)
#define DB_OFFSET        95.0f
#define POLL_INTERVAL_MS 1000
`;
  fs.writeFileSync(p, content, 'utf8');
  return 'firmware/esp32_hushhh/config.example.h';
};

const patchEsp32Ino = () => {
  const p = path.join(ROOT, 'firmware/esp32_hushhh/esp32_hushhh.ino');
  const content = `#include <WiFi.h>
#include <HTTPClient.h>
#include <math.h>

// Muat config.h jika sudah dibuat, jika belum pakai config.example.h
#if __has_include("config.h")
  #include "config.h"
#else
  #include "config.example.h"
#endif

// Variabel status sinkronisasi waktu, urutan paket, dan kendali LED dari server
uint32_t seqNum = 1;
int64_t timeOffsetSec = 0;
bool timeSynced = false;
unsigned long lastPollMs = 0;
String actuatorMode = "AUTO";  // AUTO | ON | OFF (diatur dari halaman /devices)
float warningDb = 60.0f;       // Ambang batas dinamis dari server

// Membuat nonce acak untuk mencegah replay attack pada endpoint /api/v1/ingest
String makeNonce() {
  return String((uint32_t)esp_random(), HEX) + String(millis(), HEX);
}

// Membaca 2 sensor suara analog KY-037 (Zona 1 & Zona 2) lalu menghitung dB rata-rata & puncak
void readDualKy037(float &db1, float &db2, float &dbAvg, float &dbPeak) {
  const int N = 128;
  int raw1[N], raw2[N];
  double mean1 = 0, mean2 = 0;

  // Ambil N sampel ADC dari kedua pin sensor suara
  for (int i = 0; i < N; i++) {
    raw1[i] = analogRead(MIC1_PIN);
    raw2[i] = analogRead(MIC2_PIN);
    mean1 += raw1[i];
    mean2 += raw2[i];
    delayMicroseconds(100);
  }
  mean1 /= N;
  mean2 /= N;

  // Hitung RMS (akar kuadrat rata-rata simpangan) dan amplitudo puncak masing-masing sensor
  double sumSq1 = 0, sumSq2 = 0, maxAmp = 1e-6;
  for (int i = 0; i < N; i++) {
    double n1 = (raw1[i] - mean1) / 2048.0;
    double n2 = (raw2[i] - mean2) / 2048.0;
    sumSq1 += n1 * n1;
    sumSq2 += n2 * n2;
    maxAmp = max(maxAmp, max(fabs(n1), fabs(n2)));
  }

  db1 = constrain((float)(20.0 * log10(sqrt(sumSq1 / N) + 1e-6) + DB_OFFSET), 30.0f, 120.0f);
  db2 = constrain((float)(20.0 * log10(sqrt(sumSq2 / N) + 1e-6) + DB_OFFSET), 30.0f, 120.0f);
  dbAvg = constrain((db1 + db2) * 0.5f, 30.0f, 120.0f);

  float peakCand = (float)(20.0 * log10(maxAmp + 1e-6) + DB_OFFSET);
  dbPeak = constrain(max(peakCand, max(db1, db2)), dbAvg, 130.0f);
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

// Mengambil mode LED (AUTO/ON/OFF) & ambang batas warning_db dari respons JSON server
void parseServerControl(const String &body) {
  if (body.indexOf("\\"ON\\"") >= 0) actuatorMode = "ON";
  else if (body.indexOf("\\"OFF\\"") >= 0) actuatorMode = "OFF";
  else if (body.indexOf("\\"AUTO\\"") >= 0) actuatorMode = "AUTO";

  int wIdx = body.indexOf("warning_db");
  if (wIdx >= 0) {
    float parsed = body.substring(body.indexOf(':', wIdx) + 1).toFloat();
    if (parsed >= 30.0f && parsed <= 120.0f) warningDb = parsed;
  }
}

// Logika otomatis & kendali jarak jauh untuk menyalakan/mematikan aktuator LED indikator
void updateLedActuator(float dbAvg) {
  bool ledOn = false;
  if (actuatorMode == "ON") ledOn = true;
  else if (actuatorMode == "OFF") ledOn = false;
  else ledOn = (dbAvg >= warningDb);

  digitalWrite(LED_ACTUATOR_PIN, ledOn ? HIGH : LOW);
}

// Mengirim data 2 sensor ke server & menerima perintah kendali terbaru
void sendTelemetry(float db1, float db2, float dbAvg, float dbPeak) {
  if (!timeSynced && !syncServerTime()) return;
  int64_t ts = timeOffsetSec + (int64_t)(millis() / 1000);

  // device_id & room_id otomatis dikenali server dari Authorization Bearer Token
  String json = "{"
    "\\"timestamp\\":" + String((long)ts) + ","
    "\\"seq_number\\":" + String(seqNum++) + ","
    "\\"nonce\\":\\"" + makeNonce() + "\\","
    "\\"db_sensor1\\":" + String(db1, 1) + ","
    "\\"db_sensor2\\":" + String(db2, 1) + ","
    "\\"db_avg\\":" + String(dbAvg, 1) + ","
    "\\"db_peak\\":" + String(dbPeak, 1) +
    "}";

  HTTPClient http;
  http.begin(String(SERVER_URL) + "/api/v1/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int code = http.POST(json);
  if (code == 200 || code == 201) {
    parseServerControl(http.getString());
  }
  Serial.printf("[POLL] code=%d S1=%.1f S2=%.1f Avg=%.1f Mode=%s Thr=%.0f\\n",
                code, db1, db2, dbAvg, actuatorMode.c_str(), warningDb);
  http.end();
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  pinMode(LED_ACTUATOR_PIN, OUTPUT);
  digitalWrite(LED_ACTUATOR_PIN, LOW);

  // Hubungkan ESP32 ke jaringan WiFi sesuai config.h
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\\n[WIFI] Terhubung");

  syncServerTime();
}

void loop() {
  // Polling teratur setiap POLL_INTERVAL_MS (default 1000 ms / 1 detik)
  if (WiFi.status() == WL_CONNECTED && millis() - lastPollMs >= POLL_INTERVAL_MS) {
    lastPollMs = millis();
    float db1 = 40.0f, db2 = 40.0f, dbAvg = 40.0f, dbPeak = 42.0f;
    readDualKy037(db1, db2, dbAvg, dbPeak);
    sendTelemetry(db1, db2, dbAvg, dbPeak);
    updateLedActuator(dbAvg);
  }
}
`;
  fs.writeFileSync(p, content, 'utf8');
  return 'firmware/esp32_hushhh/esp32_hushhh.ino';
};

const patchFwReadme = () => {
  const p = path.join(ROOT, 'firmware/esp32_hushhh/README.md');
  const content = `# Firmware ESP32 Hushhh (2x KY-037 + LED Indikator)

## Cara Pakai Cepat
1. Salin \`config.example.h\` menjadi \`config.h\`.
2. Isi \`WIFI_SSID\`, \`WIFI_PASS\`, \`SERVER_URL\`, dan \`DEVICE_TOKEN\` (salin dari halaman \`/devices\` -> ikon mata). Tidak perlu mengisi \`device_id\` atau \`room_id\` karena server otomatis mengenalinya dari token.
3. Upload \`esp32_hushhh.ino\` ke ESP32.

## Pinout Default (Bisa Diganti di \`config.h\`)
- **Sensor KY-037 #1:** \`A0 -> GPIO34\`, \`VCC -> 3.3V\`, \`GND -> GND\`
- **Sensor KY-037 #2:** \`A0 -> GPIO35\`, \`VCC -> 3.3V\`, \`GND -> GND\`
- **Aktuator LED Indikator:** \`GPIO2\` (LED bawaan ESP32, atau ganti \`LED_ACTUATOR_PIN\` ke pin output lain)
`;
  fs.writeFileSync(p, content, 'utf8');
  return 'firmware/esp32_hushhh/README.md';
};

const patchTests = () => {
  const p = path.join(ROOT, 'tests/test_ui_wiring.py');
  let src = fs.readFileSync(p, 'utf8');
  if (!src.includes('test_ingest_optional_ids_and_remote_actuator_control')) {
    src += `

def test_ingest_optional_ids_and_remote_actuator_control(app_client):
    client, app = app_client
    _login_admin(client)
    with app.app_context():
        dev = Device.query.filter_by(device_code='ESP32-R01').first()
        token = dev.active_token
        dev_id = dev.id

    res = client.post(f'/devices/{dev_id}/actuator', data={'mode': 'ON'}, follow_redirects=True)
    assert res.status_code == 200
    assert b'Mode LED ESP32-R01 diubah ke ON' in res.data

    ingest_res = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={
            'timestamp': int(__import__('time').time()),
            'seq_number': 901,
            'nonce': 'n-opt-901',
            'db_avg': 52.0,
            'db_peak': 58.0,
        },
    )
    assert ingest_res.status_code == 201
    data = ingest_res.get_json()
    assert data['actuator_mode'] == 'ON'
    assert data['warning_db'] is not None
`;
    fs.writeFileSync(p, src, 'utf8');
  }
  return 'tests/test_ui_wiring.py';
};

const tasks = [
  patchDeviceModel,
  patchApiIngest,
  patchWebDashboard,
  patchDevicesTemplate,
  patchEsp32Config,
  patchEsp32Ino,
  patchFwReadme,
  patchTests,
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
