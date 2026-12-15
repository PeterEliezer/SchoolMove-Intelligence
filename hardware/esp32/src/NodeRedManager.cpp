#include "NodeRedManager.h"

#include <ArduinoJson.h>
#include <HTTPClient.h>

#include "AlertManager.h"
#include "AttendanceManager.h"
#include "GPSManager.h"
#include "StorageManager.h"
#include "TimeUtils.h"
#include "TripManager.h"
#include "config.h"

NodeRedManager& NodeRedManager::instance() {
  static NodeRedManager manager;
  return manager;
}

void NodeRedManager::begin() {
  heartbeatIntervalMs_ = HEARTBEAT_INTERVAL_MS;
  Serial.printf("[net] gateway: %s\n", NODERED_BASE_URL);
}

int NodeRedManager::httpGet(const String& path, String& response) {
  String base = String(NODERED_BASE_URL);
  if (base.length() == 0) base = String(BACKEND_FALLBACK_URL);
  if (base.length() == 0) return -1;
  String url = base + path;

  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setConnectTimeout(5000);
  bool started = false;
  if (url.startsWith("https://")) {
#if ALLOW_INSECURE_TLS
    secureClient_.setInsecure();
#endif
    started = http.begin(secureClient_, url);
  } else {
    started = http.begin(plainClient_, url);
  }
  if (!started) return -1;

  http.addHeader("Accept", "application/json");
  http.addHeader("X-Device-Token", DEVICE_TOKEN);
  http.addHeader("X-Device-Id", DEVICE_ID);
  int code = http.GET();
  response = http.getString();
  http.end();
  return code;
}

int NodeRedManager::httpPost(const String& path, const String& body, String& response) {
  String base = String(NODERED_BASE_URL);
  if (base.length() == 0) base = String(BACKEND_FALLBACK_URL);
  if (base.length() == 0) return -1;
  String url = base + path;

  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setConnectTimeout(5000);
  bool started = false;
  if (url.startsWith("https://")) {
#if ALLOW_INSECURE_TLS
    secureClient_.setInsecure();
#endif
    started = http.begin(secureClient_, url);
  } else {
    started = http.begin(plainClient_, url);
  }
  if (!started) return -1;

  http.addHeader("Content-Type", "application/json");
  http.addHeader("Accept", "application/json");
  http.addHeader("X-Device-Token", DEVICE_TOKEN);
  http.addHeader("X-Device-Id", DEVICE_ID);
  int code = http.POST(body);
  response = http.getString();
  http.end();
  return code;
}

void NodeRedManager::noteAuthFailure() {
  uint32_t now = millis();
  if (now - lastAuthAlertMs_ < 30000) return;
  lastAuthAlertMs_ = now;
  AlertManager::instance().trigger(AlertLevel::ERROR, "Device token rejected", 5000);
}

void NodeRedManager::sendHeartbeat() {
  JsonDocument body;
  body["firmware_version"] = FIRMWARE_VERSION;
  String payload;
  serializeJson(body, payload);

  String response;
  int code = httpPost("/api/devices/heartbeat", payload, response);
  if (code == 200) {
    JsonDocument doc;
    if (!deserializeJson(doc, response)) {
      long interval = doc["heartbeat_interval_seconds"] | 30;
      if (interval >= 5 && interval <= 600) {
        heartbeatIntervalMs_ = static_cast<uint32_t>(interval) * 1000UL;
      }
      JsonVariant trip = doc["active_trip"];
      if (trip.isNull()) {
        Serial.println("[net] heartbeat ok; backend reports no active trip");
      } else {
        int serverTrip = trip["id"] | 0;
        Serial.printf(
            "[net] heartbeat ok; backend active trip #%d, local trip #%d\n",
            serverTrip,
            TripManager::instance().tripId());
      }
    }
    heartbeatSent_ = true;
  } else if (code == 401) {
    noteAuthFailure();
  } else {
    Serial.printf("[net] heartbeat failed (HTTP %d)\n", code);
  }
}

void NodeRedManager::syncRoster() {
  String response;
  int code = httpGet("/api/devices/roster", response);
  if (code == 200) {
    if (AttendanceManager::instance().replaceRoster(response)) {
      rosterLoaded_ = true;
      Serial.println("[net] roster synchronised");
    }
  } else if (code == 401) {
    noteAuthFailure();
  } else {
    Serial.printf("[net] roster sync failed (HTTP %d)\n", code);
  }
}

void NodeRedManager::sendOneEvent() {
  String line;
  if (!StorageManager::instance().peekEvent(line)) return;

  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, line);
  if (error) {
    Serial.println("[net] dropping malformed queued event");
    StorageManager::instance().popEvent();
    return;
  }

  String eventId = doc["event_id"] | "";
  String uid = doc["rfid_uid"] | "";
  String eventType = doc["event_type"] | "";
  int tripId = doc["trip_id"] | 0;
  bool gpsValid = doc["gps_valid"] | false;
  if (eventId.length() < 8 || uid.length() < 4 || eventType.length() == 0 || tripId <= 0) {
    Serial.println("[net] queued event is incomplete; moving it to the audit log");
    StorageManager::instance().appendRejected(line);
    StorageManager::instance().popEvent();
    return;
  }

  JsonDocument body;
  body["event_id"] = eventId;
  body["rfid_uid"] = uid;
  body["event_type"] = eventType;
  body["trip_id"] = tripId;
  String recordedAt = doc["recorded_at"] | "";
  if (recordedAt.length() > 0) body["recorded_at"] = recordedAt;
  if (gpsValid) {
    body["latitude"] = doc["latitude"] | 0.0;
    body["longitude"] = doc["longitude"] | 0.0;
  }
  body["gps_valid"] = gpsValid;
  String payload;
  serializeJson(body, payload);

  String response;
  int code = httpPost("/api/devices/rfid-event", payload, response);
  if (code == 200 || code == 201) {
    StorageManager::instance().popEvent();
    eventBackoffMs_ = 1000;
    JsonDocument reply;
    if (!deserializeJson(reply, response)) {
      int onboard = reply["onboard_count"] | -1;
      if (onboard >= 0) {
        Serial.printf(
            "[net] event accepted (%s); backend onboard=%d\n", eventType.c_str(), onboard);
      }
    }
    return;
  }

  if (code == 401) {
    noteAuthFailure();
    eventBackoffMs_ = 30000;
    return;
  }

  bool retryable = code <= 0 || code == 408 || code == 429 || code >= 500;
  if (retryable) {
    eventBackoffMs_ = eventBackoffMs_ < 60000 ? eventBackoffMs_ * 2 : 60000;
    Serial.printf(
        "[net] event deferred (HTTP %d); retry in %lu ms\n",
        code,
        static_cast<unsigned long>(eventBackoffMs_));
    return;
  }

  // The backend rejected the event on business grounds (unknown card, no trip,
  // assignment mismatch). Keep an audit copy instead of retrying forever.
  doc["http_status"] = code;
  doc["server_response"] = response.substring(0, 300);
  doc["rejected_at"] = isoNowUtc();
  String rejected;
  serializeJson(doc, rejected);
  StorageManager::instance().appendRejected(rejected);
  StorageManager::instance().popEvent();
  eventBackoffMs_ = 1000;
  AlertManager::instance().trigger(AlertLevel::ERROR, "Scan rejected by server", 4000);
  Serial.printf("[net] event rejected (HTTP %d): %s\n", code, response.c_str());
}

void NodeRedManager::sendGps() {
  if (!GPSManager::instance().hasRecentFix()) return;
  GpsFix fix = GPSManager::instance().currentFix();

  JsonDocument body;
  body["latitude"] = fix.latitude;
  body["longitude"] = fix.longitude;
  if (fix.accuracy > 0) body["accuracy"] = fix.accuracy;
  // Only tag a backend trip id. A provisional id would be rejected as 422.
  if (TripManager::instance().isActive() && TripManager::instance().bound()) {
    int id = TripManager::instance().tripId();
    if (id > 0) body["trip_id"] = id;
  }
  if (clockValid()) body["recorded_at"] = isoNowUtc();
  String payload;
  serializeJson(body, payload);

  String response;
  int code = httpPost("/api/devices/gps", payload, response);
  if (code == 200 || code == 201) {
    Serial.printf("[net] GPS %.6f, %.6f reported\n", fix.latitude, fix.longitude);
  } else if (code == 401) {
    noteAuthFailure();
  } else {
    Serial.printf("[net] GPS report failed (HTTP %d)\n", code);
  }
}

void NodeRedManager::sendStartTrip() {
  JsonDocument body;
  if (clockValid()) body["recorded_at"] = isoNowUtc();
  String payload;
  serializeJson(body, payload);

  String response;
  int code = httpPost("/api/devices/trips/start", payload, response);

  if (code == 200 || code == 201) {
    JsonDocument doc;
    if (deserializeJson(doc, response)) {
      TripManager::instance().setStartPending(false);
      AlertManager::instance().trigger(AlertLevel::ERROR, "Start response unreadable", 4000);
      return;
    }
    int id = doc["trip"]["id"] | 0;
    String route = doc["trip"]["route_name"] | "";
    if (id <= 0) {
      TripManager::instance().setStartPending(false);
      AlertManager::instance().trigger(AlertLevel::ERROR, "Start response invalid", 4000);
      return;
    }

    if (TripManager::instance().hasTrip()) {
      // A trip that started offline: adopt the backend id and re-key any events
      // that are already queued under the provisional id.
      int previousId = TripManager::instance().tripId();
      if (TripManager::instance().bindServerTrip(id, route) && previousId > 0) {
        StorageManager::instance().remapTripId(previousId, id);
      }
      AlertManager::instance().trigger(
          AlertLevel::SUCCESS, "Trip #" + String(id) + " synced", 4000);
    } else {
      TripManager::instance().setActive(id, route);
      AlertManager::instance().trigger(
          AlertLevel::SUCCESS, "Trip #" + String(id) + " started", 4000);
    }
    TripManager::instance().setStartPending(false);
    bindBackoffMs_ = 2000;
    return;
  }

  if (code == 401) noteAuthFailure();

  if (TripManager::instance().startPending()) {
    TripManager::instance().setStartPending(false);
    if (code <= 0 || code == 408 || code >= 500) {
      // The router or Node-RED is unreachable: keep the driver moving and bind
      // the trip when the link returns.
      TripManager::instance().startLocal();
      AlertManager::instance().trigger(AlertLevel::WARNING, "Offline trip started", 4000);
    } else {
      AlertManager::instance().trigger(
          AlertLevel::ERROR, "Cannot start trip (HTTP " + String(code) + ")", 5000);
    }
  } else {
    bindBackoffMs_ = bindBackoffMs_ < 60000 ? bindBackoffMs_ * 2 : 60000;
    AlertManager::instance().trigger(AlertLevel::WARNING, "Trip sync pending", 3000);
  }
  Serial.printf("[net] start trip failed (HTTP %d): %s\n", code, response.c_str());
}

void NodeRedManager::sendCompleteTrip() {
  int id = TripManager::instance().tripId();
  bool closing = TripManager::instance().isClosing();

  // Never complete a provisional trip: the backend has no such trip id yet.
  // Move it to CLOSING and let the bind + events + completion sequence finish.
  if (!TripManager::instance().bound()) {
    TripManager::instance().setCompletePending(false);
    if (!closing) TripManager::instance().queueCompletion();
    return;
  }

  if (id <= 0) {
    TripManager::instance().setCompletePending(false);
    return;
  }

  JsonDocument body;
  body["remaining_onboard"] = 0;
  if (clockValid()) body["recorded_at"] = isoNowUtc();
  String payload;
  serializeJson(body, payload);

  String response;
  int code = httpPost(
      "/api/devices/trips/" + String(id) + "/complete", payload, response);
  if (code == 200 || code == 201) {
    TripManager::instance().clear();
    completeBackoffMs_ = 2000;
    AlertManager::instance().trigger(AlertLevel::SUCCESS, "Trip completed", 4000);
    return;
  }

  if (code == 401) noteAuthFailure();

  if (code == 409) {
    JsonDocument doc;
    if (!deserializeJson(doc, response)) {
      JsonVariant detail = doc["detail"];
      int remaining = 0;
      if (detail.is<JsonObject>()) remaining = detail["remaining_onboard"] | 0;
      if (remaining > 0) {
        AlertManager::instance().trigger(
            AlertLevel::ERROR, String(remaining) + " still onboard", 5000);
      } else {
        AlertManager::instance().trigger(
            AlertLevel::ERROR, "Server reports students onboard", 5000);
      }
    } else {
      AlertManager::instance().trigger(AlertLevel::ERROR, "Completion rejected", 5000);
    }
  } else {
    AlertManager::instance().trigger(
        AlertLevel::ERROR, "Cannot complete trip (HTTP " + String(code) + ")", 5000);
  }

  if (closing) {
    // Keep the trip in CLOSING and retry: the driver already ended it locally.
    // A 409 means the server disagrees about the onboard count, so keep that
    // specific alert visible instead of replacing it with a generic one.
    completeBackoffMs_ = completeBackoffMs_ < 60000 ? completeBackoffMs_ * 2 : 60000;
    if (code != 409) {
      AlertManager::instance().trigger(AlertLevel::WARNING, "Trip sync pending", 3000);
    }
  } else {
    TripManager::instance().setCompletePending(false);
    if (code <= 0 || code == 408 || code >= 500) {
      TripManager::instance().queueCompletion();
      AlertManager::instance().trigger(
          AlertLevel::WARNING, "Trip ended; sync pending", 4000);
    }
  }
  Serial.printf("[net] complete trip failed (HTTP %d): %s\n", code, response.c_str());
}

void NodeRedManager::loop() {
  uint32_t now = millis();

  if (TripManager::instance().startPending()) {
    if (now - lastCommandMs_ >= 1500) {
      lastCommandMs_ = now;
      sendStartTrip();
    }
    return;
  }

  // A trip started while the link was down: bind it before its events are sent
  // so every attendance row carries the backend trip id.
  bool awaitingBind =
      TripManager::instance().hasTrip() && !TripManager::instance().bound();
  if (awaitingBind) {
    if (now - lastBindAttemptMs_ >= bindBackoffMs_) {
      lastBindAttemptMs_ = now;
      sendStartTrip();
      return;
    }
    // While the bind backoff waits, keep GPS, heartbeat and roster running.
  } else if (StorageManager::instance().eventCount() > 0 &&
             now - lastEventAttemptMs_ >= eventBackoffMs_) {
    lastEventAttemptMs_ = now;
    sendOneEvent();
    return;
  }

  if (TripManager::instance().completePending()) {
    if (now - lastCommandMs_ >= 1500) {
      lastCommandMs_ = now;
      sendCompleteTrip();
    }
    return;
  }

  if (TripManager::instance().isClosing() &&
      StorageManager::instance().eventCount() == 0) {
    if (now - lastCompleteAttemptMs_ >= completeBackoffMs_) {
      lastCompleteAttemptMs_ = now;
      sendCompleteTrip();
    }
    return;
  }

  if (GPSManager::instance().hasRecentFix() && now - lastGpsMs_ >= GPS_SEND_INTERVAL_MS) {
    lastGpsMs_ = now;
    sendGps();
    return;
  }

  if (!heartbeatSent_ || now - lastHeartbeatMs_ >= heartbeatIntervalMs_) {
    lastHeartbeatMs_ = now;
    heartbeatSent_ = true;
    sendHeartbeat();
    return;
  }

  uint32_t rosterInterval = rosterLoaded_ ? ROSTER_REFRESH_MS : 60000UL;
  if (!rosterLoaded_ || now - lastRosterMs_ >= rosterInterval) {
    lastRosterMs_ = now;
    syncRoster();
  }
}
