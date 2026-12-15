#include "GSMSmsManager.h"

#include <ArduinoJson.h>

#include "StorageManager.h"
#include "config.h"

GSMSmsManager& GSMSmsManager::instance() {
  static GSMSmsManager manager;
  return manager;
}

void GSMSmsManager::begin() {
#if !ENABLE_GSM_SMS
  Serial.println("[gsm] SMS disabled in config.h");
#else
  Serial.println("[gsm] SMS task will initialise the SIM800L independently of Wi-Fi");
#endif
}

bool GSMSmsManager::ready() { return ready_; }

void GSMSmsManager::flushInput() {
  while (serial_.available() > 0) serial_.read();
}

bool GSMSmsManager::waitFor(const char* expected, uint32_t timeoutMs) {
  String buffer;
  buffer.reserve(128);
  uint32_t start = millis();
  while (millis() - start < timeoutMs) {
    while (serial_.available() > 0) {
      char c = static_cast<char>(serial_.read());
      buffer += c;
      if (buffer.indexOf(expected) >= 0) return true;
      if (buffer.indexOf("ERROR") >= 0) return false;
      if (buffer.length() > 256) buffer.remove(0, 128);
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
  return false;
}

bool GSMSmsManager::sendCommand(
    const String& command, const char* expected, uint32_t timeoutMs) {
  flushInput();
  serial_.print(command);
  serial_.print("\r");
  return waitFor(expected, timeoutMs);
}

bool GSMSmsManager::initModem() {
  Serial.println("[gsm] initialising SIM800L");
  serial_.begin(GSM_BAUD, SERIAL_8N1, GSM_RX_PIN, GSM_TX_PIN);
  vTaskDelay(pdMS_TO_TICKS(1200));
  flushInput();

  if (!sendCommand("AT", "OK", 2500)) {
    Serial.println("[gsm] no AT response; check power, TX/RX and common ground");
    return false;
  }
  sendCommand("ATE0", "OK", 1500);
  if (!sendCommand("AT+CMGF=1", "OK", 2000)) {
    Serial.println("[gsm] modem does not accept text mode");
    return false;
  }
  sendCommand("AT+CSCS=\"GSM\"", "OK", 1500);

  // Prefer the SIM storage; the firmware removes each message after sending.
  sendCommand("AT+CPMS=\"SM\",\"SM\",\"SM\"", "OK", 2000);
  Serial.println("[gsm] SIM800L ready for SMS");
  return true;
}

bool GSMSmsManager::sendSms(const String& phone, const String& text) {
  flushInput();
  serial_.print("AT+CMGS=\"");
  serial_.print(phone);
  serial_.print("\"\r");
  if (!waitFor(">", 5000)) {
    Serial.println("[gsm] modem did not prompt for message text");
    return false;
  }
  serial_.print(text);
  serial_.write(26);  // Ctrl-Z submits the SMS.
  if (!waitFor("+CMGS", 25000)) {
    Serial.println("[gsm] SMS send was not acknowledged");
    return false;
  }
  return true;
}

void GSMSmsManager::loop() {
#if !ENABLE_GSM_SMS
  return;
#else
  uint32_t now = millis();

  if (!ready_) {
    if (now - lastInitMs_ < initBackoffMs_) return;
    lastInitMs_ = now;
    if (initModem()) {
      ready_ = true;
      initBackoffMs_ = 3000;
    } else {
      initBackoffMs_ = initBackoffMs_ < 60000 ? initBackoffMs_ * 2 : 60000;
    }
    return;
  }

  if (now - lastSendMs_ < sendBackoffMs_) return;
  lastSendMs_ = now;

  String line;
  if (!StorageManager::instance().peekSms(line)) {
    sendBackoffMs_ = 2000;
    return;
  }

  JsonDocument doc;
  if (deserializeJson(doc, line)) {
    Serial.println("[gsm] dropping malformed SMS queue entry");
    StorageManager::instance().popSms();
    return;
  }
  String phone = doc["phone"] | "";
  String text = doc["text"] | "";
  if (phone.length() < 8 || text.length() == 0) {
    StorageManager::instance().popSms();
    return;
  }

  Serial.printf("[gsm] sending SMS to %s\n", phone.c_str());
  if (sendSms(phone, text)) {
    StorageManager::instance().popSms();
    sendBackoffMs_ = 2000;
    Serial.println("[gsm] SMS sent");
  } else {
    sendBackoffMs_ = sendBackoffMs_ < 300000 ? sendBackoffMs_ * 2 : 300000;
    Serial.printf("[gsm] retry in %lu ms\n", static_cast<unsigned long>(sendBackoffMs_));
  }
#endif
}
