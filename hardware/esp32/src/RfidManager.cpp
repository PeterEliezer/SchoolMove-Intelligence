#include "RfidManager.h"

#include <SPI.h>

#include "AlertManager.h"
#include "AttendanceManager.h"
#include "LcdManager.h"
#include "TripManager.h"
#include "config.h"

RfidManager& RfidManager::instance() {
  static RfidManager manager;
  return manager;
}

void RfidManager::begin() {
  SPI.begin(RFID_SCK_PIN, RFID_MISO_PIN, RFID_MOSI_PIN, RFID_SS_PIN);
  reader_.PCD_Init();
  delay(50);
  byte version = reader_.PCD_ReadRegister(MFRC522::VersionReg);
  if (version == 0x00 || version == 0xFF) {
    ready_ = false;
    Serial.println("[rfid] RC522 not detected; check 3.3 V, SPI wiring and SS/RST");
    AlertManager::instance().trigger(
        AlertLevel::ERROR, "RFID reader missing", 6000);
    return;
  }
  ready_ = true;
  Serial.printf("[rfid] RC522 ready (version 0x%02X)\n", version);
}

bool RfidManager::ready() { return ready_; }

void RfidManager::handleUid(const String& uid) {
  ScanResult result = AttendanceManager::instance().process(uid);
  String message;
  switch (result.status) {
    case ScanStatus::NO_TRIP:
      message = TripManager::instance().isClosing() ? "Trip closing" : "No active trip";
      AlertManager::instance().trigger(AlertLevel::ERROR, message);
      break;
    case ScanStatus::UNKNOWN_CARD: {
      String tail = uid.length() > 4 ? uid.substring(uid.length() - 4) : uid;
      message = "Unknown " + tail;
      AlertManager::instance().trigger(AlertLevel::ERROR, message);
      Serial.printf("[rfid] unknown card %s; authorise it on the dashboard first\n", uid.c_str());
      break;
    }
    case ScanStatus::DUPLICATE:
      AlertManager::instance().trigger(AlertLevel::WARNING, "Card already scanned", 1500);
      break;
    case ScanStatus::BOARDED: {
      message = result.card.displayName() + " in (" + String(result.onboardCount) + ")";
      AlertManager::instance().trigger(AlertLevel::SUCCESS, message);
      break;
    }
    case ScanStatus::EXITED: {
      message = result.card.displayName() + " out (" + String(result.onboardCount) + ")";
      AlertManager::instance().trigger(AlertLevel::SUCCESS, message);
      break;
    }
    case ScanStatus::STORAGE_ERROR:
      AlertManager::instance().trigger(AlertLevel::ERROR, "Storage full: scan rejected", 5000);
      break;
  }
  LcdManager::instance().forceRefresh();
}

void RfidManager::loop() {
  if (!ready_) return;

  uint32_t now = millis();
  if (now - lastPollMs_ < 80) return;
  lastPollMs_ = now;

  bool present = reader_.PICC_IsNewCardPresent();
  if (!present) {
    if (cardLatched_ && now - lastPresentMs_ > 700) {
      cardLatched_ = false;
    }
    return;
  }
  lastPresentMs_ = now;
  if (cardLatched_) return;

  if (!reader_.PICC_ReadCardSerial()) {
    return;
  }
  cardLatched_ = true;

  String uid;
  uid.reserve(reader_.uid.size * 2);
  for (byte i = 0; i < reader_.uid.size; ++i) {
    if (reader_.uid.uidByte[i] < 0x10) uid += '0';
    uid += String(reader_.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();

  reader_.PICC_HaltA();
  reader_.PCD_StopCrypto1();

  handleUid(uid);
}
