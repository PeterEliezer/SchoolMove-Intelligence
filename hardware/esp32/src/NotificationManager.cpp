#include "NotificationManager.h"

#include <ArduinoJson.h>

#include "StorageManager.h"
#include "TimeUtils.h"
#include "config.h"

NotificationManager& NotificationManager::instance() {
  static NotificationManager manager;
  return manager;
}

void NotificationManager::begin() {
  Serial.println("[notify] SMS notifications use the GSM queue when enabled");
}

String NotificationManager::normalisePhone(const String& raw) {
  String phone;
  phone.reserve(raw.length());
  for (size_t i = 0; i < raw.length(); ++i) {
    char c = raw[i];
    if (c >= '0' && c <= '9') phone += c;
    else if (c == '+' && phone.length() == 0) phone += c;
  }
  if (phone.length() == 0) return String();
  if (phone.startsWith("+")) return phone;
  if (phone.startsWith("00")) return String("+") + phone.substring(2);
  if (phone.startsWith("0")) return String(SMS_COUNTRY_CODE) + phone.substring(1);
  return String("+") + phone;
}

void NotificationManager::enqueueGuardianSms(
    const RosterCard& card, const String& eventType, int onboardCount) {
#if !ENABLE_GSM_SMS
  (void)card;
  (void)eventType;
  (void)onboardCount;
  return;
#else
  String phone = normalisePhone(card.guardianPhone);
  if (phone.length() < 8) return;

  String action = eventType == "exiting" ? "left the bus" : "boarded the bus";
  String text = "SchoolMove: " + card.displayName() + " " + action + " at " +
                localClockHhMm() + ". Onboard: " + String(onboardCount) + ".";

  JsonDocument doc;
  doc["id"] = String(DEVICE_ID) + "-" + String(millis(), HEX);
  doc["phone"] = phone;
  doc["text"] = text;
  String line;
  serializeJson(doc, line);
  if (!StorageManager::instance().enqueueSms(line)) {
    Serial.println("[notify] SMS queue full; message not queued");
    return;
  }
  Serial.printf("[notify] SMS queued for %s\n", phone.c_str());
#endif
}
