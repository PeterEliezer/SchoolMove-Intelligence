# AS608 fingerprint module

The AS608 performs template matching internally and exposes the matched template
ID. The firmware sends only that ID to `POST /api/devices/fingerprint-event`;
images and raw templates never leave the sensor and are never stored.

## Enrollment

1. Enrol finger templates in the sensor (vendor tool or a temporary sketch) and
   note each template ID.
2. Record the same ID in the admin **Fingerprint** screen through
   `POST /api/fingerprint-enrollments`, with:
   - `sensor_template_id` - the ID stored in the sensor
   - `sensor_device_id` - the device's `device_id`, or empty to allow any device
   - the student it belongs to
3. During an active trip, a match resolves to that student. The default
   `event_type=auto` boards on the first scan and exits on the second.

Unknown templates and templates enrolled to another device return `404`.

## Safety

Use test data or consenting volunteers. Do not enrol real children until
consent, retention and access policies are approved.
