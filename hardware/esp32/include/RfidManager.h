// RC522 card reader. One physical card placement produces at most one event,
// even while the card stays on the reader.

#pragma once

#include <Arduino.h>
#include <MFRC522.h>

#include "config.h"

class RfidManager {
 public:
  static RfidManager& instance();

  void begin();
  void loop();
  bool ready();

 private:
  RfidManager() = default;

  MFRC522 reader_{RFID_SS_PIN, RFID_RST_PIN};
  bool ready_ = false;
  bool cardLatched_ = false;
  uint32_t lastPresentMs_ = 0;
  uint32_t lastPollMs_ = 0;

  void handleUid(const String& uid);
};
