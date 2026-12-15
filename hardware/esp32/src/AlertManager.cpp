#include "AlertManager.h"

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

constexpr uint32_t kBeepOnMs = 120;
constexpr uint32_t kBeepGapMs = 110;
}  // namespace

AlertManager& AlertManager::instance() {
  static AlertManager manager;
  return manager;
}

void AlertManager::begin() {
  if (mutex_ == nullptr) mutex_ = xSemaphoreCreateMutex();
  pinMode(LED_GREEN_PIN, OUTPUT);
  pinMode(LED_RED_PIN, OUTPUT);
  pinMode(LED_YELLOW_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
#ifdef BUZZER_ALT_PIN
  pinMode(BUZZER_ALT_PIN, OUTPUT);
#endif
  applyLeds(AlertLevel::INFO);
  digitalWrite(BUZZER_PIN, LOW);
#ifdef BUZZER_ALT_PIN
  digitalWrite(BUZZER_ALT_PIN, LOW);
#endif
}

void AlertManager::applyLeds(AlertLevel level) {
  digitalWrite(LED_GREEN_PIN, level == AlertLevel::SUCCESS ? HIGH : LOW);
  digitalWrite(LED_YELLOW_PIN, level == AlertLevel::WARNING ? HIGH : LOW);
  digitalWrite(LED_RED_PIN, level == AlertLevel::ERROR ? HIGH : LOW);
}

void AlertManager::startBeeps(int count) {
  beepsLeft_ = count;
  buzzerOn_ = false;
  buzzerPhaseMs_ = millis();
}

void AlertManager::trigger(AlertLevel level, const String& message, uint32_t holdMs) {
  MutexGuard guard(mutex_);
  level_ = level;
  message_ = message;
  untilMs_ = millis() + holdMs;
  active_ = true;
  int beeps = 1;
  if (level == AlertLevel::WARNING) beeps = 2;
  if (level == AlertLevel::ERROR) beeps = 3;
  startBeeps(beeps);
  Serial.printf("[alert] %s\n", message.c_str());
}

void AlertManager::setBackground(AlertLevel level) {
  MutexGuard guard(mutex_);
  background_ = level;
}

AlertSnapshot AlertManager::snapshot() {
  MutexGuard guard(mutex_);
  AlertSnapshot snap;
  snap.level = level_;
  snap.message = message_;
  snap.messageFresh = active_ && static_cast<int32_t>(untilMs_ - millis()) > 0;
  return snap;
}

void AlertManager::loop() {
  // Hold the same mutex trigger() uses: the network and GSM tasks call
  // trigger(), so the beep timing must not read half-updated state.
  MutexGuard guard(mutex_);

  bool active = active_ && static_cast<int32_t>(untilMs_ - millis()) > 0;
  applyLeds(active ? level_ : background_);

  uint32_t now = millis();
  if (beepsLeft_ > 0) {
    if (!buzzerOn_ && now - buzzerPhaseMs_ >= kBeepGapMs) {
      buzzerOn_ = true;
      buzzerPhaseMs_ = now;
      --beepsLeft_;
    } else if (buzzerOn_ && now - buzzerPhaseMs_ >= kBeepOnMs) {
      buzzerOn_ = false;
      buzzerPhaseMs_ = now;
    }
  } else {
    buzzerOn_ = false;
  }

  int level = buzzerOn_ ? HIGH : LOW;
#if BUZZER_ACTIVE_HIGH
  digitalWrite(BUZZER_PIN, level);
#else
  digitalWrite(BUZZER_PIN, level == HIGH ? LOW : HIGH);
#endif
#ifdef BUZZER_ALT_PIN
  int altLevel = level;
#if !BUZZER_ACTIVE_HIGH
  altLevel = level == HIGH ? LOW : HIGH;
#endif
  digitalWrite(BUZZER_ALT_PIN, altLevel);
#endif
}
