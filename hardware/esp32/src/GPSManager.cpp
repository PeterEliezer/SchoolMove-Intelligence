#include "GPSManager.h"

#include "config.h"

GPSManager& GPSManager::instance() {
  static GPSManager manager;
  return manager;
}

void GPSManager::begin() {
  serial_.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  Serial.println("[gps] UART ready; GPS is optional");
}

void GPSManager::loop() {
  while (serial_.available() > 0) {
    if (gps_.encode(static_cast<char>(serial_.read()))) ++sentences_;
  }

  if (gps_.location.isValid() && gps_.location.age() <= GPS_FIX_MAX_AGE_MS) {
    fix_.valid = true;
    fix_.latitude = gps_.location.lat();
    fix_.longitude = gps_.location.lng();
    fix_.accuracy = gps_.hdop.isValid() ? gps_.hdop.hdop() * 5.0 : 0.0;
    fix_.capturedAtMs = millis();
  } else {
    fix_.valid = false;
    uint32_t now = millis();
    if (now - lastLogMs_ > 30000) {
      lastLogMs_ = now;
      Serial.println("[gps] waiting for a valid fix (check antenna and sky view)");
    }
  }
}

GpsFix GPSManager::currentFix() { return fix_; }

bool GPSManager::hasRecentFix() {
  return fix_.valid && (millis() - fix_.capturedAtMs) <= GPS_FIX_MAX_AGE_MS;
}

uint32_t GPSManager::sentences() { return sentences_; }
