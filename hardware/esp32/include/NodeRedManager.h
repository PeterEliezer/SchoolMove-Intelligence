// Node-RED gateway client running in a dedicated FreeRTOS task.
//
// The ESP32 sends HTTP to Node-RED, which proxies device calls to the FastAPI
// backend and fans out parent email / Telegram alerts. Because all HTTP runs in
// this task, a slow or unreachable server never blocks RFID scanning, the LCD
// or the physical button.
//
// Sync order matters:
//   1. an explicit start or completion request from the button
//   2. bind a locally started trip so its events carry the backend trip id
//   3. drain the durable attendance queue
//   4. confirm a queued completion, then GPS, heartbeat and roster refresh

#pragma once

#include <Arduino.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>

class NodeRedManager {
 public:
  static NodeRedManager& instance();

  void begin();
  void loop();

 private:
  NodeRedManager() = default;

  WiFiClient plainClient_;
  WiFiClientSecure secureClient_;

  uint32_t heartbeatIntervalMs_ = 30000;
  uint32_t lastHeartbeatMs_ = 0;
  uint32_t lastRosterMs_ = 0;
  uint32_t lastEventAttemptMs_ = 0;
  uint32_t eventBackoffMs_ = 1000;
  uint32_t lastCommandMs_ = 0;
  uint32_t lastAuthAlertMs_ = 0;
  uint32_t lastBindAttemptMs_ = 0;
  uint32_t bindBackoffMs_ = 2000;
  uint32_t lastCompleteAttemptMs_ = 0;
  uint32_t completeBackoffMs_ = 2000;
  uint32_t lastGpsMs_ = 0;
  bool heartbeatSent_ = false;
  bool rosterLoaded_ = false;

  int httpGet(const String& path, String& response);
  int httpPost(const String& path, const String& body, String& response);

  void sendHeartbeat();
  void syncRoster();
  void sendOneEvent();
  void sendGps();
  void sendStartTrip();
  void sendCompleteTrip();
  void noteAuthFailure();
};
