#pragma once

// Konfigurasi WiFi & Server Flask Hushhh (salin ke config.h sebelum upload)
#define WIFI_SSID        "YOUR_WIFI_SSID"
#define WIFI_PASS        "YOUR_WIFI_PASSWORD"
#define SERVER_URL       "http://YOUR_SERVER_IP:5000"  // URL server Flask (tanpa garis miring akhir)
#define DEVICE_TOKEN     "YOUR_DEVICE_TOKEN"

// Pin Sensor Suara Analog KY-037 (WAJIB pin ADC1 murni ESP32: VP=36, VN=39, 34, 35, 32, 33)
// JANGAN pakai pin digital (PIN_DO) untuk pengukuran dB/amplitudo karena hanya bernilai 0/1.
const int MIC_PINS[] = {36}; // Contoh multi-pin analog: {36, 39, 34}
const int MIC_COUNT = sizeof(MIC_PINS) / sizeof(MIC_PINS[0]);

// Pin Aktuator Fisik LED Indikator (GPIO 2 = LED bawaan ESP32, atau ganti ke pin output lain)
#define LED_ACTUATOR_PIN 2

// Parameter Sampling, Smoothing & Interval Kirim ke Server (1000 ms = 1 detik)
#define SAMPLE_COUNT     300
#define SMOOTHING_ALPHA  0.15f
#define POLL_INTERVAL_MS 1000

// Konfigurasi Speaker TTS Dinamis (0=OFF, 1=Internal DAC GPIO 25/26, 2=I2S Amp MAX98357A)
#define SPEAKER_MODE       0
#define SPEAKER_DAC_PIN    25
#define SPEAKER_I2S_BCLK   26
#define SPEAKER_I2S_LRC    25
#define SPEAKER_I2S_DOUT   22
