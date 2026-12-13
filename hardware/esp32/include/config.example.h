// Copy this file to `include/config.h` and fill in your values.
// `config.h` is git-ignored so Wi-Fi and device credentials stay local.
//
// Provision the device first (administrator API or provisioning key) and paste
// the one-time `smd_...` token below. See documentation/hardware/README.md.

#pragma once

// ---------- Network ----------
// Home/school Wi-Fi. The ESP32 only supports 2.4 GHz networks.
#define WIFI_SSID "your-wifi-name"
#define WIFI_PASSWORD "your-wifi-password"

// Backend base URL, no trailing slash.
// Local development, same network as this computer (use your PC's LAN IP):
//   "http://192.168.1.10:8000"
// Hosted Render backend (HTTPS; the firmware uses setInsecure for the pilot):
//   "https://schoolmove-api.onrender.com"
#define API_BASE_URL "http://192.168.1.10:8000"

// ---------- Device identity ----------
// Must match the device_id used at registration.
#define DEVICE_ID "ESP32-BUS-001"
// Token returned once by POST /api/devices/register.
#define DEVICE_TOKEN "smd_replace_with_your_device_token"
#define FIRMWARE_VERSION "0.1.0"

// ---------- AS608 fingerprint sensor ----------
// Sensor TX -> ESP32 GPIO16 (UART1 RX)
// Sensor RX -> ESP32 GPIO17 (UART1 TX)
// VCC 3.3V, GND common. Logic is 3.3 V.
#define FP_RX_PIN 16
#define FP_TX_PIN 17
#define FP_BAUD 57600

// ---------- GPS module (NEO-6M / NEO-8M) ----------
// GPS TX -> ESP32 GPIO4 (UART2 RX)
// GPS RX -> ESP32 GPIO5 (UART2 TX, optional)
// VCC 3.3V (many breakouts accept 5 V), GND common.
#define GPS_RX_PIN 4
#define GPS_TX_PIN 5
#define GPS_BAUD 9600

// ---------- Behaviour ----------
#define STATUS_LED_PIN 2
#define GPS_SEND_INTERVAL_MS 10000UL
#define GPS_BUFFER_SIZE 20
#define FINGERPRINT_COOLDOWN_MS 4000UL
