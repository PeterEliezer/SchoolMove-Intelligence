// Non-blocking NMEA parser for the optional GPS module.
//
// The rest of the firmware treats GPS as optional: events are queued with
// gps_valid=false when there is no recent fix.

#pragma once

#include <Arduino.h>
#include <TinyGPSPlus.h>

#include "AppTypes.h"

class GPSManager {
 public:
  static GPSManager& instance();

  void begin();
  void loop();

  GpsFix currentFix();
  bool hasRecentFix();
  uint32_t sentences();

 private:
  GPSManager() = default;

  HardwareSerial serial_{2};
  TinyGPSPlus gps_;
  GpsFix fix_;
  uint32_t lastLogMs_ = 0;
  uint32_t sentences_ = 0;
};
