# Firmware ESP32 Hushhh (Dinamis)

## Cara Pakai Cepat (2 Opsi)
1. **Via Web Portal (Tanpa Edit Kode Ulang):**
   - Flash `esp32_hushhh.ino` ke ESP32.
   - Karena `DEFAULT_DEVICE_TOKEN` kosong (atau tahan tombol **BOOT / GPIO 0** selama 3 detik), ESP32 otomatis membuka WiFi AP **`Hushhh-Setup`**.
   - Hubungkan HP/Laptop ke `Hushhh-Setup`, buka `http://192.168.4.1`, isi WiFi, Server URL, Device ID, Room ID, dan **Bearer Token** (ambil dari halaman `/devices` -> ikon mata -> Salin), lalu klik **Simpan & Restart**.
2. **Via `config.h` (Hardcode Awal):**
   - Salin `config.example.h` menjadi `config.h`, isi WiFi, Server URL, Device ID, Room ID, dan Token, lalu flash.

## Pinout Default
- **INMP441 (I2S):** `WS=GPIO25`, `SD=GPIO33`, `SCK=GPIO32`, `VDD=3.3V`, `GND=GND`, `L/R=GND`
- **Analog Mic (KY-037 / MAX9814):** `OUT=GPIO34`, `VCC=3.3V`, `GND=GND` (set `Sensor = 0`)
