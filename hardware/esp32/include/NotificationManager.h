// Builds parent SMS notifications and hands them to the independent GSM queue.
//
// Wi-Fi/Node-RED handles parent email and Telegram admin alerts; the SIM800L
// path is used only for SMS and never shares the HTTP connection.

#pragma once

#include <Arduino.h>

#include "AppTypes.h"

class NotificationManager {
 public:
  static NotificationManager& instance();

  void begin();
  void enqueueGuardianSms(const RosterCard& card, const String& eventType, int onboardCount);
  static String normalisePhone(const String& raw);

 private:
  NotificationManager() = default;
};
