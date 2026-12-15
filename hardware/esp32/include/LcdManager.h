// 16x2 I2C LCD. Shows connectivity/trip state on line 1 and the latest alert
// or the onboard count on line 2. Only the main loop calls this module.

#pragma once

#include <Arduino.h>
#include <LiquidCrystal_I2C.h>

#include "config.h"

class LcdManager {
 public:
  static LcdManager& instance();

  void begin();
  void loop();
  void forceRefresh();

 private:
  LcdManager() = default;

  LiquidCrystal_I2C lcd_{LCD_I2C_ADDRESS, LCD_COLUMNS, LCD_ROWS};
  String lastLine0_;
  String lastLine1_;
  uint32_t lastRefreshMs_ = 0;

  static String fit(const String& text);
  static void writeLine(LiquidCrystal_I2C& lcd, uint8_t row, const String& text);
};
