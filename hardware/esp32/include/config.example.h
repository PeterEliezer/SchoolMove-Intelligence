// Copy this file to `include/config.h` and fill in your own values.
// `config.h` is git-ignored, so Wi-Fi passwords, device tokens and phone
// numbers never reach the repository.
//
// Never commit real credentials. Provision the device first (administrator API
// or provisioning key) and paste the one-time `smd_...` token below.
// See documentation/hardware/README.md for the full wiring and setup guide.

#pragma once

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------
// The ESP32 only supports 2.4 GHz Wi-Fi networks. The unit joins the school's
// Wi-Fi router (or a phone hotspot) with the credentials below; the router is
// only used to reach Node-RED on the LAN.
#define WIFI_SSID "your-wifi-name"
#define WIFI_PASSWORD "your-wifi-password"
// A connect attempt that produces neither success nor an explicit failure is
// abandoned after this long; failed attempts retry with exponential backoff.
#define WIFI_ATTEMPT_TIMEOUT_MS 20000UL
#define WIFI_MAX_RETRY_DELAY_MS 60000UL

// Node-RED is the only HTTP endpoint the vehicle unit talks to. Node-RED then
// forwards device traffic to the FastAPI backend and runs the automation flows.
// Use your PC/server LAN IP, never 127.0.0.1, because the board resolves the
// address itself. The path must match the Node-RED HTTP-in prefix.
// Local example: "http://192.168.1.10:1880/schoolmove"
#define NODERED_BASE_URL "http://192.168.1.10:1880/schoolmove"

// Optional direct backend URL. Leave empty to force all traffic through
// Node-RED (recommended and the default for this firmware).
#define BACKEND_FALLBACK_URL ""

// ---------------------------------------------------------------------------
// Device identity
// ---------------------------------------------------------------------------
// Must match the device_id used at registration.
#define DEVICE_ID "ESP32-BUS-001"
// Token returned once by POST /api/devices/register.
#define DEVICE_TOKEN "smd_replace_with_your_device_token"
#define FIRMWARE_VERSION "2.0.0"

// ---------------------------------------------------------------------------
// RC522 RFID reader (SPI)
// ---------------------------------------------------------------------------
// RC522 SDA/SS -> GPIO5, RST -> GPIO4, SCK -> GPIO25, MISO -> GPIO33,
// MOSI -> GPIO32, VCC 3.3 V, GND common.
#define RFID_SS_PIN 5
#define RFID_RST_PIN 4
#define RFID_SCK_PIN 25
#define RFID_MISO_PIN 33
#define RFID_MOSI_PIN 32

// ---------------------------------------------------------------------------
// GPS module (NEO-6M, UART2)
// ---------------------------------------------------------------------------
// NEO-6M TX -> ESP32 GPIO16 (UART2 RX)
// NEO-6M RX -> ESP32 GPIO17 (UART2 TX, optional)
// GPS is optional: the firmware records events with gps_valid=false when no
// fix is available. VCC 3.3 V (many breakouts accept 5 V), GND common.
#define GPS_RX_PIN 16
#define GPS_TX_PIN 17
#define GPS_BAUD 9600
#define GPS_FIX_MAX_AGE_MS 15000UL

// ---------------------------------------------------------------------------
// SIM800L GSM module (UART1) - SMS only, independent of Wi-Fi/HTTP
// ---------------------------------------------------------------------------
// SIM800L TX -> ESP32 GPIO26 (UART1 RX)
// SIM800L RX -> ESP32 GPIO27 (UART1 TX)
// Power the SIM800L from a separate 3.7-4.2 V supply that can deliver 2 A
// peaks, with a common ground. Do not power it from the ESP32 3.3 V pin.
#define GSM_RX_PIN 26
#define GSM_TX_PIN 27
#define GSM_BAUD 9600
// SMS goes to the student's primary guardian (parent) only. School
// administrators use the dashboard; they are not sent SMS by the unit.
#define ENABLE_GSM_SMS 1
// Prefix added to local numbers such as 0788123456.
#define SMS_COUNTRY_CODE "+250"

// ---------------------------------------------------------------------------
// 16x2 I2C LCD (PCF8574 backpack) at address 0x27.
// ---------------------------------------------------------------------------
#define LCD_SDA_PIN 21
#define LCD_SCL_PIN 22
#define LCD_I2C_ADDRESS 0x27
#define LCD_COLUMNS 16
#define LCD_ROWS 2

// ---------------------------------------------------------------------------
// LEDs, buzzers and the trip button
// ---------------------------------------------------------------------------
// The brief specifies three LEDs per colour. The board exposes one GPIO per
// colour, so wire the three same-colour LEDs in parallel (each with its own
// current-limiting resistor) to that GPIO.
#define LED_GREEN_PIN 13
#define LED_RED_PIN 14
#define LED_YELLOW_PIN 18

// Active buzzer on GPIO19. A second buzzer may mirror the same signal on
// GPIO23; leave it disconnected if only one buzzer is fitted.
#define BUZZER_PIN 19
#define BUZZER_ALT_PIN 23
#define BUZZER_ACTIVE_HIGH 1

// GPIO34 is input-only and has no internal pull-up/pull-down. Fit an external
// 10 kOhm pull-down so the pin reads LOW when the button is released.
#define BUTTON_PIN 34
#define BUTTON_ACTIVE_HIGH 1
#define BUTTON_DEBOUNCE_MS 40UL

// ---------------------------------------------------------------------------
// Behaviour
// ---------------------------------------------------------------------------
#define GPS_SEND_INTERVAL_MS 10000UL     // report a fix to Node-RED this often
#define HEARTBEAT_INTERVAL_MS 30000UL
#define ROSTER_REFRESH_MS 900000UL        // 15 minutes
#define RFID_RESCAN_COOLDOWN_MS 3000UL    // same card returns within 3 s
#define HTTP_TIMEOUT_MS 8000UL
#define OFFLINE_EVENT_LIMIT 1000          // refuse new events above this
#define OFFLINE_SMS_LIMIT 200
#define LOCAL_UTC_OFFSET_MINUTES 120      // Rwanda (CAT, UTC+2)

// Set to 1 only when a real CA certificate is installed. For local HTTP this
// is irrelevant. For hosted HTTPS, prefer pinning the backend/Node-RED CA.
#define ALLOW_INSECURE_TLS 1
