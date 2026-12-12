#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <math.h>
#include <time.h>
#include "config.h"

#ifndef SPEAKER_MODE
#define SPEAKER_MODE 0
#endif

#if SPEAKER_MODE != 0
  #include <LittleFS.h>
  bool ttsFsReady = false;
#endif

#if SPEAKER_MODE == 2
  #if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
    #include <driver/i2s_std.h>
  #else
    #include <driver/i2s.h>
  #endif
#endif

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

  WiFiClientSecure secClient;
  secClient.setInsecure();

  HTTPClient http;
  bool success = false;

  if (http.begin(secClient, String(SERVER_URL) + "/api/v1/time")) {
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

void playWavFromLittleFS(const String& localPath) {
#if SPEAKER_MODE == 0
  return;
#else
  File f = LittleFS.open(localPath, "r");
  if (!f) {
    Serial.printf("[TTS] Gagal membuka file lokal: %s\n", localPath.c_str());
    return;
  }

  uint8_t hdr[44];
  size_t got = f.read(hdr, 44);
  if (got < 44 || hdr[0] != 'R' || hdr[1] != 'I' || hdr[2] != 'F' || hdr[3] != 'F') {
    Serial.printf("[TTS] Header WAV lokal tidak valid (%u bytes): %s\n", (unsigned int)got, localPath.c_str());
    f.close();
    LittleFS.remove(localPath);
    return;
  }

  uint32_t sampleRate = (uint32_t)hdr[24] | ((uint32_t)hdr[25] << 8) | ((uint32_t)hdr[26] << 16) | ((uint32_t)hdr[27] << 24);
  if (sampleRate < 8000 || sampleRate > 48000) sampleRate = 16000;
  uint16_t numChannels = (uint16_t)hdr[22] | ((uint16_t)hdr[23] << 8);
  uint16_t bitsPerSample = (uint16_t)hdr[34] | ((uint16_t)hdr[35] << 8);
  Serial.printf("[TTS] Memutar %s | SampleRate=%lu Hz | Ch=%u | Bits=%u\n",
                localPath.c_str(), (unsigned long)sampleRate, numChannels, bitsPerSample);

  if (bitsPerSample != 16) {
    Serial.printf("[TTS] Unsupported bits=%u\n", bitsPerSample);
    f.close();
    return;
  }

#if SPEAKER_MODE == 1
  Serial.printf("[SPEAKER] Memulai output DAC pada pin %d...\n", SPEAKER_DAC_PIN);
#elif SPEAKER_MODE == 2
  Serial.printf("[SPEAKER] Inisialisasi I2S (BCLK=%d, LRC=%d, DOUT=%d) @ %lu Hz...\n",
                SPEAKER_I2S_BCLK, SPEAKER_I2S_LRC, SPEAKER_I2S_DOUT, (unsigned long)sampleRate);

  #if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
    i2s_chan_handle_t tx_handle = NULL;
    i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
    chan_cfg.auto_clear = true;
    if (i2s_new_channel(&chan_cfg, &tx_handle, NULL) != ESP_OK) {
      Serial.println("[SPEAKER] Gagal membuat channel I2S baru!");
      f.close();
      return;
    }

    i2s_slot_mode_t slotMode = (numChannels == 2) ? I2S_SLOT_MODE_STEREO : I2S_SLOT_MODE_MONO;
    i2s_std_config_t std_cfg = {
      .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(sampleRate),
      .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, slotMode),
      .gpio_cfg = {
        .mclk = I2S_GPIO_UNUSED,
        .bclk = (gpio_num_t)SPEAKER_I2S_BCLK,
        .ws = (gpio_num_t)SPEAKER_I2S_LRC,
        .dout = (gpio_num_t)SPEAKER_I2S_DOUT,
        .din = I2S_GPIO_UNUSED,
        .invert_flags = {
          .mclk_inv = false,
          .bclk_inv = false,
          .ws_inv = false,
        },
      },
    };
    if (i2s_channel_init_std_mode(tx_handle, &std_cfg) != ESP_OK ||
        i2s_channel_enable(tx_handle) != ESP_OK) {
      Serial.println("[SPEAKER] Gagal init/enable channel I2S!");
      i2s_del_channel(tx_handle);
      f.close();
      return;
    }
  #else
    i2s_config_t i2s_cfg = {
      .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_TX),
      .sample_rate = sampleRate,
      .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT,
      .channel_format = (numChannels == 2) ? I2S_CHANNEL_FMT_RIGHT_LEFT : I2S_CHANNEL_FMT_ONLY_LEFT,
      .communication_format = I2S_COMM_FORMAT_STAND_I2S,
      .intr_alloc_flags = 0,
      .dma_buf_count = 8,
      .dma_buf_len = 256,
      .use_apll = false,
      .tx_desc_auto_clear = true
    };
    i2s_pin_config_t pin_cfg = {
      .bck_io_num = SPEAKER_I2S_BCLK,
      .ws_io_num = SPEAKER_I2S_LRC,
      .data_out_num = SPEAKER_I2S_DOUT,
      .data_in_num = I2S_PIN_NO_CHANGE
    };
    i2s_driver_install(I2S_NUM_0, &i2s_cfg, 0, NULL);
    i2s_set_pin(I2S_NUM_0, &pin_cfg);
  #endif
  Serial.println("[SPEAKER] Memulai pemutaran audio I2S dari Flash...");
#endif

  uint8_t buf[512];
  uint32_t usPerSample = 1000000UL / sampleRate;
  size_t totalPlayedBytes = 0;

  while (f.available()) {
    int n = f.read(buf, sizeof(buf));
    if (n <= 0) break;
    totalPlayedBytes += n;
#if SPEAKER_MODE == 1
    for (int i = 0; i + 1 < n; i += 2) {
      int16_t s16 = (int16_t)((uint16_t)buf[i] | ((uint16_t)buf[i + 1] << 8));
      uint8_t u8 = (uint8_t)(((int32_t)s16 + 32768) >> 8);
      dacWrite(SPEAKER_DAC_PIN, u8);
      delayMicroseconds(usPerSample);
    }
#elif SPEAKER_MODE == 2
    size_t written = 0;
  #if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
    i2s_channel_write(tx_handle, buf, n, &written, portMAX_DELAY);
  #else
    i2s_write(I2S_NUM_0, buf, n, &written, portMAX_DELAY);
  #endif
#endif
  }

  f.close();

#if SPEAKER_MODE == 1
  dacWrite(SPEAKER_DAC_PIN, 128);
  Serial.println("[SPEAKER] Output DAC selesai (idle=128)");
#elif SPEAKER_MODE == 2
  #if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
    i2s_channel_disable(tx_handle);
    i2s_del_channel(tx_handle);
  #else
    i2s_zero_dma_buffer(I2S_NUM_0);
    i2s_driver_uninstall(I2S_NUM_0);
  #endif
  Serial.println("[SPEAKER] Output I2S selesai & channel dihapus");
#endif

  Serial.printf("[TTS] Selesai putar %s (Total=%u bytes)\n",
                localPath.c_str(), (unsigned int)totalPlayedBytes);
#endif
}

String extractTtsCacheKey(const String& ttsPath) {
  int slashIdx = ttsPath.lastIndexOf('/');
  String fname = (slashIdx >= 0) ? ttsPath.substring(slashIdx + 1) : ttsPath;
  int underIdx = fname.indexOf('_');
  String key = (underIdx > 0) ? fname.substring(0, underIdx) : fname;
  if (key.length() == 0 || key.length() > 24) return "";
  return key;
}

#if SPEAKER_MODE != 0
void pruneTtsCacheIfNeeded(int maxFiles) {
  File root = LittleFS.open("/");
  if (!root || !root.isDirectory()) return;
  int count = 0;
  String oldestName = "";
  File entry = root.openNextFile();
  while (entry) {
    String name = String(entry.name());
    if (!name.startsWith("/")) name = "/" + name;
    if (name.startsWith("/tts_") && name.endsWith(".wav") && name != "/tts_temp.wav") {
      count++;
      if (oldestName.length() == 0) oldestName = name;
    }
    entry.close();
    entry = root.openNextFile();
  }
  root.close();
  if (count >= maxFiles && oldestName.length() > 0) {
    Serial.printf("[TTS-CACHE] Hapus cache lama: %s\n", oldestName.c_str());
    LittleFS.remove(oldestName);
  }
}

bool downloadTtsToFile(const String& ttsPath, const String& localPath) {
  String fullUrl = String(SERVER_URL) + ttsPath;
  Serial.printf("[TTS] Mengunduh audio ke Flash (%s): %s\n", localPath.c_str(), fullUrl.c_str());

  WiFiClientSecure secClient;
  secClient.setInsecure();

  HTTPClient ttsHttp;
  ttsHttp.setTimeout(10000);
  if (!ttsHttp.begin(secClient, fullUrl)) {
    Serial.println("[TTS] Gagal init HTTPClient");
    return false;
  }
  ttsHttp.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int code = ttsHttp.GET();
  if (code != 200) {
    Serial.printf("[TTS] HTTP gagal ambil audio (code=%d): %s\n",
                  code, ttsHttp.errorToString(code).c_str());
    ttsHttp.end();
    return false;
  }

  int totalLen = ttsHttp.getSize();
  WiFiClient* stream = ttsHttp.getStreamPtr();
  if (LittleFS.exists(localPath)) LittleFS.remove(localPath);
  File outFile = LittleFS.open(localPath, "w");
  if (!outFile) {
    Serial.printf("[TTS] Gagal buka file Flash untuk tulis: %s\n", localPath.c_str());
    ttsHttp.end();
    return false;
  }

  uint8_t buf[512];
  size_t downloaded = 0;
  unsigned long lastDataMs = millis();
  while ((totalLen < 0 || (int)downloaded < totalLen) && (millis() - lastDataMs) < 8000) {
    int avail = stream->available();
    if (avail > 0) {
      int toRead = avail < (int)sizeof(buf) ? avail : (int)sizeof(buf);
      int n = stream->readBytes(buf, toRead);
      if (n <= 0) break;
      outFile.write(buf, n);
      downloaded += n;
      lastDataMs = millis();
    } else if (!ttsHttp.connected()) {
      break;
    } else {
      delay(1);
    }
  }

  outFile.close();
  ttsHttp.end();

  bool complete = (downloaded > 44) && (totalLen <= 0 || (int)downloaded >= totalLen);
  if (!complete) {
    Serial.printf("[TTS] Unduhan tidak lengkap (%u/%d bytes), file dihapus.\n",
                  (unsigned int)downloaded, totalLen);
    LittleFS.remove(localPath);
    return false;
  }
  Serial.printf("[TTS] Unduhan selesai (%u bytes) -> %s\n",
                (unsigned int)downloaded, localPath.c_str());
  return true;
}
#endif

void playTtsFromServer(const String& ttsPath, bool cacheable) {
#if SPEAKER_MODE == 0
  Serial.printf("[SPEAKER] TTS diterima (%s), tetapi speaker nonaktif (SPEAKER_MODE=0)\n", ttsPath.c_str());
  return;
#else
  if (ttsPath.length() == 0) {
    Serial.println("[TTS] URL TTS kosong, dibatalkan.");
    return;
  }
  if (!ttsFsReady) {
    Serial.println("[TTS] LittleFS tidak siap, pemutaran dibatalkan.");
    return;
  }

  String key = extractTtsCacheKey(ttsPath);
  bool useCache = cacheable && key.length() > 0;
  String localPath = useCache ? ("/tts_" + key + ".wav") : String("/tts_temp.wav");

  if (useCache && LittleFS.exists(localPath)) {
    File chk = LittleFS.open(localPath, "r");
    size_t sz = chk ? chk.size() : 0;
    if (chk) chk.close();
    if (sz > 44) {
      Serial.printf("[TTS-CACHE] Memutar dari cache lokal (%u bytes): %s\n",
                    (unsigned int)sz, localPath.c_str());
      playWavFromLittleFS(localPath);
      return;
    }
    LittleFS.remove(localPath);
  }

  if (useCache) pruneTtsCacheIfNeeded(4);
  if (!downloadTtsToFile(ttsPath, localPath)) return;

  playWavFromLittleFS(localPath);

  if (!useCache && LittleFS.exists(localPath)) {
    LittleFS.remove(localPath);
    Serial.println("[TTS] File sementara /tts_temp.wav dihapus.");
  }
#endif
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

  WiFiClientSecure secClient;
  secClient.setInsecure();

  HTTPClient http;
  if (http.begin(secClient, String(SERVER_URL) + "/api/v1/ingest")) {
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
      String ttsUrl = "";
      int ttsIdx = body.indexOf("\"tts_url\"");
      if (ttsIdx >= 0) {
        int colonIdx = body.indexOf(':', ttsIdx);
        int q1 = body.indexOf('"', colonIdx + 1);
        int q2 = body.indexOf('"', q1 + 1);
        if (q1 >= 0 && q2 > q1) {
          ttsUrl = body.substring(q1 + 1, q2);
        }
      }
      bool ttsCacheable = (body.indexOf("\"tts_cacheable\":true") >= 0 ||
                           body.indexOf("\"tts_cacheable\": true") >= 0);
      http.end();
      if (ttsUrl.length() > 0) {
        Serial.printf("[TTS] Menerima tts_url dari server (cacheable=%s): %s\n",
                      ttsCacheable ? "YES" : "NO", ttsUrl.c_str());
        playTtsFromServer(ttsUrl, ttsCacheable);
      }
      return;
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
#if SPEAKER_MODE == 0
  Serial.println("[SPEAKER] Mode: OFF (SPEAKER_MODE=0)");
#elif SPEAKER_MODE == 1
  Serial.printf("[SPEAKER] Mode: DAC (Pin %d)\n", SPEAKER_DAC_PIN);
#elif SPEAKER_MODE == 2
  Serial.printf("[SPEAKER] Mode: I2S (BCLK=%d, LRC=%d, DOUT=%d)\n",
                SPEAKER_I2S_BCLK, SPEAKER_I2S_LRC, SPEAKER_I2S_DOUT);
#endif
#if SPEAKER_MODE != 0
  ttsFsReady = LittleFS.begin(true);
  Serial.printf("[TTS-FS] LittleFS %s\n", ttsFsReady ? "SIAP" : "GAGAL");
#endif
  Serial.println("[INFO] Ketik 'cal <dB>' di Serial Monitor untuk kalibrasi (contoh: cal 45)");

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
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