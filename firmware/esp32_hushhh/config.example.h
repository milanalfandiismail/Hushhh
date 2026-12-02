#pragma once

// Salin file ini menjadi config.h lalu isi token dari halaman /devices
#define WIFI_SSID        "WIFI_PERPUSTAKAAN"
#define WIFI_PASS        "PASSWORD_WIFI"
#define SERVER_URL       "http://192.168.1.100:5000"  // URL server Flask (tanpa garis miring akhir)
#define DEVICE_TOKEN     "TEMPEL_TOKEN_DARI_HALAMAN_DEVICES"

// Pin Sensor Suara Analog KY-037 (Dinamis: 1 pin, 2 pin, 3 pin, dst. Gunakan pin ADC1: 32, 33, 34, 35, 36, 39)
const int MIC_PINS[] = {34, 35};
const int MIC_COUNT = sizeof(MIC_PINS) / sizeof(MIC_PINS[0]);

// Pin Aktuator Fisik LED Indikator (GPIO 2 = LED bawaan ESP32, atau ganti ke pin output lain)
#define LED_ACTUATOR_PIN 2

// Jumlah sampel ADC mentah per kirim & jeda pengiriman ke server (1000 ms = 1 detik)
#define SAMPLE_COUNT     64
#define POLL_INTERVAL_MS 1000
