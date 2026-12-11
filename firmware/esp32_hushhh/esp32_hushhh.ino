#include <WiFi.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <math.h>
#include <time.h>
#include "config.h"

#ifndef SPEAKER_MODE
#define SPEAKER_MODE 0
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

void playTtsFromServer(const String& ttsPath) {
#if SPEAKER_MODE == 0
  Serial.printf("[SPEAKER] TTS diterima (%s), tetapi speaker nonaktif (SPEAKER_MODE=0)\n", ttsPath.c_str());
  return;
#else
  if (ttsPath.length() == 0) {
    Serial.println("[TTS] URL TTS kosong, dibatalkan.");
    return;
  }

  String fullUrl = String(SERVER_URL) + ttsPath;
  Serial.printf("[TTS] Mengambil audio dari: %s\n", fullUrl.c_str());

  HTTPClient ttsHttp;
  if (!ttsHttp.begin(fullUrl)) {
    Serial.println("[TTS] Gagal init HTTPClient");
    return;
  }
  ttsHttp.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int code = ttsHttp.GET();
  if (code != 200) {
    Serial.printf("[TTS] HTTP gagal ambil audio (code=%d): %s\n",
                  code, ttsHttp.errorToString(code).c_str());
    ttsHttp.end();
    return;
  }

  WiFiClient* stream = ttsHttp.getStreamPtr();
  int totalLen = ttsHttp.getSize();
  Serial.printf("[TTS] HTTP 200 OK | Ukuran stream: %d bytes\n", totalLen);

  uint8_t hdr[44];
  int got = 0;
  unsigned long waitStart = millis();
  while (got < 44 && (millis() - waitStart) < 3000) {
    int avail = stream->available();
    if (avail > 0) {
      int r = stream->readBytes(hdr + got, 44 - got);
      got += r;
    } else if (!ttsHttp.connected()) {
      break;
    } else {
      delay(1);
    }
  }
  if (got < 44 || hdr[0] != 'R' || hdr[1] != 'I' || hdr[2] != 'F' || hdr[3] != 'F') {
    Serial.printf("[TTS] Header WAV tidak valid (terbaca=%d bytes)\n", got);
    ttsHttp.end();
    return;
  }

  uint32_t sampleRate = (uint32_t)hdr[24] | ((uint32_t)hdr[25] << 8) | ((uint32_t)hdr[26] << 16) | ((uint32_t)hdr[27] << 24);
  if (sampleRate < 8000 || sampleRate > 48000) sampleRate = 16000;
  uint16_t numChannels = (uint16_t)hdr[22] | ((uint16_t)hdr[23] << 8);
  uint16_t bitsPerSample = (uint16_t)hdr[34] | ((uint16_t)hdr[35] << 8);
  Serial.printf("[TTS] WAV Header valid | SampleRate=%lu Hz | Ch=%u | Bits=%u\n",
                (unsigned long)sampleRate, numChannels, bitsPerSample);

  if (bitsPerSample != 16) {
    Serial.print("[TTS] Unsupported bits=");
    Serial.println(bitsPerSample);
    ttsHttp.end();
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
      ttsHttp.end();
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
      ttsHttp.end();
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
  Serial.println("[SPEAKER] Memulai pemutaran audio I2S...");
#endif

  uint8_t buf[512];
  uint32_t usPerSample = 1000000UL / sampleRate;
  int remaining = (totalLen > 44) ? (totalLen - 44) : 0x7fffffff;
  size_t totalPlayedBytes = 0;
  unsigned long lastDataMs = millis();

  while (remaining > 0 && (millis() - lastDataMs) < 2000) {
    int avail = stream->available();
    if (avail > 0) {
      int toRead = avail < (int)sizeof(buf) ? avail : (int)sizeof(buf);
      if (toRead > remaining) toRead = remaining;
      int n = stream->readBytes(buf, toRead);
      if (n <= 0) break;
      remaining -= n;
      totalPlayedBytes += n;
      lastDataMs = millis();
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
    } else if (!ttsHttp.connected()) {
      break;
    } else {
      delay(1);
    }
  }

  bool timedOut = (remaining > 0 && (millis() - lastDataMs) >= 2000);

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
  ttsHttp.end();

  if (timedOut) {
    Serial.printf("[TTS] Selesai dengan timeout stream (%u bytes diputar) dari %s\n",
                  (unsigned int)totalPlayedBytes, ttsPath.c_str());
  } else {
    Serial.printf("[TTS] Selesai putar %s (Total=%u bytes)\n",
                  ttsPath.c_str(), (unsigned int)totalPlayedBytes);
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
      http.end();
      if (ttsUrl.length() > 0) {
        Serial.printf("[TTS] Menerima tts_url dari server: %s\n", ttsUrl.c_str());
        playTtsFromServer(ttsUrl);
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