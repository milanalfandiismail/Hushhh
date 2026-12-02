# Firmware ESP32 Hushhh (2x KY-037 + LED Indikator)

## Cara Pakai Cepat
1. Salin `config.example.h` menjadi `config.h`.
2. Isi `WIFI_SSID`, `WIFI_PASS`, `SERVER_URL`, dan `DEVICE_TOKEN` (salin dari halaman `/devices` -> ikon mata). Tidak perlu mengisi `device_id` atau `room_id` karena server otomatis mengenalinya dari token.
3. Upload `esp32_hushhh.ino` ke ESP32.

## Pinout Default (Bisa Diganti di `config.h`)
- **Sensor KY-037 #1:** `A0 -> GPIO34`, `VCC -> 3.3V`, `GND -> GND`
- **Sensor KY-037 #2:** `A0 -> GPIO35`, `VCC -> 3.3V`, `GND -> GND`
- **Aktuator LED Indikator:** `GPIO2` (LED bawaan ESP32, atau ganti `LED_ACTUATOR_PIN` ke pin output lain)
