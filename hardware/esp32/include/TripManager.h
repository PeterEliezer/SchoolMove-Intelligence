// Local, crash-safe trip state.
//
// The backend owns trip scheduling, but the vehicle unit must keep enforcing
// safety locally while the network is down. Trip state and the onboard set are
// persisted to NVS after every change and are never cleared automatically on
// boot: a restart resumes the same trip and the same onboard count.

#pragma once

#include <Arduino.h>
#include <Preferences.h>
#include <vector>

class TripManager {
 public:
  static TripManager& instance();

  void begin();

  bool isActive();
  int tripId();
  String routeName();
  uint32_t startedEpoch();
  int onboardCount();
  bool isOnboard(const String& studentKey);

  void setActive(int tripId, const String& routeName);
  bool addOnboard(const String& studentKey);
  bool removeOnboard(const String& studentKey);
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

  bool active_ = false;
  int tripId_ = 0;
  String routeName_;
  uint32_t startedEpoch_ = 0;
  std::vector<String> onboard_;

  bool startPending_ = false;
  bool completePending_ = false;

  void loadLocked();
  void persistLocked();
  static String joinKeys(const std::vector<String>& keys);
  static void splitKeys(const String& value, std::vector<String>& keys);
};
