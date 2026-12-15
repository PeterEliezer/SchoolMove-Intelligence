#include "WiFiManager.h"

#include "config.h"

#ifndef WIFI_ATTEMPT_TIMEOUT_MS
#define WIFI_ATTEMPT_TIMEOUT_MS 20000UL
#endif
#ifndef WIFI_MAX_RETRY_DELAY_MS
#define WIFI_MAX_RETRY_DELAY_MS 60000UL
#endif

WiFiManager& WiFiManager::instance() {
  static WiFiManager manager;
  return manager;
}

void WiFiManager::begin() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  // The loop below owns reconnection. The stack's own auto-reconnect would
  // fire independently and make the backoff timers meaningless.
  WiFi.setAutoReconnect(false);
  Serial.printf("[wifi] connecting to %s\n", WIFI_SSID);
  nextAttemptMs_ = millis();
  attemptActive_ = false;
  loop();
}

void WiFiManager::startAttempt() {
  attemptActive_ = true;
  attemptStartedMs_ = millis();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

void WiFiManager::loop() {
  wl_status_t status = WiFi.status();
  if (status == WL_CONNECTED) {
    if (!wasConnected_) {
      Serial.printf(
          "[wifi] connected, ip=%s rssi=%d dBm\n",
          WiFi.localIP().toString().c_str(),
          WiFi.RSSI());
    }
    wasConnected_ = true;
    attemptActive_ = false;
    retryDelayMs_ = 2000;
    return;
  }

  bool justLost = false;
  if (wasConnected_) {
    Serial.println("[wifi] connection lost");
    wasConnected_ = false;
    justLost = true;
  }

  uint32_t now = millis();

  if (attemptActive_) {
    // While an attempt is in progress the radio is still working. Restarting it
    // on every loop iteration (the old behaviour) aborted each connection
    // before DHCP could finish.
    bool gaveUp = justLost || status == WL_NO_SSID_AVAIL || status == WL_CONNECT_FAILED;
    bool stalled = now - attemptStartedMs_ >= WIFI_ATTEMPT_TIMEOUT_MS;
    if (!gaveUp && !stalled) return;

    attemptActive_ = false;
    WiFi.disconnect();
    nextAttemptMs_ = now + retryDelayMs_;
    Serial.printf(
        "[wifi] attempt failed (status %d); retry in %lu ms\n",
        static_cast<int>(status),
        static_cast<unsigned long>(retryDelayMs_));
    retryDelayMs_ =
        retryDelayMs_ < WIFI_MAX_RETRY_DELAY_MS ? retryDelayMs_ * 2 : WIFI_MAX_RETRY_DELAY_MS;
    return;
  }

  if (static_cast<int32_t>(now - nextAttemptMs_) < 0) return;
  startAttempt();
}

bool WiFiManager::connected() { return WiFi.status() == WL_CONNECTED; }

String WiFiManager::localIp() { return WiFi.localIP().toString(); }

int WiFiManager::rssi() { return WiFi.RSSI(); }