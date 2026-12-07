#include <WiFi.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <math.h>
#include <time.h>
#include "config.h"

Preferences prefs;
float ampRef = 40.0f;
float dbRef = 45.0f;
bool calibrated = false;
float dbSmooth = 40.0f;
bool smoothInit = false;
float dbSmoothPin[MIC_COUNT];
bool smoothInitPin[MIC_COUNT];
float calAmpRefPin[MIC_COUNT];
float calDbRefPin[MIC_COUNT];

int64_t timeOffsetSec = 0;
bool timeSynced = false;
uint32_t seqNum = 1;
uint32_t lastHttpLatencyMs = 0;
unsigned long lastSampleMs = 0;
unsigned long lastPollMs = 0;

String makeNonce() {
  uint32_t r1 = esp_random();
  uint32_t r2 = esp_random();
  char buf[17];
  snprintf(buf, sizeof(buf), "%08lx%08lx", (unsigned long)r1, (unsigned long)r2);
  return String(buf);
}

float measureAmplitudePin(int pin) {
  int minRaw = 4095;
  int maxRaw = 0;
  for (int i = 0; i < SAMPLE_COUNT; i++) {
    int raw = analogRead(pin);
    if (raw < minRaw) minRaw = raw;
    if (raw > maxRaw) maxRaw = raw;
    // DIPERCEPAT: Dari 200 us menjadi 20 us agar pembacaan gelombang jauh lebih cepat & responsif
    delayMicroseconds(20); 
  }
  int span = maxRaw - minRaw;
  return span < 1 ? 1.0f : (float)span;
}

float measureAmplitudeAvg() {
  float total = 0.0f;
  for (int i = 0; i < MIC_COUNT; i++) {
    total += measureAmplitudePin(MIC_PINS[i]);
  }
  return total / (float)MIC_COUNT;
}

float estimateDbPin(int idx, float amp) {
  float aRef = (idx >= 0 && idx < MIC_COUNT && calAmpRefPin[idx] > 0.0f) ? calAmpRefPin[idx] : ampRef;
  float dRef = (idx >= 0 && idx < MIC_COUNT && calAmpRefPin[idx] > 0.0f) ? calDbRefPin[idx] : dbRef;
  float ratio = (amp + 1.0f) / (aRef + 1.0f);
  float db = dRef + 20.0f * log10f(ratio);
  if (db < 30.0f) db = 30.0f;
  if (db > 120.0f) db = 120.0f;
  return db;
}

bool syncServerTime() {
  if (WiFi.status() != WL_CONNECTED) return false;

  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  Serial.print("[TIME] Menunggu sinkronisasi NTP");
  
  struct tm timeinfo;
  int retry = 0;
  while (!getLocalTime(&timeinfo, 1000) && ++retry < 5) {
    Serial.print(".");
  }

  if (retry < 5) {
    time_t epochSeconds = mktime(&timeinfo);
    if (epochSeconds > 1700000000LL) {
      timeOffsetSec = epochSeconds - (int64_t)(millis() / 1000);
      timeSynced = true;
      Serial.printf("\n[TIME] Sinkronisasi NTP UTC OK: %lld\n", (long long)epochSeconds);
      return true;
    }
  }
  Serial.println("\n[TIME] NTP gagal, mencoba fallback ke endpoint server...");

  HTTPClient http;
  bool success = false;

  if (http.begin(String(SERVER_URL) + "/api/v1/time")) {
    int code = http.GET();
    if (code == 200) {
      String body = http.getString();
      int idx = body.indexOf("\"server_time_utc\":");
      if (idx >= 0) {
        int64_t srv = atoll(body.substring(idx + 18).c_str());
        if (srv > 1700000000LL) {
          timeOffsetSec = srv - (int64_t)(millis() / 1000);
          timeSynced = true;
          Serial.printf("[TIME] Sinkronisasi Server UTC OK: %lld\n", (long long)srv);
          success = true;
        }
      }
    }
    http.end();
  }

  if (!success) {
    Serial.println("[TIME] Gagal total sinkronisasi waktu!");
  }
  return success;
}

void saveCalibration(float targetDb, float amp) {
  ampRef = amp;
  dbRef = targetDb;
  calibrated = true;
  dbSmooth = targetDb;
  smoothInit = true;
  prefs.begin("hushhh_cal", false);
  prefs.putFloat("ampRef", ampRef);
  prefs.putFloat("dbRef", dbRef);
  prefs.putBool("cal", true);
  for (int i = 0; i < MIC_COUNT; i++) {
    float pAmp = measureAmplitudePin(MIC_PINS[i]);
    calAmpRefPin[i] = pAmp;
    calDbRefPin[i] = targetDb;
    dbSmoothPin[i] = targetDb;
    smoothInitPin[i] = true;
    String ka = "amp_" + String(i);
    String kd = "db_" + String(i);
    prefs.putFloat(ka.c_str(), pAmp);
    prefs.putFloat(kd.c_str(), targetDb);
  }
  prefs.end();
}

void loadCalibration() {
  prefs.begin("hushhh_cal", true);
  calibrated = prefs.getBool("cal", false);
  ampRef = prefs.getFloat("ampRef", 40.0f);
  dbRef = prefs.getFloat("dbRef", 45.0f);
  prefs.end();
}

void sendDbToServer(float dbRaw, float dbVal) {
  if (!timeSynced && !syncServerTime()) {
    Serial.println("[WARN] Waktu belum sinkron, lewati kirim.");
    return;
  }
  int64_t ts = timeOffsetSec + (int64_t)(millis() / 1000);

  String sensorsJson = "[";
  for (int i = 0; i < MIC_COUNT; i++) {
    if (i > 0) sensorsJson += ",";
    float pinDb = smoothInitPin[i] ? dbSmoothPin[i] : dbVal;
    sensorsJson += "{\"pin\":" + String(MIC_PINS[i]) + ",\"label\":\"S" + String(i + 1) + "\",\"db\":" + String(pinDb, 1) + "}";
  }
  sensorsJson += "]";

  String json = "{"
    "\"timestamp\":" + String((long)ts) + ","
    "\"seq_number\":" + String(seqNum++) + ","
    "\"nonce\":\"" + makeNonce() + "\","
    "\"db\":" + String(dbVal, 1) + ","
    + (lastHttpLatencyMs > 0 ? ("\"latency_ms\":" + String(lastHttpLatencyMs) + ",") : String("")) +
    "\"sensors\":" + sensorsJson +
    "}";

  Serial.print("[SENSOR DETAILS] ");
  for (int i = 0; i < MIC_COUNT; i++) {
    float pinDb = smoothInitPin[i] ? dbSmoothPin[i] : dbVal;
    Serial.printf("Pin %d = %.1f dB", MIC_PINS[i], pinDb);
    if (i < MIC_COUNT - 1) Serial.print(" | ");
  }
  Serial.println();

  HTTPClient http;
  if (http.begin(String(SERVER_URL) + "/api/v1/ingest")) {
    http.addHeader("Content-Type", "application/json");
    http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);

    unsigned long reqStartMs = millis();
    int code = http.POST(json);
    if (code > 0) {
      lastHttpLatencyMs = (uint32_t)(millis() - reqStartMs);
    }
    if (code > 0) {
      String body = http.getString();
      bool ledOn = body.indexOf("\"led_on\": true") >= 0 || body.indexOf("\"led_on\":true") >= 0;
      digitalWrite(LED_ACTUATOR_PIN, ledOn ? HIGH : LOW);
      int calIdx = body.indexOf("\"cal_target_db\":");
      if (calIdx >= 0) {
        float targetDb = body.substring(calIdx + 16).toFloat();
        if (targetDb >= 30.0f && targetDb <= 120.0f) {
          float amp = measureAmplitudeAvg();
          saveCalibration(targetDb, amp);
          for (int i = 0; i < MIC_COUNT; i++) {
            dbSmoothPin[i] = targetDb;
            smoothInitPin[i] = true;
          }
          Serial.printf("[CAL-REMOTE] Terkalibrasi dari server: %.1f dB (Amp=%.0f)\n", targetDb, amp);
        }
      }
      Serial.printf("[OK %d] dB_raw=%.1f | dB_kirim=%.1f | LED=%s\n",
                    code, dbRaw, dbVal, ledOn ? "ON" : "OFF");
    } else {
      Serial.printf("[ERR %d] Gagal kirim ke server: %s\n", code, http.errorToString(code).c_str());
    }
    http.end(); 
  } else {
    Serial.println("[ERR] Gagal menginisialisasi HTTPClient begin()");
  }
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  for (int i = 0; i < MIC_COUNT; i++) pinMode(MIC_PINS[i], INPUT);
  pinMode(LED_ACTUATOR_PIN, OUTPUT);
  digitalWrite(LED_ACTUATOR_PIN, LOW);

  loadCalibration();
  Serial.printf("\n[BOOT] Hushhh ESP32 | Pin ADC1=%d | Cal=%s (ref=%.1f dB @ Amp=%.0f)\n",
                MIC_COUNT, calibrated ? "YES" : "DEFAULT", dbRef, ampRef);
  Serial.println("[INFO] Ketik 'cal <dB>' di Serial Monitor untuk kalibrasi (contoh: cal 45)");

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("[WIFI] Menghubungkan");
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.printf("\n[WIFI] Terhubung! IP=%s\n", WiFi.localIP().toString().c_str());
  syncServerTime();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[WIFI] Terputus, mencoba hubungkan ulang...");
    WiFi.reconnect();
    delay(1000);
    return;
  }

  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    if (cmd.startsWith("cal ")) {
      float targetDb = cmd.substring(4).toFloat();
      if (targetDb >= 30.0f && targetDb <= 120.0f) {
        float amp = measureAmplitudeAvg();
        saveCalibration(targetDb, amp);
        Serial.printf("[CAL] Terkalibrasi: %.1f dB (Amp=%.0f)\n", targetDb, amp);
      } else {
        Serial.println("[CAL] Nilai harus di antara 30.0 - 120.0 dB");
      }
    }
  }

  static float lastDbRaw = 40.0f;
  unsigned long now = millis();

  // DIPERCEPAT: Dari 200 ms menjadi 50 ms agar sampling suara mendeteksi perubahan jauh lebih cepat
  if (now - lastSampleMs >= 50) {
    lastSampleMs = now;
    float sumDb = 0.0f;
    for (int i = 0; i < MIC_COUNT; i++) {
      float pAmp = measureAmplitudePin(MIC_PINS[i]);
      float pDb = estimateDbPin(i, pAmp);
      if (!smoothInitPin[i]) {
        dbSmoothPin[i] = pDb;
        smoothInitPin[i] = true;
      } else {
        dbSmoothPin[i] = SMOOTHING_ALPHA * pDb + (1.0f - SMOOTHING_ALPHA) * dbSmoothPin[i];
      }
      sumDb += dbSmoothPin[i];
    }
    lastDbRaw = sumDb / (float)MIC_COUNT;
    if (!smoothInit) {
      dbSmooth = lastDbRaw;
      smoothInit = true;
    } else {
      dbSmooth = SMOOTHING_ALPHA * lastDbRaw + (1.0f - SMOOTHING_ALPHA) * dbSmooth;
    }
  }

  if (now - lastPollMs >= POLL_INTERVAL_MS) {
    lastPollMs = now;
    sendDbToServer(lastDbRaw, dbSmooth);
  }
}