// SIM800L SMS sender running in its own FreeRTOS task.
//
// The modem is never on the Wi-Fi/HTTP path. Messages are read from a durable
// LittleFS queue and retried with exponential backoff until the modem accepts
// them, so an offline vehicle does not lose parent notifications.

#pragma once

#include <Arduino.h>

class GSMSmsManager {
 public:
  static GSMSmsManager& instance();

  void begin();
  void loop();

  bool ready();

 private:
  GSMSmsManager() = default;

  HardwareSerial serial_{1};
  bool ready_ = false;
  uint32_t lastInitMs_ = 0;
  uint32_t initBackoffMs_ = 3000;
  uint32_t lastSendMs_ = 0;
  uint32_t sendBackoffMs_ = 2000;

  bool initModem();
  bool sendCommand(const String& command, const char* expected, uint32_t timeoutMs);
  bool waitFor(const char* expected, uint32_t timeoutMs);
  bool sendSms(const String& phone, const String& text);
  void flushInput();
};
