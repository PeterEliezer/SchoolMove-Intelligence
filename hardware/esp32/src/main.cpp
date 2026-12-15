/*
 * SchoolMove Intelligence - ESP32 vehicle unit (RFID only)
 *
 * Architecture:
 *   RC522 -> AttendanceManager -> TripManager (local safety)
 *                              -> StorageManager (durable event queue)
 *                              -> NotificationManager -> GSM SMS queue
 *
 *   Network task (core 0): WiFiManager -> NodeRedManager -> Node-RED -> FastAPI
 *   GSM task    (core 0): GSMSmsManager -> SIM800L SMS only
 *   Main loop   (core 1): RFID, button, GPS parsing, LCD, LEDs, buzzer
 *
 * The physical button only starts or completes a trip. It never switches
 * between "boarding" and "drop-off" modes; the direction is inferred from the
 * student's local onboard state.
 *
 * The unit never blocks on the network: if the router or Node-RED is down, a
 * trip starts locally with a provisional id and is bound to the backend trip
 * id on the next successful sync (queued events are re-keyed then).
 */

#include <Arduino.h>
#include <time.h>

#include "AlertManager.h"
#include "AttendanceManager.h"
#include "GPSManager.h"
#include "GSMSmsManager.h"
#include "LcdManager.h"
#include "NodeRedManager.h"
#include "NotificationManager.h"
#include "RfidManager.h"
#include "StorageManager.h"
#include "TripManager.h"
#include "WiFiManager.h"
#include "config.h"

namespace {

bool buttonRaw = false;
bool buttonStable = false;
uint32_t buttonRawChangedMs = 0;
uint32_t buttonPressedMs = 0;
uint32_t lastBackgroundMs = 0;

void networkTask(void* context) {
  (void)context;
  for (;;) {
    WiFiManager::instance().loop();
    if (WiFiManager::connected()) {
      NodeRedManager::instance().loop();
    }
    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

void gsmTask(void* context) {
  (void)context;
  for (;;) {
    GSMSmsManager::instance().loop();
    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

void setBackgroundLed() {
  bool wifi = WiFiManager::connected();
  TripState state = TripManager::instance().state();
  AlertLevel level = AlertLevel::INFO;
  if (!wifi && state != TripState::IDLE) level = AlertLevel::ERROR;
  else if (!wifi) level = AlertLevel::WARNING;
  else if (state == TripState::CLOSING) level = AlertLevel::WARNING;
  else if (state == TripState::ACTIVE) level = AlertLevel::SUCCESS;
  AlertManager::instance().setBackground(level);
}

void handleButtonPress() {
  if (TripManager::instance().startPending() || TripManager::instance().completePending()) {
    AlertManager::instance().trigger(AlertLevel::WARNING, "Please wait", 2000);
    return;
  }

  if (TripManager::instance().isClosing()) {
    AlertManager::instance().trigger(AlertLevel::WARNING, "Sync pending", 4000);
    return;
  }

  if (!TripManager::instance().isActive()) {
    if (WiFiManager::connected()) {
      TripManager::instance().setStartPending(true);
      AlertManager::instance().trigger(AlertLevel::INFO, "Starting trip...", 3000);
    } else {
      // Record the trip locally; it binds to the backend trip id on reconnect.
      TripManager::instance().startLocal();
      AlertManager::instance().trigger(AlertLevel::WARNING, "Offline trip started", 4000);
    }
    return;
  }

  int remaining = TripManager::instance().onboardCount();
  if (remaining > 0) {
    AlertManager::instance().trigger(
        AlertLevel::ERROR, String(remaining) + " still onboard", 5000);
    return;
  }

  if (WiFiManager::connected() && TripManager::instance().bound()) {
    TripManager::instance().setCompletePending(true);
    AlertManager::instance().trigger(AlertLevel::INFO, "Completing trip...", 3000);
  } else {
    TripManager::instance().queueCompletion();
    AlertManager::instance().trigger(AlertLevel::WARNING, "Trip ended; sync pending", 4000);
  }
}

void pollButton() {
  bool raw = false;
#if BUTTON_ACTIVE_HIGH
  raw = digitalRead(BUTTON_PIN) == HIGH;
#else
  raw = digitalRead(BUTTON_PIN) == LOW;
#endif

  uint32_t now = millis();
  if (raw != buttonRaw) {
    buttonRaw = raw;
    buttonRawChangedMs = now;
  }

  if (now - buttonRawChangedMs < BUTTON_DEBOUNCE_MS || raw == buttonStable) {
    return;
  }

  buttonStable = raw;
  if (buttonStable) {
    buttonPressedMs = now;
    return;
  }

  // A press must last long enough to reject electrical noise.
  if (now - buttonPressedMs >= 50) {
    handleButtonPress();
  }
}

void setupPins() {
  pinMode(BUTTON_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
#ifdef BUZZER_ALT_PIN
  pinMode(BUZZER_ALT_PIN, OUTPUT);
  digitalWrite(BUZZER_ALT_PIN, LOW);
#endif
}

}  // namespace

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("SchoolMove Intelligence vehicle unit (RFID)");
  Serial.printf("device=%s firmware=%s\n", DEVICE_ID, FIRMWARE_VERSION);

  setupPins();
  AlertManager::instance().begin();
  LcdManager::instance().begin();

  if (!StorageManager::instance().begin()) {
    AlertManager::instance().trigger(AlertLevel::ERROR, "Storage unavailable", 8000);
  }

  TripManager::instance().begin();
  AttendanceManager::instance().begin();
  NotificationManager::instance().begin();

  GPSManager::instance().begin();
  RfidManager::instance().begin();
  WiFiManager::instance().begin();
  GSMSmsManager::instance().begin();

  configTime(0, 0, "pool.ntp.org", "time.nist.gov");

  BaseType_t netCreated = xTaskCreatePinnedToCore(
      networkTask, "net", 24576, nullptr, 1, nullptr, 0);
  BaseType_t gsmCreated = xTaskCreatePinnedToCore(
      gsmTask, "gsm", 8192, nullptr, 1, nullptr, 0);
  if (netCreated != pdPASS || gsmCreated != pdPASS) {
    AlertManager::instance().trigger(AlertLevel::ERROR, "Task start failed", 8000);
  }

  AlertManager::instance().trigger(AlertLevel::INFO, "Unit ready", 3000);
}

void loop() {
  GPSManager::instance().loop();
  RfidManager::instance().loop();
  pollButton();
  LcdManager::instance().loop();
  AlertManager::instance().loop();

  uint32_t now = millis();
  if (now - lastBackgroundMs > 1000) {
    lastBackgroundMs = now;
    setBackgroundLed();
  }

  delay(10);
}
