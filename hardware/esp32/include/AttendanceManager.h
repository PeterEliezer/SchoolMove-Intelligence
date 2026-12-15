// Card-to-student resolution and boarding/exiting decisions.
//
// The reader sends a UID. This module checks it against the cached roster, asks
// TripManager whether the student is already onboard, toggles the state and
// writes an idempotent event to the persistent offline queue. No mode switch is
// ever needed: a first scan boards, a second scan exits.

#pragma once

#include <Arduino.h>
#include <vector>

#include "AppTypes.h"

class AttendanceManager {
 public:
  static AttendanceManager& instance();

  void begin();

  bool replaceRoster(const String& json);
  bool loadCachedRoster();
  bool lookup(const String& uid, RosterCard& card);
  int rosterSize();

  ScanResult process(const String& rawUid);

  static String normaliseUid(const String& raw);

 private:
  AttendanceManager() = default;

  SemaphoreHandle_t mutex_ = nullptr;
  std::vector<RosterCard> cards_;
  String lastUid_;
  uint32_t lastScanMs_ = 0;

  String makeEventId();
  String buildEventJson(
      const RosterCard& card,
      const String& eventId,
      const String& eventType,
      int onboardCount);
};
