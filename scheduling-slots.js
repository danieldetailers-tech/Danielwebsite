// Shared appointment slot rules for the public site and admin dashboard.
(function () {
  const APPOINTMENT_BLOCKED_DATES = new Set([
    "2026-07-22",
    "2026-07-23",
    "2026-07-29",
  ]);

  const MIN_BOOKING_LEAD_HOURS = 24;
  const MIN_BOOKING_LEAD_MS = MIN_BOOKING_LEAD_HOURS * 60 * 60 * 1000;

  const WEEKDAY_TIME = { min: "13:00", max: "20:00" };
  const WEEKEND_TIME = { min: "10:00", max: "18:00" };

  function parseISODateLocal(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function timeStringToMinutes(t) {
    const [h, m] = String(t || "").split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  }

  function buildQuarterHourSlotStrings(minStr, maxStr) {
    const lo = timeStringToMinutes(minStr);
    const hi = timeStringToMinutes(maxStr);
    if (lo == null || hi == null || lo > hi) return [];
    const out = [];
    for (let m = lo; m <= hi; m += 15) {
      const hh = Math.floor(m / 60);
      const mm = m % 60;
      out.push(`${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`);
    }
    return out;
  }

  function getTimeWindowForISODate(iso) {
    const dt = parseISODateLocal(iso);
    if (!dt || Number.isNaN(dt.getTime())) return null;
    const dow = dt.getDay();
    const isWeekend = dow === 0 || dow === 6;
    return isWeekend ? WEEKEND_TIME : WEEKDAY_TIME;
  }

  function isAppointmentDateBlocked(iso) {
    return APPOINTMENT_BLOCKED_DATES.has(String(iso || "").trim());
  }

  function getAllowedAppointmentSlotsForISODate(iso) {
    if (isAppointmentDateBlocked(iso)) return [];

    const dt = parseISODateLocal(iso);
    if (!dt || Number.isNaN(dt.getTime())) return null;
    const dow = dt.getDay();

    if (dow === 1 || dow === 2) return [];

    if (dow === 3) return ["18:00"];
    if (dow === 4) return ["08:00", "13:00"];
    if (dow === 5) return ["08:00", "13:00"];
    if (dow === 0) return [];
    if (dow === 6) return ["10:00", "14:30", "18:00"];

    const win = getTimeWindowForISODate(iso);
    if (!win) return null;
    return buildQuarterHourSlotStrings(win.min, win.max);
  }

  function formatTimeSlotLabel(hhmm) {
    const [h, m] = String(hhmm).split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return String(hhmm);
    const d = new Date(2000, 0, 1, h, m, 0, 0);
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  function mergeSlotsWithForceOpen(baseSlots, forceOpenTimes) {
    const merged = new Set(Array.isArray(baseSlots) ? baseSlots : []);
    for (const t of forceOpenTimes || []) {
      if (t) merged.add(t);
    }
    return [...merged].sort();
  }

  function appointmentLocalDate(iso, hhmm) {
    const dt = parseISODateLocal(iso);
    if (!dt || Number.isNaN(dt.getTime())) return null;
    const [h, m] = String(hhmm || "").split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    dt.setHours(h, m, 0, 0);
    return dt;
  }

  function isSlotBookableWithLeadTime(iso, hhmm, now = new Date(), leadMs = MIN_BOOKING_LEAD_MS) {
    const appt = appointmentLocalDate(iso, hhmm);
    if (!appt) return false;
    return appt.getTime() >= now.getTime() + leadMs;
  }

  function filterSlotsByBookingLeadTime(iso, slots, now = new Date(), leadMs = MIN_BOOKING_LEAD_MS) {
    return (slots || []).filter((t) => isSlotBookableWithLeadTime(iso, t, now, leadMs));
  }

  function hasBookableSlotsAfterLeadTime(iso, slots, now = new Date(), leadMs = MIN_BOOKING_LEAD_MS) {
    return filterSlotsByBookingLeadTime(iso, slots, now, leadMs).length > 0;
  }

  function getCustomerVisibleSlots(iso, scheduleData) {
    const base = getAllowedAppointmentSlotsForISODate(iso);
    if (base == null) return [];
    const forceOpen = (scheduleData?.overrides || [])
      .filter((o) => o.isAvailable)
      .map((o) => String(o.time || "").trim())
      .filter(Boolean);
    const merged = mergeSlotsWithForceOpen(base, forceOpen);
    const unavailable = new Set(
      (scheduleData?.effectiveBookedTimes || []).map((t) => String(t || "").trim()).filter(Boolean),
    );
    return merged.filter((t) => !unavailable.has(t));
  }

  window.DDScheduling = {
    MIN_BOOKING_LEAD_HOURS,
    isAppointmentDateBlocked,
    getAllowedAppointmentSlotsForISODate,
    formatTimeSlotLabel,
    mergeSlotsWithForceOpen,
    isSlotBookableWithLeadTime,
    filterSlotsByBookingLeadTime,
    hasBookableSlotsAfterLeadTime,
    getCustomerVisibleSlots,
  };
})();
