/*
 * SchoolMove Intelligence - ESP32 vehicle unit
 *
 * Responsibilities:
 *   - keep Wi-Fi connected and send an authenticated heartbeat every ~30 s
 *   - stream GPS fixes (source=device) to POST /api/devices/gps
 *   - read AS608 fingerprint matches and send only the matched template id to
 *     POST /api/devices/fingerprint-event (the sensor performs matching)
 *
 * The backend applies the same trip/assignment rules as manual entry. This
 * firmware never sends fingerprint images, student names or bus ids: the token
 * identifies the device and its assigned bus.
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Adafruit_Fingerprint.h>
#include <TinyGPSPlus.h>

#include "config.h"

namespace {

HardwareSerial fingerprintSerial(1);
HardwareSerial gpsSerial(2);

Adafruit_Fingerprint fingerprint(&fingerprintSerial);
TinyGPSPlus gps;

WiFiClient plainClient;
WiFiClientSecure secureClient;

unsigned long lastHeartbeatAt = 0;
unsigned long lastGpsSentAt = 0;
unsigned long lastGpsLogAt = 0;
unsigned long lastFingerprintAttemptAt = 0;
unsigned long lastFingerprintEventAt = 0;
unsigned long heartbeatIntervalMs = 30000;
bool fingerprintReady = false;
bool fingerWasPresent = false;

struct GpsFix {
  double latitude;
  double longitude;
  double accuracy;
};

GpsFix pendingFixes[GPS_BUFFER_SIZE];
size_t pendingCount = 0;

void blink(int times = 1) {
  for (int i = 0; i < times; ++i) {
    digitalWrite(STATUS_LED_PIN, HIGH);
    delay(40);
    digitalWrite(STATUS_LED_PIN, LOW);
    delay(60);
  }
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    return;
  }
  Serial.printf("[wifi] connecting to %s\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 20000) {
    delay(250);
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[wifi] connected, ip=%s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("[wifi] not connected yet; will retry");
  }
}

int postJson(const String &path, const String &body, String &response) {
  String url = String(API_BASE_URL) + path;
  HTTPClient http;
  bool started = false;
  if (url.startsWith("https://")) {
    // The pilot accepts the platform certificate without pinning. Replace with
    // a root CA (secureClient.setCACert(...)) before handling real child data.
    secureClient.setInsecure();
    started = http.begin(secureClient, url);
  } else {
    started = http.begin(plainClient, url);
  }
  if (!started) {
    Serial.printf("[http] cannot start request to %s\n", url.c_str());
    return -1;
  }

  http.setTimeout(25000); // Render free tier can take ~60 s to wake.
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", DEVICE_TOKEN);

  int code = http.POST(body);
  response = http.getString();
  http.end();
  return code;
}

void queueFix(const GpsFix &fix) {
  if (pendingCount < GPS_BUFFER_SIZE) {
    pendingFixes[pendingCount++] = fix;
    return;
  }
  // Keep the newest fixes when the buffer is full.
  for (size_t i = 1; i < GPS_BUFFER_SIZE; ++i) {
    pendingFixes[i - 1] = pendingFixes[i];
  }
  pendingFixes[GPS_BUFFER_SIZE - 1] = fix;
}

bool sendFix(const GpsFix &fix) {
  char body[160];
  snprintf(
      body,
      sizeof(body),
      "{\"latitude\":%.7f,\"longitude\":%.7f,\"accuracy\":%.1f}",
      fix.latitude,
      fix.longitude,
      fix.accuracy);

  String response;
  int code = postJson("/api/devices/gps", body, response);
  if (code == 201) {
    return true;
  }
  Serial.printf("[gps] send failed (HTTP %d): %s\n", code, response.c_str());
  return false;
}

void flushPendingFixes() {
  while (pendingCount > 0) {
    if (!sendFix(pendingFixes[0])) {
      return;
    }
    for (size_t i = 1; i < pendingCount; ++i) {
      pendingFixes[i - 1] = pendingFixes[i];
    }
    --pendingCount;
  }
}

void heartbeat() {
  String response;
  char body[64];
  snprintf(body, sizeof(body), "{\"firmware_version\":\"%s\"}", FIRMWARE_VERSION);

  int code = postJson("/api/devices/heartbeat", body, response);
  if (code != 200) {
    Serial.printf("[heartbeat] failed (HTTP %d): %s\n", code, response.c_str());
    return;
  }

  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, response);
  if (error) {
    Serial.printf("[heartbeat] invalid JSON: %s\n", error.c_str());
    return;
  }

  long interval = doc["heartbeat_interval_seconds"] | 30;
  if (interval >= 5 && interval <= 600) {
    heartbeatIntervalMs = static_cast<unsigned long>(interval) * 1000UL;
  }

  JsonVariant trip = doc["active_trip"]["id"];
  if (trip.isNull()) {
    Serial.println("[heartbeat] ok; no active trip");
  } else {
    Serial.printf("[heartbeat] ok; active trip #%ld\n", trip.as<long>());
  }
  blink(1);
}

void sendGpsIfDue() {
  if (millis() - lastGpsSentAt < GPS_SEND_INTERVAL_MS) {
    return;
  }
  lastGpsSentAt = millis();

  if (!gps.location.isValid() || gps.location.age() > 5000) {
    if (millis() - lastGpsLogAt > 30000) {
      lastGpsLogAt = millis();
      Serial.println("[gps] waiting for a valid fix (check antenna and sky view)");
    }
    return;
  }

  GpsFix fix;
  fix.latitude = gps.location.lat();
  fix.longitude = gps.location.lng();
  fix.accuracy = gps.hdop.isValid() ? gps.hdop.hdop() * 5.0 : 0.0;

  Serial.printf(
      "[gps] %.6f, %.6f (±%.1f m, %u sats)\n",
      fix.latitude,
      fix.longitude,
      fix.accuracy,
      gps.satellites.value());

  if (sendFix(fix)) {
    flushPendingFixes();
  } else {
    queueFix(fix);
    Serial.printf("[gps] buffered offline; %u fix(es) pending\n", (unsigned) pendingCount);
  }
}

void sendFingerprintMatch(uint16_t templateId) {
  char body[96];
  snprintf(body, sizeof(body), "{\"sensor_template_id\":\"%u\"}", templateId);

  String response;
  int code = postJson("/api/devices/fingerprint-event", body, response);
  if (code == 201) {
    JsonDocument doc;
    if (!deserializeJson(doc, response)) {
      const char *eventType = doc["event_type"] | "event";
      long studentId = doc["student_id"] | 0;
      Serial.printf(
          "[fp] template %u -> %s for student #%ld\n", templateId, eventType, studentId);
    } else {
      Serial.printf("[fp] template %u recorded\n", templateId);
    }
    blink(2);
  } else if (code == 404) {
    Serial.printf("[fp] template %u is not enrolled on this device\n", templateId);
  } else if (code == 409) {
    Serial.printf("[fp] ignored by business rules (HTTP 409): %s\n", response.c_str());
  } else {
    Serial.printf("[fp] send failed (HTTP %d): %s\n", code, response.c_str());
  }
}

void pollFingerprint() {
  if (!fingerprintReady || millis() - lastFingerprintAttemptAt < 200) {
    return;
  }
  lastFingerprintAttemptAt = millis();

  uint8_t result = fingerprint.getImage();
  if (result == FINGERPRINT_NOFINGER) {
    fingerWasPresent = false;
    return;
  }
  if (result != FINGERPRINT_OK) {
    return;
  }

  // One event per finger placement: wait until the finger is removed.
  if (fingerWasPresent) {
    return;
  }
  fingerWasPresent = true;

  if (millis() - lastFingerprintEventAt < FINGERPRINT_COOLDOWN_MS) {
    Serial.println("[fp] cooling down; remove and replace the finger");
    return;
  }

  result = fingerprint.image2Tz();
  if (result != FINGERPRINT_OK) {
    Serial.println("[fp] could not read the image; try again");
    return;
  }

  result = fingerprint.fingerSearch();
  if (result != FINGERPRINT_OK) {
    Serial.println("[fp] no enrolled match");
    return;
  }

  lastFingerprintEventAt = millis();
  sendFingerprintMatch(fingerprint.fingerID);
}

void setupFingerprint() {
  fingerprintSerial.begin(FP_BAUD, SERIAL_8N1, FP_RX_PIN, FP_TX_PIN);
  delay(200);
  if (!fingerprint.begin(FP_BAUD)) {
    Serial.println("[fp] AS608 not detected; GPS and heartbeat continue");
    return;
  }
  if (!fingerprint.verifyPassword()) {
    Serial.println("[fp] AS608 did not accept the password; check wiring and power");
    return;
  }
  fingerprintReady = true;
  Serial.println("[fp] AS608 ready");
}

} // namespace

void setup() {
  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);

  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("SchoolMove Intelligence device unit");
  Serial.printf("device id: %s, firmware: %s\n", DEVICE_ID, FIRMWARE_VERSION);

  gpsSerial.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  setupFingerprint();
  connectWifi();
  heartbeat();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWifi();
  }

  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  if (WiFi.status() == WL_CONNECTED) {
    if (millis() - lastHeartbeatAt >= heartbeatIntervalMs) {
      lastHeartbeatAt = millis();
      heartbeat();
    }
    sendGpsIfDue();
  }

  pollFingerprint();
  delay(20);
}
