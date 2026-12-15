#include "TripManager.h"

#include <time.h>

#include "TimeUtils.h"

namespace {
class MutexGuard {
 public:
  explicit MutexGuard(SemaphoreHandle_t mutex) : mutex_(mutex) {
    if (mutex_) xSemaphoreTake(mutex_, portMAX_DELAY);
  }
  ~MutexGuard() {
    if (mutex_) xSemaphoreGive(mutex_);
  }

 private:
  SemaphoreHandle_t mutex_;
};
}  // namespace

TripManager& TripManager::instance() {
  static TripManager manager;
  return manager;
}

void TripManager::begin() {
  if (mutex_ == nullptr) mutex_ = xSemaphoreCreateMutex();
  if (!prefs_.begin("sm_trip", false)) {
    Serial.println("[trip] NVS unavailable; local trip state is not persistent");
  }
  MutexGuard guard(mutex_);
  loadLocked();
}

void TripManager::loadLocked() {
  loaded_ = true;
  active_ = prefs_.getBool("active", false);
  tripId_ = prefs_.getInt("id", 0);
  routeName_ = prefs_.getString("route", "");
  startedEpoch_ = prefs_.getULong("started", 0);
  onboard_.clear();
  splitKeys(prefs_.getString("onboard", ""), onboard_);
  if (!active_) {
    tripId_ = 0;
    routeName_ = "";
    startedEpoch_ = 0;
    onboard_.clear();
  }
  if (active_) {
    Serial.printf(
        "[trip] resumed trip #%d (%s); never auto-ended; %u student(s) onboard\n",
        tripId_,
        routeName_.c_str(),
        static_cast<unsigned>(onboard_.size()));
  } else {
    Serial.println("[trip] no active trip");
  }
}

void TripManager::persistLocked() {
  prefs_.putBool("active", active_);
  prefs_.putInt("id", tripId_);
  prefs_.putString("route", routeName_);
  prefs_.putULong("started", startedEpoch_);
  prefs_.putString("onboard", joinKeys(onboard_));
}

String TripManager::joinKeys(const std::vector<String>& keys) {
  String out;
  for (size_t i = 0; i < keys.size(); ++i) {
    if (i > 0) out += ',';
    out += keys[i];
  }
  return out;
}

void TripManager::splitKeys(const String& value, std::vector<String>& keys) {
  keys.clear();
  if (value.length() == 0) return;
  int start = 0;
  while (start < static_cast<int>(value.length())) {
    int comma = value.indexOf(',', start);
    if (comma < 0) comma = value.length();
    String key = value.substring(start, comma);
    key.trim();
    if (key.length() > 0) keys.push_back(key);
    start = comma + 1;
  }
}

bool TripManager::isActive() {
  MutexGuard guard(mutex_);
  return active_;
}

int TripManager::tripId() {
  MutexGuard guard(mutex_);
  return tripId_;
}

String TripManager::routeName() {
  MutexGuard guard(mutex_);
  return routeName_;
}

uint32_t TripManager::startedEpoch() {
  MutexGuard guard(mutex_);
  return startedEpoch_;
}

int TripManager::onboardCount() {
  MutexGuard guard(mutex_);
  return static_cast<int>(onboard_.size());
}

bool TripManager::isOnboard(const String& studentKey) {
  MutexGuard guard(mutex_);
  for (const String& key : onboard_) {
    if (key == studentKey) return true;
  }
  return false;
}

void TripManager::setActive(int tripId, const String& routeName) {
  MutexGuard guard(mutex_);
  active_ = true;
  tripId_ = tripId;
  routeName_ = routeName;
  startedEpoch_ = clockValid() ? static_cast<uint32_t>(time(nullptr)) : 0;
  onboard_.clear();
  startPending_ = false;
  completePending_ = false;
  persistLocked();
  Serial.printf("[trip] started #%d (%s)\n", tripId_, routeName_.c_str());
}

bool TripManager::addOnboard(const String& studentKey) {
  MutexGuard guard(mutex_);
  for (const String& key : onboard_) {
    if (key == studentKey) return false;
  }
  onboard_.push_back(studentKey);
  persistLocked();
  return true;
}

bool TripManager::removeOnboard(const String& studentKey) {
  MutexGuard guard(mutex_);
  for (size_t i = 0; i < onboard_.size(); ++i) {
    if (onboard_[i] == studentKey) {
      onboard_.erase(onboard_.begin() + i);
      persistLocked();
      return true;
    }
  }
  return false;
}

void TripManager::clear() {
  MutexGuard guard(mutex_);
  active_ = false;
  tripId_ = 0;
  routeName_ = "";
  startedEpoch_ = 0;
  onboard_.clear();
  startPending_ = false;
  completePending_ = false;
  persistLocked();
  Serial.println("[trip] completed and cleared");
}

bool TripManager::startPending() {
  MutexGuard guard(mutex_);
  return startPending_;
}

void TripManager::setStartPending(bool pending) {
  MutexGuard guard(mutex_);
  startPending_ = pending;
}

bool TripManager::completePending() {
  MutexGuard guard(mutex_);
  return completePending_;
}

void TripManager::setCompletePending(bool pending) {
  MutexGuard guard(mutex_);
  completePending_ = pending;
}
