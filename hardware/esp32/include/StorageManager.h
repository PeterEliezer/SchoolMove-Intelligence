// Durable local storage for the offline event queue, SMS queue, rejected-event
// audit trail and the cached RFID roster.
//
// Every operation is serialised with a FreeRTOS mutex because the RFID loop
// (core 1) and the network/GSM tasks (core 0) both touch the filesystem.

#pragma once

#include <Arduino.h>
#include <vector>

class StorageManager {
 public:
  static StorageManager& instance();

  bool begin();

  bool enqueueEvent(const String& jsonLine);
  bool peekEvent(String& jsonLine);
  bool popEvent();
  size_t eventCount();

  bool enqueueSms(const String& jsonLine);
  bool peekSms(String& jsonLine);
  bool popSms();
  size_t smsCount();

  bool appendRejected(const String& jsonLine);

  // Re-key queued events when a locally started trip is bound to the backend
  // trip id. Returns true when the rewrite succeeded.
  bool remapTripId(int fromTripId, int toTripId);

  bool saveRoster(const String& json);
  bool loadRoster(String& json);

 private:
  StorageManager() = default;

  SemaphoreHandle_t mutex_ = nullptr;
  size_t eventCount_ = 0;
  size_t smsCount_ = 0;

  bool readLines(const char* path, std::vector<String>& lines);
  bool writeLines(const char* path, const std::vector<String>& lines);
  bool appendLine(const char* path, const String& line);
  bool peekLine(const char* path, String& line);
  bool popLine(const char* path);
  size_t countLines(const char* path);

  static const char* eventPath() { return "/events.ndjson"; }
  static const char* smsPath() { return "/sms.ndjson"; }
  static const char* rejectedPath() { return "/rejected.ndjson"; }
  static const char* rosterPath() { return "/roster.json"; }
};
