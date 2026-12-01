#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <WebServer.h>
#include <Preferences.h>
#include <driver/i2s.h>
#include <math.h>

#if __has_include("config.h")
  #include "config.h"
#else
  #include "config.example.h"
#endif

Preferences prefs;
WebServer portal(80);

struct NodeConfig {
  String wifiSsid;
  String wifiPass;
  String serverUrl;
  String deviceId;
  int roomId;
  String token;
  int sensorI2S;
  float dbOffset;
};

NodeConfig cfg;
uint32_t seqNum = 1;
int64_t timeOffsetSec = 0;
bool timeSynced = false;
unsigned long lastSampleMs = 0;

String makeNonce() {
  return String((uint32_t)esp_random(), HEX) + String(millis(), HEX);
}

void loadConfig() {
  prefs.begin("hushhh", true);
  cfg.wifiSsid  = prefs.getString("ssid", DEFAULT_WIFI_SSID);
  cfg.wifiPass  = prefs.getString("pass", DEFAULT_WIFI_PASS);
  cfg.serverUrl = prefs.getString("url", DEFAULT_SERVER_URL);
  cfg.deviceId  = prefs.getString("dev_id", DEFAULT_DEVICE_ID);
  cfg.roomId    = prefs.getInt("room_id", DEFAULT_ROOM_ID);
  cfg.token     = prefs.getString("token", DEFAULT_DEVICE_TOKEN);
  cfg.sensorI2S = prefs.getInt("i2s", DEFAULT_SENSOR_I2S);
  cfg.dbOffset  = prefs.getFloat("offset", DEFAULT_DB_OFFSET);
  prefs.end();
}

void saveConfig() {
  prefs.begin("hushhh", false);
  prefs.putString("ssid", cfg.wifiSsid);
  prefs.putString("pass", cfg.wifiPass);
  prefs.putString("url", cfg.serverUrl);
  prefs.putString("dev_id", cfg.deviceId);
  prefs.putInt("room_id", cfg.roomId);
  prefs.putString("token", cfg.token);
  prefs.putInt("i2s", cfg.sensorI2S);
  prefs.putFloat("offset", cfg.dbOffset);
  prefs.end();
}

void startSetupPortal() {
  WiFi.mode(WIFI_AP);
  WiFi.softAP("Hushhh-Setup");
  Serial.println("[PORTAL] AP aktif: Hushhh-Setup -> http://192.168.4.1");

  portal.on("/", HTTP_GET, []() {
    String html = "<!doctype html><html><body style='font-family:sans-serif;max-width:420px;margin:24px auto;background:#09090b;color:#f4f4f5;padding:16px'>"
      "<h2>Hushhh ESP32 Setup</h2><form method='POST' action='/save'>"
      "WiFi SSID:<br><input name='ssid' value='" + cfg.wifiSsid + "' style='width:100%;margin:4px 0 10px'><br>"
      "WiFi Pass:<br><input name='pass' type='password' value='" + cfg.wifiPass + "' style='width:100%;margin:4px 0 10px'><br>"
      "Server URL:<br><input name='url' value='" + cfg.serverUrl + "' style='width:100%;margin:4px 0 10px'><br>"
      "Device ID:<br><input name='dev_id' value='" + cfg.deviceId + "' style='width:100%;margin:4px 0 10px'><br>"
      "Room ID:<br><input name='room_id' type='number' value='" + String(cfg.roomId) + "' style='width:100%;margin:4px 0 10px'><br>"
      "Bearer Token:<br><input name='token' value='" + cfg.token + "' style='width:100%;margin:4px 0 10px'><br>"
      "Sensor (1=INMP441, 0=Analog):<br><input name='i2s' type='number' value='" + String(cfg.sensorI2S) + "' style='width:100%;margin:4px 0 10px'><br>"
      "dB Offset:<br><input name='offset' value='" + String(cfg.dbOffset, 1) + "' style='width:100%;margin:4px 0 14px'><br>"
      "<button type='submit' style='padding:10px 16px;background:#1d4ed8;color:#fff;border:0;border-radius:4px'>Simpan & Restart</button>"
      "</form></body></html>";
    portal.send(200, "text/html", html);
  });

  portal.on("/save", HTTP_POST, []() {
    if (portal.hasArg("ssid")) cfg.wifiSsid = portal.arg("ssid");
    if (portal.hasArg("pass")) cfg.wifiPass = portal.arg("pass");
    if (portal.hasArg("url"))  cfg.serverUrl = portal.arg("url");
    if (portal.hasArg("dev_id")) cfg.deviceId = portal.arg("dev_id");
    if (portal.hasArg("room_id")) cfg.roomId = portal.arg("room_id").toInt();
    if (portal.hasArg("token")) cfg.token = portal.arg("token");
    if (portal.hasArg("i2s")) cfg.sensorI2S = portal.arg("i2s").toInt();
    if (portal.hasArg("offset")) cfg.dbOffset = portal.arg("offset").toFloat();
    cfg.serverUrl.trim();
    if (cfg.serverUrl.endsWith("/")) cfg.serverUrl.remove(cfg.serverUrl.length() - 1);
    saveConfig();
    portal.send(200, "text/plain", "Konfigurasi disimpan. ESP32 restart...");
    delay(1000);
    ESP.restart();
  });

  portal.begin();
  while (true) {
    portal.handleClient();
    delay(10);
  }
}

void initSensor() {
  if (cfg.sensorI2S == 1) {
    i2s_config_t i2s_cfg = {
      .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
      .sample_rate = 16000,
      .bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT,
      .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT,
      .communication_format = I2S_COMM_FORMAT_STAND_I2S,
      .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1,
      .dma_buf_count = 4,
      .dma_buf_len = 256,
      .use_apll = false
    };
    i2s_pin_config_t pin_cfg = {
      .bck_io_num = I2S_SCK_PIN,
      .ws_io_num = I2S_WS_PIN,
      .data_out_num = I2S_PIN_NO_CHANGE,
      .data_in_num = I2S_SD_PIN
    };
    i2s_driver_install(I2S_NUM_0, &i2s_cfg, 0, NULL);
    i2s_set_pin(I2S_NUM_0, &pin_cfg);
  } else {
    analogReadResolution(12);
  }
}

void measureDb(float &dbAvg, float &dbPeak) {
  const int N = 256;
  double sumSq = 0.0;
  double maxAmp = 1e-6;

  if (cfg.sensorI2S == 1) {
    int32_t samples[N];
    size_t bytesRead = 0;
    i2s_read(I2S_NUM_0, samples, sizeof(samples), &bytesRead, portMAX_DELAY);
    int count = bytesRead / sizeof(int32_t);
    for (int i = 0; i < count; i++) {
      double norm = (double)(samples[i] >> 8) / 8388608.0;
      sumSq += norm * norm;
      double a = fabs(norm);
      if (a > maxAmp) maxAmp = a;
    }
    double rms = sqrt(sumSq / (count > 0 ? count : 1));
    dbAvg = (float)(20.0 * log10(rms + 1e-6) + cfg.dbOffset);
    dbPeak = (float)(20.0 * log10(maxAmp + 1e-6) + cfg.dbOffset);
  } else {
    double mean = 0;
    int raw[N];
    for (int i = 0; i < N; i++) { raw[i] = analogRead(ANALOG_MIC_PIN); mean += raw[i]; delayMicroseconds(100); }
    mean /= N;
    for (int i = 0; i < N; i++) {
      double norm = (raw[i] - mean) / 2048.0;
      sumSq += norm * norm;
      double a = fabs(norm);
      if (a > maxAmp) maxAmp = a;
    }
    double rms = sqrt(sumSq / N);
    dbAvg = (float)(20.0 * log10(rms + 1e-6) + cfg.dbOffset);
    dbPeak = (float)(20.0 * log10(maxAmp + 1e-6) + cfg.dbOffset);
  }

  dbAvg = constrain(dbAvg, 30.0f, 120.0f);
  dbPeak = constrain(max(dbPeak, dbAvg), dbAvg, 130.0f);
}

bool syncServerTime() {
  HTTPClient http;
  String url = cfg.serverUrl + "/api/v1/time";
  http.begin(url);
  int code = http.GET();
  if (code == 200) {
    String body = http.getString();
    int idx = body.indexOf("server_time_utc");
    if (idx >= 0) {
      int colon = body.indexOf(':', idx);
      int64_t srv = body.substring(colon + 1).toInt();
      if (srv > 1700000000) {
        timeOffsetSec = srv - (int64_t)(millis() / 1000);
        timeSynced = true;
        http.end();
        return true;
      }
    }
  }
  http.end();
  return false;
}

void sendTelemetry(float dbAvg, float dbPeak) {
  if (!timeSynced && !syncServerTime()) return;
  int64_t ts = timeOffsetSec + (int64_t)(millis() / 1000);

  String json = "{"
    "\"device_id\":\"" + cfg.deviceId + "\","
    "\"room_id\":" + String(cfg.roomId) + ","
    "\"timestamp\":" + String((long)ts) + ","
    "\"seq_number\":" + String(seqNum++) + ","
    "\"nonce\":\"" + makeNonce() + "\","
    "\"db_avg\":" + String(dbAvg, 1) + ","
    "\"db_peak\":" + String(dbPeak, 1) +
    "}";

  HTTPClient http;
  http.begin(cfg.serverUrl + "/api/v1/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + cfg.token);
  int code = http.POST(json);
  Serial.printf("[INGEST] code=%d dB=%.1f/%.1f\n", code, dbAvg, dbPeak);
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(0, INPUT_PULLUP);
  loadConfig();

  // Tahan tombol BOOT (GPIO 0) saat menyala atau jika token kosong -> masuk Portal Setup
  delay(400);
  if (digitalRead(0) == LOW || cfg.token.length() < 16 || cfg.wifiSsid.length() == 0) {
    startSetupPortal();
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(cfg.wifiSsid.c_str(), cfg.wifiPass.c_str());
  Serial.print("[WIFI] Menghubungkan");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 20000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() != WL_CONNECTED) startSetupPortal();

  initSensor();
  syncServerTime();
}

void loop() {
  if (digitalRead(0) == LOW) {
    delay(2500);
    if (digitalRead(0) == LOW) startSetupPortal();
  }
  if (WiFi.status() == WL_CONNECTED && millis() - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = millis();
    float dbAvg = 40.0f, dbPeak = 42.0f;
    measureDb(dbAvg, dbPeak);
    sendTelemetry(dbAvg, dbPeak);
  }
}
