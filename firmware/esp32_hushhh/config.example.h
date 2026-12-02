#pragma once

// Salin file ini menjadi config.h lalu isi token dari halaman /devices
#define WIFI_SSID        "WIFI_PERPUSTAKAAN"
#define WIFI_PASS        "PASSWORD_WIFI"
#define SERVER_URL       "http://192.168.1.100:5000"  // URL server Flask (tanpa garis miring akhir)
#define DEVICE_TOKEN     "TEMPEL_TOKEN_DARI_HALAMAN_DEVICES"

// Pin 2 Sensor Suara KY-037 (gunakan pin ADC1: 32, 33, 34, 35, 36, 39 agar aman saat WiFi aktif)
#define MIC1_PIN         34
#define MIC2_PIN         35

// Pin Aktuator Fisik LED Indikator (GPIO 2 = LED bawaan ESP32, atau ganti ke pin output lain)
#define LED_ACTUATOR_PIN 2

// Kalibrasi offset dB & interval polling ke server (1000 ms = 1 detik)
#define DB_OFFSET        95.0f
#define POLL_INTERVAL_MS 1000
