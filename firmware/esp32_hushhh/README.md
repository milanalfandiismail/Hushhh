# Firmware ESP32 Hushhh (2x KY-037 + 1x LED Indikator, 100% Server-Centric)

Firmware ringkas untuk **ESP32**:
- **ESP32 (Thin Client):** hanya membaca sampel ADC mentah `0..4095` dari **2x KY-037** (`GPIO34` & `GPIO35`) dan menyalakan/mematikan **1x LED Indikator** (`GPIO2`) sesuai perintah `led_on` dari server.
- **Server Flask:** mengerjakan seluruh validasi, konversi dB (`Offset dB` per device di `/devices`), rata-rata, `Leq 30s`, Telegram alert, dan keputusan `AUTO` / `ON` / `OFF`.

## Langkah Cepat
1. Salin `config.example.h` menjadi `config.h`.
2. Isi `WIFI_SSID`, `WIFI_PASS`, `SERVER_URL`, dan `DEVICE_TOKEN` (salin dari halaman `/devices`).
3. Buka `esp32_hushhh.ino` di Arduino IDE, pilih board **ESP32 Dev Module**, lalu **Upload**.
