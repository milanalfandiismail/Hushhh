#pragma once

// Salin file ini menjadi config.h lalu isi sesuai perangkat Anda,
// ATAU kosongkan DEVICE_TOKEN untuk mengisi via Web Portal (AP: Hushhh-Setup -> 192.168.4.1)

#define DEFAULT_WIFI_SSID     "WIFI_PERPUSTAKAAN"
#define DEFAULT_WIFI_PASS     "PASSWORD_WIFI"
#define DEFAULT_SERVER_URL    "http://192.168.1.100:5000"  // Bisa LAN atau https://tunnel.domain.com

#define DEFAULT_DEVICE_ID     "ESP32-R01"
#define DEFAULT_ROOM_ID       1
#define DEFAULT_DEVICE_TOKEN  ""  // Tempel token dari halaman /devices (ikon mata -> Salin)

// Pilihan sensor: 1 = INMP441 (I2S Digital), 0 = Analog Mic (KY-037 / MAX9814 via ADC)
#define DEFAULT_SENSOR_I2S    1
#define I2S_WS_PIN            25
#define I2S_SD_PIN            33
#define I2S_SCK_PIN           32
#define ANALOG_MIC_PIN        34

// Offset kalibrasi dBA (sesuaikan dengan Sound Level Meter)
#define DEFAULT_DB_OFFSET     95.0f
#define SAMPLE_INTERVAL_MS    3000
