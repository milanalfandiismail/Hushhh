# Firmware ESP32 Hushhh (KY-037 ADC1 + LED Aktuator)

Firmware untuk **ESP32** dengan sensor suara analog **KY  -037** dan **1x LED Indikator**:
- **Input Multi-Sensor (`MIC_PINS[]`):** mendukung 1 hingga N pin sensor secara dinamis; tiap sensor dibaca dan dikirim rinciannya (`sensors[]`), lalu dirata-ratakan di server.
- **Kalibrasi Remote Web & Serial (NVS):** bisa dikalibrasi langsung dari halaman `/devices` di dashboard (`cal_target_db` dikirim lewat response `/api/v1/ingest`) atau lewat perintah `cal <dB>` di Serial Monitor (`115200 baud`), lalu disimpan permanen ke NVS (`Preferences`).
- **Telemetri 1 Detik:** ESP32 menghitung estimasi dB per sensor dan mengirim `{"db", "sensors", "timestamp", "seq_number", "nonce"}` ke `POST /api/v1/ingest` setiap `POLL_INTERVAL_MS` (1000 ms).
- **Output Aktuator (`LED_ACTUATOR_PIN`):** `GPIO2` mengikuti nilai `led_on` dari respons server (`AUTO` / `ON` / `OFF`).

## Langkah Cepat
1. Salin `config.example.h` menjadi `config.h`.
2. Isi `WIFI_SSID`, `WIFI_PASS`, `SERVER_URL`, `MIC_PINS[]`, dan `DEVICE_TOKEN` (salin dari halaman `/devices`).
3. Buka `esp32_hushhh.ino` di Arduino IDE, pilih board **ESP32 Dev Module**, lalu **Upload**.
4. (Opsional) Kalibrasi via Serial Monitor `115200 baud`: ketik `cal 45` saat kondisi ruangan tenang (atau sesuai referensi sound meter).
