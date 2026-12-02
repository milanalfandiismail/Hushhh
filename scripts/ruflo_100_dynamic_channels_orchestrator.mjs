import fs from 'node:fs';
import path from 'node:path';
import { getSwarmAgents, runSwarmCommands } from '../.claude-flow/ruflo-swarm-runner.mjs';

const ROOT = process.cwd();

function patchApiIngest() {
  const file = path.join(ROOT, 'app', 'routes', 'api_ingest.py');
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes('def _channels_to_db(')) {
    return 'api_ingest.py already updated';
  }

  const oldFn = `def _samples_to_db(samples1, samples2, db_offset: float):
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
    return db_avg, db_peak`;

  const newFn = `def _channels_to_db(channels, db_offset: float):
    """Hitung dB rata-rata & puncak dari N channel ADC mentah (1..8 pin, 0..4095) di server."""
    if not isinstance(channels, list) or not (1 <= len(channels) <= 8):
        return None
    parsed = []
    for ch in channels:
        if not isinstance(ch, list) or not (1 <= len(ch) <= 512):
            return None
        try:
            vals = [float(x) for x in ch]
        except (TypeError, ValueError):
            return None
        if any(x < 0.0 or x > 4095.0 for x in vals):
            return None
        parsed.append(vals)

    def calc(arr):
        mean = sum(arr) / len(arr)
        norm = [(v - mean) / 2048.0 for v in arr]
        rms = math.sqrt(sum(n * n for n in norm) / len(norm))
        peak_amp = max(abs(n) for n in norm)
        db_val = max(30.0, min(120.0, 20.0 * math.log10(rms + 1e-6) + db_offset))
        return db_val, peak_amp

    results = [calc(arr) for arr in parsed]
    dbs = [r[0] for r in results]
    peaks = [r[1] for r in results]
    db_avg = round(max(30.0, min(120.0, sum(dbs) / len(dbs))), 1)
    peak_cand = 20.0 * math.log10(max(max(peaks), 1e-6)) + db_offset
    db_peak = round(max(db_avg, min(130.0, max(peak_cand, max(dbs)))), 1)
    return db_avg, db_peak`;

  if (!src.includes(oldFn)) {
    throw new Error('_samples_to_db not found in api_ingest.py');
  }
  src = src.replace(oldFn, newFn);

  const oldIngestBlock = `        if 'samples1' in item and 'samples2' in item:
            conv = _samples_to_db(item.get('samples1'), item.get('samples2'), float(getattr(device, 'db_offset', 95.0) or 95.0))
            if not conv:
                continue
            db_avg, db_peak = conv
        else:
            db_avg = item.get('db_avg')
            db_peak = item.get('db_peak', db_avg)
            if db_avg is None:
                continue`;

  const newIngestBlock = `        offset = float(getattr(device, 'db_offset', 95.0) or 95.0)
        if 'channels' in item:
            conv = _channels_to_db(item.get('channels'), offset)
            if not conv:
                continue
            db_avg, db_peak = conv
        elif 'samples1' in item or 'samples2' in item:
            legacy_channels = [item[k] for k in ('samples1', 'samples2') if k in item]
            conv = _channels_to_db(legacy_channels, offset)
            if not conv:
                continue
            db_avg, db_peak = conv
        else:
            db_avg = item.get('db_avg')
            db_peak = item.get('db_peak', db_avg)
            if db_avg is None:
                continue`;

  if (!src.includes(oldIngestBlock)) {
    throw new Error('samples1/samples2 ingest block not found in api_ingest.py');
  }
  src = src.replace(oldIngestBlock, newIngestBlock);
  fs.writeFileSync(file, src, 'utf8');
  return 'api_ingest.py updated';
}

function patchConfigExample() {
  const file = path.join(ROOT, 'firmware', 'esp32_hushhh', 'config.example.h');
  let src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (src.includes('MIC_PINS[]')) {
    return 'config.example.h already updated';
  }
  const oldPins = `// Pin 2 Sensor Suara KY-037 (gunakan pin ADC1: 32, 33, 34, 35, 36, 39 agar aman saat WiFi aktif)
#define MIC1_PIN         34
#define MIC2_PIN         35`;
  const newPins = `// Pin Sensor Suara Analog KY-037 (Dinamis: 1 pin, 2 pin, 3 pin, dst. Gunakan pin ADC1: 32, 33, 34, 35, 36, 39)
const int MIC_PINS[] = {34, 35};
const int MIC_COUNT = sizeof(MIC_PINS) / sizeof(MIC_PINS[0]);`;

  if (!src.includes(oldPins)) {
    throw new Error('MIC1_PIN/MIC2_PIN not found in config.example.h');
  }
  src = src.replace(oldPins, newPins);
  fs.writeFileSync(file, src, 'utf8');
  return 'config.example.h updated';
}

function patchIno() {
  const file = path.join(ROOT, 'firmware', 'esp32_hushhh', 'esp32_hushhh.ino');
  let src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (src.includes('readRawChannels()')) {
    return 'esp32_hushhh.ino already updated';
  }

  const oldRead = `// Membaca array sampel ADC mentah (0..4095) dari 2 sensor KY-037 tanpa perhitungan dB di ESP32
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
}`;

  const newRead = `// Membaca array sampel ADC mentah (0..4095) dari seluruh pin di MIC_PINS[] tanpa perhitungan dB
String readRawChannels() {
  String out = "[";
  for (int c = 0; c < MIC_COUNT; c++) {
    if (c > 0) out += ",";
    out += "[";
    for (int i = 0; i < SAMPLE_COUNT; i++) {
      if (i > 0) out += ",";
      out += String(analogRead(MIC_PINS[c]));
      delayMicroseconds(100);
    }
    out += "]";
  }
  out += "]";
  return out;
}`;

  if (!src.includes(oldRead)) {
    throw new Error('readRawKy037 not found in esp32_hushhh.ino');
  }
  src = src.replace(oldRead, newRead);

  const oldSend = `  String s1, s2;
  readRawKy037(s1, s2);

  // Semua perhitungan dB, rata-rata, ambang batas, & keputusan LED dikerjakan di server
  String json = "{"
    "\\"timestamp\\":" + String((long)ts) + ","
    "\\"seq_number\\":" + String(seqNum++) + ","
    "\\"nonce\\":\\"" + makeNonce() + "\\","
    "\\"samples1\\":" + s1 + ","
    "\\"samples2\\":" + s2 +
    "}";`;

  const newSend = `  String channelsJson = readRawChannels();

  // Semua perhitungan dB, rata-rata, ambang batas, & keputusan LED dikerjakan di server
  String json = "{"
    "\\"timestamp\\":" + String((long)ts) + ","
    "\\"seq_number\\":" + String(seqNum++) + ","
    "\\"nonce\\":\\"" + makeNonce() + "\\","
    "\\"channels\\":" + channelsJson +
    "}";`;

  if (!src.includes(oldSend)) {
    throw new Error('sendRawAndUpdateLed payload block not found in esp32_hushhh.ino');
  }
  src = src.replace(oldSend, newSend);
  fs.writeFileSync(file, src, 'utf8');
  return 'esp32_hushhh.ino updated';
}

function patchFirmwareReadme() {
  const file = path.join(ROOT, 'firmware', 'esp32_hushhh', 'README.md');
  let src = fs.readFileSync(file, 'utf8');
  src = src
    .replace(
      'Pin default: `MIC1_PIN = GPIO34`, `MIC2_PIN = GPIO35`, `LED_ACTUATOR_PIN = GPIO2`.',
      'Pin default: `MIC_PINS[] = {34, 35}` (bebas 1, 2, 3, dst. pada pin ADC1: `32, 33, 34, 35, 36, 39`), `LED_ACTUATOR_PIN = GPIO2`.'
    )
    .replace(
      'mengirim sampel ADC mentah (`samples1`, `samples2`) ke `POST /api/v1/ingest`',
      'mengirim array sampel ADC mentah dinamis (`channels`) ke `POST /api/v1/ingest`'
    );
  fs.writeFileSync(file, src, 'utf8');
  return 'firmware/esp32_hushhh/README.md updated';
}

function patchTests() {
  const file = path.join(ROOT, 'tests', 'test_ui_wiring.py');
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes('test_dynamic_channels_ingest_1_and_3_pins')) {
    return 'test_ui_wiring.py already has dynamic channels test';
  }
  const extraTest = `

def test_dynamic_channels_ingest_1_and_3_pins():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        r = Room(name='Ruang Dinamis', floor=2, threshold_warning=55.0)
        db.session.add(r)
        db.session.commit()

        dev = Device(device_code='ESP32-DYN1', name='Node Dyn', room_id=r.id, sensor_type='KY-037_3CH', actuator_mode='AUTO', db_offset=95.0)
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()

    client = app.test_client()
    srv_ts = client.get('/api/v1/time').get_json()['server_time_utc']

    # 0 channels -> rejected (saved_readings == 0)
    empty = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'dyn-0', 'channels': []},
    )
    assert empty.status_code == 201
    assert empty.get_json()['saved_readings'] == 0

    # 1 pin channel -> accepted
    ch1 = [2048 + (900 if i % 2 == 0 else -900) for i in range(64)]
    one = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 2, 'nonce': 'dyn-1', 'channels': [ch1]},
    )
    assert one.status_code == 201
    assert one.get_json()['saved_readings'] == 1
    assert one.get_json()['led_on'] is True

    # 3 pin channels -> accepted
    ch2 = [2048 + (800 if i % 2 == 0 else -800) for i in range(64)]
    ch3 = [2048 + (750 if i % 2 == 0 else -750) for i in range(64)]
    three = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 3, 'nonce': 'dyn-3', 'channels': [ch1, ch2, ch3]},
    )
    assert three.status_code == 201
    assert three.get_json()['saved_readings'] == 1
    assert three.get_json()['led_on'] is True
`;
  src = src + extraTest;
  fs.writeFileSync(file, src, 'utf8');
  return 'test_ui_wiring.py updated';
}

const agents = getSwarmAgents();

const patchTasks = [
  { id: 'patch-ingest', file: 'app/routes/api_ingest.py', fn: patchApiIngest },
  { id: 'patch-config', file: 'firmware/esp32_hushhh/config.example.h', fn: patchConfigExample },
  { id: 'patch-ino', file: 'firmware/esp32_hushhh/esp32_hushhh.ino', fn: patchIno },
  { id: 'patch-readme', file: 'firmware/esp32_hushhh/README.md', fn: patchFirmwareReadme },
  { id: 'patch-tests', file: 'tests/test_ui_wiring.py', fn: patchTests },
];

const patchResults = await Promise.all(
  patchTasks.map(async (task, idx) => {
    const agent = agents[idx % agents.length];
    const msg = task.fn();
    return { task: task.id, file: task.file, agent: agent.id || agent.name || `agent-${idx + 1}`, result: msg };
  })
);

const verifyResults = await runSwarmCommands({
  commands: [{ cmd: '.\\.venv\\Scripts\\python -m pytest tests/', cwd: ROOT }],
  maxConcurrency: 50,
});

console.log(JSON.stringify({ agentsCount: agents.length, patchResults, verifyResults }, null, 2));
