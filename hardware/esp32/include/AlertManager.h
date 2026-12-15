// LEDs, buzzers and the short message shown on the LCD.
//
// Triggered from both the RFID loop and the network task, so all state changes
// are protected by a mutex. LED/buzzer timing runs only in the main loop.

#pragma once

#include <Arduino.h>

enum class AlertLevel { INFO, SUCCESS, WARNING, ERROR };

struct AlertSnapshot {
  AlertLevel level = AlertLevel::INFO;
  String message;
  bool messageFresh = false;
};

class AlertManager {
 public:
  static AlertManager& instance();

  void begin();
  void loop();

  void trigger(AlertLevel level, const String& message, uint32_t holdMs = 3500);
  // Colour used when no alert message is active.
  void setBackground(AlertLevel level);
  AlertSnapshot snapshot();

 private:
  AlertManager() = default;

  SemaphoreHandle_t mutex_ = nullptr;
  AlertLevel level_ = AlertLevel::INFO;
  AlertLevel background_ = AlertLevel::INFO;
  String message_;
  uint32_t untilMs_ = 0;
  bool active_ = false;

  int beepsLeft_ = 0;
  bool buzzerOn_ = false;
  uint32_t buzzerPhaseMs_ = 0;

  void applyLeds(AlertLevel level);
  void startBeeps(int count);
};
