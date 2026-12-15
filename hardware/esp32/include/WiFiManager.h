// Non-blocking Wi-Fi connection manager.
//
// `loop()` never spins waiting for the radio: it starts a connection attempt
// and returns immediately, so RFID scanning and the LCD keep running while the
// network comes up.

#pragma once

#include <Arduino.h>
#include <WiFi.h>

class WiFiManager {
 public:
  static WiFiManager& instance();

  void begin();
  void loop();

  static bool connected();
  static String localIp();
  static int rssi();

 private:
  WiFiManager() = default;

  uint32_t attemptStartedMs_ = 0;
  uint32_t nextAttemptMs_ = 0;
  uint32_t retryDelayMs_ = 2000;
  bool attemptActive_ = false;
  bool wasConnected_ = false;

  void startAttempt();
};
