#include "AttendanceManager.h"

#include <ArduinoJson.h>
#include <esp_system.h>

#include "GPSManager.h"
#include "NotificationManager.h"
#include "StorageManager.h"
#include "TimeUtils.h"
#include "TripManager.h"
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

AttendanceManager& AttendanceManager::instance() {
  static AttendanceManager manager;
  return manager;
}

void AttendanceManager::begin() {
  if (mutex_ == nullptr) mutex_ = xSemaphoreCreateMutex();
  loadCachedRoster();
}

String AttendanceManager::normaliseUid(const String& raw) {
  String uid;
  uid.reserve(raw.length());
  for (size_t i = 0; i < raw.length(); ++i) {
    char c = raw[i];
    if (c >= 'a' && c <= 'f') c = static_cast<char>(c - 32);
    if ((c >= '0' && c <= '9') || (c >= 'A' && c <= 'F')) uid += c;
  }
  return uid;
}

bool AttendanceManager::replaceRoster(const String& json) {
  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, json);
  if (error) {
    Serial.printf("[attendance] roster JSON error: %s\n", error.c_str());
    return false;
  }
  JsonArray array = doc["cards"].as<JsonArray>();
  if (array.isNull()) {
    Serial.println("[attendance] roster response has no cards array");
    return false;
  }

  std::vector<RosterCard> next;
  next.reserve(array.size());
  for (JsonObject item : array) {
    RosterCard card;
    card.uid = normaliseUid(item["uid"] | "");
    if (card.uid.length() < 4) continue;
    card.studentKey = String(item["student_id"] | 0L);
    card.studentCode = item["student_code"] | "";
    card.firstName = item["first_name"] | "";
    card.lastName = item["last_name"] | "";
    card.className = item["class_name"] | "";
    card.guardianPhone = item["guardian_phone"] | "";
    card.guardianEmail = item["guardian_email"] | "";
    next.push_back(card);
  }

  {
    MutexGuard guard(mutex_);
    cards_.swap(next);
  }
  Serial.printf(
      "[attendance] roster cached: %u card(s)\n", static_cast<unsigned>(next.size()));
  StorageManager::instance().saveRoster(json);
  return true;
}

bool AttendanceManager::loadCachedRoster() {
  String json;
  if (!StorageManager::instance().loadRoster(json)) {
    Serial.println("[attendance] no cached roster yet; waiting for the first sync");
    return false;
  }
  return replaceRoster(json);
}

bool AttendanceManager::lookup(const String& uid, RosterCard& card) {
  MutexGuard guard(mutex_);
  for (const RosterCard& item : cards_) {
    if (item.uid == uid) {
      card = item;
      return true;
    }
  }
  return false;
}

int AttendanceManager::rosterSize() {
  MutexGuard guard(mutex_);
  return static_cast<int>(cards_.size());
}

String AttendanceManager::makeEventId() {
  return String(DEVICE_ID) + "-" + String(millis(), HEX) + "-" + String(esp_random(), HEX);
}

String AttendanceManager::buildEventJson(
    const RosterCard& card,
    const String& eventId,
    const String& eventType,
    int onboardCount) {
  GpsFix fix = GPSManager::instance().currentFix();
  bool gpsValid = GPSManager::instance().hasRecentFix();

  JsonDocument doc;
  doc["event_id"] = eventId;
  doc["rfid_uid"] = card.uid;
  doc["event_type"] = eventType;
  doc["trip_id"] = TripManager::instance().tripId();
  if (clockValid()) doc["recorded_at"] = isoNowUtc();
  doc["latitude"] = fix.latitude;
  doc["longitude"] = fix.longitude;
  doc["gps_valid"] = gpsValid;
  doc["student_name"] = card.displayName();
  doc["guardian_phone"] = card.guardianPhone;
  doc["guardian_email"] = card.guardianEmail;
  doc["onboard_count"] = onboardCount;

  String line;
  serializeJson(doc, line);
  return line;
}

ScanResult AttendanceManager::process(const String& rawUid) {
  ScanResult result;
  String uid = normaliseUid(rawUid);

  if (!TripManager::instance().isActive()) {
    result.status = ScanStatus::NO_TRIP;
    return result;
  }

  uint32_t now = millis();
  if (uid == lastUid_ && now - lastScanMs_ < RFID_RESCAN_COOLDOWN_MS) {
    result.status = ScanStatus::DUPLICATE;
    return result;
  }
  lastUid_ = uid;
  lastScanMs_ = now;

  RosterCard card;
  if (!lookup(uid, card)) {
    // Unknown cards are never auto-registered. Keep a local audit copy so an
    // administrator can find the UID and link it on the dashboard first.
    JsonDocument doc;
    doc["event_type"] = "unknown_card";
    doc["rfid_uid"] = uid;
    if (clockValid()) doc["recorded_at"] = isoNowUtc();
    String line;
    serializeJson(doc, line);
    StorageManager::instance().appendRejected(line);
    result.status = ScanStatus::UNKNOWN_CARD;
    return result;
  }

  bool wasOnboard = TripManager::instance().isOnboard(card.studentKey);
  String eventType = wasOnboard ? "exiting" : "boarding";

  if (wasOnboard) {
    TripManager::instance().removeOnboard(card.studentKey);
  } else {
    TripManager::instance().addOnboard(card.studentKey);
  }
  int onboardCount = TripManager::instance().onboardCount();

  String eventId = makeEventId();
  String line = buildEventJson(card, eventId, eventType, onboardCount);
  if (!StorageManager::instance().enqueueEvent(line)) {
    // Roll the local state back so the LCD count never disagrees with the
    // durable event queue.
    if (wasOnboard) TripManager::instance().addOnboard(card.studentKey);
    else TripManager::instance().removeOnboard(card.studentKey);
    result.status = ScanStatus::STORAGE_ERROR;
    result.card = card;
    result.onboardCount = TripManager::instance().onboardCount();
    return result;
  }

  NotificationManager::instance().enqueueGuardianSms(card, eventType, onboardCount);

  result.status = wasOnboard ? ScanStatus::EXITED : ScanStatus::BOARDED;
  result.card = card;
  result.onboardCount = onboardCount;
  Serial.printf(
      "[attendance] %s %s (%s); onboard=%d; event=%s\n",
      card.displayName().c_str(),
      eventType.c_str(),
      uid.c_str(),
      onboardCount,
      eventId.c_str());
  return result;
}
