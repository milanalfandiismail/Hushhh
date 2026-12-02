#include <WiFi.h>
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
  if (body.indexOf("\"ON\"") >= 0) actuatorMode = "ON";
  else if (body.indexOf("\"OFF\"") >= 0) actuatorMode = "OFF";
  else if (body.indexOf("\"AUTO\"") >= 0) actuatorMode = "AUTO";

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
    "\"timestamp\":" + String((long)ts) + ","
    "\"seq_number\":" + String(seqNum++) + ","
    "\"nonce\":\"" + makeNonce() + "\","
    "\"db_sensor1\":" + String(db1, 1) + ","
    "\"db_sensor2\":" + String(db2, 1) + ","
    "\"db_avg\":" + String(dbAvg, 1) + ","
    "\"db_peak\":" + String(dbPeak, 1) +
    "}";

  HTTPClient http;
  http.begin(String(SERVER_URL) + "/api/v1/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int code = http.POST(json);
  if (code == 200 || code == 201) {
    parseServerControl(http.getString());
  }
  Serial.printf("[POLL] code=%d S1=%.1f S2=%.1f Avg=%.1f Mode=%s Thr=%.0f\n",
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
  Serial.println("\n[WIFI] Terhubung");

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
