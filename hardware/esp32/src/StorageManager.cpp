#include "StorageManager.h"

#include <LittleFS.h>

#include "config.h"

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

StorageManager& StorageManager::instance() {
  static StorageManager manager;
  return manager;
}

bool StorageManager::begin() {
  if (mutex_ == nullptr) {
    mutex_ = xSemaphoreCreateMutex();
  }
  if (!LittleFS.begin(true)) {
    Serial.println("[storage] LittleFS mount failed");
    return false;
  }
  eventCount_ = countLines(eventPath());
  smsCount_ = countLines(smsPath());
  Serial.printf(
      "[storage] ready: %u event(s), %u SMS pending\n",
      static_cast<unsigned>(eventCount()),
      static_cast<unsigned>(smsCount()));
  return true;
}

bool StorageManager::readLines(const char* path, std::vector<String>& lines) {
  lines.clear();
  File file = LittleFS.open(path, "r");
  if (!file) return true;  // missing file means empty queue
  while (file.available()) {
    String line = file.readStringUntil('\n');
    line.trim();
    if (line.length() > 0) lines.push_back(line);
  }
  file.close();
  return true;
}

bool StorageManager::writeLines(const char* path, const std::vector<String>& lines) {
  File file = LittleFS.open(path, "w");
  if (!file) {
    Serial.printf("[storage] cannot open %s for writing\n", path);
    return false;
  }
  for (const String& line : lines) {
    file.print(line);
    file.print('\n');
  }
  file.close();
  return true;
}

bool StorageManager::appendLine(const char* path, const String& line) {
  File file = LittleFS.open(path, "a");
  if (!file) {
    Serial.printf("[storage] cannot append to %s\n", path);
    return false;
  }
  file.print(line);
  file.print('\n');
  file.close();
  return true;
}

bool StorageManager::peekLine(const char* path, String& line) {
  line = "";
  File file = LittleFS.open(path, "r");
  if (!file) return false;
  if (file.available()) {
    line = file.readStringUntil('\n');
    line.trim();
  }
  file.close();
  return line.length() > 0;
}

bool StorageManager::popLine(const char* path) {
  std::vector<String> lines;
  if (!readLines(path, lines)) return false;
  if (lines.empty()) return true;
  lines.erase(lines.begin());
  return writeLines(path, lines);
}

size_t StorageManager::countLines(const char* path) {
  std::vector<String> lines;
  readLines(path, lines);
  return lines.size();
}

bool StorageManager::enqueueEvent(const String& jsonLine) {
  MutexGuard guard(mutex_);
  if (eventCount_ >= OFFLINE_EVENT_LIMIT) {
    Serial.println("[storage] offline event queue is full; refusing new event");
    return false;
  }
  if (!appendLine(eventPath(), jsonLine)) return false;
  ++eventCount_;
  return true;
}

bool StorageManager::peekEvent(String& jsonLine) {
  MutexGuard guard(mutex_);
  return peekLine(eventPath(), jsonLine);
}

bool StorageManager::popEvent() {
  MutexGuard guard(mutex_);
  if (!popLine(eventPath())) return false;
  if (eventCount_ > 0) --eventCount_;
  return true;
}

size_t StorageManager::eventCount() {
  MutexGuard guard(mutex_);
  return eventCount_;
}

bool StorageManager::enqueueSms(const String& jsonLine) {
  MutexGuard guard(mutex_);
  if (smsCount_ >= OFFLINE_SMS_LIMIT) {
    Serial.println("[storage] SMS queue is full; refusing new message");
    return false;
  }
  if (!appendLine(smsPath(), jsonLine)) return false;
  ++smsCount_;
  return true;
}

bool StorageManager::peekSms(String& jsonLine) {
  MutexGuard guard(mutex_);
  return peekLine(smsPath(), jsonLine);
}

bool StorageManager::popSms() {
  MutexGuard guard(mutex_);
  if (!popLine(smsPath())) return false;
  if (smsCount_ > 0) --smsCount_;
  return true;
}

size_t StorageManager::smsCount() {
  MutexGuard guard(mutex_);
  return smsCount_;
}

bool StorageManager::appendRejected(const String& jsonLine) {
  MutexGuard guard(mutex_);
  return appendLine(rejectedPath(), jsonLine);
}

bool StorageManager::remapTripId(int fromTripId, int toTripId) {
  MutexGuard guard(mutex_);
  if (fromTripId == toTripId) return true;
  std::vector<String> lines;
  if (!readLines(eventPath(), lines)) return false;
  if (lines.empty()) return true;

  const String needle = "\"trip_id\":" + String(fromTripId) + ",";
  const String replacement = "\"trip_id\":" + String(toTripId) + ",";
  bool changed = false;
  for (String& line : lines) {
    // Arduino String::replace() returns void on the ESP32 core.
    if (line.indexOf(needle) >= 0) {
      line.replace(needle, replacement);
      changed = true;
    }
  }
  if (!changed) return true;
  if (!writeLines(eventPath(), lines)) return false;
  Serial.printf(
      "[storage] re-keyed queued events from trip #%d to #%d\n",
      fromTripId,
      toTripId);
  return true;
}

bool StorageManager::saveRoster(const String& json) {
  MutexGuard guard(mutex_);
  File file = LittleFS.open(rosterPath(), "w");
  if (!file) return false;
  file.print(json);
  file.close();
  return true;
}

bool StorageManager::loadRoster(String& json) {
  MutexGuard guard(mutex_);
  File file = LittleFS.open(rosterPath(), "r");
  if (!file) return false;
  json = file.readString();
  file.close();
  return json.length() > 0;
}
