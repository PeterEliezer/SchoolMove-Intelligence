#include "WiFiManager.h"

#include "config.h"

WiFiManager& WiFiManager::instance() {
  static WiFiManager manager;
  return manager;
}

void WiFiManager::begin() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  started_ = true;
  retryDelayMs_ = 2000;
  lastAttemptMs_ = millis();
  Serial.printf("[wifi] connecting to %s\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

void WiFiManager::loop() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!wasConnected_) {
      Serial.printf(
          "[wifi] connected, ip=%s rssi=%d dBm\n",
          WiFi.localIP().toString().c_str(),
          WiFi.RSSI());
    }
    wasConnected_ = true;
    retryDelayMs_ = 2000;
    return;
  }
  if (wasConnected_) {
    Serial.println("[wifi] connection lost");
    wasConnected_ = false;
  }

  uint32_t now = millis();
  if (!started_ || now - lastAttemptMs_ >= retryDelayMs_) {
    lastAttemptMs_ = now;
    started_ = true;
    Serial.printf("[wifi] retrying in backoff %lu ms\n", static_cast<unsigned long>(retryDelayMs_));
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    retryDelayMs_ = retryDelayMs_ < 60000 ? retryDelayMs_ * 2 : 60000;
  }
}

bool WiFiManager::connected() { return WiFi.status() == WL_CONNECTED; }

String WiFiManager::localIp() { return WiFi.localIP().toString(); }

int WiFiManager::rssi() { return WiFi.RSSI(); }
