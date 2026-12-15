// Wall-clock helpers. All timestamps sent to the API are UTC ISO-8601.

#pragma once

#include <Arduino.h>

bool clockValid();
String isoNowUtc();
String localClockHhMm();
