#include "LcdManager.h"

#include <Wire.h>

#include "AlertManager.h"
#include "TripManager.h"
#include "WiFiManager.h"
#include "config.h"

LcdManager& LcdManager::instance() {
  static LcdManager manager;
  return manager;
}

void LcdManager::begin() {
  Wire.begin(LCD_SDA_PIN, LCD_SCL_PIN);
  lcd_.init();
  lcd_.backlight();
  lcd_.clear();
  forceRefresh();
}

String LcdManager::fit(const String& text) {
  if (text.length() <= LCD_COLUMNS) return text;
  return text.substring(0, LCD_COLUMNS);
}

void LcdManager::writeLine(LiquidCrystal_I2C& lcd, uint8_t row, const String& text) {
  String padded = fit(text);
  while (padded.length() < LCD_COLUMNS) padded += ' ';
  lcd.setCursor(0, row);
  lcd.print(padded);
}

void LcdManager::forceRefresh() {
  lastLine0_ = "";
  lastLine1_ = "";
  lastRefreshMs_ = 0;
}

void LcdManager::loop() {
  uint32_t now = millis();
  if (now - lastRefreshMs_ < 350) return;
  lastRefreshMs_ = now;

  bool wifi = WiFiManager::instance().connected();
  bool trip = TripManager::instance().isActive();
  int tripId = TripManager::instance().tripId();
  int onboard = TripManager::instance().onboardCount();

  String line0;
  if (wifi) {
    line0 = trip ? "WiFi OK T" + String(tripId) : String("WiFi OK  No trip");
  } else {
    line0 = trip ? "WiFi --  T" + String(tripId) : String("WiFi --  No trip");
  }
  if (line0.length() > LCD_COLUMNS) line0 = line0.substring(0, LCD_COLUMNS);

  AlertSnapshot alert = AlertManager::instance().snapshot();
  String line1;
  if (alert.messageFresh && alert.message.length() > 0) {
    line1 = alert.message;
  } else if (trip) {
    line1 = "Onboard: " + String(onboard);
  } else {
    line1 = "Press to start trip";
  }

  if (line0 != lastLine0_) {
    writeLine(lcd_, 0, line0);
    lastLine0_ = line0;
  }
  if (line1 != lastLine1_) {
    writeLine(lcd_, 1, line1);
    lastLine1_ = line1;
  }
}
