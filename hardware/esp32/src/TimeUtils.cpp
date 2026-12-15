#include "TimeUtils.h"

#include <time.h>

#include "config.h"

namespace {
// Anything before 2024-01-01 means SNTP has not produced a real time yet.
constexpr time_t kMinValidEpoch = 1704067200;
}

bool clockValid() { return time(nullptr) >= kMinValidEpoch; }

String isoNowUtc() {
  if (!clockValid()) return String();
  time_t now = time(nullptr);
  struct tm utc {};
  gmtime_r(&now, &utc);
  char buffer[24];
  strftime(buffer, sizeof(buffer), "%Y-%m-%dT%H:%M:%SZ", &utc);
  return String(buffer);
}

String localClockHhMm() {
  if (!clockValid()) return String("--:--");
  time_t local = time(nullptr) + (LOCAL_UTC_OFFSET_MINUTES * 60L);
  struct tm parts {};
  gmtime_r(&local, &parts);
  char buffer[8];
  strftime(buffer, sizeof(buffer), "%H:%M", &parts);
  return String(buffer);
}
