# Firmware ESP32 Hushhh (Multi-Sensor KY-037 ADC1 + LED & Speaker TTS I2S)

Firmware untuk **ESP32** dengan multi-sensor suara analog **KY-037** (`ADC1`), **LED indikator bawaan** (`GPIO 2`), dan **pemutar audio TTS WAV** (`DAC` / `I2S MAX98357A` dengan cache LittleFS):
- **Input Multi-Sensor (`MIC_PINS[]`):** mendukung 1 hingga N pin ADC1 secara dinamis (disarankan minimal 2 sensor, mis. `{36, 39}`). Sampling berjalan tiap `50 ms` dengan EMA (`SMOOTHING_ALPHA = 0.15`), lalu dirata-ratakan dan disimpan rinciannya (`sensors[]`) di server.
- **Kalibrasi Remote Web & Serial (NVS):** dapat dikalibrasi dari halaman `/devices` (`cal_target_db` via respons `/api/v1/ingest`) atau perintah `cal <dB>` di Serial Monitor (`115200 baud`), lalu disimpan permanen ke NVS (`Preferences`).
- **Telemetri 1 Detik:** ESP32 menyinkronkan waktu UTC via NTP (fallback `GET /api/v1/time`) dan mengirim `{"timestamp", "seq_number", "nonce", "db", "latency_ms", "sensors"}` ke `POST /api/v1/ingest` setiap `POLL_INTERVAL_MS` (`1000 ms`).
- **Output Aktuator LED (`LED_ACTUATOR_PIN`):** `GPIO 2` (LED bawaan ESP32) mengikuti `led_on` dari respons server (`AUTO` / `ON` / `OFF`).
- **Output Aktuator Speaker TTS (`SPEAKER_MODE`):** mendukung mode `0` (OFF), `1` (Internal DAC `GPIO 25`), dan `2` (I2S Amplifier `MAX98357A`: `BCLK=26`, `LRC=25`, `DOUT=22`). File WAV diunduh dari `/api/v1/tts/<tts_id>` ke LittleFS (download-then-play; cache `/tts_<key>.wav` maks 4 file untuk pesan alert default, `/tts_temp.wav` dihapus setelah diputar).

## Mapping Pin Standar (2 Sensor + LED Bawaan + Speaker I2S)
- **KY-037 #1**: `AO -> GPIO 36 (VP)`, `VCC -> 3V3`, `GND -> GND`
- **KY-037 #2**: `AO -> GPIO 39 (VN)`, `VCC -> 3V3`, `GND -> GND`
- **LED Indikator**: `GPIO 2` (LED bawaan ESP32)
- **MAX98357A (`SPEAKER_MODE = 2`)**: `BCLK -> GPIO 26`, `LRC -> GPIO 25`, `DIN -> GPIO 22`, `VIN -> 5V/3V3`, `GND -> GND`

## Langkah Cepat
1. Salin `config.example.h` menjadi `config.h`.
2. Isi `WIFI_SSID`, `WIFI_PASS`, `SERVER_URL`, `MIC_PINS[]` (mis. `{36, 39}`), `SPEAKER_MODE` (mis. `2`), dan `DEVICE_TOKEN` (salin dari halaman `/devices`).
3. Buka `esp32_hushhh.ino` di Arduino IDE, pilih board **ESP32 Dev Module**, lalu **Upload**.
4. (Opsional) Kalibrasi via Serial Monitor `115200 baud`: ketik `cal 45` saat kondisi ruangan tenang (atau sesuai referensi sound meter).

