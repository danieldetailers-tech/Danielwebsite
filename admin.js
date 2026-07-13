{
  const $ = (sel) => document.querySelector(sel);
  const ADMIN_TOKEN_KEY = "dd_admin_token";
  const API_BASE = "https://daniels-detailers-api.danieldetailers.workers.dev";

  function apiUrl(path) {
    const base = String(API_BASE || "").trim().replace(/\/+$/, "");
    if (!base) return path;
    return `${base}${path.startsWith("/") ? path : `/${path}`}`;
  }

  function getToken() {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (!token) {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      return;
    }
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  }

  async function apiFetch(path, init = {}) {
    const token = getToken();
    const headers = new Headers(init.headers || {});
    headers.set("Accept", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const res = await fetch(apiUrl(path), { ...init, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = typeof data?.error === "string" ? data.error : "Request failed.";
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function dashboardVisible(visible) {
    $("#admin-dashboard").classList.toggle("admin-hidden", !visible);
  }

  function setStatus(message) {
    $("#admin-status").textContent = message || "";
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function normalizeTimeHHMM(value) {
    const s = String(value || "").trim();
    const m = /^(\d{1,2}):(\d{2})/.exec(s);
    if (!m) return "";
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return "";
    return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  }

  function formatTime12Hour(hhmm) {
    const [h, m] = String(hhmm || "").split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return String(hhmm || "");
    const d = new Date(2000, 0, 1, h, m, 0, 0);
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true });
  }

  function formatDateMDY(isoDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || "").trim());
    if (!m) return String(isoDate || "");
    return `${m[2]}-${m[3]}-${m[1]}`;
  }

  let lastScheduleData = null;

  function slotStatusLabel(time, scheduleData) {
    const booked = new Set(
      (scheduleData?.reservations || []).map((r) => normalizeTimeHHMM(r.time)).filter(Boolean),
    );
    const blocked = new Set(
      (scheduleData?.overrides || [])
        .filter((o) => !o.isAvailable)
        .map((o) => normalizeTimeHHMM(o.time))
        .filter(Boolean),
    );
    const forcedOpen = new Set(
      (scheduleData?.overrides || [])
        .filter((o) => o.isAvailable)
        .map((o) => normalizeTimeHHMM(o.time))
        .filter(Boolean),
    );
    if (booked.has(time)) return "booked";
    if (blocked.has(time)) return "blocked";
    if (forcedOpen.has(time)) return "forced open";
    return "available";
  }

  function syncOverrideTimeSelect() {
    const select = $("#admin-override-time");
    const hint = $("#admin-override-time-hint");
    const modeSelect = $("#admin-override-form select[name='mode']");
    if (!select) return;

    const date = $("#admin-date").value;
    const mode = String(modeSelect?.value || "block");
    const scheduling = window.DDScheduling;
    const prev = select.value;

    select.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a time";
    placeholder.disabled = true;
    placeholder.selected = true;
    select.appendChild(placeholder);

    if (!date) {
      select.disabled = true;
      if (hint) hint.textContent = "Pick a service date first.";
      return;
    }

    if (!scheduling) {
      select.disabled = true;
      if (hint) hint.textContent = "Scheduling rules failed to load.";
      return;
    }

    const ruleSlots = scheduling.getAllowedAppointmentSlotsForISODate(date);
    if (ruleSlots == null) {
      select.disabled = true;
      if (hint) hint.textContent = "Choose a valid service date.";
      return;
    }

    if (ruleSlots.length === 0) {
      select.disabled = true;
      if (hint) hint.textContent = "No scheduled appointment slots on this date.";
      return;
    }

    const visibleSlots = scheduling.getCustomerVisibleSlots(date, lastScheduleData);
    let options;
    if (mode === "open") {
      const visible = new Set(visibleSlots);
      options = ruleSlots.filter((t) => !visible.has(t));
      if (options.length === 0) {
        options = ruleSlots.filter((t) => slotStatusLabel(t, lastScheduleData) === "blocked");
      }
    } else {
      options = visibleSlots.length > 0 ? visibleSlots : ruleSlots;
    }

    if (options.length === 0) {
      select.disabled = true;
      if (hint) {
        hint.textContent =
          mode === "open"
            ? "All scheduled slots are already open for customers on this date."
            : "No available slots left to block on this date.";
      }
      return;
    }

    for (const time of options) {
      const opt = document.createElement("option");
      opt.value = time;
      const status = slotStatusLabel(time, lastScheduleData);
      opt.textContent = `${scheduling.formatTimeSlotLabel(time)} (${status})`;
      select.appendChild(opt);
    }

    select.disabled = false;
    if (prev && options.includes(prev)) select.value = prev;
    if (hint) {
      hint.textContent =
        mode === "open"
          ? "Choose a scheduled slot to force open for customers."
          : "Choose a currently available slot to block.";
    }
  }

  function renderAppointments(items) {
    const list = $("#admin-appointments-list");
    list.innerHTML = "";
    if (!Array.isArray(items) || items.length === 0) {
      list.innerHTML = '<div class="review-card"><div class="review-text">No appointments for this date.</div></div>';
      return;
    }

    items
      .slice()
      .sort((a, b) => {
        const da = String(a?.isoDate || "");
        const db = String(b?.isoDate || "");
        if (da !== db) return da < db ? -1 : 1;
        const ta = String(a?.time || "");
        const tb = String(b?.time || "");
        if (ta !== tb) return ta < tb ? -1 : 1;
        return Number(a?.id || 0) - Number(b?.id || 0);
      })
      .forEach((a) => {
        const firstName = String(a.clientFirstName || "").trim();
        const lastName = String(a.clientLastName || "").trim();
        const customerName = [firstName, lastName].filter(Boolean).join(" ") || "N/A";
        const card = document.createElement("div");
        card.className = "review-card";
        card.innerHTML = `
        <div class="review-meta">
          <div class="review-name">${formatTime12Hour(a.time)} - ${escapeHtml(customerName)}</div>
          <button class="btn admin-cancel-btn" type="button" data-id="${a.id}">Cancel</button>
        </div>
        <div class="review-text">
          Date: ${formatDateMDY(a.isoDate)}<br/>
          Phone: ${escapeHtml(a.clientPhone || "N/A")}
        </div>
      `;
        list.appendChild(card);
      });
  }

  function renderOverrides(items) {
    const list = $("#admin-overrides-list");
    list.innerHTML = "";
    if (!Array.isArray(items) || items.length === 0) {
      list.innerHTML = '<div class="review-card"><div class="review-text">No slot overrides for this date.</div></div>';
      return;
    }
    items.forEach((o) => {
      const time = normalizeTimeHHMM(o.time) || o.time;
      const card = document.createElement("div");
      card.className = "review-card";
      card.innerHTML = `
        <div class="review-meta">
          <div class="review-name">${formatTime12Hour(time)}</div>
          <div class="review-rating">${o.isAvailable ? "FORCED OPEN" : "BLOCKED"}</div>
          <button class="btn admin-override-delete-btn" type="button" data-date="${escapeHtml(o.isoDate)}" data-time="${escapeHtml(time)}">Remove</button>
        </div>
        <div class="review-text">Note: ${escapeHtml(o.note || "n/a")}</div>
      `;
      list.appendChild(card);
    });
  }

  function renderReviews(items) {
    const list = $("#admin-reviews-list");
    if (!list) return;
    list.innerHTML = "";
    if (!Array.isArray(items) || items.length === 0) {
      list.innerHTML = '<div class="review-card"><div class="review-text">No reviews yet.</div></div>';
      return;
    }

    items
      .slice()
      .reverse()
      .forEach((r) => {
        const stars = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
        const card = document.createElement("div");
        card.className = "review-card";
        card.innerHTML = `
          <div class="review-meta">
            <div class="review-name">${escapeHtml(r.firstName)} ${escapeHtml(r.lastName)}</div>
            <div class="review-rating" aria-label="${Number(r.rating)} out of 5 stars">${stars}</div>
            <button class="btn admin-review-delete-btn" type="button" data-id="${r.id}">Remove</button>
          </div>
          <div class="review-text">${escapeHtml(r.comment)}</div>
        `;
        list.appendChild(card);
      });
  }

  async function loadReviews() {
    const list = $("#admin-reviews-list");
    if (!list) return;
    list.innerHTML = '<div class="review-card"><div class="review-text">Loading reviews…</div></div>';
    try {
      const data = await apiFetch("/api/reviews");
      renderReviews(data.reviews || []);
      setStatus("Reviews loaded.");
    } catch (err) {
      renderReviews([]);
      setStatus(err.message || "Failed to load reviews.");
    }
  }

  async function loadSchedule() {
    const date = $("#admin-date").value;
    if (!date) {
      setStatus("Pick a date first.");
      return;
    }
    setStatus("Loading schedule...");
    try {
      const data = await apiFetch(`/api/admin/appointments?date=${encodeURIComponent(date)}`);
      lastScheduleData = data;
      renderAppointments(data.reservations || []);
      renderOverrides(data.overrides || []);
      syncOverrideTimeSelect();
      setStatus(`Loaded service day ${date}.`);
    } catch (err) {
      lastScheduleData = null;
      syncOverrideTimeSelect();
      if (err.status === 401) {
        setToken("");
        dashboardVisible(false);
      }
      setStatus(err.message || "Failed to load schedule.");
    }
  }

  function wireLogin() {
    const form = $("#admin-login-form");
    const status = $("#admin-login-status");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const password = $("#admin-password").value;
      status.textContent = "Logging in...";
      try {
        const data = await apiFetch("/api/admin/login", {
          method: "POST",
          body: JSON.stringify({ password }),
        });
        setToken(data.token || "");
        status.textContent = "Logged in.";
        dashboardVisible(true);
        await Promise.all([loadSchedule(), loadReviews()]);
      } catch (err) {
        status.textContent = err.message || "Login failed.";
      }
    });
  }

  function wireAdminActions() {
    $("#admin-refresh-btn").addEventListener("click", loadSchedule);
    $("#admin-date").addEventListener("change", () => {
      lastScheduleData = null;
      syncOverrideTimeSelect();
      if (getToken()) loadSchedule();
    });
    const overrideMode = $("#admin-override-form select[name='mode']");
    if (overrideMode) overrideMode.addEventListener("change", syncOverrideTimeSelect);
    const refreshReviewsBtn = $("#admin-reviews-refresh-btn");
    if (refreshReviewsBtn) refreshReviewsBtn.addEventListener("click", loadReviews);
    $("#admin-logout-btn").addEventListener("click", () => {
      setToken("");
      dashboardVisible(false);
      setStatus("Logged out.");
    });

    $("#admin-appointments-list").addEventListener("click", async (e) => {
      const btn = e.target.closest(".admin-cancel-btn");
      if (!btn) return;
      const id = btn.getAttribute("data-id");
      if (!id) return;
      setStatus("Canceling appointment...");
      try {
        await apiFetch(`/api/admin/appointments/${encodeURIComponent(id)}`, { method: "DELETE" });
        await loadSchedule();
        setStatus("Appointment canceled.");
      } catch (err) {
        setStatus(err.message || "Cancel failed.");
      }
    });

    $("#admin-add-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const date = $("#admin-date").value;
      if (!date) {
        setStatus("Pick a date before adding.");
        return;
      }
      const fd = new FormData(e.currentTarget);
      const payload = {
        date,
        time: normalizeTimeHHMM(String(fd.get("time") || "")),
        firstName: String(fd.get("firstName") || ""),
        lastName: String(fd.get("lastName") || ""),
        phone: String(fd.get("phone") || ""),
        email: String(fd.get("email") || ""),
        notes: String(fd.get("notes") || ""),
      };
      if (!payload.time) {
        setStatus("Enter a valid time (HH:MM).");
        return;
      }
      setStatus("Adding appointment...");
      try {
        await apiFetch("/api/admin/appointments", { method: "POST", body: JSON.stringify(payload) });
        e.currentTarget.reset();
        await loadSchedule();
        setStatus("Appointment added.");
      } catch (err) {
        setStatus(err.message || "Add failed.");
      }
    });

    $("#admin-override-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const date = $("#admin-date").value;
      if (!date) {
        setStatus("Pick a date before changing availability.");
        return;
      }
      const fd = new FormData(e.currentTarget);
      const mode = String(fd.get("mode") || "block");
      const payload = {
        date,
        time: normalizeTimeHHMM(String(fd.get("time") || "")),
        isAvailable: mode === "open",
        note: String(fd.get("note") || ""),
      };
      if (!payload.time) {
        setStatus("Choose a time slot.");
        return;
      }
      setStatus("Saving slot override...");
      try {
        await apiFetch("/api/admin/availability", { method: "POST", body: JSON.stringify(payload) });
        e.currentTarget.reset();
        await loadSchedule();
        setStatus("Slot override saved.");
      } catch (err) {
        setStatus(err.message || "Override failed.");
      }
    });

    $("#admin-overrides-list").addEventListener("click", async (e) => {
      const btn = e.target.closest(".admin-override-delete-btn");
      if (!btn) return;
      const date = btn.getAttribute("data-date");
      const time = btn.getAttribute("data-time");
      if (!date || !time) return;
      if (!window.confirm(`Remove override for ${time} on ${date}?`)) return;
      setStatus("Removing override...");
      try {
        await apiFetch(
          `/api/admin/availability?date=${encodeURIComponent(date)}&time=${encodeURIComponent(time)}`,
          { method: "DELETE" },
        );
        await loadSchedule();
        setStatus("Override removed.");
      } catch (err) {
        setStatus(err.message || "Remove override failed.");
      }
    });

    const reviewsList = $("#admin-reviews-list");
    if (reviewsList) {
      reviewsList.addEventListener("click", async (e) => {
        const btn = e.target.closest(".admin-review-delete-btn");
        if (!btn) return;
        const id = btn.getAttribute("data-id");
        if (!id) return;
        if (!window.confirm("Remove this review? This cannot be undone.")) return;
        setStatus("Removing review...");
        try {
          await apiFetch(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: "DELETE" });
          await loadReviews();
          setStatus("Review removed.");
        } catch (err) {
          setStatus(err.message || "Remove failed.");
        }
      });
    }
  }

  function init() {
    $("#admin-date").value = todayISO();
    wireLogin();
    wireAdminActions();
    syncOverrideTimeSelect();
    if (getToken()) {
      dashboardVisible(true);
      loadSchedule();
      loadReviews();
    }
  }

  init();
}
