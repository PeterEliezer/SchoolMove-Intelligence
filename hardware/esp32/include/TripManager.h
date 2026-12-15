// Local, crash-safe trip state.
//
// The backend owns trip scheduling, but the vehicle unit must keep working and
// enforcing safety while the network is down. A trip started offline gets a
// provisional id, keeps accepting scans and is bound to the backend trip id on
// the next successful sync; queued events are re-keyed at that point.
//
// State and the onboard set are persisted to NVS after every change and are
// never cleared automatically on boot: a restart resumes the same trip, the
// same onboard count and any pending sync.

#pragma once

#include <Arduino.h>
#include <Preferences.h>
#include <vector>

enum class TripState {
  IDLE,     // no trip
  ACTIVE,   // accepting scans
  CLOSING,  // completed locally, waiting for the backend to confirm
};

class TripManager {
 public:
  static TripManager& instance();

  void begin();

  TripState state();
  bool isActive();   // accepting scans
  bool isClosing();  // waiting for completion to sync
  bool hasTrip();    // ACTIVE or CLOSING
  bool bound();      // backend trip id known

  int tripId();
  String routeName();
  uint32_t startedEpoch();
  int onboardCount();
  bool isOnboard(const String& studentKey);

  // Online start: the backend returned the authoritative trip id.
  void setActive(int tripId, const String& routeName);
  // Offline start: provisional id until the next successful bind.
  void startLocal();
  // Bind the local trip to the backend id. Returns true when the id changed,
  // which means queued events still carry the provisional id.
  bool bindServerTrip(int serverTripId, const String& routeName);

  bool addOnboard(const String& studentKey);
  bool removeOnboard(const String& studentKey);

  // Offline completion: keep the trip until the backend confirms it.
  void queueCompletion();
  void clear();

  bool startPending();
  void setStartPending(bool pending);
  bool completePending();
  void setCompletePending(bool pending);

 private:
  TripManager() = default;

  SemaphoreHandle_t mutex_ = nullptr;
  Preferences prefs_;
  bool loaded_ = false;

  TripState state_ = TripState::IDLE;
  bool bound_ = true;
  int tripId_ = 0;
  String routeName_;
  uint32_t startedEpoch_ = 0;
  std::vector<String> onboard_;

  bool startPending_ = false;
  bool completePending_ = false;

  void loadLocked();
  void persistLocked();
  static int provisionalId();
  static String joinKeys(const std::vector<String>& keys);
  static void splitKeys(const String& value, std::vector<String>& keys);
};
