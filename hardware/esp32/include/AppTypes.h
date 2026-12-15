// Shared, dependency-free value types used by every firmware module.

#pragma once

#include <Arduino.h>

struct GpsFix {
  bool valid = false;
  double latitude = 0.0;
  double longitude = 0.0;
  double accuracy = 0.0;
  uint32_t capturedAtMs = 0;
};

// One row of the backend roster. The card UID is the only key the reader
// accepts; everything else is cached so the unit works while offline.
struct RosterCard {
  String uid;
  String studentKey;      // backend student id, used in the onboard set
  String studentCode;
  String firstName;
  String lastName;
  String className;
  String guardianPhone;
  String guardianEmail;

  String displayName() const {
    String name = firstName;
    if (lastName.length() > 0) {
      if (name.length() > 0) name += ' ';
      name += lastName;
    }
    return name.length() > 0 ? name : studentCode;
  }
};

enum class ScanStatus {
  NO_TRIP,        // no active trip: scanning is rejected
  UNKNOWN_CARD,   // UID is not in the cached roster
  DUPLICATE,      // same card scanned again too quickly
  BOARDED,
  EXITED,
  STORAGE_ERROR,  // could not persist the event; state was rolled back
};

struct ScanResult {
  ScanStatus status = ScanStatus::UNKNOWN_CARD;
  RosterCard card;
  int onboardCount = 0;
};
