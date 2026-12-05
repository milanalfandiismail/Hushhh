# Firmware ESP32 Hushhh (KY-037 ADC1 + LED Aktuator)

Firmware untuk **ESP32** dengan sensor suara analog **KY-037** dan **1x LED Indikator**:
- **Input Sensor (`MIC_PINS[]`):** mendukung 1 atau lebih pin ADC1 (`VP=36`, `VN=39`, `34`, `35`, `32`, `33`).
- **Kalibrasi Serial & NVS:** perintah `cal <dB>` di Serial Monitor (`115200 baud`) menyimpan referensi amplitudo ke NVS (`Preferences`) agar pembacaan `dB` akurat tanpa re-upload kode.
- **Telemetri 1 Detik:** ESP32 menghitung estimasi `db` dan mengirim `{"db", "timestamp", "seq_number", "nonce"}` ke `POST /api/v1/ingest` setiap `POLL_INTERVAL_MS` (1000 ms).
- **Output Aktuator (`LED_ACTUATOR_PIN`):** `GPIO2` mengikuti nilai `led_on` dari respons server (`AUTO` / `ON` / `OFF`).

## Langkah Cepat
1. Salin `config.example.h` menjadi `config.h`.
2. Isi `WIFI_SSID`, `WIFI_PASS`, `SERVER_URL`, `MIC_PINS[]`, dan `DEVICE_TOKEN` (salin dari halaman `/devices`).
3. Buka `esp32_hushhh.ino` di Arduino IDE, pilih board **ESP32 Dev Module**, lalu **Upload**.
4. (Opsional) Kalibrasi via Serial Monitor `115200 baud`: ketik `cal 45` saat kondisi ruangan tenang (atau sesuai referensi sound meter).
