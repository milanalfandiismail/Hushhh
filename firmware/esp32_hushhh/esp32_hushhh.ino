#include <WiFi.h>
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

// Membaca array sampel ADC mentah (0..4095) dari seluruh pin di MIC_PINS[] tanpa perhitungan dB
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
}

// Mengirim data mentah ke server & langsung menyalakan/mematikan LED sesuai perintah server
void sendRawAndUpdateLed() {
  if (!timeSynced && !syncServerTime()) return;
  int64_t ts = timeOffsetSec + (int64_t)(millis() / 1000);

  String channelsJson = readRawChannels();

  // Semua perhitungan dB, rata-rata, ambang batas, & keputusan LED dikerjakan di server
  String json = "{"
    "\"timestamp\":" + String((long)ts) + ","
    "\"seq_number\":" + String(seqNum++) + ","
    "\"nonce\":\"" + makeNonce() + "\","
    "\"channels\":" + channelsJson +
    "}";

  HTTPClient http;
  http.begin(String(SERVER_URL) + "/api/v1/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);

  int code = http.POST(json);
  if (code == 200 || code == 201) {
    String body = http.getString();
    bool ledOn = body.indexOf("\"led_on\": true") >= 0 || body.indexOf("\"led_on\":true") >= 0;
    digitalWrite(LED_ACTUATOR_PIN, ledOn ? HIGH : LOW);
    Serial.printf("[OK %d] led_on=%s\n", code, ledOn ? "ON" : "OFF");
  } else {
    Serial.printf("[HTTP %d] %s\n", code, http.getString().c_str());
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
  Serial.printf("\nWiFi terhubung! IP=%s\n", WiFi.localIP().toString().c_str());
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
