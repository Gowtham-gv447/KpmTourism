const ADMIN_USER = "srinivasaresidency.travels@gmail.com";
const AUTH_SESSION_KEY = "srinivasa_admin_auth";
const AUTH_HEADER_KEY = "srinivasa_admin_basic";
const AUTH_ROLE_KEY = "srinivasa_admin_role";

document.addEventListener("DOMContentLoaded", () => {
  const loginView = document.getElementById("loginView");
  const dashboardView = document.getElementById("dashboardView");
  const loginForm = document.getElementById("loginForm");
  const loginError = document.getElementById("loginError");
  const logoutBtn = document.getElementById("logoutBtn");
  const saveAllBtn = document.getElementById("saveAllBtn");
  const toast = document.getElementById("toast");
  const loadErrorBanner = document.getElementById("adminLoadErrorBanner");
  const loadErrorText = document.getElementById("adminLoadErrorText");
  const retryLoadBtn = document.getElementById("adminRetryLoadBtn");

  let siteData = structuredClone(DEFAULT_SITE_DATA);
  let serverDataLoaded = false;
  let isSaving = false;
  let isFetchingServerData = false;
  let autoRetryTimer = null;
  let hasUnsavedChanges = false;
  let toastTimer = null;
  const openRoomDetails = new Set();

  function showToast(msg, variant = "success", duration = 3500) {
    if (!toast) return;
    if (toastTimer) clearTimeout(toastTimer);
    toast.classList.remove("is-warning", "is-error");
    if (variant === "warning") toast.classList.add("is-warning");
    if (variant === "error") toast.classList.add("is-error");
    toast.textContent = msg;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, duration);
  }

  function setUnsavedChanges(dirty) {
    hasUnsavedChanges = Boolean(dirty);
    if (!saveAllBtn) return;
    saveAllBtn.disabled = !serverDataLoaded || isSaving;
    if (isSaving) {
      saveAllBtn.textContent = "Saving...";
      saveAllBtn.classList.remove("has-unsaved");
    } else if (!serverDataLoaded) {
      saveAllBtn.textContent = "Save Changes";
      saveAllBtn.classList.remove("has-unsaved");
    } else if (hasUnsavedChanges) {
      saveAllBtn.textContent = "Save Changes *";
      saveAllBtn.classList.add("has-unsaved");
    } else {
      saveAllBtn.textContent = "Save Changes";
      saveAllBtn.classList.remove("has-unsaved");
    }
  }

  window.addEventListener("beforeunload", (e) => {
    if (serverDataLoaded && hasUnsavedChanges) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  const adminLoadingOverlay = document.getElementById("adminLoadingOverlay");
  const adminRingProgress = document.getElementById("adminRingProgress");
  const adminRingPct = document.getElementById("adminRingPct");
  const adminLoadingTitle = document.getElementById("adminLoadingTitle");
  const adminLoadingSub = document.getElementById("adminLoadingSub");
  const RING_CIRCUMFERENCE = 2 * Math.PI * 50; // ~314.16
  let currentRingPct = 0;
  let waitingCrawlTimer = null;

  function stopWaitingCrawl() {
    if (waitingCrawlTimer) {
      clearInterval(waitingCrawlTimer);
      waitingCrawlTimer = null;
    }
    adminLoadingOverlay?.classList.remove("is-waiting");
  }

  function setAdminRingProgress(pctVal, titleText, subText) {
    const p = Math.max(0, Math.min(100, Math.round(pctVal)));
    currentRingPct = p;
    if (adminRingProgress) {
      adminRingProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - p / 100));
    }
    if (adminRingPct) adminRingPct.textContent = `${p}%`;
    if (titleText && adminLoadingTitle) adminLoadingTitle.textContent = titleText;
    if (subText && adminLoadingSub) adminLoadingSub.textContent = subText;
    adminLoadingOverlay?.classList.toggle("is-complete", p >= 100);
  }

  function hideAdminLoadingOverlay() {
    stopWaitingCrawl();
    dashboardView?.classList.remove("is-loading-blur");
    dashboardView?.querySelector(".admin-header")?.removeAttribute("inert");
    dashboardView?.querySelector(".admin-layout")?.removeAttribute("inert");
    if (adminLoadingOverlay) {
      adminLoadingOverlay.hidden = true;
      adminLoadingOverlay.classList.remove("is-complete");
    }
  }

  async function loadDashboardDataFromServer({ isAutoRetry = false } = {}) {
    if (isFetchingServerData) return false;
    isFetchingServerData = true;
    if (autoRetryTimer) {
      clearTimeout(autoRetryTimer);
      autoRetryTimer = null;
    }
    let loadTimer = null;
    if (!isAutoRetry) {
      serverDataLoaded = false;
      setUnsavedChanges(false);
      if (saveAllBtn) {
        saveAllBtn.disabled = true;
        saveAllBtn.textContent = "Loading...";
      }
      if (adminLoadingOverlay && dashboardView) {
        dashboardView.classList.add("is-loading-blur");
        dashboardView.querySelector(".admin-header")?.setAttribute("inert", "");
        dashboardView.querySelector(".admin-layout")?.setAttribute("inert", "");
        adminLoadingOverlay.hidden = false;
        stopWaitingCrawl();
        setAdminRingProgress(0, "Loading Admin Data...", "Fetching rooms, bookings & settings");
        let slowTick = 0;
        loadTimer = setInterval(() => {
          if (currentRingPct < 75) {
            setAdminRingProgress(currentRingPct + 1);
          } else if (currentRingPct < 98) {
            slowTick += 1;
            if (slowTick % 30 === 0) {
              setAdminRingProgress(currentRingPct + 1);
            }
          }
        }, 25);
      }
    } else if (adminLoadingOverlay && !adminLoadingOverlay.hidden) {
      // Keep steady waiting text and moving progress during background retries
    }
    try {
      const [res] = await Promise.all([
        fetchSiteDataStrict({ retries: isAutoRetry ? 1 : 5, retryDelayMs: 500 }),
        isAutoRetry ? Promise.resolve() : loadBookings(),
      ]);
      if (loadTimer) {
        clearInterval(loadTimer);
        loadTimer = null;
      }
      if (!res.ok) {
        // Keep the blurred loading screen active and moving until server responds with data
        if (adminLoadingOverlay) {
          dashboardView?.classList.add("is-loading-blur");
          adminLoadingOverlay.hidden = false;
          adminLoadingOverlay.classList.add("is-waiting");
          setAdminRingProgress(
            Math.max(15, Math.min(98, currentRingPct)),
            "Waiting for Server...",
            "Connecting to server, please wait..."
          );
          if (!waitingCrawlTimer) {
            waitingCrawlTimer = setInterval(() => {
              if (currentRingPct < 98) {
                setAdminRingProgress(currentRingPct + 1);
              }
            }, 900);
          }
        }
        setUnsavedChanges(false);
        if (!dashboardView.hidden) {
          autoRetryTimer = setTimeout(() => {
            loadDashboardDataFromServer({ isAutoRetry: true });
          }, 1500);
        }
        return false;
      }
      stopWaitingCrawl();
      if (loadErrorBanner) loadErrorBanner.hidden = true;
      siteData = res.data;
      saveSiteData(res.data);
      serverDataLoaded = true;
      setUnsavedChanges(false);
      populateForm();
      if (isAutoRetry) loadBookings();

      if (adminLoadingOverlay && !adminLoadingOverlay.hidden) {
        await new Promise((resolve) => {
          const stepTo100 = () => {
            if (currentRingPct < 100) {
              const step = Math.max(5, Math.ceil((100 - currentRingPct) / 6));
              const nextPct = Math.min(100, currentRingPct + step);
              setAdminRingProgress(
                nextPct,
                nextPct >= 100 ? "Loaded 100%" : "Loading Admin Data...",
                nextPct >= 100 ? "Ready!" : "Applying latest data..."
              );
              requestAnimationFrame(stepTo100);
            } else {
              setTimeout(resolve, 80);
            }
          };
          requestAnimationFrame(stepTo100);
        });
        hideAdminLoadingOverlay();
      }
      return true;
    } finally {
      if (loadTimer) clearInterval(loadTimer);
      isFetchingServerData = false;
    }
  }

  function getLoggedInUsername() {
    const rawAuth = sessionStorage.getItem(AUTH_HEADER_KEY) || "";
    if (!rawAuth.startsWith("Basic ")) return "";
    try {
      const decoded = atob(rawAuth.slice(6).trim());
      const idx = decoded.indexOf(":");
      return idx >= 0 ? decoded.slice(0, idx) : decoded;
    } catch {
      return "";
    }
  }

  function applyMemberRoleVisibility() {
    const uname = getLoggedInUsername().trim().toLowerCase();
    const storedRole = sessionStorage.getItem(AUTH_ROLE_KEY);
    const isPrimaryAdmin =
      storedRole !== "MEMBER" &&
      uname === "srinivasaresidency.travels@gmail.com";
    const membersNavBtn = document.querySelector('.sidebar-item[data-section="sec-members"]');
    const membersSection = document.getElementById("sec-members");
    if (membersNavBtn) {
      membersNavBtn.hidden = !isPrimaryAdmin;
      membersNavBtn.style.display = isPrimaryAdmin ? "" : "none";
      if (!isPrimaryAdmin) membersNavBtn.classList.remove("active");
    }
    if (membersSection && !isPrimaryAdmin) {
      membersSection.hidden = true;
    }
    const badgeEl = document.getElementById("loggedInUserBadge");
    const rawName = getLoggedInUsername();
    if (badgeEl) {
      if (rawName) {
        badgeEl.textContent = `👤 ${rawName}`;
        badgeEl.title = rawName;
        badgeEl.hidden = false;
      } else {
        badgeEl.hidden = true;
      }
    }
  }

  async function showDashboard() {
    loginView.hidden = true;
    dashboardView.hidden = false;
    applyMemberRoleVisibility();
    await loadDashboardDataFromServer();
  }

  function showLogin(msg = "") {
    if (autoRetryTimer) {
      clearTimeout(autoRetryTimer);
      autoRetryTimer = null;
    }
    hideAdminLoadingOverlay();
    const badgeEl = document.getElementById("loggedInUserBadge");
    if (badgeEl) badgeEl.hidden = true;
    if (loadErrorBanner) loadErrorBanner.hidden = true;
    loginView.hidden = false;
    dashboardView.hidden = true;
    serverDataLoaded = false;
    setUnsavedChanges(false);
    if (loginError) {
      if (msg) {
        loginError.textContent = msg;
        loginError.hidden = false;
      } else {
        loginError.hidden = true;
      }
    }
  }

  retryLoadBtn?.addEventListener("click", () => {
    loadDashboardDataFromServer();
  });

  if (sessionStorage.getItem(AUTH_SESSION_KEY) === "1" && sessionStorage.getItem(AUTH_HEADER_KEY)) {
    showDashboard();
  }

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const user = document.getElementById("loginUser").value.trim();
    const pass = document.getElementById("loginPass").value;
    let ok = false;
    let loginRole = "ADMIN";
    let serverUnreachable = false;
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: user, password: pass }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        loginRole = data.role || "ADMIN";
        ok = true;
      }
    } catch {
      serverUnreachable = true;
    }

    if (ok) {
      sessionStorage.setItem(AUTH_SESSION_KEY, "1");
      sessionStorage.setItem(AUTH_HEADER_KEY, "Basic " + btoa(`${user}:${pass}`));
      sessionStorage.setItem(AUTH_ROLE_KEY, loginRole);
      if (loginError) loginError.hidden = true;
      showDashboard();
    } else if (loginError) {
      loginError.textContent = serverUnreachable
        ? "Server is unreachable (possibly restarting). Please wait a few seconds and try again."
        : "Invalid Email ID or Password. Please try again.";
      loginError.hidden = false;
    }
  });

  // Login screen Forgot / Reset Password via Email OTP (separate modal window)
  const loginForgotPassBtn = document.getElementById("loginForgotPassBtn");
  const loginOtpModal = document.getElementById("loginOtpModal");
  const loginOtpInfo = document.getElementById("loginOtpInfo");
  const loginOtpMsg = document.getElementById("loginOtpMsg");
  const loginResetSuccess = document.getElementById("loginResetSuccess");

  loginForgotPassBtn?.addEventListener("click", async () => {
    if (loginError) loginError.hidden = true;
    if (loginResetSuccess) loginResetSuccess.hidden = true;
    if (loginOtpMsg) loginOtpMsg.hidden = true;

    if (loginOtpInfo) {
      loginOtpInfo.style.color = "#6b5248";
      loginOtpInfo.textContent = "Sending 6-digit OTP to Admin email...";
    }
    if (loginOtpModal) loginOtpModal.hidden = false;
    setTimeout(() => document.getElementById("loginOtpInput")?.focus(), 50);

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/security/send-otp`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send OTP.");
      if (loginOtpInfo) {
        loginOtpInfo.style.color = "#166534";
        loginOtpInfo.textContent = `OTP Sent ✓ — Check ${data.maskedEmail || "your Admin email"} (valid for 10 minutes).`;
      }
    } catch (err) {
      if (loginOtpInfo) {
        loginOtpInfo.style.color = "#991b1b";
        loginOtpInfo.textContent = "Could not send OTP.";
      }
      if (loginOtpMsg) {
        loginOtpMsg.textContent = err?.message || "Failed to send OTP email.";
        loginOtpMsg.hidden = false;
      }
    }
  });

  document.getElementById("loginOtpCancelBtn")?.addEventListener("click", () => {
    if (loginOtpModal) loginOtpModal.hidden = true;
    if (loginOtpMsg) loginOtpMsg.hidden = true;
  });

  document.getElementById("loginOtpVerifyBtn")?.addEventListener("click", async () => {
    const otp = document.getElementById("loginOtpInput")?.value.trim() || "";
    const newPass = document.getElementById("loginOtpNewPass")?.value || "";
    const confirmPass = document.getElementById("loginOtpConfirmPass")?.value || "";
    const showOtpErr = (msg) => {
      if (loginOtpMsg) {
        loginOtpMsg.textContent = msg;
        loginOtpMsg.hidden = false;
      }
    };
    if (loginOtpMsg) loginOtpMsg.hidden = true;
    if (!otp || otp.length < 4) return showOtpErr("Please enter the 6-digit OTP sent to your Admin email.");
    if (newPass.length < 6) return showOtpErr("New password must be at least 6 characters.");
    if (newPass !== confirmPass) return showOtpErr("New password and confirmation do not match.");

    const verifyBtn = document.getElementById("loginOtpVerifyBtn");
    if (verifyBtn) {
      verifyBtn.disabled = true;
      verifyBtn.textContent = "Resetting...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/security/reset-with-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp, newPassword: newPass }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Invalid or expired OTP.");
      if (loginOtpModal) loginOtpModal.hidden = true;
      ["loginOtpInput", "loginOtpNewPass", "loginOtpConfirmPass"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      if (loginResetSuccess) {
        loginResetSuccess.textContent = "Password reset successfully! Please sign in with your new password.";
        loginResetSuccess.hidden = false;
      }
    } catch (err) {
      showOtpErr(err?.message || "Failed to reset password.");
    } finally {
      if (verifyBtn) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = "Submit & Reset Password";
      }
    }
  });

  logoutBtn?.addEventListener("click", () => {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(AUTH_HEADER_KEY);
    sessionStorage.removeItem(AUTH_ROLE_KEY);
    showLogin();
  });

  const mainPaneEl = document.querySelector(".admin-main-pane");
  mainPaneEl?.addEventListener("input", (e) => {
    if (!serverDataLoaded) return;
    if (e.target.closest("#sec-bookings, #sec-analytics, #sec-security")) return;
    setUnsavedChanges(true);
  });
  mainPaneEl?.addEventListener("change", (e) => {
    if (!serverDataLoaded) return;
    if (e.target.closest("#sec-bookings, #sec-analytics, #sec-security")) return;
    setUnsavedChanges(true);
  });

  // Left Sidebar dropdown groups & section switching
  document.querySelectorAll(".nav-group-toggle").forEach((toggleBtn) => {
    toggleBtn.addEventListener("click", () => {
      const group = toggleBtn.closest(".nav-group");
      const willOpen = !group.classList.contains("open");
      document.querySelectorAll(".nav-group").forEach((g) => {
        g.classList.remove("open");
        g.querySelector(".nav-group-toggle")?.setAttribute("aria-expanded", "false");
      });
      if (willOpen) {
        group.classList.add("open");
        toggleBtn.setAttribute("aria-expanded", "true");
      }
    });
  });

  document.querySelectorAll(".sidebar-item").forEach((itemBtn) => {
    itemBtn.addEventListener("click", () => {
      const wm = document.getElementById("adminEmptyWatermark");
      if (wm) wm.style.display = "none";
      const targetId = itemBtn.dataset.section;
      if (serverDataLoaded) {
        if (targetId === "sec-media") {
          collectRooms();
          collectRoomMedia();
          renderRoomMediaEditor();
        } else if (targetId === "sec-benefits") {
          collectRooms();
          collectBenefitsMaster();
          renderBenefitsMasterEditor();
        } else if (targetId === "sec-comp") {
          collectRooms();
          collectComp();
          renderCompEditor();
        } else if (targetId === "sec-addons") {
          collectRooms();
          collectAddonsMaster();
          renderAddonsMasterEditor();
        } else if (targetId === "sec-temple-list") {
          collectPackages();
          collectMasterTemples({ keepEmpty: true });
          renderMasterTemplesEditor();
        }
      }
      document.querySelectorAll(".sidebar-item").forEach((b) => b.classList.toggle("active", b === itemBtn));
      document.querySelectorAll(".admin-section-pane").forEach((sec) => {
        sec.hidden = sec.id !== targetId;
      });
      if (targetId === "sec-bookings" && typeof markAllBookingsRead === "function") {
        markAllBookingsRead();
      }
      if (targetId === "sec-analytics" && typeof loadAnalytics === "function") {
        loadAnalytics();
      }
      if (targetId === "sec-members" && typeof loadAdminMembers === "function") {
        if (sessionStorage.getItem(AUTH_ROLE_KEY) === "MEMBER") return;
        loadAdminMembers();
      }
      document.querySelector(".admin-main-pane")?.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  function getRoomLabel(r, idx) {
    return (r?.name || "").trim() || `Room ${idx + 1}`;
  }

  function renderInventoryEditor(bookingsList = []) {
    const rooms = siteData.residency.roomOptions || [];
    const totalR = rooms.length || 3;
    const bookedCount = rooms.filter((r) => r.availability === "Unavailable").length;
    const availCount = Math.max(0, totalR - bookedCount);
    const summaryEl = document.getElementById("inventorySummary");
    if (summaryEl) {
      summaryEl.textContent = `Total Rooms: ${totalR} | Locked: ${bookedCount} | Available: ${availCount}`;
    }

    renderCompareAvailabilityGrid();

    const bookingRoomFilter = document.getElementById("bookingFilterRoom");
    if (bookingRoomFilter) {
      const prevVal = bookingRoomFilter.value;
      bookingRoomFilter.innerHTML = `<option value="">All Rooms</option>` + rooms
        .map((r, idx) => `<option value="${escapeAttr(r.id)}">${escapeAttr(getRoomLabel(r, idx))}</option>`)
        .join("");
      bookingRoomFilter.value = prevVal;
    }

    if (!siteData.residency.bookedDatesByRoom || typeof siteData.residency.bookedDatesByRoom !== "object") {
      siteData.residency.bookedDatesByRoom = {};
    }
    if (!siteData.residency.scheduledOffersByRoom || typeof siteData.residency.scheduledOffersByRoom !== "object") {
      siteData.residency.scheduledOffersByRoom = {};
    }
    const grid = document.getElementById("inventoryRoomsGrid");
    if (!grid) return;
    grid.innerHTML = rooms
      .map((r, idx) => {
        const isLocked = r.availability === "Unavailable";
        const isOpen = openRoomDetails.has(idx);
        const roomLabel = getRoomLabel(r, idx);
        const activeBookings = (bookingsList || []).filter(
          (b) => b.bookingType === "RESIDENCY" && b.roomId === r.id && b.status !== "Cancelled" && b.status !== "Completed"
        );
        const onlineDates = new Set(activeBookings.map((b) => b.preferredDate).filter(Boolean));
        const allDates = Array.from(new Set([...(siteData.residency.bookedDatesByRoom[r.id] || []), ...onlineDates])).sort();
        return `
          <div class="item-box" data-room-idx="${idx}" data-room-id="${escapeAttr(r.id)}" style="border-left: 4px solid ${isLocked ? "#991b1b" : "#15803d"}; ${isLocked ? "border-top: 1px solid #ef4444; border-right: 1px solid #ef4444; border-bottom: 1px solid #ef4444;" : ""}">
            <div class="inline-row room-summary-row" data-room-row-toggle="${idx}" style="justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; cursor:pointer;">
              <div style="flex:1; min-width:190px;">
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                  <strong style="font-size:16px; color:var(--bg-maroon);">${escapeAttr(roomLabel)}</strong>
                  <span style="padding:3px 10px; border-radius:999px; font-size:12px; font-weight:700; background:${isLocked ? "#fee2e2" : "#dcfce7"}; color:${isLocked ? "#991b1b" : "#166534"};">
                    ${isLocked ? "Locked" : "Available"}
                  </span>
                </div>
                <p class="helper-text" style="margin-top:4px;">
                  ${r.acAvailable !== false ? `AC: ${escapeAttr(r.acPrice || "—")}` : "AC: Off"} · ${r.nonAcAvailable !== false ? `Non-AC: ${escapeAttr(r.nonAcPrice || "—")}` : "Non-AC: Off"} · ${escapeAttr(r.capacity || "2 Guests")}
                  ${r.offer ? ` · Offer: ${escapeAttr(r.offer)}` : ""}
                </p>
              </div>
              <div class="inline-row" style="gap:8px; align-items:center;">
                <button type="button" class="btn btn-outline btn-sm" data-toggle-room-details="${idx}" title="Toggle Room Details & Calendar" style="min-width:34px; padding:6px 10px;">${isOpen ? "▴" : "▾"}</button>
              </div>
            </div>
            <div class="room-details-dropdown ${isOpen ? "is-open" : ""}" data-room-details-body="${idx}">
              ${(() => {
                const fl = (siteData.residency.fieldLocks || {})[r.id] || [];
                const isF = (k) => !capacityUnlocked && fl.includes(k);
                const ro = (k) => (isF(k) ? 'readonly data-locked-field="1" style="background:#f3ede4; cursor:pointer;"' : "");
                const dis = (k) => (isF(k) ? 'disabled data-locked-field="1"' : "");
                return `
              <div class="grid-2">
                <label class="field"><span>Room Name ${isF("name") ? "🔒" : ""}</span><input type="text" data-r-field="name" value="${escapeAttr(roomLabel)}" ${ro("name")} /></label>
                <div class="field">
                  <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap; margin-bottom:4px;">
                    <label class="checkbox-inline">
                      <input type="checkbox" data-r-guests-avail ${r.guestsAvailable !== false ? "checked" : ""} ${dis("capacity")} />
                      <span>Show Guests Option ${isF("capacity") ? "🔒" : ""}</span>
                    </label>
                    <label class="checkbox-inline">
                      <input type="checkbox" data-r-guest-limit-enabled ${r.guestLimitEnabled !== false ? "checked" : ""} ${dis("capacity")} />
                      <span>Guest Limit</span>
                    </label>
                  </div>
                  <input type="number" min="1" data-r-field="capacity" value="${(() => { const m = String(r.capacity ?? "2").match(/\d+/g); return m && m.length ? Math.max(1, ...m.map(Number)) : 2; })()}" ${ro("capacity")} ${r.guestLimitEnabled === false ? "readonly style=\"background:#f5f2ed; color:#6b5c54; cursor:default;\"" : ""} />
                </div>
              </div>
              <div class="grid-2" style="margin-top:8px;">
                <div class="field">
                  <label class="checkbox-inline" style="margin-bottom:4px;">
                    <input type="checkbox" data-r-ac-avail ${r.acAvailable !== false ? "checked" : ""} ${dis("ac")} />
                    <span>AC Available ${isF("ac") ? "🔒" : ""}</span>
                  </label>
                  <div class="inr-input-wrap">
                    <span class="inr-prefix" aria-hidden="true">₹</span>
                    <input type="text" data-r-field="acPrice" value="${escapeAttr(stripInrPrefix(r.acPrice))}" placeholder="1,800" ${ro("ac")} />
                  </div>
                </div>
                <div class="field">
                  <label class="checkbox-inline" style="margin-bottom:4px;">
                    <input type="checkbox" data-r-nonac-avail ${r.nonAcAvailable !== false ? "checked" : ""} ${dis("nonac")} />
                    <span>Non-AC Available ${isF("nonac") ? "🔒" : ""}</span>
                  </label>
                  <div class="inr-input-wrap">
                    <span class="inr-prefix" aria-hidden="true">₹</span>
                    <input type="text" data-r-field="nonAcPrice" value="${escapeAttr(stripInrPrefix(r.nonAcPrice))}" placeholder="1,300" ${ro("nonac")} />
                  </div>
                </div>
              </div>

              <div style="margin-top:10px; padding-top:10px; border-top:1px dashed var(--border-cream);">
                <div class="inline-row" style="justify-content:space-between; align-items:center; margin-bottom:6px;">
                  <span style="font-size:12px; font-weight:700; color:var(--bg-maroon);">Calendar Offers ${isF("addOffer") ? "🔒" : ""}</span>
                  <button type="button" class="btn btn-outline btn-sm" data-add-sched-offer="${escapeAttr(r.id)}" data-sched-idx="${idx}" ${dis("addOffer")}>+ Add Offer</button>
                </div>
              </div>`;
              })()}
              <div class="admin-cal-wrap" data-room-cal="${escapeAttr(r.id)}" data-cal-idx="${idx}"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const calMonths = {};

    let calNavDir = "";
    function renderRoomCalendar(roomId, idx) {
      const wrap = grid.querySelector(`[data-room-cal="${roomId}"]`);
      if (!wrap) return;
      const room = rooms[idx];
      const isFullLocked = room?.availability === "Unavailable";
      const activeBookings = (bookingsList || []).filter(
        (b) => b.bookingType === "RESIDENCY" && b.roomId === roomId && b.status !== "Cancelled" && b.status !== "Completed"
      );
      const onlineMap = new Map();
      activeBookings.forEach((b) => {
        if (b.preferredDate) onlineMap.set(b.preferredDate, b.customerName || "Booked");
      });
      const manualSet = new Set(siteData.residency.bookedDatesByRoom[roomId] || []);

      if (!calMonths[roomId]) {
        const now = new Date();
        calMonths[roomId] = { year: now.getFullYear(), month: now.getMonth() };
      }
      const { year, month } = calMonths[roomId];
      const monthName = new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
      const firstDow = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const todayIso = (() => {
        const n = new Date();
        return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
      })();

      const cells = [];
      for (let e = 0; e < firstDow; e++) {
        cells.push(`<div class="admin-cal-cell is-empty"></div>`);
      }
      const roomOffers = siteData.residency.scheduledOffersByRoom[roomId] || [];
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const onlineGuest = onlineMap.get(iso);
        const isActuallyBooked = Boolean(onlineGuest) || manualSet.has(iso);
        const isBooked = isActuallyBooked;

        // Check if any scheduled offer covers this day (even if booked, so both show!)
        const dayStartMs = new Date(`${iso}T00:00:00`).getTime();
        const dayEndMs = new Date(`${iso}T23:59:59`).getTime();
        let matchedOffer = null;
        let matchedOfferIdx = -1;
        let bgStyle = isFullLocked && !isActuallyBooked ? "background-color: #f3f4f6; color: #9ca3af; border-color: #e5e7eb;" : "";
        const baseBg = isBooked ? "#fee2e2" : (isFullLocked ? "#f3f4f6" : "#ffffff");
        roomOffers.forEach((o, oi) => {
          if (!o?.label || !o?.startDateTime || !o?.endDateTime) return;
          const sMs = new Date(o.startDateTime).getTime();
          const eMs = new Date(o.endDateTime).getTime();
          if (Number.isNaN(sMs) || Number.isNaN(eMs)) return;
          if (eMs >= dayStartMs && sMs <= dayEndMs) {
            matchedOffer = o;
            matchedOfferIdx = oi;
            const startMin = sMs <= dayStartMs ? 0 : (sMs - dayStartMs) / 60000;
            const endMin = eMs >= dayEndMs ? 1440 : (eMs - dayStartMs) / 60000;
            const sPct = Math.max(0, Math.min(100, (startMin / 1440) * 100)).toFixed(1);
            const ePct = Math.max(0, Math.min(100, (endMin / 1440) * 100)).toFixed(1);
            bgStyle = `background: linear-gradient(to right, ${baseBg} 0%, ${baseBg} ${sPct}%, #fef08a ${sPct}%, #fef08a ${ePct}%, ${baseBg} ${ePct}%, ${baseBg} 100%);`;
          }
        });

        const cls = [
          "admin-cal-cell",
          isBooked ? "is-booked" : "",
          iso === todayIso ? "is-today" : "",
        ].filter(Boolean).join(" ");
        const tag = isBooked ? (onlineGuest ? `Booked · ${escapeAttr(onlineGuest)}` : "Booked") : "";
        const offerHtml = matchedOffer
          ? `<span class="admin-cal-offer-tag" data-cal-offer-idx="${matchedOfferIdx}" style="font-size:10px; font-weight:700; color:#92400e; background:rgba(254,240,138,0.85); padding:1px 4px; border-radius:3px; cursor:pointer; align-self:flex-start;">${escapeAttr(matchedOffer.label)}</span>`
          : "";
        const dualHtml = (isBooked && matchedOffer)
          ? `<div class="admin-cal-dual-actions">
              <button type="button" class="admin-cal-icon-btn" data-dual-offer="${matchedOfferIdx}" title="Edit / Cancel Offer">🏷️</button>
              <button type="button" class="admin-cal-icon-btn" data-dual-book="${iso}" title="View / Cancel Booking">🛏️</button>
            </div>`
          : "";
        cells.push(`
          <div class="${cls}" data-cal-day="${iso}" data-has-dual="${isBooked && matchedOffer ? "1" : "0"}" style="${bgStyle}" title="${isBooked && matchedOffer ? "Hover or click to choose Offer or Booking" : (isBooked ? "Booked (Click for details)" : (matchedOffer ? "Click offer to edit/cancel" : "Click to mark Booked"))}">
            <span class="admin-cal-day">${d}</span>
            ${offerHtml}
            ${tag ? `<span class="admin-cal-tag">${tag}</span>` : ""}
            ${dualHtml}
          </div>
        `);
      }

      const isCalLocked = !capacityUnlocked && ((siteData.residency.fieldLocks || {})[roomId] || []).includes("calendar");

      wrap.innerHTML = `
        <div class="admin-cal-head">
          <button type="button" class="btn btn-outline btn-sm" data-cal-prev="${roomId}">‹ Prev</button>
          <span class="admin-cal-title">${escapeAttr(monthName)} ${isCalLocked ? "🔒" : ""}</span>
          <button type="button" class="btn btn-outline btn-sm" data-cal-next="${roomId}">Next ›</button>
        </div>
        <div class="admin-cal-grid ${calNavDir === "next" ? "slide-next" : calNavDir === "prev" ? "slide-prev" : ""}">
          <div class="admin-cal-dow">SUN</div>
          <div class="admin-cal-dow">MON</div>
          <div class="admin-cal-dow">TUE</div>
          <div class="admin-cal-dow">WED</div>
          <div class="admin-cal-dow">THU</div>
          <div class="admin-cal-dow">FRI</div>
          <div class="admin-cal-dow">SAT</div>
          ${cells.join("")}
        </div>
      `;

      wrap.querySelector(`[data-cal-prev="${roomId}"]`)?.addEventListener("click", () => {
        calNavDir = "prev";
        calMonths[roomId].month -= 1;
        if (calMonths[roomId].month < 0) {
          calMonths[roomId].month = 11;
          calMonths[roomId].year -= 1;
        }
        renderRoomCalendar(roomId, idx);
      });

      wrap.querySelector(`[data-cal-next="${roomId}"]`)?.addEventListener("click", () => {
        calNavDir = "next";
        calMonths[roomId].month += 1;
        if (calMonths[roomId].month > 11) {
          calMonths[roomId].month = 0;
          calMonths[roomId].year += 1;
        }
        renderRoomCalendar(roomId, idx);
      });

      function openOfferModalByIdx(oi) {
        const offerObj = (siteData.residency.scheduledOffersByRoom[roomId] || [])[oi];
        const editModal = document.getElementById("adminOfferEditModal");
        if (!offerObj || !editModal) return;
        document.getElementById("adminOfferEditSub").textContent = `${getRoomLabel(room, idx)} · ${offerObj.startDateTime.replace("T", " ")} → ${offerObj.endDateTime.replace("T", " ")}`;
        const pctMatch = String(offerObj.label || "").match(/(\d+)\s*%/);
        const amtMatch = !pctMatch ? String(offerObj.label || "").match(/(\d[\d,]*)/) : null;
        document.getElementById("editOfferPct").value = pctMatch ? pctMatch[1] : "";
        document.getElementById("editOfferAmt").value = amtMatch ? amtMatch[1].replace(/,/g, "") : "";
        editModal.hidden = false;

        document.getElementById("adminOfferCloseBtn").onclick = () => { editModal.hidden = true; };
        document.getElementById("adminOfferDeleteBtn").onclick = async () => {
          editModal.hidden = true;
          siteData.residency.scheduledOffersByRoom[roomId].splice(oi, 1);
          renderRoomCalendar(roomId, idx);
          markPendingSave("Offer cancelled — click Save Changes to save permanently.");
        };
        document.getElementById("adminOfferSaveBtn").onclick = async () => {
          const p = document.getElementById("editOfferPct").value.trim();
          const a = document.getElementById("editOfferAmt").value.trim();
          const newLabel = p ? `${p}% OFF` : (a ? `₹ ${a} Off` : "");
          if (!newLabel) return;
          offerObj.label = newLabel;
          editModal.hidden = true;
          renderRoomCalendar(roomId, idx);
          markPendingSave("Offer updated — click Save Changes to save permanently.");
        };
      }

      function openPinGateForCal() {
        const pinModal = document.getElementById("adminPinModal");
        const pinInput = document.getElementById("adminPinInput");
        const pinErr = document.getElementById("adminPinError");
        if (!pinModal || !pinInput) return;
        pinInput.value = "";
        if (pinErr) pinErr.hidden = true;
        pinModal.hidden = false;
        setTimeout(() => pinInput.focus(), 50);
        const activePin = siteData.residency.fieldLockPin || CAPACITY_PIN;
        document.getElementById("adminPinCancelBtn").onclick = () => { pinModal.hidden = true; };
        document.getElementById("adminPinUnlockBtn").onclick = () => {
          if (pinInput.value.trim() === activePin) {
            capacityUnlocked = true;
            pinModal.hidden = true;
            collectRooms();
            renderInventoryEditor(bookingsList);
          } else if (pinErr) {
            pinErr.hidden = false;
          }
        };
      }

      wrap.querySelectorAll("[data-cal-offer-idx]").forEach((badge) => {
        badge.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isCalLocked) { openPinGateForCal(); return; }
          openOfferModalByIdx(Number(badge.dataset.calOfferIdx));
        });
      });

      wrap.querySelectorAll("[data-dual-offer]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isCalLocked) { openPinGateForCal(); return; }
          openOfferModalByIdx(Number(btn.dataset.dualOffer));
        });
      });

      wrap.querySelectorAll("[data-dual-book]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isCalLocked) { openPinGateForCal(); return; }
          const iso = btn.dataset.dualBook;
          const cell = wrap.querySelector(`[data-cal-day="${iso}"]`);
          if (cell) {
            cell.dataset.hasDual = "0";
            cell.click();
          }
        });
      });

      wrap.querySelectorAll("[data-cal-day]").forEach((cell) => {
        cell.addEventListener("click", async () => {
          if (isCalLocked) { openPinGateForCal(); return; }
          if (cell.dataset.hasDual === "1") {
            cell.classList.toggle("show-dual");
            return;
          }
          const iso = cell.dataset.calDay;
          if (isFullLocked) return;
          const onlineBooking = activeBookings.find((b) => b.preferredDate === iso);
          const list = siteData.residency.bookedDatesByRoom[roomId] || [];
          const isManualBooked = list.includes(iso);

          if (onlineBooking || isManualBooked) {
            const infoModal = document.getElementById("adminBookedInfoModal");
            const infoBody = document.getElementById("adminBookedInfoBody");
            const closeBtn = document.getElementById("adminBookedCloseBtn");
            const cancelBookingBtn = document.getElementById("adminBookedCancelBtn");
            if (!infoModal || !infoBody) return;

            if (onlineBooking) {
              const pref = [onlineBooking.acMode, onlineBooking.guestCount ? `${onlineBooking.guestCount} Guests` : "", onlineBooking.addons ? `Add-ons: ${onlineBooking.addons}` : ""]
                .filter(Boolean)
                .join(" · ");
              infoBody.innerHTML = `
                <div class="item-box" style="padding:12px;">
                  <p><strong>Room:</strong> ${escapeAttr(getRoomLabel(room, idx))} · <strong>Date:</strong> ${escapeAttr(iso)} (Online)</p>
                  <p><strong>Customer:</strong> ${escapeAttr(onlineBooking.customerName || "—")}</p>
                  <p><strong>Phone:</strong> ${escapeAttr(onlineBooking.phone || "—")}</p>
                  ${pref ? `<p><strong>Details:</strong> ${escapeAttr(pref)}</p>` : ""}
                  <p><strong>Estimated Total:</strong> ${escapeAttr(onlineBooking.estimatedTotal || "—")}</p>
                  ${onlineBooking.notes ? `<p><strong>Notes:</strong> ${escapeAttr(onlineBooking.notes)}</p>` : ""}
                </div>
              `;
            } else {
              infoBody.innerHTML = `
                <div class="item-box" style="padding:12px;">
                  <p><strong>Room:</strong> ${escapeAttr(getRoomLabel(room, idx))} · <strong>Date:</strong> ${escapeAttr(iso)} (Offline)</p>
                  <p class="helper-text">Marked as booked offline.</p>
                </div>
              `;
            }

            infoModal.hidden = false;
            closeBtn.onclick = () => { infoModal.hidden = true; };
            cancelBookingBtn.onclick = async () => {
              infoModal.hidden = true;
              if (onlineBooking) {
                try {
                  const res = await fetch(`${API_BASE_URL}/api/admin/bookings/${onlineBooking.id}`, {
                    method: "PATCH",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
                    },
                    body: JSON.stringify({ status: "Cancelled" }),
                  });
                  if (!res.ok) {
                    showToast("Failed to cancel booking on server.", "error");
                    return;
                  }
                  siteData.residency.bookedDatesByRoom[roomId] = list.filter((x) => x !== iso);
                  collectRooms();
                  showToast("Booking cancelled & date released!", "success");
                  await loadBookings();
                } catch {
                  showToast("Server unreachable — booking was not cancelled.", "error");
                }
              } else {
                siteData.residency.bookedDatesByRoom[roomId] = list.filter((x) => x !== iso);
                renderRoomCalendar(roomId, idx);
                markPendingSave("Booking cancelled — click Save Changes to save permanently.");
              }
            };
            return;
          }

          const calModal = document.getElementById("adminCalModal");
          const subEl = document.getElementById("adminCalModalSub");
          const nameEl = document.getElementById("calGuestName");
          const phoneEl = document.getElementById("calGuestPhone");
          if (!calModal) return;
          if (subEl) subEl.textContent = `${getRoomLabel(room, idx)} · Date: ${iso}`;
          if (nameEl) nameEl.value = "";
          if (phoneEl) phoneEl.value = "";
          calModal.hidden = false;

          const cancelBtn = document.getElementById("adminCalCancelBtn");
          const confirmBtn = document.getElementById("adminCalConfirmBtn");
          cancelBtn.onclick = () => { calModal.hidden = true; };
          confirmBtn.onclick = async () => {
            calModal.hidden = true;
            try {
              const res = await fetch(`${API_BASE_URL}/api/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  bookingType: "RESIDENCY",
                  roomCount: 1,
                  roomId,
                  roomName: getRoomLabel(room, idx),
                  date: iso,
                  name: nameEl?.value.trim() || "Offline Guest",
                  phone: phoneEl?.value.trim() || "—",
                  guests: 1,
                  notes: "Offline Booking",
                }),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                showToast(err.error || "Failed to book date on server.", "error");
                return;
              }
              if (!list.includes(iso)) list.push(iso);
              siteData.residency.bookedDatesByRoom[roomId] = list.sort();
              collectRooms();
              renderRoomCalendar(roomId, idx);
              showToast("Offline booking saved!", "success");
              await loadBookings();
            } catch {
              showToast("Server unreachable — offline booking was not saved.", "error");
            }
          };
        });
      });
    }

    rooms.forEach((r, idx) => renderRoomCalendar(r.id, idx));

    grid.querySelectorAll("[data-add-sched-offer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const roomId = btn.dataset.addSchedOffer;
        const rIdx = Number(btn.dataset.schedIdx || 0);
        const modal = document.getElementById("adminAddOfferModal");
        if (!modal) return;

        const fmtDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);

        document.getElementById("adminAddOfferSub").textContent = `${getRoomLabel(rooms[rIdx], rIdx)} · Select discount and dates to highlight on the calendar.`;
        const typeSel = document.getElementById("addOfferType");
        const valInput = document.getElementById("addOfferVal");
        const valLabel = document.getElementById("addOfferValLabel");
        const fDate = document.getElementById("addOfferFromDate");
        const fTime = document.getElementById("addOfferFromTime");
        const tDate = document.getElementById("addOfferToDate");
        const tTime = document.getElementById("addOfferToTime");

        typeSel.value = "pct";
        valLabel.textContent = "Discount (%)";
        valInput.value = "";
        valInput.placeholder = "20";
        fDate.value = fmtDate(today);
        fTime.value = "00:00";
        tDate.value = fmtDate(tomorrow);
        tTime.value = "23:59";
        modal.hidden = false;

        typeSel.onchange = () => {
          valLabel.textContent = typeSel.value === "pct" ? "Discount (%)" : "Discount Amount (₹)";
          valInput.placeholder = typeSel.value === "pct" ? "20" : "500";
        };

        modal.querySelectorAll("[data-offer-preset]").forEach((pBtn) => {
          pBtn.onclick = () => {
            const p = pBtn.dataset.offerPreset;
            const d0 = new Date();
            const d1 = new Date(d0);
            if (p === "today") {
              fDate.value = fmtDate(d0);
              tDate.value = fmtDate(d0);
            } else if (p === "tomorrow") {
              d1.setDate(d0.getDate() + 1);
              fDate.value = fmtDate(d1);
              tDate.value = fmtDate(d1);
            } else {
              d1.setDate(d0.getDate() + 2);
              fDate.value = fmtDate(d0);
              tDate.value = fmtDate(d1);
            }
          };
        });

        modal.querySelectorAll('input[type="date"], input[type="time"]').forEach((inp) => {
          inp.onclick = () => {
            if (typeof inp.showPicker === "function") {
              try { inp.showPicker(); } catch {}
            }
          };
        });

        document.getElementById("addOfferCancelBtn").onclick = () => { modal.hidden = true; };
        document.getElementById("addOfferSaveBtn").onclick = async () => {
          const v = valInput.value.trim();
          const label = v ? (typeSel.value === "pct" ? `${v}% OFF` : `₹ ${v} Off`) : "";
          if (!label || !fDate.value || !tDate.value) {
            alert("Please enter Offer value, From Date, and To Date.");
            return;
          }
          const startDateTime = `${fDate.value}T${fTime.value || "00:00"}`;
          const endDateTime = `${tDate.value}T${tTime.value || "23:59"}`;
          if (!Array.isArray(siteData.residency.scheduledOffersByRoom[roomId])) {
            siteData.residency.scheduledOffersByRoom[roomId] = [];
          }
          siteData.residency.scheduledOffersByRoom[roomId].push({ label, startDateTime, endDateTime });
          modal.hidden = true;
          renderRoomCalendar(roomId, rIdx);
          markPendingSave("Offer added — click Save Changes to save permanently.");
        };
      });
    });

    grid.querySelectorAll('input[type="datetime-local"], input[type="date"]').forEach((inp) => {
      inp.addEventListener("click", () => {
        if (typeof inp.showPicker === "function") {
          try { inp.showPicker(); } catch {}
        }
      });
    });

    grid.querySelectorAll('[data-locked-field="1"]').forEach((inp) => {
      inp.addEventListener("click", (e) => {
        if (capacityUnlocked) return;
        e.preventDefault();
        const pinModal = document.getElementById("adminPinModal");
        const pinInput = document.getElementById("adminPinInput");
        const pinErr = document.getElementById("adminPinError");
        if (!pinModal || !pinInput) return;
        pinInput.value = "";
        if (pinErr) pinErr.hidden = true;
        pinModal.hidden = false;
        setTimeout(() => pinInput.focus(), 50);

        const activePin = siteData.residency.fieldLockPin || CAPACITY_PIN;
        document.getElementById("adminPinCancelBtn").onclick = () => { pinModal.hidden = true; };
        document.getElementById("adminPinUnlockBtn").onclick = () => {
          if (pinInput.value.trim() === activePin) {
            capacityUnlocked = true;
            pinModal.hidden = true;
            collectRooms();
            renderInventoryEditor(bookingsList);
          } else if (pinErr) {
            pinErr.hidden = false;
          }
        };
      });
    });

    grid.querySelectorAll("[data-room-row-toggle]").forEach((rowEl) => {
      rowEl.addEventListener("click", (e) => {
        if (e.target.closest("[data-toggle-lock]")) return;
        const idx = Number(rowEl.dataset.roomRowToggle);
        const body = grid.querySelector(`[data-room-details-body="${idx}"]`);
        const chevron = grid.querySelector(`[data-toggle-room-details="${idx}"]`);
        if (!body) return;
        const willOpen = !body.classList.contains("is-open");
        if (willOpen) openRoomDetails.add(idx);
        else openRoomDetails.delete(idx);
        body.classList.toggle("is-open", willOpen);
        if (chevron) chevron.textContent = willOpen ? "▴" : "▾";
      });
    });

    grid.querySelectorAll("[data-add-date-btn]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const roomId = btn.dataset.addDateBtn;
        const input = grid.querySelector(`[data-add-date-input="${roomId}"]`);
        const dateVal = input?.value;
        if (!dateVal) return;
        const list = siteData.residency.bookedDatesByRoom[roomId] || [];
        if (!list.includes(dateVal)) list.push(dateVal);
        siteData.residency.bookedDatesByRoom[roomId] = list.sort();
        collectRooms();
        renderInventoryEditor(bookingsList);
        markPendingSave("Calendar updated — click Save Changes to save permanently.");
      });
    });

    grid.querySelectorAll("[data-del-date]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const roomId = btn.dataset.delDateRoom;
        const dateVal = btn.dataset.delDate;
        siteData.residency.bookedDatesByRoom[roomId] = (siteData.residency.bookedDatesByRoom[roomId] || []).filter((d) => d !== dateVal);
        collectRooms();
        renderInventoryEditor(bookingsList);
        markPendingSave("Calendar updated — click Save Changes to save permanently.");
      });
    });

    const FIELD_LOCK_DEFS = [
      { key: "name", label: "Room Name" },
      { key: "capacity", label: "Guest Capacity" },
      { key: "offer", label: "Offer Text" },
      { key: "ac", label: "AC Available & Price" },
      { key: "nonac", label: "Non-AC Available & Price" },
      { key: "description", label: "Description" },
      { key: "addOffer", label: "Add Offer" },
      { key: "calendar", label: "Calendar Update" },
    ];

    function openFieldLockModal() {
      const flModal = document.getElementById("adminFieldLockModal");
      const flList = document.getElementById("fieldLockList");
      const flPin = document.getElementById("fieldLockPinInput");
      if (!flModal || !flList || !flPin) return;

      if (!siteData.residency.fieldLocks || typeof siteData.residency.fieldLocks !== "object") {
        siteData.residency.fieldLocks = {};
      }
      flPin.value = siteData.residency.fieldLockPin || CAPACITY_PIN;

      flList.innerHTML = FIELD_LOCK_DEFS.map((f) => {
        const roomChecks = rooms
          .map((rm, rIdx) => {
            const checked = (siteData.residency.fieldLocks[rm.id] || []).includes(f.key);
            return `
              <label class="checkbox-inline" style="font-size:12px;">
                <input type="checkbox" data-fl-room="${escapeAttr(rm.id)}" data-fl-key="${escapeAttr(f.key)}" ${checked ? "checked" : ""} />
                <span>R${rIdx + 1}</span>
              </label>
            `;
          })
          .join("");
        return `
          <div class="inline-row" style="justify-content:space-between; align-items:center; padding:6px 8px; background:#fff; border:1px solid var(--border-cream); border-radius:4px;">
            <strong style="font-size:13px; color:var(--bg-maroon);">${escapeAttr(f.label)}</strong>
            <div class="inline-row" style="gap:10px;">${roomChecks}</div>
          </div>
        `;
      }).join("");

      flModal.hidden = false;
      document.getElementById("fieldLockCancelBtn").onclick = () => { flModal.hidden = true; };
      document.getElementById("fieldLockSaveBtn").onclick = async () => {
        const newLocks = {};
        rooms.forEach((rm) => { newLocks[rm.id] = []; });
        flList.querySelectorAll("input[data-fl-room]:checked").forEach((cb) => {
          newLocks[cb.dataset.flRoom].push(cb.dataset.flKey);
        });
        siteData.residency.fieldLocks = newLocks;
        const pinVal = flPin.value.trim();
        if (pinVal.length >= 4) {
          siteData.residency.fieldLockPin = pinVal;
        }
        flModal.hidden = true;
        capacityUnlocked = false;
        collectRooms();
        renderInventoryEditor(bookingsList);
        markPendingSave("Field locks updated — click Save Changes to save permanently.");
      };
    }

    document.getElementById("masterLockBtn")?.addEventListener("click", () => {
      const mModal = document.getElementById("adminMasterLockModal");
      const rPane = document.getElementById("mlockRoomPane");
      const fPane = document.getElementById("mlockFieldPane");
      const rList = document.getElementById("mlockRoomList");
      const fList = document.getElementById("mlockFieldList");
      const pinInp = document.getElementById("mlockPinInput");
      const pinLbl = document.getElementById("mlockPinLabel");
      const pinErr = document.getElementById("mlockPinError");
      if (!mModal || !rList || !fList) return;

      if (!siteData.residency.fieldLocks || typeof siteData.residency.fieldLocks !== "object") {
        siteData.residency.fieldLocks = {};
      }
      const existingPin = siteData.residency.fieldLockPin || "";
      if (pinLbl) pinLbl.textContent = existingPin ? "Enter Current PIN to Apply" : "Set New PIN (min 4 characters)";
      if (pinInp) pinInp.value = "";
      if (pinErr) pinErr.hidden = true;

      // Reset to Room Lock tab
      mModal.querySelectorAll("[data-mlock-tab]").forEach((b) => b.classList.toggle("active", b.dataset.mlockTab === "room"));
      rPane.hidden = false;
      fPane.hidden = true;

      rList.innerHTML = rooms
        .map(
          (rm, rIdx) => `
        <label class="item-box inline-row" style="justify-content:space-between; align-items:center; padding:10px 12px; cursor:pointer; margin:0;">
          <strong style="color:var(--bg-maroon); font-size:13px;">${escapeAttr(getRoomLabel(rm, rIdx))}</strong>
          <input type="checkbox" data-ml-room="${escapeAttr(rm.id)}" ${rm.availability === "Unavailable" ? "checked" : ""} />
        </label>
      `
        )
        .join("");

      fList.innerHTML = FIELD_LOCK_DEFS.map((f) => {
        const allChecked = rooms.length > 0 && rooms.every((rm) => (siteData.residency.fieldLocks[rm.id] || []).includes(f.key));
        const roomChecks = rooms
          .map((rm, rIdx) => {
            const checked = (siteData.residency.fieldLocks[rm.id] || []).includes(f.key);
            return `
              <label class="checkbox-inline" style="font-size:12px;">
                <input type="checkbox" data-ml-froom="${escapeAttr(rm.id)}" data-ml-fkey="${escapeAttr(f.key)}" ${checked ? "checked" : ""} />
                <span>R${rIdx + 1}</span>
              </label>
            `;
          })
          .join("");
        return `
          <div class="inline-row" style="justify-content:space-between; align-items:center; padding:6px 8px; background:#fff; border:1px solid var(--border-cream); border-radius:4px;">
            <label class="checkbox-inline" style="font-size:13px; font-weight:700; color:var(--bg-maroon); cursor:pointer;">
              <input type="checkbox" data-ml-fall="${escapeAttr(f.key)}" ${allChecked ? "checked" : ""} />
              <span>${escapeAttr(f.label)}</span>
            </label>
            <div class="inline-row" style="gap:10px;">${roomChecks}</div>
          </div>
        `;
      }).join("");

      fList.querySelectorAll("input[data-ml-fall]").forEach((allCb) => {
        allCb.addEventListener("change", () => {
          const fk = allCb.dataset.mlFall;
          fList.querySelectorAll(`input[data-ml-fkey="${fk}"]`).forEach((rcb) => {
            rcb.checked = allCb.checked;
          });
        });
      });

      mModal.querySelectorAll("[data-mlock-tab]").forEach((tBtn) => {
        tBtn.onclick = () => {
          const isRoom = tBtn.dataset.mlockTab === "room";
          mModal.querySelectorAll("[data-mlock-tab]").forEach((b) => b.classList.toggle("active", b === tBtn));
          rPane.hidden = !isRoom;
          fPane.hidden = isRoom;
        };
      });

      mModal.hidden = false;
      document.getElementById("mlockCancelBtn").onclick = () => { mModal.hidden = true; };
      document.getElementById("mlockSaveBtn").onclick = async () => {
        const enteredPin = pinInp?.value.trim() || "";
        if (existingPin) {
          if (enteredPin !== existingPin) {
            if (pinErr) {
              pinErr.textContent = "Incorrect PIN.";
              pinErr.hidden = false;
            }
            return;
          }
        } else {
          if (enteredPin.length < 4) {
            if (pinErr) {
              pinErr.textContent = "Please set a PIN (minimum 4 characters).";
              pinErr.hidden = false;
            }
            return;
          }
          siteData.residency.fieldLockPin = enteredPin;
        }

        collectRooms();
        rList.querySelectorAll("input[data-ml-room]").forEach((cb) => {
          const rm = (siteData.residency.roomOptions || []).find((x) => x.id === cb.dataset.mlRoom);
          if (rm) rm.availability = cb.checked ? "Unavailable" : "Available";
        });
        const newLocks = {};
        rooms.forEach((rm) => { newLocks[rm.id] = []; });
        fList.querySelectorAll("input[data-ml-froom]:checked").forEach((cb) => {
          newLocks[cb.dataset.mlFroom].push(cb.dataset.mlFkey);
        });
        siteData.residency.fieldLocks = newLocks;
        mModal.hidden = true;
        capacityUnlocked = false;
        renderInventoryEditor(bookingsList);
        markPendingSave("Locks updated — click Save Changes to save permanently.");
      };
    });

    grid.querySelectorAll("[data-toggle-lock]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const roomId = btn.dataset.toggleLock;
        const nextAvail = btn.dataset.nextAvail;
        const choiceModal = document.getElementById("adminLockChoiceModal");
        if (!choiceModal) return;
        const rIdx = rooms.findIndex((rm) => rm.id === roomId);
        const isCurrentlyLocked = nextAvail === "Available";
        document.getElementById("adminLockChoiceSub").textContent = `${getRoomLabel(rooms[rIdx], rIdx)} · Choose Room Lock or Field Lock.`;
        const rLockBtn = document.getElementById("choiceRoomLockBtn");
        rLockBtn.textContent = isCurrentlyLocked ? "🔓 Unlock Room" : "🔒 Lock Room";
        choiceModal.hidden = false;

        document.getElementById("choiceLockCloseBtn").onclick = () => { choiceModal.hidden = true; };
        document.getElementById("choiceFieldLockBtn").onclick = () => {
          choiceModal.hidden = true;
          openFieldLockModal();
        };
        rLockBtn.onclick = async () => {
          choiceModal.hidden = true;
          collectRooms();
          const room = (siteData.residency.roomOptions || []).find((rm) => rm.id === roomId);
          if (room) room.availability = nextAvail;
          try {
            const res = await fetch(`${API_BASE_URL}/api/admin/rooms/${encodeURIComponent(roomId)}/availability`, {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
              },
              body: JSON.stringify({ availability: nextAvail }),
            });
            if (!res.ok) throw new Error("Failed");
            showToast("Room lock status updated!", "success");
          } catch {
            markPendingSave("Locks updated — click Save Changes to save permanently.");
          }
          renderInventoryEditor(bookingsList);
        };
      });
    });
  }

  function populateForm() {
    // Residency Inventory & Media
    const roomCount = (siteData.residency.roomOptions || []).length;
    siteData.residency.totalRooms = roomCount || 3;
    siteData.residency.offlineBookedRooms = Number(siteData.residency.offlineBookedRooms || 0);
    renderInventoryEditor(cachedBookings);

    document.getElementById("resEyebrow").value = siteData.residency.eyebrow ?? "";
    document.getElementById("resVillaTitle").value = siteData.residency.villaTitle ?? "";
    document.getElementById("resSubtitle").value = siteData.residency.subtitle ?? "";
    document.getElementById("resVillaSpecs").value = Array.isArray(siteData.residency.villaSpecs)
      ? siteData.residency.villaSpecs.join("\n")
      : "";

    const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
    siteData.siteTexts = st;
    document.getElementById("txtTab1Eyebrow").value = st.tab1Eyebrow ?? "";
    document.getElementById("txtTab1Title").value = st.tab1Title ?? "";
    document.getElementById("txtTab2Eyebrow").value = st.tab2Eyebrow ?? "";
    document.getElementById("txtTab2Title").value = st.tab2Title ?? "";
    document.getElementById("txtHeroTitle").value = st.heroTitle ?? "";
    document.getElementById("txtHeroLocation").value = st.heroLocation ?? "";
    document.getElementById("txtHeroCta").value = st.heroCtaText ?? "";
    document.getElementById("txtShowHeroCta").checked = st.showHeroCta !== false;
    document.getElementById("heroSlideSeconds").value = Math.max(1, Number(st.heroSlideSeconds || 3));
    document.getElementById("roomSlideSeconds").value = Math.max(1, Number(st.roomSlideSeconds || 5));
    if (!Array.isArray(st.heroImages)) {
      st.heroImages = [{ url: "assets/residency-banner.mp4", type: "video" }];
    }
    if (!Array.isArray(st.heroToursImages)) {
      st.heroToursImages = structuredClone(st.heroImages);
    }
    document.getElementById("txtResSecEyebrow").value = st.resSecEyebrow ?? "";
    document.getElementById("txtResSecTitle").value = st.resSecTitle ?? "";
    document.getElementById("txtResSecSubtitle").value = st.resSecSubtitle ?? "";
    document.getElementById("txtToursHeroEyebrow").value = st.toursHeroEyebrow ?? "";
    document.getElementById("txtToursHeroTitle").value = st.toursHeroTitle ?? "";
    document.getElementById("txtToursHeroSubtitle").value = st.toursHeroSubtitle ?? "";
    document.getElementById("txtToursHeroCta").value = st.toursHeroCtaText ?? "";
    document.getElementById("txtShowToursHeroCta").checked = st.showToursHeroCta !== false;
    document.getElementById("txtToursSecEyebrow").value = st.toursSecEyebrow ?? "";
    document.getElementById("txtToursSecTitle").value = st.toursSecTitle ?? "";
    document.getElementById("txtToursSecSubtitle").value = st.toursSecSubtitle ?? "";
    document.getElementById("txtHeroScrollText").value = st.heroScrollText ?? "";
    document.getElementById("txtFacilitiesTitle").value = st.facilitiesTitle ?? "";
    document.getElementById("txtFooterTagline").value = st.footerTagline ?? "";
    document.getElementById("txtFooterDesc").value = st.footerDesc ?? "";

    // Initialize missing lists only if never configured yet (preserve intentionally empty arrays [])
    const defRes = DEFAULT_SITE_DATA.residency;
    if (!Array.isArray(siteData.residency.roomMedia) && (!siteData.residency.roomMediaByRoom || !Object.keys(siteData.residency.roomMediaByRoom).length)) {
      siteData.residency.roomMedia = structuredClone(defRes.roomMedia);
    }
    if (!Array.isArray(siteData.residency.masterBenefits)) {
      siteData.residency.masterBenefits = structuredClone(defRes.masterBenefits);
    }
    if (!Array.isArray(siteData.residency.masterComplimentary)) {
      siteData.residency.masterComplimentary = structuredClone(defRes.masterComplimentary);
    }
    if (!Array.isArray(siteData.residency.roomAddons)) {
      siteData.residency.roomAddons = structuredClone(defRes.roomAddons);
    }

    renderRoomMediaEditor();
    renderHeroImagesEditor();
    renderHeroToursImagesEditor();
    renderBenefitsMasterEditor();
    renderCompEditor();
    renderAddonsMasterEditor();
    renderBookingAlertsEditor();
    renderPaymentSettingsEditor();
    updateSyncDefaultStatus();
    // Migrate legacy package temples into masterTemples only if masterTemples was never configured yet
    if (!Array.isArray(siteData.masterTemples) && Array.isArray(siteData.packages)) {
      const migratedMap = new Map();
      siteData.packages.forEach((pkg) => {
        (pkg.temples || []).forEach((t) => {
          const tName = (typeof t === "string" ? t : t?.name || "").trim();
          const tPrice = typeof t === "object" && t !== null ? Math.max(0, Number(t.price || 0)) : 0;
          if (!tName) return;
          const key = tName.toLowerCase();
          if (!migratedMap.has(key)) {
            migratedMap.set(key, {
              id: `mt-${Date.now()}-${migratedMap.size + 1}`,
              name: tName,
              price: tPrice,
              packageIds: [pkg.id],
              packageNames: pkg.name ? [pkg.name] : [],
              media: [],
            });
          } else {
            const entry = migratedMap.get(key);
            if (!entry.packageIds.includes(pkg.id)) entry.packageIds.push(pkg.id);
            if (pkg.name && !entry.packageNames.includes(pkg.name)) entry.packageNames.push(pkg.name);
            if (!entry.price && tPrice) entry.price = tPrice;
          }
        });
      });
      siteData.masterTemples = Array.from(migratedMap.values());
    }

    renderPackagesEditor();
    renderMasterTemplesEditor();
    renderTransportEditor();

    const sareeOpt = siteData.silkSareeOption || {};
    const sareeEnabledEl = document.getElementById("silkSareeEnabled");
    const sareeTitleEl = document.getElementById("silkSareeTitle");
    const sareeDescEl = document.getElementById("silkSareeDesc");
    const sareePriceEl = document.getElementById("silkSareePrice");
    const sareePhoneEl = document.getElementById("silkSareeContactPhone");
    if (sareeEnabledEl) sareeEnabledEl.checked = sareeOpt.enabled !== false;
    if (sareeTitleEl) sareeTitleEl.value = sareeOpt.title ?? "Kanchipuram Silk Saree Shopping";
    if (sareeDescEl) sareeDescEl.value = sareeOpt.subtitle ?? "Optional guided visit to authentic Kanchipuram handloom silk weavers.";
    if (sareePriceEl) sareePriceEl.value = Math.max(0, Number(sareeOpt.price || 0));
    if (sareePhoneEl) sareePhoneEl.value = sareeOpt.contactPhone ?? siteData.contact?.phone ?? "";
    renderSilkSareePerksEditor();

    siteData.contact = siteData.contact || {};
    document.getElementById("contactPhone").value = siteData.contact.phone ?? "";
    document.getElementById("contactWhatsapp").value = siteData.contact.whatsapp ?? "";
    document.getElementById("contactEmail").value = siteData.contact.email ?? "";
    const combinedAddr = [siteData.contact.addressLine1, siteData.contact.addressLine2].filter(Boolean).join(", ");
    document.getElementById("contactAddr1").value = combinedAddr;
    document.getElementById("contactMapLocation").value = siteData.contact.mapLocation ?? "";
    document.getElementById("contactMapLink").value = siteData.contact.mapLink ?? "";
  }

  let selectedAdminMediaRoomIdx = 0;

  function ensureRoomMediaByRoom() {
    if (!siteData.residency.roomMediaByRoom || typeof siteData.residency.roomMediaByRoom !== "object") {
      siteData.residency.roomMediaByRoom = {};
    }
    const rooms = siteData.residency.roomOptions || [];
    if (
      rooms[0] &&
      !Array.isArray(siteData.residency.roomMediaByRoom[rooms[0].id]) &&
      Array.isArray(siteData.residency.roomMedia) &&
      siteData.residency.roomMedia.length
    ) {
      siteData.residency.roomMediaByRoom[rooms[0].id] = structuredClone(siteData.residency.roomMedia);
    }
    rooms.forEach((r) => {
      if (!Array.isArray(siteData.residency.roomMediaByRoom[r.id])) {
        siteData.residency.roomMediaByRoom[r.id] = [];
      }
    });
    if (selectedAdminMediaRoomIdx >= rooms.length) selectedAdminMediaRoomIdx = 0;
    if (selectedAdminMediaRoomIdx < 0) selectedAdminMediaRoomIdx = 0;
  }

  function getActiveAdminMediaRoom() {
    ensureRoomMediaByRoom();
    const rooms = siteData.residency.roomOptions || [];
    return rooms[selectedAdminMediaRoomIdx] || rooms[0] || { id: "room-1", name: "Room 1" };
  }

  function normalizeHeroItem(item) {
    if (typeof item === "string") {
      return { url: item, type: /\.(mp4|webm|ogg)(\?|$)/i.test(item) ? "video" : "image" };
    }
    return {
      url: item?.url || "",
      type: item?.type === "video" || /\.(mp4|webm|ogg)(\?|$)/i.test(item?.url || "") ? "video" : "image",
    };
  }

  function collectSiteTexts() {
    collectHeroImages();
    collectHeroToursImages();
    const currentHeroImages = Array.isArray(siteData.siteTexts?.heroImages)
      ? siteData.siteTexts.heroImages
      : [{ url: "assets/residency-banner.mp4", type: "video" }];
    const currentHeroToursImages = Array.isArray(siteData.siteTexts?.heroToursImages)
      ? siteData.siteTexts.heroToursImages
      : currentHeroImages;
    siteData.siteTexts = {
      ...(DEFAULT_SITE_DATA.siteTexts || {}),
      tab1Eyebrow: document.getElementById("txtTab1Eyebrow").value.trim(),
      tab1Title: document.getElementById("txtTab1Title").value.trim(),
      tab2Eyebrow: document.getElementById("txtTab2Eyebrow").value.trim(),
      tab2Title: document.getElementById("txtTab2Title").value.trim(),
      heroTitle: document.getElementById("txtHeroTitle").value.trim(),
      heroLocation: document.getElementById("txtHeroLocation").value.trim(),
      heroCtaText: document.getElementById("txtHeroCta").value.trim(),
      showHeroCta: document.getElementById("txtShowHeroCta").checked,
      heroSlideSeconds: Math.max(1, Number(document.getElementById("heroSlideSeconds").value || 3)),
      roomSlideSeconds: Math.max(1, Number(document.getElementById("roomSlideSeconds").value || 5)),
      heroImages: currentHeroImages,
      heroToursImages: currentHeroToursImages,
      resSecEyebrow: document.getElementById("txtResSecEyebrow").value.trim(),
      resSecTitle: document.getElementById("txtResSecTitle").value.trim(),
      resSecSubtitle: document.getElementById("txtResSecSubtitle").value.trim(),
      toursHeroEyebrow: document.getElementById("txtToursHeroEyebrow").value.trim(),
      toursHeroTitle: document.getElementById("txtToursHeroTitle").value.trim(),
      toursHeroSubtitle: document.getElementById("txtToursHeroSubtitle").value.trim(),
      toursHeroCtaText: document.getElementById("txtToursHeroCta").value.trim(),
      showToursHeroCta: document.getElementById("txtShowToursHeroCta").checked,
      toursSecEyebrow: document.getElementById("txtToursSecEyebrow").value.trim(),
      toursSecTitle: document.getElementById("txtToursSecTitle").value.trim(),
      toursSecSubtitle: document.getElementById("txtToursSecSubtitle").value.trim(),
      heroScrollText: document.getElementById("txtHeroScrollText").value.trim(),
      facilitiesTitle: document.getElementById("txtFacilitiesTitle").value.trim(),
      footerTagline: document.getElementById("txtFooterTagline").value.trim(),
      footerDesc: document.getElementById("txtFooterDesc").value.trim(),
    };
  }

  function renderHeroMediaListEditor(containerId, siteTextsKey) {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (!siteData.siteTexts) siteData.siteTexts = {};
    const rawList = Array.isArray(siteData.siteTexts[siteTextsKey]) ? siteData.siteTexts[siteTextsKey] : ["assets/acea1.png"];
    const list = rawList.map(normalizeHeroItem);
    siteData.siteTexts[siteTextsKey] = list;
    container.innerHTML = list
      .map(
        (m, i) => `
      <div class="item-box" data-hero-idx="${i}">
        <div class="inline-row" style="align-items:center;">
          ${!m.url
            ? `<div style="width:96px;height:56px;border-radius:4px;border:1.5px dashed var(--border-gold);background:var(--bg-page);display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--gold-muted);flex-shrink:0;">📷 / 🎬</div>`
            : m.type === "video"
              ? `<video src="${escapeAttr(m.url)}" style="width:96px;height:56px;object-fit:cover;border-radius:4px;border:1px solid var(--border-cream);flex-shrink:0;" muted></video>`
              : `<img src="${escapeAttr(m.url)}" alt="Hero slide" style="width:96px;height:56px;object-fit:cover;border-radius:4px;border:1px solid var(--border-cream);flex-shrink:0;" />`}
          <label class="field" style="flex:2; min-width:200px;">
            <span>Hero Background Image / Video URL or Upload</span>
            <div class="inline-row">
              <input type="text" data-h-url value="${escapeAttr(m.url)}" style="flex:1;" />
              <input type="file" accept="image/*,video/*" data-h-upload="${i}" style="max-width:210px;" />
            </div>
          </label>
          <label class="field" style="width:110px;">
            <span>Type</span>
            <select data-h-type>
              <option value="image" ${m.type !== "video" ? "selected" : ""}>Image</option>
              <option value="video" ${m.type === "video" ? "selected" : ""}>Video</option>
            </select>
          </label>
          <button type="button" class="btn btn-danger btn-sm" data-del-hero="${i}">Remove</button>
        </div>
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-hero]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectHeroMediaList(containerId, siteTextsKey, { keepEmpty: true });
        siteData.siteTexts[siteTextsKey].splice(Number(btn.dataset.delHero), 1);
        renderHeroMediaListEditor(containerId, siteTextsKey);
        setUnsavedChanges(true);
      });
    });

    container.querySelectorAll("[data-h-upload]").forEach((input) => {
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;
        const box = input.closest(".item-box");
        const idx = Number(box.dataset.heroIdx);
        collectHeroMediaList(containerId, siteTextsKey, { keepEmpty: true });
        const formData = new FormData();
        formData.append("file", file, file.name);
        try {
          const res = await fetch(`${API_BASE_URL}/api/admin/media`, {
            method: "POST",
            headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
            body: formData,
          });
          if (!res.ok) throw new Error("Upload failed");
          const data = await res.json();
          const isVid = data.contentType && data.contentType.startsWith("video/");
          siteData.siteTexts[siteTextsKey][idx] = {
            url: `${API_BASE_URL}${data.url}`,
            type: isVid ? "video" : "image",
          };
          renderHeroMediaListEditor(containerId, siteTextsKey);
          markPendingSave("Uploaded — click Save Changes to save permanently.");
        } catch {
          showToast("Upload failed. Please check server connection.", "error");
        }
      });
    });
  }

  function collectHeroMediaList(containerId, siteTextsKey, { keepEmpty = false } = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const boxes = container.querySelectorAll(".item-box");
    const mapped = Array.from(boxes).map((box) => ({
      url: box.querySelector("[data-h-url]")?.value.trim() || "",
      type: box.querySelector("[data-h-type]")?.value || "image",
    }));
    if (!siteData.siteTexts) siteData.siteTexts = {};
    siteData.siteTexts[siteTextsKey] = keepEmpty ? mapped : mapped.filter((m) => m.url);
  }

  function renderHeroImagesEditor() {
    renderHeroMediaListEditor("heroImagesEditor", "heroImages");
  }

  function collectHeroImages(opts) {
    collectHeroMediaList("heroImagesEditor", "heroImages", opts);
  }

  function renderHeroToursImagesEditor() {
    renderHeroMediaListEditor("heroToursImagesEditor", "heroToursImages");
  }

  function collectHeroToursImages(opts) {
    collectHeroMediaList("heroToursImagesEditor", "heroToursImages", opts);
  }

  document.getElementById("addHeroImgBtn")?.addEventListener("click", () => {
    collectHeroImages({ keepEmpty: true });
    if (!Array.isArray(siteData.siteTexts.heroImages)) siteData.siteTexts.heroImages = [];
    siteData.siteTexts.heroImages.push({ url: "", type: "image" });
    renderHeroImagesEditor();
    setUnsavedChanges(true);
  });

  document.getElementById("addHeroToursImgBtn")?.addEventListener("click", () => {
    collectHeroToursImages({ keepEmpty: true });
    if (!Array.isArray(siteData.siteTexts.heroToursImages)) siteData.siteTexts.heroToursImages = [];
    siteData.siteTexts.heroToursImages.push({ url: "", type: "image" });
    renderHeroToursImagesEditor();
    setUnsavedChanges(true);
  });

  function renderRoomMediaEditor() {
    const tabsEl = document.getElementById("adminMediaRoomTabs");
    const container = document.getElementById("roomMediaEditor");
    if (!container) return;
    ensureRoomMediaByRoom();
    const rooms = siteData.residency.roomOptions || [];
    const activeRoom = getActiveAdminMediaRoom();
    const mediaList = siteData.residency.roomMediaByRoom[activeRoom.id] || [];

    if (tabsEl) {
      tabsEl.innerHTML = rooms
        .map(
          (r, idx) => `
        <button
          type="button"
          class="admin-room-tab ${idx === selectedAdminMediaRoomIdx ? "active" : ""}"
          role="tab"
          aria-selected="${idx === selectedAdminMediaRoomIdx}"
          data-admin-media-tab="${idx}"
        >
          ${escapeAttr(getRoomLabel(r, idx))} (${(siteData.residency.roomMediaByRoom[r.id] || []).length})
        </button>
      `
        )
        .join("");

      tabsEl.querySelectorAll("[data-admin-media-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          collectSiteTexts();
          collectRoomMedia({ keepEmpty: true });
          selectedAdminMediaRoomIdx = Number(btn.dataset.adminMediaTab);
          renderRoomMediaEditor();
        });
      });
    }

    if (!mediaList.length) {
      container.innerHTML = `
        <div class="item-box" style="text-align:center; padding:28px; color:var(--brown);">
          No photos or videos added for <strong>${escapeAttr(getRoomLabel(activeRoom, selectedAdminMediaRoomIdx))}</strong> yet. Click <strong>+ Add Photo / Video</strong> above to upload.
        </div>
      `;
      return;
    }

    container.innerHTML = mediaList
      .map(
        (m, i) => `
      <div class="item-box" data-media-idx="${i}">
        <div class="inline-row" style="align-items:center;">
          ${!m.url
            ? `<div style="width:96px;height:64px;border-radius:4px;border:1.5px dashed var(--border-gold);background:var(--bg-page);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;color:var(--gold-muted);text-align:center;line-height:1.2;flex-shrink:0;"><span>📷 / 🎬</span><span>Empty</span></div>`
            : m.type === "video"
              ? `<video src="${escapeAttr(m.url)}" style="width:96px;height:64px;object-fit:cover;border-radius:4px;border:1px solid var(--border-cream);flex-shrink:0;" muted></video>`
              : `<img src="${escapeAttr(m.url)}" alt="Preview" style="width:96px;height:64px;object-fit:cover;border-radius:4px;border:1px solid var(--border-cream);flex-shrink:0;" />`}
          <label class="field" style="flex:2; min-width:200px;">
            <span>Image / Video URL or Upload New</span>
            <div class="inline-row">
              <input type="text" data-m-url value="${escapeAttr(m.url)}" style="flex:1;" />
              <input type="file" accept="image/*,video/*" data-m-upload="${i}" style="max-width:210px;" />
            </div>
          </label>
          <label class="field" style="width:120px;">
            <span>Type</span>
            <select data-m-type>
              <option value="image" ${m.type !== "video" ? "selected" : ""}>Image</option>
              <option value="video" ${m.type === "video" ? "selected" : ""}>Video</option>
            </select>
          </label>
          <label class="field" style="flex:1; min-width:160px;">
            <span>Caption</span>
            <input type="text" data-m-caption value="${escapeAttr(m.caption || "")}" />
          </label>
          ${m.url ? `<a href="${escapeAttr(m.url)}" download class="btn btn-sm admin-dl-btn" title="Download">⬇</a>` : ""}
          <button type="button" class="btn btn-danger btn-sm" data-del-media="${i}">Remove</button>
        </div>
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-media]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectSiteTexts();
        collectRoomMedia({ keepEmpty: true });
        const r = getActiveAdminMediaRoom();
        siteData.residency.roomMediaByRoom[r.id].splice(Number(btn.dataset.delMedia), 1);
        renderRoomMediaEditor();
        setUnsavedChanges(true);
      });
    });

    container.querySelectorAll("[data-m-upload]").forEach((input) => {
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;
        const box = input.closest(".item-box");
        const idx = Number(box.dataset.mediaIdx);
        const r = getActiveAdminMediaRoom();
        const capVal = box.querySelector("[data-m-caption]").value.trim();

        const uploadBlob = async (blobToUpload, fileName) => {
          collectRoomMedia({ keepEmpty: true });
          const formData = new FormData();
          formData.append("file", blobToUpload, fileName);
          try {
            const res = await fetch(`${API_BASE_URL}/api/admin/media`, {
              method: "POST",
              headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
              body: formData,
            });
            if (!res.ok) throw new Error("Upload failed");
            const data = await res.json();
            const isVid = data.contentType && data.contentType.startsWith("video/");
            siteData.residency.roomMediaByRoom[r.id][idx] = {
              url: `${API_BASE_URL}${data.url}`,
              type: isVid ? "video" : "image",
              caption: capVal || fileName,
            };
            renderRoomMediaEditor();
            markPendingSave("Uploaded — click Save Changes to save permanently.");
          } catch {
            showToast("Upload failed. Please check server connection.", "error");
          }
        };

        if (file.type.startsWith("video/")) {
          await uploadBlob(file, file.name);
        } else {
          handleImageWithCropCheck(file, (finalBlob, finalName) => uploadBlob(finalBlob, finalName));
        }
      });
    });
  }

  // Smart Image Cropper (Target website gallery size: 1264x848, ratio ~1.4906)
  const TARGET_W = 1264;
  const TARGET_H = 848;
  const TARGET_RATIO = TARGET_W / TARGET_H;
  const cropModal = document.getElementById("cropModal");
  const cropCanvas = document.getElementById("cropCanvas");
  const cropCtx = cropCanvas?.getContext("2d");
  const cropWidthSlider = document.getElementById("cropWidthSlider");
  const cropHeightSlider = document.getElementById("cropHeightSlider");
  const cropStatusBadge = document.getElementById("cropStatusBadge");
  const cropSnapBtn = document.getElementById("cropSnapBtn");
  const cropCancelBtn = document.getElementById("cropCancelBtn");
  const cropUploadBtn = document.getElementById("cropUploadBtn");

  let cropState = null;

  function handleImageWithCropCheck(file, onReady) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        openCropper(img, file.name, onReady);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function openCropper(img, fileName, onReady) {
    const maxW = 620;
    const maxH = 360;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const cw = Math.round(img.width * scale);
    const ch = Math.round(img.height * scale);

    cropCanvas.width = cw;
    cropCanvas.height = ch;

    let initW = Math.round(cw * 0.9);
    let initH = Math.round(initW / TARGET_RATIO);
    if (initH > ch * 0.9) {
      initH = Math.round(ch * 0.9);
      initW = Math.round(initH * TARGET_RATIO);
    }
    cropState = {
      img,
      fileName,
      onReady,
      cw,
      ch,
      x: Math.round((cw - initW) / 2),
      y: Math.round((ch - initH) / 2),
      w: initW,
      h: initH,
      dragging: false,
      dragOffsetX: 0,
      dragOffsetY: 0,
    };

    cropWidthSlider.value = String(Math.round((initW / cw) * 100));
    cropHeightSlider.value = String(Math.round((initH / ch) * 100));
    cropModal.hidden = false;
    drawCropper();
  }

  function isCropRatioGreen() {
    if (!cropState) return false;
    const r = cropState.w / cropState.h;
    return Math.abs(r - TARGET_RATIO) <= 0.08;
  }

  function drawCropper() {
    if (!cropState || !cropCtx) return;
    const { img, cw, ch, x, y, w, h } = cropState;
    cropCtx.clearRect(0, 0, cw, ch);
    cropCtx.drawImage(img, 0, 0, cw, ch);

    // Darken outside crop box
    cropCtx.fillStyle = "rgba(0, 0, 0, 0.55)";
    cropCtx.fillRect(0, 0, cw, y);
    cropCtx.fillRect(0, y + h, cw, ch - (y + h));
    cropCtx.fillRect(0, y, x, h);
    cropCtx.fillRect(x + w, y, cw - (x + w), h);

    const matched = isCropRatioGreen();
    const color = matched ? "#16a34a" : "#dc2626";

    cropCtx.strokeStyle = color;
    cropCtx.lineWidth = 3;
    cropCtx.strokeRect(x, y, w, h);

    // Highlight bottom guide line clearly
    cropCtx.fillStyle = color;
    cropCtx.fillRect(x, y + h - 4, w, 5);

    cropStatusBadge.textContent = matched
      ? "Perfect website size (1264 × 848)! Ready to upload"
      : "Adjust or click Snap to match 1264 × 848 website size";
    cropStatusBadge.classList.toggle("green", matched);
    cropStatusBadge.classList.toggle("red", !matched);
    if (cropUploadBtn) {
      cropUploadBtn.disabled = !matched;
    }
  }

  cropWidthSlider?.addEventListener("input", () => {
    if (!cropState) return;
    cropState.w = Math.max(40, Math.round((cropState.cw * Number(cropWidthSlider.value)) / 100));
    cropState.x = Math.min(cropState.x, cropState.cw - cropState.w);
    drawCropper();
  });

  cropHeightSlider?.addEventListener("input", () => {
    if (!cropState) return;
    cropState.h = Math.max(40, Math.round((cropState.ch * Number(cropHeightSlider.value)) / 100));
    cropState.y = Math.min(cropState.y, cropState.ch - cropState.h);
    drawCropper();
  });

  cropSnapBtn?.addEventListener("click", () => {
    if (!cropState) return;
    let w = Math.round(cropState.cw * 0.9);
    let h = Math.round(w / TARGET_RATIO);
    if (h > cropState.ch * 0.9) {
      h = Math.round(cropState.ch * 0.9);
      w = Math.round(h * TARGET_RATIO);
    }
    cropState.w = w;
    cropState.h = h;
    cropState.x = Math.round((cropState.cw - w) / 2);
    cropState.y = Math.round((cropState.ch - h) / 2);
    cropWidthSlider.value = String(Math.round((w / cropState.cw) * 100));
    cropHeightSlider.value = String(Math.round((h / cropState.ch) * 100));
    drawCropper();
  });

  cropCanvas?.addEventListener("pointerdown", (e) => {
    if (!cropState) return;
    const rect = cropCanvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * cropCanvas.width) / rect.width;
    const py = ((e.clientY - rect.top) * cropCanvas.height) / rect.height;
    if (px >= cropState.x && px <= cropState.x + cropState.w && py >= cropState.y && py <= cropState.y + cropState.h) {
      cropState.dragging = true;
      cropState.dragOffsetX = px - cropState.x;
      cropState.dragOffsetY = py - cropState.y;
      cropCanvas.setPointerCapture(e.pointerId);
    }
  });

  cropCanvas?.addEventListener("pointermove", (e) => {
    if (!cropState || !cropState.dragging) return;
    const rect = cropCanvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * cropCanvas.width) / rect.width;
    const py = ((e.clientY - rect.top) * cropCanvas.height) / rect.height;
    cropState.x = Math.max(0, Math.min(cropState.cw - cropState.w, Math.round(px - cropState.dragOffsetX)));
    cropState.y = Math.max(0, Math.min(cropState.ch - cropState.h, Math.round(py - cropState.dragOffsetY)));
    drawCropper();
  });

  cropCanvas?.addEventListener("pointerup", () => {
    if (cropState) cropState.dragging = false;
  });

  cropCancelBtn?.addEventListener("click", () => {
    cropModal.hidden = true;
    cropState = null;
  });

  cropUploadBtn?.addEventListener("click", () => {
    if (!cropState) return;
    if (!isCropRatioGreen()) {
      showToast("Please click Snap or adjust crop to match 1264 × 848 size before uploading.", "warning");
      return;
    }
    const { img, fileName, onReady, cw, ch, x, y, w, h } = cropState;
    const scaleX = img.width / cw;
    const scaleY = img.height / ch;
    const srcW = Math.round(w * scaleX);
    const srcH = Math.round(h * scaleY);
    const outW = TARGET_W;
    const outH = TARGET_H;
    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext("2d");
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    octx.drawImage(img, x * scaleX, y * scaleY, srcW, srcH, 0, 0, outW, outH);
    const exportWithQuality = (quality) => {
      outCanvas.toBlob((blob) => {
        if (blob && blob.size > 1024 * 1024 && quality > 0.75) {
          exportWithQuality(quality - 0.08);
          return;
        }
        cropModal.hidden = true;
        cropState = null;
        if (blob) onReady(blob, fileName.replace(/\.[^.]+$/, ".jpg"));
      }, "image/jpeg", quality);
    };
    exportWithQuality(0.92);
  });

  function renderRoomCheckboxes(selectedIds) {
    const set = new Set(selectedIds || []);
    return `
      <div class="inline-row" style="margin-top:6px; gap:14px;">
        <span style="font-size:12px; font-weight:600; color:var(--gold-muted);">Assign to Rooms:</span>
        ${siteData.residency.roomOptions
          .map(
            (r, idx) => `
          <label class="checkbox-inline">
            <input type="checkbox" data-room-assign="${escapeAttr(r.id)}" ${set.has(r.id) ? "checked" : ""} />
            <span>${escapeAttr(getRoomLabel(r, idx))}</span>
          </label>
        `
          )
          .join("")}
      </div>
    `;
  }

  function renderRoomsEditor() {
    renderInventoryEditor(typeof cachedBookings !== "undefined" ? cachedBookings : []);
  }

  function renderBenefitsMasterEditor() {
    const container = document.getElementById("benefitsMasterEditor");
    if (!container) return;
    container.innerHTML = (siteData.residency.masterBenefits || [])
      .map(
        (b, i) => `
      <div class="item-box" data-ben-idx="${i}" data-ben-id="${escapeAttr(b.id || `ben-${i + 1}`)}">
        <div class="inline-row">
          <label class="field" style="flex:1; min-width:220px;">
            <span>Benefit Name</span>
            <input type="text" data-b-label value="${escapeAttr(b.label)}" />
          </label>
          <button type="button" class="btn btn-danger btn-sm" data-del-ben="${i}">Remove</button>
        </div>
        ${renderRoomCheckboxes(b.roomIds)}
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-ben]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectBenefitsMaster({ keepEmpty: true });
        siteData.residency.masterBenefits.splice(Number(btn.dataset.delBen), 1);
        renderBenefitsMasterEditor();
        setUnsavedChanges(true);
      });
    });
  }

  function renderCompEditor() {
    const container = document.getElementById("compEditor");
    container.innerHTML = (siteData.residency.masterComplimentary || [])
      .map(
        (c, i) => `
      <div class="item-box" data-comp-idx="${i}" data-comp-id="${escapeAttr(c.id || `comp-${i + 1}`)}">
        <div class="inline-row">
          <label class="field" style="flex:1; min-width:220px;">
            <span>Complimentary Item Name</span>
            <input type="text" data-c-label value="${escapeAttr(c.label)}" />
          </label>
          <button type="button" class="btn btn-danger btn-sm" data-del-comp="${i}">Remove</button>
        </div>
        ${renderRoomCheckboxes(c.roomIds)}
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-comp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectComp({ keepEmpty: true });
        siteData.residency.masterComplimentary.splice(Number(btn.dataset.delComp), 1);
        renderCompEditor();
        setUnsavedChanges(true);
      });
    });
  }

  function renderAddonsMasterEditor() {
    const container = document.getElementById("addonsMasterEditor");
    if (!container) return;
    container.innerHTML = (siteData.residency.roomAddons || [])
      .map(
        (a, i) => `
      <div class="item-box" data-addon-idx="${i}" data-addon-id="${escapeAttr(a.id || `addon-${i + 1}`)}">
        <div class="inline-row">
          <label class="field" style="flex:2; min-width:200px;">
            <span>Add-on Name</span>
            <input type="text" data-a-label value="${escapeAttr(a.label)}" />
          </label>
          <label class="field" style="flex:1; min-width:150px;">
            <span>Pricing Type</span>
            <select data-a-type>
              <option value="fixed" ${a.pricingType !== "variable" ? "selected" : ""}>Fixed Price (₹)</option>
              <option value="variable" ${a.pricingType === "variable" ? "selected" : ""}>As per order (Variable)</option>
            </select>
          </label>
          <label class="field" style="width:140px;">
            <span data-a-price-label style="color:${a.pricingType === "variable" ? "#8b7a72" : ""};">Amount (₹)</span>
            <div class="inr-input-wrap" data-a-price-wrap style="${a.pricingType === "variable" ? "background:#f5f2ed; opacity:0.7; cursor:not-allowed;" : ""}">
              <span class="inr-prefix" aria-hidden="true" style="${a.pricingType === "variable" ? "color:#8b7a72;" : ""}">₹</span>
              <input type="number" min="0" data-a-price value="${Number(a.price || 0)}" ${a.pricingType === "variable" ? "disabled" : ""} style="${a.pricingType === "variable" ? "background:#f5f2ed; color:#6b5c54; cursor:not-allowed;" : ""}" />
            </div>
          </label>
          <label class="field" style="width:auto; min-width:115px; justify-content:center;">
            <span>Count Limit</span>
            <span style="display:flex; align-items:center; gap:6px; height:38px;">
              <input type="checkbox" data-a-limit-enabled ${a.limitEnabled ? "checked" : ""} />
              <span data-a-limit-status style="font-size:12px; font-weight:${a.limitEnabled ? "600" : "500"}; color:${a.limitEnabled ? "#166534" : "#8b7a72"};">${a.limitEnabled ? "Enabled" : "Disabled"}</span>
            </span>
          </label>
          <label class="field" style="width:105px;">
            <span data-a-limit-label style="color:${a.limitEnabled ? "" : "#8b7a72"};">${a.limitEnabled ? "Max Count" : "Default Count"}</span>
            <input type="number" min="1" data-a-limit value="${a.limitEnabled ? Math.max(1, Number(a.maxCount || 1)) : 1}" ${a.limitEnabled ? "" : "readonly"} style="${a.limitEnabled ? "" : "background:#f5f2ed; color:#6b5c54; cursor:default;"}" />
          </label>
          <button type="button" class="btn btn-danger btn-sm" data-del-addon="${i}">Remove</button>
        </div>
        ${renderRoomCheckboxes(a.roomIds)}
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-a-type]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const box = sel.closest(".item-box");
        const priceInput = box.querySelector("[data-a-price]");
        const priceLabel = box.querySelector("[data-a-price-label]");
        const priceWrap = box.querySelector("[data-a-price-wrap]");
        const isVar = sel.value === "variable";
        if (priceLabel) priceLabel.style.color = isVar ? "#8b7a72" : "";
        if (priceWrap) {
          priceWrap.style.background = isVar ? "#f5f2ed" : "";
          priceWrap.style.opacity = isVar ? "0.7" : "";
          priceWrap.style.cursor = isVar ? "not-allowed" : "";
        }
        if (priceInput) {
          priceInput.disabled = isVar;
          priceInput.style.background = isVar ? "#f5f2ed" : "";
          priceInput.style.color = isVar ? "#6b5c54" : "";
          priceInput.style.cursor = isVar ? "not-allowed" : "";
          if (isVar) priceInput.value = "0";
        }
      });
    });

    container.querySelectorAll("[data-a-limit-enabled]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const box = cb.closest(".item-box");
        const limitInput = box.querySelector("[data-a-limit]");
        const statusEl = box.querySelector("[data-a-limit-status]");
        const labelEl = box.querySelector("[data-a-limit-label]");
        if (statusEl) {
          statusEl.textContent = cb.checked ? "Enabled" : "Disabled";
          statusEl.style.color = cb.checked ? "#166534" : "#8b7a72";
          statusEl.style.fontWeight = cb.checked ? "600" : "500";
        }
        if (labelEl) {
          labelEl.textContent = cb.checked ? "Max Count" : "Default Count";
          labelEl.style.color = cb.checked ? "" : "#8b7a72";
        }
        if (!limitInput) return;
        limitInput.readOnly = !cb.checked;
        if (cb.checked) {
          limitInput.style.background = "";
          limitInput.style.color = "";
          limitInput.style.cursor = "";
          if (!limitInput.value || Number(limitInput.value) < 1) {
            limitInput.value = "1";
          }
          limitInput.focus();
        } else {
          limitInput.value = "1";
          limitInput.style.background = "#f5f2ed";
          limitInput.style.color = "#6b5c54";
          limitInput.style.cursor = "default";
        }
      });
    });

    container.querySelectorAll("[data-del-addon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectAddonsMaster({ keepEmpty: true });
        siteData.residency.roomAddons.splice(Number(btn.dataset.delAddon), 1);
        renderAddonsMasterEditor();
        setUnsavedChanges(true);
      });
    });
  }

  let expandedMasterTempleId = "";

  function renderMasterTemplesEditor() {
    const container = document.getElementById("masterTemplesEditor");
    if (!container) return;
    if (!Array.isArray(siteData.masterTemples)) {
      siteData.masterTemples = [];
    }
    const pkgs = Array.isArray(siteData.packages) ? siteData.packages : [];
    const allPkgIdSet = new Set(pkgs.map((pk) => pk.id));

    container.innerHTML = siteData.masterTemples.length
      ? siteData.masterTemples
          .map((t, i) => {
            const mtId = t.id || `mt-${i + 1}`;
            t.id = mtId;
            const isExp = expandedMasterTempleId === mtId;
            const pkgIds = Array.isArray(t.packageIds) ? t.packageIds : [];
            const pkgNames = Array.isArray(t.packageNames) ? t.packageNames : [];
            const hasValidPkgId = pkgIds.some((id) => allPkgIdSet.has(id));
            const media = Array.isArray(t.media) ? t.media : [];
            return `
      <div class="item-box" data-mt-idx="${i}" data-mt-id="${escapeAttr(mtId)}">
        <div class="inline-row" style="align-items:center; gap:10px; flex-wrap:wrap;">
          <button type="button" data-mt-toggle="${escapeAttr(mtId)}" title="Expand/Collapse Photos & Videos" style="width:28px; height:28px; border-radius:6px; border:1px solid #d9cbb3; background:#fff; color:#5a1e24; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; font-size:13px; flex-shrink:0;">${isExp ? "▾" : "▸"}</button>
          <label class="field" style="flex:2; min-width:180px; margin:0;">
            <input type="text" data-mt-name value="${escapeAttr(t.name || "")}" placeholder="Temple Name" />
          </label>
          <div style="display:flex; align-items:center; gap:10px; flex:1; justify-content:center; flex-wrap:wrap;">
            ${pkgs.map((p, pi) => {
              const checked = pkgIds.includes(p.id) || (!hasValidPkgId && p.name && pkgNames.includes(p.name));
              return `
                <label class="checkbox-inline" title="${escapeAttr(p.name || `Package ${pi + 1}`)}" style="font-size:12px; font-weight:600; color:#5a1e24; cursor:pointer;">
                  <input type="checkbox" data-mt-pkg="${escapeAttr(p.id)}" data-mt-pkg-name="${escapeAttr(p.name || "")}" ${checked ? "checked" : ""} />
                  <span>P${pi + 1}</span>
                </label>
              `;
            }).join("")}
          </div>
          <div class="inr-input-wrap" style="width:130px;">
            <span class="inr-prefix" aria-hidden="true">₹</span>
            <input type="number" min="0" data-mt-price value="${Math.max(0, Number(t.price || 0))}" placeholder="0" title="Temple Price (₹)" />
          </div>
          <button type="button" class="btn btn-danger btn-sm" data-del-mt="${escapeAttr(mtId)}">Remove</button>
        </div>

        <div data-mt-body="${escapeAttr(mtId)}" ${isExp ? "" : "hidden"} style="margin-top:12px; padding-top:12px; border-top:1px dashed #e5d8c0;">
          <div class="inline-row" style="justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
            <span style="font-size:13px; font-weight:600; color:#5a1e24;">Temple Photos &amp; Videos (${media.length})</span>
            <div class="inline-row" style="gap:8px;">
              <label class="btn btn-outline btn-sm" style="cursor:pointer; margin:0;">
                + Add Photo
                <input type="file" accept="image/*" data-mt-upload-photo="${escapeAttr(mtId)}" hidden />
              </label>
              <label class="btn btn-outline btn-sm" style="cursor:pointer; margin:0;">
                + Add Video
                <input type="file" accept="video/*" data-mt-upload-video="${escapeAttr(mtId)}" hidden />
              </label>
            </div>
          </div>
          <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px;">
            ${media.length ? media.map((m, mi) => `
              <div style="border:1px solid #e5d8c0; border-radius:6px; padding:6px; background:#fff; display:flex; flex-direction:column; gap:6px;">
                ${m.type === "video"
                  ? `<video src="${escapeAttr(m.url)}" controls style="width:100%; height:95px; object-fit:cover; border-radius:4px;"></video>`
                  : `<img src="${escapeAttr(m.url)}" alt="Temple media" style="width:100%; height:95px; object-fit:cover; border-radius:4px;" />`}
                <button type="button" class="btn btn-danger btn-sm" data-del-mt-media="${escapeAttr(mtId)}:${mi}" style="width:100%;">Remove</button>
              </div>
            `).join("") : `<p class="helper-text" style="margin:0;">No photos or videos uploaded yet.</p>`}
          </div>
        </div>
      </div>
    `;
          })
          .join("")
      : `<p class="helper-text">No temples added yet. Click "+ Add Temple" to add one.</p>`;

    container.querySelectorAll("[data-mt-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectMasterTemples({ keepEmpty: true });
        const mtId = btn.dataset.mtToggle;
        expandedMasterTempleId = expandedMasterTempleId === mtId ? "" : mtId;
        renderMasterTemplesEditor();
      });
    });

    container.querySelectorAll("[data-del-mt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectMasterTemples({ keepEmpty: true });
        const mtId = btn.dataset.delMt;
        siteData.masterTemples = siteData.masterTemples.filter((x) => x.id !== mtId);
        if (expandedMasterTempleId === mtId) expandedMasterTempleId = "";
        renderMasterTemplesEditor();
        setUnsavedChanges(true);
      });
    });

    container.querySelectorAll("[data-del-mt-media]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectMasterTemples({ keepEmpty: true });
        const splitIdx = btn.dataset.delMtMedia.lastIndexOf(":");
        const mtId = btn.dataset.delMtMedia.slice(0, splitIdx);
        const mIdx = Number(btn.dataset.delMtMedia.slice(splitIdx + 1));
        const temple = siteData.masterTemples.find((x) => x.id === mtId);
        temple?.media?.splice(mIdx, 1);
        renderMasterTemplesEditor();
        setUnsavedChanges(true);
      });
    });

    const uploadTempleMedia = async (mtId, blobOrFile, fileName) => {
      collectMasterTemples({ keepEmpty: true });
      const formData = new FormData();
      formData.append("file", blobOrFile, fileName);
      try {
        const res = await fetch(`${API_BASE_URL}/api/admin/media`, {
          method: "POST",
          headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
          body: formData,
        });
        if (!res.ok) throw new Error("Upload failed");
        const data = await res.json();
        const isVid = data.contentType && data.contentType.startsWith("video/");
        const temple = siteData.masterTemples.find((x) => x.id === mtId);
        if (!temple) return;
        if (!Array.isArray(temple.media)) {
          temple.media = [];
        }
        temple.media.push({
          url: `${API_BASE_URL}${data.url}`,
          type: isVid ? "video" : "image",
          caption: fileName,
        });
        renderMasterTemplesEditor();
        markPendingSave("Temple media uploaded — click Save Changes to save permanently.");
      } catch {
        showToast("Upload failed. Please check server connection.", "error");
      }
    };

    container.querySelectorAll("[data-mt-upload-photo]").forEach((input) => {
      input.addEventListener("change", () => {
        const file = input.files?.[0];
        if (!file) return;
        const mtId = input.dataset.mtUploadPhoto;
        if (typeof openImageCropper === "function") {
          openImageCropper(file, (croppedBlob) => {
            uploadTempleMedia(mtId, croppedBlob, file.name.replace(/\.[^.]+$/, "") + ".jpg");
          });
        } else {
          uploadTempleMedia(mtId, file, file.name);
        }
      });
    });

    container.querySelectorAll("[data-mt-upload-video]").forEach((input) => {
      input.addEventListener("change", () => {
        const file = input.files?.[0];
        if (!file) return;
        const mtId = input.dataset.mtUploadVideo;
        uploadTempleMedia(mtId, file, file.name);
      });
    });
  }

  document.getElementById("addMasterTempleBtn")?.addEventListener("click", () => {
    collectMasterTemples({ keepEmpty: true });
    if (!Array.isArray(siteData.masterTemples)) siteData.masterTemples = [];
    const newId = `mt-${Date.now()}`;
    siteData.masterTemples.push({
      id: newId,
      name: "New Temple",
      price: 0,
      packageIds: [],
      packageNames: [],
      media: [],
    });
    expandedMasterTempleId = newId;
    renderMasterTemplesEditor();
    setUnsavedChanges(true);
  });

  function collectMasterTemples({ keepEmpty = false } = {}) {
    const editor = document.getElementById("masterTemplesEditor");
    if (!editor) return;
    const boxes = editor.querySelectorAll(".item-box");
    const prevById = new Map((siteData.masterTemples || []).map((t) => [t.id, t]));
    const pkgNameById = new Map((siteData.packages || []).map((p) => [p.id, p.name || ""]));
    const mapped = Array.from(boxes).map((box, idx) => {
      const mtId = box.dataset.mtId || `mt-${idx + 1}`;
      const prev = prevById.get(mtId) || siteData.masterTemples?.[idx] || {};
      const name = box.querySelector("[data-mt-name]")?.value.trim() || "";
      const price = Math.max(0, Number(box.querySelector("[data-mt-price]")?.value || 0));
      const checkedBoxes = Array.from(box.querySelectorAll("[data-mt-pkg]:checked"));
      const packageIds = checkedBoxes.map((cb) => cb.dataset.mtPkg);
      const packageNames = checkedBoxes
        .map((cb) => pkgNameById.get(cb.dataset.mtPkg) || cb.dataset.mtPkgName || "")
        .filter(Boolean);
      return {
        id: prev.id || mtId,
        name,
        price,
        packageIds,
        packageNames,
        media: Array.isArray(prev.media) ? prev.media : [],
      };
    });
    siteData.masterTemples = keepEmpty ? mapped : mapped.filter((t) => t.name);
  }

  const DEFAULT_TRANSPORT_OPTIONS = [
    { id: "Auto (Max 3 Members)", name: "Auto (Max 3 Members)", price: "₹ 1,500", enabled: true },
    { id: "4-Seater Car (Non-AC)", name: "4-Seater Car (Non-AC)", price: "₹ 2,500", enabled: true },
    { id: "4-Seater Car (AC)", name: "4-Seater Car (AC)", price: "₹ 3,000", enabled: true },
    { id: "7-Seater Car (4–6 Members, Non-AC)", name: "7-Seater Car (4–6 Members, Non-AC)", price: "₹ 4,500", enabled: true },
    { id: "7-Seater Car (4–6 Members, AC)", name: "7-Seater Car (4–6 Members, AC)", price: "₹ 5,000", enabled: true },
  ];

  function renderTransportEditor() {
    const container = document.getElementById("transportEditor");
    if (!container) return;
    if (!Array.isArray(siteData.transportOptions)) {
      siteData.transportOptions = structuredClone(DEFAULT_TRANSPORT_OPTIONS);
    }
    container.innerHTML = siteData.transportOptions
      .map(
        (tr, i) => {
          const isEnabled = tr.enabled !== false;
          return `
      <div class="item-box" data-tr-idx="${i}" style="opacity:${isEnabled ? "1" : "0.55"};">
        <div class="inline-row" style="align-items:flex-end;">
          <label class="field" style="width:auto; min-width:110px; justify-content:center;">
            <span>Show on Site</span>
            <span style="display:flex; align-items:center; gap:6px; height:38px;">
              <input type="checkbox" data-tr-enabled ${isEnabled ? "checked" : ""} />
              <span data-tr-status-text style="font-size:12px; font-weight:600; color:${isEnabled ? "#1b5e20" : "#b71c1c"};">${isEnabled ? "Enabled" : "Disabled"}</span>
            </span>
          </label>
          <label class="field" style="flex:2; min-width:220px;">
            <span>Vehicle / Transport Name</span>
            <input type="text" data-tr-name value="${escapeAttr(tr.name || tr.id || "")}" placeholder="e.g. 4-Seater Car (AC)" ${isEnabled ? "" : "disabled"} />
          </label>
          <label class="field" style="width:160px;">
            <span>Price (₹)</span>
            <div class="inr-input-wrap">
              <span class="inr-prefix" aria-hidden="true">₹</span>
              <input type="text" data-tr-price value="${escapeAttr(stripInrPrefix(tr.price || ""))}" placeholder="3,000" ${isEnabled ? "" : "disabled"} />
            </div>
          </label>
          <button type="button" class="btn btn-danger btn-sm" data-del-tr="${i}">Remove</button>
        </div>
      </div>
    `;
        }
      )
      .join("");

    container.querySelectorAll("[data-tr-enabled]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const box = cb.closest(".item-box");
        const nameInp = box?.querySelector("[data-tr-name]");
        const priceInp = box?.querySelector("[data-tr-price]");
        const statusEl = box?.querySelector("[data-tr-status-text]");
        if (nameInp) nameInp.disabled = !cb.checked;
        if (priceInp) priceInp.disabled = !cb.checked;
        if (statusEl) {
          statusEl.textContent = cb.checked ? "Enabled" : "Disabled";
          statusEl.style.color = cb.checked ? "#1b5e20" : "#b71c1c";
        }
        if (box) box.style.opacity = cb.checked ? "1" : "0.55";
      });
    });

    container.querySelectorAll("[data-del-tr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectTransport();
        siteData.transportOptions.splice(Number(btn.dataset.delTr), 1);
        renderTransportEditor();
      });
    });
  }

  document.getElementById("addTransportBtn")?.addEventListener("click", () => {
    collectTransport();
    siteData.transportOptions.push({
      id: `tr-${Date.now()}`,
      name: "New Transport (e.g. Van / Bus)",
      price: "₹ 2,000",
      enabled: true,
    });
    renderTransportEditor();
  });

  function collectTransport() {
    const boxes = document.querySelectorAll("#transportEditor .item-box");
    siteData.transportOptions = Array.from(boxes)
      .map((box, idx) => {
        const name = box.querySelector("[data-tr-name]")?.value.trim() || "";
        const price = ensureInrPrefix(box.querySelector("[data-tr-price]")?.value.trim() || "");
        const enabled = box.querySelector("[data-tr-enabled]")?.checked ?? true;
        return {
          id: name || siteData.transportOptions[idx]?.id || `tr-${idx + 1}`,
          name,
          price,
          enabled,
        };
      })
      .filter((tr) => tr.name);
  }

  function renderPackagesEditor() {
    const container = document.getElementById("packagesEditor");
    container.innerHTML = siteData.packages
      .map((p, i) => `
      <div class="item-box" data-pkg-idx="${i}" data-pkg-id="${escapeAttr(p.id || `pkg-${i + 1}`)}">
        <div class="item-box-head">
          <span class="item-box-title">${escapeAttr(p.name || "Untitled Package")}</span>
          <button type="button" class="btn btn-danger btn-sm" data-del-pkg="${i}">Remove</button>
        </div>
        <div class="grid-2">
          <label class="field"><span>Package Name</span><input type="text" data-p-field="name" value="${escapeAttr(p.name || "")}" /></label>
          <label class="field"><span>Summary</span><input type="text" data-p-field="summary" value="${escapeAttr(p.summary || "")}" /></label>
        </div>
        <div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:18px; align-items:center;">
          <label class="field-check" style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; font-size:13px;">
            <input type="checkbox" data-p-field="fixedTemples" ${p.fixedTemples ? "checked" : ""} />
            <span>Fixed Temple List (Hide checkboxes on user page)</span>
          </label>
          <label class="field-check" style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; font-size:13px;">
            <input type="checkbox" data-p-field="allowCustomTemples" ${p.allowCustomTemples ? "checked" : ""} />
            <span>Allow Custom Other Temples Input</span>
          </label>
        </div>
      </div>
    `)
      .join("");

    container.querySelectorAll('[data-p-field="name"]').forEach((inp) => {
      inp.addEventListener("input", () => {
        const titleEl = inp.closest(".item-box")?.querySelector(".item-box-title");
        if (titleEl) titleEl.textContent = inp.value.trim() || "Untitled Package";
      });
    });

    container.querySelectorAll("[data-del-pkg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectPackages();
        collectMasterTemples({ keepEmpty: true });
        siteData.packages.splice(Number(btn.dataset.delPkg), 1);
        renderPackagesEditor();
        renderMasterTemplesEditor();
        setUnsavedChanges(true);
      });
    });

    container.querySelectorAll("[data-p-upload]").forEach((input) => {
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;
        const formData = new FormData();
        formData.append("file", file);
        try {
          const res = await fetch(`${API_BASE_URL}/api/admin/media`, {
            method: "POST",
            headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
            body: formData,
          });
          if (!res.ok) throw new Error("Upload failed");
          const data = await res.json();
          const box = input.closest(".item-box");
          box.querySelector('[data-p-field="image"]').value = `${API_BASE_URL}${data.url}`;
          showToast("Image uploaded — click Save Changes to save permanently.", "warning");
        } catch {
          showToast("Upload failed. Please check server connection.", "error");
        }
      });
    });
  }

  function renderTemplesEditor() {
    const container = document.getElementById("templesEditor");
    container.innerHTML = siteData.customTemples
      .map(
        (t, i) => `
      <div class="item-box inline-row" data-temple-idx="${i}">
        <label class="field" style="flex:1; min-width:220px;">
          <span>Temple / Place Name</span>
          <input type="text" data-t-name value="${escapeAttr(t.name)}" />
        </label>
        <label class="checkbox-inline">
          <input type="checkbox" data-t-def ${t.defaultSelected ? "checked" : ""} />
          <span>Pre-selected</span>
        </label>
        <button type="button" class="btn btn-danger btn-sm" data-del-temple="${i}">Remove</button>
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-temple]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectTemples();
        siteData.customTemples.splice(Number(btn.dataset.delTemple), 1);
        renderTemplesEditor();
      });
    });
  }

  document.getElementById("addMediaBtn")?.addEventListener("click", () => {
    collectSiteTexts();
    collectRoomMedia({ keepEmpty: true });
    const r = getActiveAdminMediaRoom();
    siteData.residency.roomMediaByRoom[r.id].push({
      url: "",
      type: "image",
      caption: "",
    });
    renderRoomMediaEditor();
    setUnsavedChanges(true);
  });

  // Add item buttons
  document.getElementById("addRoomBtn")?.addEventListener("click", () => {
    collectRooms();
    collectBenefitsMaster({ keepEmpty: true });
    collectComp({ keepEmpty: true });
    collectAddonsMaster({ keepEmpty: true });
    collectRoomMedia({ keepEmpty: true });
    siteData.residency.roomOptions.push({
      id: `room-${Date.now()}`,
      name: `Room ${siteData.residency.roomOptions.length + 1}`,
      capacity: "2 Guests",
      availability: "Available",
      guestsAvailable: true,
      acAvailable: true,
      nonAcAvailable: true,
      acPrice: "₹ 2,000",
      nonAcPrice: "₹ 1,500",
      offer: "",
      description: "Comfortable private room.",
      photos: ["assets/34efc.png"],
    });
    renderRoomsEditor();
    renderRoomMediaEditor();
    renderBenefitsMasterEditor();
    renderCompEditor();
    renderAddonsMasterEditor();
    renderBookingAlertsEditor();
    renderPaymentSettingsEditor();
    updateSyncDefaultStatus();
    setUnsavedChanges(true);
  });

  document.getElementById("addBenefitBtn")?.addEventListener("click", () => {
    collectBenefitsMaster({ keepEmpty: true });
    siteData.residency.masterBenefits.push({
      id: `ben-${Date.now()}`,
      label: "New Room Benefit",
      roomIds: siteData.residency.roomOptions.map((r) => r.id),
    });
    renderBenefitsMasterEditor();
    setUnsavedChanges(true);
  });

  document.getElementById("addCompBtn")?.addEventListener("click", () => {
    collectComp({ keepEmpty: true });
    siteData.residency.masterComplimentary.push({
      id: `comp-${Date.now()}`,
      label: "New Complimentary Item",
      roomIds: siteData.residency.roomOptions.map((r) => r.id),
    });
    renderCompEditor();
    setUnsavedChanges(true);
  });

  document.getElementById("addAddonBtn")?.addEventListener("click", () => {
    collectAddonsMaster({ keepEmpty: true });
    siteData.residency.roomAddons.push({
      id: `addon-${Date.now()}`,
      label: "New Add-on",
      pricingType: "fixed",
      price: 300,
      limitEnabled: false,
      maxCount: 1,
      roomIds: siteData.residency.roomOptions.map((r) => r.id),
    });
    renderAddonsMasterEditor();
    setUnsavedChanges(true);
  });

  document.getElementById("addPackageBtn")?.addEventListener("click", () => {
    collectPackages();
    collectMasterTemples({ keepEmpty: true });
    if (!Array.isArray(siteData.packages)) siteData.packages = [];
    siteData.packages.push({
      id: `pkg-${Date.now()}`,
      tag: `0${siteData.packages.length + 1} / NEW PACKAGE`,
      name: "New Kanchipuram Tour",
      summary: "Curated temple tour package.",
      duration: "1 day",
      image: "assets/acea1.png",
      temples: [],
      templeMode: "checkbox",
      inclusions: [],
      price: "₹ 0",
      unit: "per person",
      buttonStyle: siteData.packages.length % 2 === 0 ? "gold" : "maroon",
    });

    renderPackagesEditor();
    renderMasterTemplesEditor();
    renderTransportEditor();

    const sareeOpt = siteData.silkSareeOption || {};
    const sareeEnabledEl = document.getElementById("silkSareeEnabled");
    const sareeTitleEl = document.getElementById("silkSareeTitle");
    const sareeDescEl = document.getElementById("silkSareeDesc");
    const sareePriceEl = document.getElementById("silkSareePrice");
    const sareePhoneEl = document.getElementById("silkSareeContactPhone");
    if (sareeEnabledEl) sareeEnabledEl.checked = sareeOpt.enabled !== false;
    if (sareeTitleEl) sareeTitleEl.value = sareeOpt.title ?? "Kanchipuram Silk Saree Shopping";
    if (sareeDescEl) sareeDescEl.value = sareeOpt.subtitle ?? "Optional guided visit to authentic Kanchipuram handloom silk weavers.";
    if (sareePriceEl) sareePriceEl.value = Math.max(0, Number(sareeOpt.price || 0));
    if (sareePhoneEl) sareePhoneEl.value = sareeOpt.contactPhone ?? siteData.contact?.phone ?? "";
    renderSilkSareePerksEditor();
    setUnsavedChanges(true);
  });

  document.getElementById("addTempleBtn")?.addEventListener("click", () => {
    collectTemples();
    siteData.customTemples.push({ name: "New Temple", defaultSelected: false });
    renderTemplesEditor();
    setUnsavedChanges(true);
  });

  function collectRoomMedia({ keepEmpty = false } = {}) {
    ensureRoomMediaByRoom();
    const r = getActiveAdminMediaRoom();
    const boxes = document.querySelectorAll("#roomMediaEditor .item-box[data-media-idx]");
    if (boxes.length) {
      const mapped = Array.from(boxes).map((box) => ({
        url: box.querySelector("[data-m-url]")?.value.trim() || "",
        type: box.querySelector("[data-m-type]")?.value || "image",
        caption: box.querySelector("[data-m-caption]")?.value.trim() || "",
      }));
      siteData.residency.roomMediaByRoom[r.id] = keepEmpty ? mapped : mapped.filter((m) => m.url);
    } else if (document.querySelector("#roomMediaEditor")) {
      siteData.residency.roomMediaByRoom[r.id] = [];
    }
    const firstRoom = (siteData.residency.roomOptions || [])[0];
    if (firstRoom) {
      siteData.residency.roomMedia = siteData.residency.roomMediaByRoom[firstRoom.id] || [];
    }
  }

  // Collectors
  function collectAssignedRooms(box) {
    return Array.from(box.querySelectorAll("[data-room-assign]:checked")).map((cb) => cb.dataset.roomAssign);
  }

  function collectRooms() {
    const boxes = document.querySelectorAll("#inventoryRoomsGrid .item-box[data-room-idx]");
    if (!boxes.length) return;
    const prevById = new Map((siteData.residency.roomOptions || []).map((r) => [r.id, r]));
    siteData.residency.roomOptions = Array.from(boxes).map((box, idx) => {
      const id = box.dataset.roomId || siteData.residency.roomOptions[idx]?.id || `room-${idx + 1}`;
      const prev = prevById.get(id) || siteData.residency.roomOptions[idx] || {};
      return {
        id,
        name: box.querySelector('[data-r-field="name"]')?.value.trim() || `Room ${idx + 1}`,
        capacity: box.querySelector('[data-r-field="capacity"]')?.value.trim() || "2 Guests",
        availability: prev.availability || "Available",
        guestsAvailable: box.querySelector("[data-r-guests-avail]")?.checked ?? true,
        guestLimitEnabled: box.querySelector("[data-r-guest-limit-enabled]")?.checked ?? true,
        acAvailable: box.querySelector("[data-r-ac-avail]")?.checked ?? true,
        nonAcAvailable: box.querySelector("[data-r-nonac-avail]")?.checked ?? true,
        acPrice: ensureInrPrefix(box.querySelector('[data-r-field="acPrice"]')?.value.trim() || ""),
        nonAcPrice: ensureInrPrefix(box.querySelector('[data-r-field="nonAcPrice"]')?.value.trim() || ""),
        offer: prev.offer || "",
        description: prev.description || "",
        photos: prev.photos || [],
      };
    });
  }

  function collectBenefitsMaster({ keepEmpty = false } = {}) {
    const editor = document.getElementById("benefitsMasterEditor");
    if (!editor) return;
    const boxes = editor.querySelectorAll(".item-box");
    const prevById = new Map((siteData.residency.masterBenefits || []).map((b) => [b.id, b]));
    const mapped = Array.from(boxes).map((box, idx) => {
      const id = box.dataset.benId || siteData.residency.masterBenefits[idx]?.id || `ben-${idx + 1}`;
      const prev = prevById.get(id) || {};
      return {
        id: prev.id || id,
        label: box.querySelector("[data-b-label]").value.trim(),
        roomIds: collectAssignedRooms(box),
      };
    });
    siteData.residency.masterBenefits = keepEmpty ? mapped : mapped.filter((b) => b.label);
  }

  function collectComp({ keepEmpty = false } = {}) {
    const editor = document.getElementById("compEditor");
    if (!editor) return;
    const boxes = editor.querySelectorAll(".item-box");
    const prevById = new Map((siteData.residency.masterComplimentary || []).map((c) => [c.id, c]));
    const mapped = Array.from(boxes).map((box, idx) => {
      const id = box.dataset.compId || siteData.residency.masterComplimentary[idx]?.id || `comp-${idx + 1}`;
      const prev = prevById.get(id) || {};
      return {
        id: prev.id || id,
        label: box.querySelector("[data-c-label]").value.trim(),
        roomIds: collectAssignedRooms(box),
      };
    });
    siteData.residency.masterComplimentary = keepEmpty ? mapped : mapped.filter((c) => c.label);

    siteData.residency.complimentaryItems = siteData.residency.masterComplimentary
      .filter((c) => c.label)
      .map((c) => ({
        id: c.id,
        label: c.label,
        included: c.roomIds.length > 0,
      }));
  }

  function collectAddonsMaster({ keepEmpty = false } = {}) {
    const editor = document.getElementById("addonsMasterEditor");
    if (!editor) return;
    const boxes = editor.querySelectorAll(".item-box");
    const prevById = new Map((siteData.residency.roomAddons || []).map((a) => [a.id, a]));
    const mapped = Array.from(boxes).map((box, idx) => {
      const id = box.dataset.addonId || siteData.residency.roomAddons[idx]?.id || `addon-${idx + 1}`;
      const prev = prevById.get(id) || {};
      const pricingType = box.querySelector("[data-a-type]").value;
      const price = pricingType === "variable" ? 0 : Number(box.querySelector("[data-a-price]").value || 0);
      const limitEnabled = box.querySelector("[data-a-limit-enabled]")?.checked ?? false;
      const maxCount = Math.max(1, Number(box.querySelector("[data-a-limit]")?.value || 1));
      return {
        id: prev.id || id,
        label: box.querySelector("[data-a-label]").value.trim(),
        pricingType,
        price,
        limitEnabled,
        maxCount,
        roomIds: collectAssignedRooms(box),
      };
    });
    siteData.residency.roomAddons = keepEmpty ? mapped : mapped.filter((a) => a.label);
  }

  function collectPackages() {
    const editor = document.getElementById("packagesEditor");
    if (!editor) return;
    const boxes = editor.querySelectorAll(".item-box");
    const prevById = new Map((siteData.packages || []).map((p) => [p.id, p]));
    siteData.packages = Array.from(boxes).map((box, idx) => {
      const id = box.dataset.pkgId || siteData.packages[idx]?.id || `pkg-${Date.now()}-${idx + 1}`;
      const prev = prevById.get(id) || siteData.packages[idx] || {};
      const fixedTemples = Boolean(box.querySelector('[data-p-field="fixedTemples"]')?.checked);
      const allowCustomTemples = Boolean(box.querySelector('[data-p-field="allowCustomTemples"]')?.checked);
      return {
        ...prev,
        id,
        name: box.querySelector('[data-p-field="name"]').value.trim(),
        summary: box.querySelector('[data-p-field="summary"]').value.trim(),
        fixedTemples,
        allowCustomTemples,
        templeMode: fixedTemples ? "fixed" : "checkbox",
        temples: [],
        buttonStyle: idx % 2 === 0 ? "gold" : "maroon",
      };
    });
  }

  const DEFAULT_SILK_SAREE_PERKS = [
    "Original Kanchipuram Pattu",
    "Trusted Weaver Showrooms",
    "Special Guest Discount",
  ];

  function getSilkSareePerksList() {
    const perks = siteData.silkSareeOption?.perks;
    if (Array.isArray(perks)) return perks;
    return [...DEFAULT_SILK_SAREE_PERKS];
  }

  function collectSilkSareePerks() {
    const editor = document.getElementById("silkSareePerksEditor");
    if (!editor) return getSilkSareePerksList();
    return Array.from(editor.querySelectorAll("[data-saree-perk-input]"))
      .map((inp) => inp.value.trim())
      .filter(Boolean);
  }

  function renderSilkSareePerksEditor() {
    const editor = document.getElementById("silkSareePerksEditor");
    if (!editor) return;
    const perks = getSilkSareePerksList();
    if (!perks.length) {
      editor.innerHTML = `<p class="helper-text">No highlight items added. Click "+ Add Item" to add one.</p>`;
      return;
    }
    editor.innerHTML = perks
      .map((item, i) => `
        <div class="alert-add-row" style="gap:8px; align-items:center;">
          <input type="text" data-saree-perk-input value="${escapeAttr(item)}" placeholder="Highlight text (e.g. Original Kanchipuram Pattu)" style="flex:1;" />
          <button type="button" class="btn btn-danger btn-sm" data-del-saree-perk="${i}">Remove</button>
        </div>
      `)
      .join("");
    editor.querySelectorAll("[data-saree-perk-input]").forEach((inp) => {
      inp.addEventListener("input", () => {
        siteData.silkSareeOption = siteData.silkSareeOption || {};
        siteData.silkSareeOption.perks = collectSilkSareePerks();
        setUnsavedChanges(true);
      });
    });
    editor.querySelectorAll("[data-del-saree-perk]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.delSareePerk);
        const list = Array.from(editor.querySelectorAll("[data-saree-perk-input]")).map((i) => i.value.trim());
        list.splice(idx, 1);
        siteData.silkSareeOption = siteData.silkSareeOption || {};
        siteData.silkSareeOption.perks = list;
        renderSilkSareePerksEditor();
        setUnsavedChanges(true);
      });
    });
  }

  document.getElementById("addSilkSareePerkBtn")?.addEventListener("click", () => {
    const editor = document.getElementById("silkSareePerksEditor");
    const list = editor
      ? Array.from(editor.querySelectorAll("[data-saree-perk-input]")).map((i) => i.value.trim())
      : getSilkSareePerksList();
    list.push("");
    siteData.silkSareeOption = siteData.silkSareeOption || {};
    siteData.silkSareeOption.perks = list;
    renderSilkSareePerksEditor();
    const inputs = editor?.querySelectorAll("[data-saree-perk-input]");
    inputs?.[inputs.length - 1]?.focus();
    setUnsavedChanges(true);
  });

  function collectAll() {
    collectRooms();
    siteData.residency.totalRooms = Math.max(1, (siteData.residency.roomOptions || []).length);
    siteData.residency.offlineBookedRooms = Number(siteData.residency.offlineBookedRooms || 0);
    siteData.residency.eyebrow = document.getElementById("resEyebrow").value.trim();
    siteData.residency.villaTitle = document.getElementById("resVillaTitle").value.trim();
    siteData.residency.subtitle = document.getElementById("resSubtitle").value.trim();
    siteData.residency.villaSpecs = document
      .getElementById("resVillaSpecs")
      .value.split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    collectSiteTexts();
    collectRoomMedia();
    collectBenefitsMaster();
    collectComp();
    collectAddonsMaster();
    collectPackages();
    collectMasterTemples();
    collectTransport();

    siteData.silkSareeOption = {
      enabled: document.getElementById("silkSareeEnabled")?.checked !== false,
      title: document.getElementById("silkSareeTitle")?.value.trim() || "Kanchipuram Silk Saree Shopping",
      subtitle: document.getElementById("silkSareeDesc")?.value.trim() || "Optional guided visit to authentic Kanchipuram handloom silk weavers.",
      price: Math.max(0, Number(document.getElementById("silkSareePrice")?.value || 0)),
      contactPhone: document.getElementById("silkSareeContactPhone")?.value.trim() || "",
      perks: collectSilkSareePerks(),
    };

    siteData.contact = siteData.contact || {};
    siteData.contact.phone = document.getElementById("contactPhone").value.trim();
    siteData.contact.whatsapp = document.getElementById("contactWhatsapp").value.trim();
    siteData.contact.email = document.getElementById("contactEmail").value.trim();
    siteData.contact.addressLine1 = document.getElementById("contactAddr1").value.trim();
    siteData.contact.addressLine2 = "";
    siteData.contact.mapLocation = document.getElementById("contactMapLocation").value.trim();
    siteData.contact.mapLink = document.getElementById("contactMapLink").value.trim();
    collectBookingAlerts();
    collectPaymentSettings();
  }

  function markPendingSave(msg = "Updated — click Save Changes to save permanently.") {
    setUnsavedChanges(true);
    showToast(msg, "warning", 3000);
  }

  async function persistAllToServer(successMsg = "Saved successfully") {
    if (!serverDataLoaded) {
      showToast("Cannot save: server data has not loaded yet. Click Retry Loading Data.", "error", 5000);
      return false;
    }
    if (isSaving) return false;
    isSaving = true;
    setUnsavedChanges(hasUnsavedChanges);
    collectAll();
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/site-data`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify(siteData),
      });
      if (res.status === 401) {
        showToast("Authentication failed (401). Please log out and log in again.", "error", 6000);
        return false;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        showToast(`Save failed on server${errBody.error ? `: ${errBody.error}` : ". Please try again."}`, "error", 6000);
        return false;
      }
      const savedData = await res.json().catch(() => null);
      if (savedData && typeof savedData === "object" && savedData.residency) {
        siteData = savedData;
        saveSiteData(savedData);
      }
      setUnsavedChanges(false);
      showToast(successMsg, "success", 4000);
      return true;
    } catch {
      showToast("Server unreachable! Changes were NOT saved to the database. Please try again.", "error", 6000);
      return false;
    } finally {
      isSaving = false;
      setUnsavedChanges(hasUnsavedChanges);
    }
  }

  saveAllBtn?.addEventListener("click", () => persistAllToServer());

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      if (!dashboardView || dashboardView.hidden) return;
      e.preventDefault();
      persistAllToServer();
    }
  });

  let cachedBookings = [];

  const expandedBookingIds = new Set();
  let editingGuestKey = null;

  function rebuildBookingGuestNotes(parsed, guestRows) {
    const parts = [];
    if (parsed.email) parts.push(`Email: ${parsed.email}`);
    if (parsed.address) parts.push(`Address: ${parsed.address}`);
    if (parsed.checkOut) parts.push(`Check-out: ${parsed.checkOut}`);
    if (parsed.days) parts.push(`Days: ${parsed.days}`);
    if (guestRows.length) {
      const gStr = guestRows
        .map((g, idx) => `${idx + 1}) ${g.name} (Age ${g.age}, Aadhaar ${g.aadhaar}${g.isPrimary ? ", Primary" : ""})`)
        .join("; ");
      parts.push(`Guests: ${gStr}`);
    }
    if (parsed.rawNote) parts.push(parsed.rawNote);
    return parts.join(" | ");
  }

  function formatAadhaar444(raw) {
    const digits = String(raw || "").replace(/\D/g, "").slice(0, 12);
    return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
  }

  function addDaysIso(iso, days) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + Number(days ?? 1));
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  function parseBookingGuestNotes(notes) {
    const raw = String(notes || "").trim();
    if (!raw) return { email: "", address: "", checkOut: "", days: 0, guests: [], rawNote: "" };
    const emailMatch = raw.match(/(?:^|\|\s*)Email:\s*([^|]+)/i);
    const addrMatch = raw.match(/(?:^|\|\s*)Address:\s*([^|]+)/i);
    const outMatch = raw.match(/(?:^|\|\s*)Check-out:\s*([^|]+)/i);
    const daysMatch = raw.match(/(?:^|\|\s*)Days:\s*(\d+)/i);
    const guestsMatch = raw.match(/(?:^|\|\s*)Guests:\s*(.+)$/i);
    const email = emailMatch ? emailMatch[1].trim() : "";
    const address = addrMatch ? addrMatch[1].trim() : "";
    const checkOut = outMatch ? outMatch[1].trim() : "";
    const days = daysMatch ? Math.max(1, Number(daysMatch[1])) : 0;
    const guests = [];
    if (guestsMatch) {
      const parts = guestsMatch[1].split(/\s*;\s*/);
      parts.forEach((p) => {
        const m = p.match(/^\d+\)\s*(.+?)\s*\(Age\s*([^,]+),\s*Aadhaar\s*([^,)]+)(?:,\s*(Primary))?\)\s*$/i);
        if (m) {
          guests.push({
            name: m[1].trim(),
            age: m[2].trim(),
            aadhaar: m[3].trim(),
            isPrimary: Boolean(m[4]),
          });
        }
      });
    }
    const isStructured = Boolean(email || address || checkOut || days || guests.length);
    return { email, address, checkOut, days, guests, rawNote: isStructured ? "" : raw };
  }

  function renderBookingGuestDetailsHtml(b) {
    const parsed = parseBookingGuestNotes(b.notes);
    const guestRows = parsed.guests.length
      ? parsed.guests
      : [{ name: b.customerName || "—", age: "—", aadhaar: "—", isPrimary: true }];

    return `
      <div class="booking-detail-card">
        <div class="booking-detail-contact">
          <div><strong>Primary Contact:</strong> ${escapeAttr(b.customerName || "—")}</div>
          <div><strong>Phone:</strong> ${escapeAttr(b.phone || "—")}</div>
          <div><strong>Email:</strong> ${editingGuestKey && editingGuestKey.startsWith(`${b.id}:`) && guestRows[Number(editingGuestKey.split(":")[1])]?.isPrimary ? `<input type="email" data-ge-email="${b.id}" value="${escapeAttr(parsed.email || "")}" style="padding:3px 6px; font-size:12px; width:170px;" />` : escapeAttr(parsed.email || "—")}</div>
          <div><strong>Address:</strong> ${editingGuestKey && editingGuestKey.startsWith(`${b.id}:`) && guestRows[Number(editingGuestKey.split(":")[1])]?.isPrimary ? `<input type="text" data-ge-address="${b.id}" maxlength="40" value="${escapeAttr(parsed.address || "")}" style="padding:3px 6px; font-size:12px; width:220px;" />` : escapeAttr(parsed.address || "—")}</div>
          ${b.aadhaarPhotoUrl ? (() => {
            const pUrl = String(b.aadhaarPhotoUrl).startsWith("http") ? b.aadhaarPhotoUrl : `${API_BASE_URL}${b.aadhaarPhotoUrl}`;
            return `<div><strong>Aadhaar Photo:</strong> <button type="button" class="btn btn-outline btn-sm" data-view-aadhaar="${escapeAttr(pUrl)}" style="display:inline-flex; align-items:center; gap:6px; padding:3px 8px; font-size:11.5px;"><img src="${escapeAttr(pUrl)}" alt="Aadhaar" style="width:24px; height:18px; object-fit:cover; border-radius:3px;" /><span>View Aadhaar Photo</span></button></div>`;
          })() : ""}
          ${parsed.rawNote ? `<div><strong>Note:</strong> ${escapeAttr(parsed.rawNote)}</div>` : ""}
        </div>
        <table class="booking-guest-subtable">
          <thead>
            <tr>
              <th>Guest #</th>
              <th>Guest Name</th>
              <th>Age</th>
              <th>Aadhaar Number</th>
              <th>Phone</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            ${guestRows
              .map((g, idx) => {
                const rowKey = `${b.id}:${idx}`;
                const isEditing = editingGuestKey === rowKey;
                if (isEditing) {
                  return `
                    <tr class="booking-guest-row is-editing-guest" data-ge-row="${rowKey}">
                      <td>Guest ${idx + 1}</td>
                      <td><input type="text" data-ge-name value="${escapeAttr(g.name || "")}" style="width:100%; padding:4px 6px; font-size:12px;" /></td>
                      <td><input type="number" min="1" max="120" data-ge-age value="${escapeAttr(g.age || "")}" style="width:62px; padding:4px 6px; font-size:12px;" /></td>
                      <td><input type="text" data-ge-aadhaar maxlength="14" value="${escapeAttr(g.aadhaar || "")}" style="width:120px; padding:4px 6px; font-size:12px;" /></td>
                      <td>${g.isPrimary ? `<input type="tel" data-ge-phone value="${escapeAttr(b.phone || "")}" style="width:115px; padding:4px 6px; font-size:12px;" />` : "—"}</td>
                      <td>
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                          <span>${g.isPrimary ? `<span class="status-pill confirmed">Primary</span>` : `<span class="helper-text">Guest</span>`}</span>
                          <span style="display:inline-flex; gap:4px;">
                            <button type="button" class="btn btn-maroon btn-sm booking-icon-action" data-g-save="${rowKey}" title="Save Guest">✓</button>
                            <button type="button" class="btn btn-outline btn-sm booking-icon-action" data-g-cancel-edit title="Cancel">✕</button>
                          </span>
                        </div>
                      </td>
                    </tr>
                  `;
                }
                return `
                  <tr class="booking-guest-row">
                    <td>Guest ${idx + 1}</td>
                    <td><strong>${escapeAttr(g.name)}</strong></td>
                    <td>${escapeAttr(g.age)}</td>
                    <td>${escapeAttr(g.aadhaar)}</td>
                    <td>${g.isPrimary ? escapeAttr(b.phone || "—") : "—"}</td>
                    <td>
                      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                        <span>${g.isPrimary ? `<span class="status-pill confirmed">Primary</span>` : `<span class="helper-text">Guest</span>`}</span>
                        <span class="guest-row-hover-actions">
                          <button type="button" class="btn btn-outline btn-sm booking-icon-action" data-g-edit="${rowKey}" title="Update Guest" aria-label="Update Guest">✎</button>
                          ${guestRows.length > 1 ? `<button type="button" class="btn btn-danger btn-sm booking-icon-action" data-g-del="${rowKey}" title="Delete Guest" aria-label="Delete Guest">✕</button>` : ""}
                        </span>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderBookingsTable() {
    const container = document.getElementById("bookingsEditor");
    if (!container) return;
    const nameF = (document.getElementById("bookingFilterName")?.value || "").trim().toLowerCase();
    const phoneF = (document.getElementById("bookingFilterPhone")?.value || "").trim().toLowerCase();
    const dateF = document.getElementById("bookingFilterDate")?.value || "";
    const sourceF = document.getElementById("bookingFilterSource")?.value || "";
    const roomFilter = document.getElementById("bookingFilterRoom")?.value || "";
    const statusFilter = document.getElementById("bookingFilterStatus")?.value || "";

    const filtered = [...cachedBookings]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .filter((b) => {
        if (roomFilter && (b.roomId || "") !== roomFilter) return false;
        if (statusFilter && (b.status || "Confirmed") !== statusFilter) return false;
        if (dateF && (b.preferredDate || "") !== dateF) return false;
        const isOffline = String(b.notes || "").toLowerCase().includes("offline");
        if (sourceF === "OFFLINE" && !isOffline) return false;
        if (sourceF === "ONLINE" && isOffline) return false;
        if (nameF && !(b.customerName || "").toLowerCase().includes(nameF)) return false;
        if (phoneF && !(b.phone || "").toLowerCase().includes(phoneF)) return false;
        return true;
      });

    if (!filtered.length) {
      container.innerHTML = `<p class="helper-text" style="padding:16px;">No matching bookings found.</p>`;
      return;
    }

    container.innerHTML = `
      <table class="bookings-table">
        <thead>
          <tr>
            <th style="text-align:center;">S.No</th>
            <th>Booked On</th>
            <th style="text-align:center;">Room</th>
            <th>Primary Guest</th>
            <th>Source</th>
            <th>Check-in / Out</th>
            <th>Days</th>
            <th>Preference</th>
            <th style="text-align:center;">Guests</th>
            <th>Add-ons</th>
            <th>Est. Amount</th>
            <th>Status</th>
            <th>Stay Status</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((b, i) => {
              const dObj = b.createdAt ? new Date(b.createdAt) : null;
              const datePart = dObj ? dObj.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
              const timePart = dObj ? dObj.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
              const statusVal = b.status || "Confirmed";
              const stClass = statusVal.toLowerCase();
              const isCancelled = statusVal === "Cancelled";
              const isOffline = String(b.notes || "").toLowerCase().includes("offline");
              const sourceBadge = isOffline
                ? `<span class="status-pill" style="background:#fef3c7; color:#92400e;">Offline Booking</span>`
                : `<span class="status-pill" style="background:#dbeafe; color:#1e40af;">Online Booking</span>`;
              const roomLabel = b.roomName
                ? escapeAttr(
                    String(b.roomName)
                      .split(/\s*[+,]\s*/)
                      .map((part) => part.replace(/^room\s*/i, "").trim())
                      .filter(Boolean)
                      .join(", ") || b.roomName
                  )
                : escapeAttr(b.bookingType || "TOUR");
              const parsedNotes = parseBookingGuestNotes(b.notes);
              const checkInStr = b.preferredDate || "—";
              const baseDays = parsedNotes.days || 1;
              const checkOutStr = parsedNotes.checkOut || (b.preferredDate ? addDaysIso(b.preferredDate, baseDays) : "—");
              const nightsCount = (() => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(checkInStr) && /^\d{4}-\d{2}-\d{2}$/.test(checkOutStr)) {
                  const diff = Math.round((new Date(checkOutStr) - new Date(checkInStr)) / 86400000);
                  if (diff >= 1) return diff;
                }
                return baseDays;
              })();
              const daysDisplay = nightsCount + 1;
              const addonsItems = String(b.addons || "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              const addonsHtml = addonsItems.length
                ? `<ul class="booking-addons-list">${addonsItems.map((a) => `<li>${escapeAttr(a)}</li>`).join("")}</ul>`
                : `<span class="helper-text">—</span>`;

              const todayIso = (() => {
                const n = new Date();
                return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
              })();
              const pDate = b.preferredDate || "";
              let stayBadge = `<span class="status-pill" style="background:#f3f4f6; color:#374151;">—</span>`;
              if (isCancelled) {
                stayBadge = `<span class="status-pill cancelled">Cancelled</span>`;
              } else if (pDate && pDate > todayIso) {
                stayBadge = `<span class="status-pill" style="background:#e0f2fe; color:#0369a1;">Upcoming</span>`;
              } else if (pDate && pDate === todayIso) {
                stayBadge = `<span class="status-pill" style="background:#dcfce7; color:#166534;">Check-in Today</span>`;
              } else if (pDate && pDate < todayIso) {
                stayBadge = `<span class="status-pill completed">Completed</span>`;
              }

              return `
                <tr class="booking-summary-row ${expandedBookingIds.has(String(b.id)) ? "is-expanded" : ""}" data-booking-row="${b.id}" title="Click to view guest details">
                  <td class="booking-sno-cell" style="white-space:nowrap;">${filtered.length - i}</td>
                  <td>
                    <div style="font-weight:600; white-space:nowrap;">${escapeAttr(datePart)}</div>
                    ${timePart ? `<div class="helper-text" style="font-size:11px; white-space:nowrap;">${escapeAttr(timePart)}</div>` : ""}
                  </td>
                  <td style="text-align:center;"><strong>${roomLabel}</strong></td>
                  <td><strong>${escapeAttr(b.customerName || "—")}</strong><br/><span class="helper-text">${escapeAttr(b.phone || "")}</span></td>
                  <td>${sourceBadge}</td>
                  <td style="white-space:nowrap;">
                    <div class="booking-checkinout-grid">
                      <span><strong>In:</strong></span><span>${escapeAttr(checkInStr)}</span>
                      <span><strong>Out:</strong></span><span>${escapeAttr(checkOutStr)}</span>
                    </div>
                  </td>
                  <td style="white-space:nowrap; font-size:11.5px; line-height:1.35;">
                    <div>${daysDisplay} ${daysDisplay === 1 ? "Day" : "Days"}</div>
                    <div>${nightsCount} ${nightsCount === 1 ? "Night" : "Nights"}</div>
                  </td>
                  <td>${escapeAttr(b.acMode || "—")}</td>
                  <td style="text-align:center;">${b.guestCount ?? 1}</td>
                  <td>${addonsHtml}</td>
                  <td style="white-space:nowrap; font-weight:600;">${escapeAttr((String(b.estimatedTotal || "").match(/₹\s*[\d,]+/) || [b.estimatedTotal || "—"])[0])}</td>
                  <td>
                    <span class="status-pill ${escapeAttr(stClass)}">${escapeAttr(statusVal)}</span>
                  </td>
                  <td>
                    <div class="booking-stay-actions-cell">
                      <span>${stayBadge}</span>
                      <span class="booking-row-hover-actions">
                        <button type="button" class="btn btn-outline btn-sm booking-icon-action" data-b-edit="${b.id}" title="Update Booking" aria-label="Update Booking">✎</button>
                        <button
                          type="button"
                          class="btn btn-danger btn-sm booking-icon-action"
                          data-b-cancel="${b.id}"
                          data-b-cancel-room="${escapeAttr(b.roomId || "")}"
                          data-b-cancel-date="${escapeAttr(b.preferredDate || "")}"
                          title="${isCancelled ? "Already Cancelled" : "Cancel Booking"}"
                          aria-label="Cancel Booking"
                          ${isCancelled ? "disabled style=\"opacity:0.4; cursor:not-allowed;\"" : ""}
                        >✕</button>
                      </span>
                      <span class="booking-expand-caret" aria-hidden="true">${expandedBookingIds.has(String(b.id)) ? "▾" : "▸"}</span>
                    </div>
                  </td>
                </tr>
                <tr class="booking-detail-row" data-booking-detail="${b.id}" ${expandedBookingIds.has(String(b.id)) ? "" : "hidden"}>
                  <td colspan="13">
                    ${renderBookingGuestDetailsHtml(b)}
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;

    container.querySelectorAll("[data-view-aadhaar]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const url = btn.getAttribute("data-view-aadhaar");
        if (!url) return;
        const existing = document.getElementById("adminAadhaarLightbox");
        if (existing) existing.remove();
        const overlay = document.createElement("div");
        overlay.id = "adminAadhaarLightbox";
        overlay.className = "crop-backdrop";
        overlay.innerHTML = `
          <div class="crop-dialog" style="max-width:620px; width:92vw;" role="dialog" aria-modal="true">
            <div class="crop-head">
              <div>
                <p class="eyebrow">PRIMARY GUEST VERIFICATION</p>
                <h2>Aadhaar Photo</h2>
              </div>
              <button type="button" class="btn btn-outline btn-sm" data-close-aadhaar>✕</button>
            </div>
            <div style="margin:12px 0; text-align:center; background:#faf5ec; border:1px solid #e2d1ba; border-radius:8px; padding:10px;">
              <img src="${escapeAttr(url)}" alt="Primary Guest Aadhaar Photo" style="max-width:100%; max-height:65vh; border-radius:6px; object-fit:contain;" />
            </div>
            <div style="display:flex; justify-content:flex-end; gap:10px;">
              <a href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Open Full Size ↗</a>
              <button type="button" class="btn btn-maroon btn-sm" data-close-aadhaar>Close</button>
            </div>
          </div>
        `;
        overlay.querySelectorAll("[data-close-aadhaar]").forEach((c) => c.addEventListener("click", () => overlay.remove()));
        overlay.addEventListener("click", (ev) => {
          if (ev.target === overlay) overlay.remove();
        });
        document.body.appendChild(overlay);
      });
    });

    container.querySelectorAll("[data-b-edit]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openEditBookingModal(Number(btn.dataset.bEdit));
      });
    });

    container.querySelectorAll("[data-g-edit]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        editingGuestKey = btn.dataset.gEdit;
        renderBookingsTable();
      });
    });

    container.querySelectorAll("[data-g-cancel-edit]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        editingGuestKey = null;
        renderBookingsTable();
      });
    });

    container.querySelectorAll("[data-ge-aadhaar]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const formatted = formatAadhaar444(inp.value);
        if (inp.value !== formatted) inp.value = formatted;
      });
    });

    container.querySelectorAll("[data-g-save]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const rowKey = btn.dataset.gSave;
        const [idStr, idxStr] = String(rowKey || "").split(":");
        const id = Number(idStr);
        const gIdx = Number(idxStr);
        const b = cachedBookings.find((x) => Number(x.id) === id);
        if (!b) return;
        const rowEl = container.querySelector(`[data-ge-row="${rowKey}"]`);
        if (!rowEl) return;

        const parsed = parseBookingGuestNotes(b.notes);
        const guestRows = parsed.guests.length
          ? parsed.guests
          : [{ name: b.customerName || "", age: "", aadhaar: "", isPrimary: true }];
        const g = guestRows[gIdx];
        if (!g) return;

        g.name = rowEl.querySelector("[data-ge-name]")?.value.trim() || g.name;
        g.age = rowEl.querySelector("[data-ge-age]")?.value.trim() || g.age;
        g.aadhaar = formatAadhaar444(rowEl.querySelector("[data-ge-aadhaar]")?.value || "") || g.aadhaar;

        const patchBody = {};
        if (g.isPrimary) {
          patchBody.customerName = g.name;
          patchBody.phone = rowEl.querySelector("[data-ge-phone]")?.value.trim() || b.phone;
          const emInp = container.querySelector(`[data-ge-email="${id}"]`);
          const addrInp = container.querySelector(`[data-ge-address="${id}"]`);
          if (emInp) parsed.email = emInp.value.trim();
          if (addrInp) parsed.address = addrInp.value.trim().slice(0, 100);
        }
        patchBody.notes = rebuildBookingGuestNotes(parsed, guestRows);

        try {
          const res = await fetch(`${API_BASE_URL}/api/admin/bookings/${id}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
            },
            body: JSON.stringify(patchBody),
          });
          if (!res.ok) {
            showToast("Failed to update guest details.", "error");
            return;
          }
          editingGuestKey = null;
          showToast("Guest details updated!");
          await loadBookings();
        } catch {
          showToast("Network error updating guest.", "error");
        }
      });
    });

    container.querySelectorAll("[data-g-del]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const [idStr, idxStr] = String(btn.dataset.gDel || "").split(":");
        const id = Number(idStr);
        const gIdx = Number(idxStr);
        const b = cachedBookings.find((x) => Number(x.id) === id);
        if (!b) return;
        const parsed = parseBookingGuestNotes(b.notes);
        if (parsed.guests.length <= 1) {
          showToast("At least one guest is required.", "warning");
          return;
        }
        parsed.guests.splice(gIdx, 1);
        if (!parsed.guests.some((x) => x.isPrimary) && parsed.guests[0]) {
          parsed.guests[0].isPrimary = true;
        }
        const primary = parsed.guests.find((x) => x.isPrimary) || parsed.guests[0];
        try {
          const res = await fetch(`${API_BASE_URL}/api/admin/bookings/${id}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
            },
            body: JSON.stringify({
              customerName: primary?.name || b.customerName,
              guestCount: parsed.guests.length,
              notes: rebuildBookingGuestNotes(parsed, parsed.guests),
            }),
          });
          if (!res.ok) {
            showToast("Failed to remove guest.", "error");
            return;
          }
          showToast("Guest removed!");
          await loadBookings();
        } catch {
          showToast("Network error removing guest.", "error");
        }
      });
    });

    container.querySelectorAll("[data-booking-row]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("button, a, input, select")) return;
        const id = String(row.dataset.bookingRow || "");
        const detailRow = container.querySelector(`[data-booking-detail="${id}"]`);
        const caret = row.querySelector(".booking-expand-caret");
        if (expandedBookingIds.has(id)) {
          expandedBookingIds.delete(id);
          row.classList.remove("is-expanded");
          if (detailRow) detailRow.hidden = true;
          if (caret) caret.textContent = "▸";
        } else {
          expandedBookingIds.add(id);
          row.classList.add("is-expanded");
          if (detailRow) detailRow.hidden = false;
          if (caret) caret.textContent = "▾";
        }
      });
    });

    container.querySelectorAll("[data-b-status]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        try {
          const res = await fetch(`${API_BASE_URL}/api/admin/bookings/${sel.dataset.bStatus}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
            },
            body: JSON.stringify({ status: sel.value }),
          });
          if (!res.ok) {
            showToast("Failed to update booking status.", "error");
            return;
          }
          showToast("Booking status updated!", "success", 2500);
          await loadBookings();
        } catch {
          showToast("Server unreachable — booking status not updated.", "error");
        }
      });
    });

    container.querySelectorAll("[data-b-cancel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        const cModal = document.getElementById("adminCancelBookingModal");
        if (!cModal) return;
        cModal.hidden = false;
        document.getElementById("adminCancelNoBtn").onclick = () => { cModal.hidden = true; };
        document.getElementById("adminCancelYesBtn").onclick = async () => {
          cModal.hidden = true;
          const bId = btn.dataset.bCancel;
          const rId = btn.dataset.bCancelRoom;
          const bDate = btn.dataset.bCancelDate;
          try {
            const res = await fetch(`${API_BASE_URL}/api/admin/bookings/${bId}`, {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
              },
              body: JSON.stringify({ status: "Cancelled" }),
            });
            if (!res.ok) {
              showToast("Failed to cancel booking on server.", "error");
              return;
            }
            if (rId && bDate && siteData.residency.bookedDatesByRoom?.[rId]) {
              siteData.residency.bookedDatesByRoom[rId] = siteData.residency.bookedDatesByRoom[rId].filter((d) => d !== bDate);
            }
            showToast("Booking cancelled & date released!", "success", 2500);
            await loadBookings();
          } catch {
            showToast("Server unreachable — booking was not cancelled.", "error");
          }
        };
      });
    });
  }

  ["bookingFilterName", "bookingFilterPhone", "bookingFilterDate", "bookingFilterSource", "bookingFilterRoom", "bookingFilterStatus"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", renderBookingsTable);
    document.getElementById(id)?.addEventListener("change", renderBookingsTable);
  });
  document.getElementById("bookingFilterClearBtn")?.addEventListener("click", () => {
    ["bookingFilterName", "bookingFilterPhone", "bookingFilterDate", "bookingFilterSource", "bookingFilterRoom", "bookingFilterStatus"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    renderBookingsTable();
  });

  const LAST_READ_BOOKING_KEY = "kpm_admin_last_read_booking_id";
  const CAPACITY_PIN = "2026";
  let capacityUnlocked = false;

  function updateNotificationBell(list = []) {
    const bellBtn = document.getElementById("notifBellBtn");
    const dotEl = document.getElementById("notifUnreadDot");
    const countEl = document.getElementById("notifCountBadge");
    const listEl = document.getElementById("notifList");
    if (!bellBtn || !dotEl || !listEl) return;

    const sorted = [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    const latestId = sorted.length ? Number(sorted[0].id || 0) : 0;
    const lastReadId = Number(localStorage.getItem(LAST_READ_BOOKING_KEY) || 0);
    const hasUnread = latestId > lastReadId;

    dotEl.hidden = !hasUnread;
    bellBtn.classList.toggle("has-unread", hasUnread);
    if (countEl) countEl.textContent = String(sorted.length);

    if (!sorted.length) {
      listEl.innerHTML = `<p class="helper-text" style="padding:14px; text-align:center;">No new bookings yet.</p>`;
      return;
    }

    listEl.innerHTML = sorted
      .slice(0, 8)
      .map((b) => {
        const isNew = Number(b.id || 0) > lastReadId;
        const roomLabel = b.roomName || b.bookingType || "Booking";
        return `
          <div class="notif-item" data-notif-jump>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <strong style="color:var(--bg-maroon);">${isNew ? "🔵 " : ""}${escapeAttr(roomLabel)}</strong>
              <span style="font-size:11px; color:var(--gold-muted);">${escapeAttr(b.preferredDate || "")}</span>
            </div>
            <div style="margin-top:2px;">${escapeAttr(b.customerName || "Guest")} · ${escapeAttr(b.phone || "")}</div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-notif-jump]").forEach((el) => {
      el.addEventListener("click", () => {
        document.getElementById("notifDropdown").hidden = true;
        document.querySelector('.sidebar-item[data-section="sec-bookings"]')?.click();
      });
    });
  }

  function markAllBookingsRead() {
    const latestId = cachedBookings.length
      ? Math.max(...cachedBookings.map((b) => Number(b.id || 0)))
      : 0;
    if (latestId > 0) localStorage.setItem(LAST_READ_BOOKING_KEY, String(latestId));
    updateNotificationBell(cachedBookings);
  }

  document.getElementById("notifBellBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const dd = document.getElementById("notifDropdown");
    if (!dd) return;
    const willOpen = dd.hidden;
    dd.hidden = !willOpen;
    if (willOpen) {
      markAllBookingsRead();
    }
  });

  document.addEventListener("click", (e) => {
    const wrap = document.getElementById("notifWrap");
    const dd = document.getElementById("notifDropdown");
    if (dd && !dd.hidden && wrap && !wrap.contains(e.target)) {
      dd.hidden = true;
    }
  });

  async function loadBookings() {
    const container = document.getElementById("bookingsEditor");
    if (!container) return;
    try {
      let res = null;
      for (let attempt = 0; attempt <= 3; attempt++) {
        try {
          res = await fetch(`${API_BASE_URL}/api/admin/bookings?_=${Date.now()}`, {
            cache: "no-store",
            headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
          });
          if (res.status === 401) {
            sessionStorage.removeItem(AUTH_SESSION_KEY);
            sessionStorage.removeItem(AUTH_HEADER_KEY);
            showLogin("Session expired. Please sign in again.");
            return;
          }
          if (res.ok) break;
          if (attempt < 3 && (res.status === 502 || res.status === 503 || res.status === 504)) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          throw new Error(`HTTP ${res.status}`);
        } catch (netErr) {
          if (attempt < 3) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          throw netErr;
        }
      }
      if (!res || !res.ok) throw new Error("Unavailable");
      cachedBookings = await res.json();
      const invGrid = document.getElementById("inventoryRoomsGrid");
      const userEditingInventory = invGrid && invGrid.contains(document.activeElement);
      if (!userEditingInventory) {
        collectRooms();
        renderInventoryEditor(cachedBookings);
      }
      renderBookingsTable();
      updateNotificationBell(cachedBookings);
    } catch (err) {
      console.error("loadBookings error:", err);
      container.innerHTML = `<p class="helper-text">Unable to load customer bookings right now. Retrying...</p>`;
      setTimeout(() => {
        if (!dashboardView.hidden) loadBookings();
      }, 2000);
    }
  }

  document.getElementById("refreshBookingsBtn")?.addEventListener("click", loadBookings);

  let cachedAnalytics = { totalViews: 0, uniqueVisitors: 0, views: [] };
  let analyticsMode = "24h";
  let analyticsHighlight = "most";
  let analyticsUniqueOnly = true;

  function getAnalyticsUniqueKey(ev) {
    return String(ev?.visitorId || "").trim() || String(ev?.ipAddress || "").trim() || String(ev?.viewedAt || "");
  }
  let visitorLogDate = "";

  function renderAnalyticsChart() {
    const wrap = document.getElementById("analyticsChartWrap");
    const dateInp = document.getElementById("analyticsDateInput");
    if (!wrap || !dateInp) return;

    if (!dateInp.value) {
      const n = new Date();
      dateInp.value = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
    }
    if (!visitorLogDate) visitorLogDate = dateInp.value;
    const selDate = dateInp.value;
    const selMonth = selDate.slice(0, 7);
    const dateTextEl = document.getElementById("analyticsDateText");
    if (dateTextEl) {
      const [y, m, d] = selDate.split("-").map(Number);
      dateTextEl.textContent = new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    }

    document.getElementById("statTotalViews").textContent = String(
      analyticsUniqueOnly ? (cachedAnalytics.uniqueVisitors || 0) : (cachedAnalytics.totalViews || 0)
    );
    document.getElementById("statUniqueVisitors").textContent = String(cachedAnalytics.uniqueVisitors || 0);

    const views = cachedAnalytics.views || [];
    const buckets = [];
    let selectedCount = 0;

    if (analyticsMode === "24h") {
      const counts = new Array(24).fill(0);
      const hourSets = Array.from({ length: 24 }, () => new Set());
      const dayUniqueSet = new Set();
      views.forEach((v) => {
        if (!v.viewedAt) return;
        const d = new Date(v.viewedAt);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (iso === selDate) {
          const h = d.getHours();
          if (analyticsUniqueOnly) {
            const key = getAnalyticsUniqueKey(v);
            hourSets[h].add(key);
            dayUniqueSet.add(key);
          } else {
            counts[h] += 1;
            selectedCount += 1;
          }
        }
      });
      if (analyticsUniqueOnly) {
        for (let h = 0; h < 24; h++) counts[h] = hourSets[h].size;
        selectedCount = dayUniqueSet.size;
      }
      for (let h = 0; h < 24; h++) {
        buckets.push({ label: `${String(h).padStart(2, "0")}`, fullLabel: `${String(h).padStart(2, "0")}:00`, count: counts[h] });
      }
    } else {
      const [yr, mo] = selMonth.split("-").map(Number);
      const daysInMonth = new Date(yr, mo, 0).getDate();
      const counts = new Array(daysInMonth).fill(0);
      const daySets = Array.from({ length: daysInMonth }, () => new Set());
      const monthUniqueSet = new Set();
      views.forEach((v) => {
        if (!v.viewedAt) return;
        const d = new Date(v.viewedAt);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (ym === selMonth) {
          const idx = d.getDate() - 1;
          if (analyticsUniqueOnly) {
            const key = getAnalyticsUniqueKey(v);
            daySets[idx].add(key);
            monthUniqueSet.add(key);
          } else {
            counts[idx] += 1;
            selectedCount += 1;
          }
        }
      });
      if (analyticsUniqueOnly) {
        for (let d = 0; d < daysInMonth; d++) counts[d] = daySets[d].size;
        selectedCount = monthUniqueSet.size;
      }
      for (let day = 1; day <= daysInMonth; day++) {
        buckets.push({ label: `${day}`, fullLabel: `${selMonth}-${String(day).padStart(2, "0")}`, count: counts[day - 1] });
      }
    }

    document.getElementById("statSelectedViews").textContent = String(selectedCount);
    const maxVal = Math.max(1, ...buckets.map((b) => b.count));
    const nonZeroCounts = buckets.filter((b) => b.count > 0).map((b) => b.count);
    let targetCount = null;
    if (analyticsHighlight === "most" && nonZeroCounts.length > 0) {
      targetCount = Math.max(...nonZeroCounts);
    } else if (analyticsHighlight === "least" && nonZeroCounts.length > 0) {
      targetCount = Math.min(...nonZeroCounts);
    }
    const hlBuckets = targetCount !== null ? buckets.filter((b) => b.count === targetCount) : [];
    const hlSummary = hlBuckets.length
      ? `<span class="ana-hl-badge">${analyticsHighlight === "most" ? "Most View" : "Least View"}: ${escapeAttr(hlBuckets.map((b) => b.fullLabel).slice(0, 4).join(", "))}${hlBuckets.length > 4 ? ` +${hlBuckets.length - 4} more` : ""} (${targetCount} ${targetCount === 1 ? "view" : "views"})</span>`
      : (analyticsHighlight ? `<span class="ana-hl-badge">No views recorded for this period</span>` : "");

    wrap.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div style="font-size:12px; font-weight:600; color:var(--gold-muted);">
          ${analyticsMode === "24h" ? `Hourly Visitors on ${escapeAttr(selDate)} (24 Hours)` : `Daily Visitors in ${escapeAttr(selMonth)} (Click any date for 24h view)`}
        </div>
        ${hlSummary}
      </div>
      <div style="display:flex; align-items:flex-end; gap:4px; height:180px; padding-top:16px; border-bottom:1px solid var(--border-cream);">
        ${buckets
          .map((b) => {
            const pct = Math.round((b.count / maxVal) * 100);
            const isHl = targetCount !== null && b.count === targetCount;
            const monthAttrs = analyticsMode === "month" ? ` data-ana-month-day="${escapeAttr(b.fullLabel)}"` : "";
            const colCls = analyticsMode === "month" ? "ana-month-col" : "";
            return `
              <div class="${colCls}"${monthAttrs} style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%;" title="${escapeAttr(b.fullLabel)}: ${b.count} views${analyticsMode === "month" ? " (Click for 24h graph)" : ""}">
                <span class="ana-bar-count${isHl ? " is-highlight" : ""}" style="font-size:10px; font-weight:700; color:var(--bg-maroon); margin-bottom:2px;">${b.count > 0 ? b.count : ""}</span>
                <div class="ana-bar-fill${isHl ? " is-highlight" : ""}" style="width:100%; max-width:22px; height:${b.count > 0 ? Math.max(6, pct) : 2}%; background:${b.count > 0 ? "var(--bg-maroon)" : "#efe6dc"}; border-radius:3px 3px 0 0; transition:height 0.25s ease, background 0.2s ease;"></div>
              </div>
            `;
          })
          .join("")}
      </div>
      <div style="display:flex; gap:4px; margin-top:4px;">
        ${buckets.map((b) => {
          const isHl = targetCount !== null && b.count === targetCount;
          const isActiveLogDate = analyticsMode === "month" && b.fullLabel === (visitorLogDate || selDate);
          const monthAttrs = analyticsMode === "month" ? ` data-ana-month-day="${escapeAttr(b.fullLabel)}"` : "";
          const lblCls = `ana-bar-label${isHl ? " is-highlight" : ""}${isActiveLogDate ? " is-active-date" : ""}${analyticsMode === "month" ? " ana-month-col" : ""}`;
          return `<div class="${lblCls}"${monthAttrs} style="flex:1; text-align:center; font-size:9px; color:var(--gold-muted);">${escapeAttr(b.label)}</div>`;
        }).join("")}
      </div>
    `;

    if (analyticsMode === "month") {
      wrap.querySelectorAll("[data-ana-month-day]").forEach((el) => {
        el.addEventListener("click", () => {
          const dayIso = el.getAttribute("data-ana-month-day");
          if (!dayIso) return;
          dateInp.value = dayIso;
          visitorLogDate = dayIso;
          analyticsMode = "24h";
          document.querySelectorAll("[data-ana-mode]").forEach((b) => {
            b.classList.toggle("active", b.dataset.anaMode === "24h");
          });
          renderAnalyticsChart();
        });
      });
    }

    renderVisitorLog();
  }

  function shiftVisitorLogDate(deltaDays) {
    const dateInp = document.getElementById("analyticsDateInput");
    const base = visitorLogDate || dateInp?.value || (() => {
      const n = new Date();
      return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
    })();
    const [y, m, d] = base.split("-").map(Number);
    const next = new Date(y, m - 1, d + deltaDays);
    visitorLogDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
    if (dateInp) dateInp.value = visitorLogDate;
    renderAnalyticsChart();
  }

  function renderVisitorLog() {
    const listWrap = document.getElementById("analyticsVisitorListWrap");
    if (!listWrap) return;

    if (!visitorLogDate) {
      const dateInp = document.getElementById("analyticsDateInput");
      if (dateInp && dateInp.value) {
        visitorLogDate = dateInp.value;
      } else {
        const n = new Date();
        visitorLogDate = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
      }
    }

    let dayEvents = (cachedAnalytics.views || []).filter((v) => {
      if (!v.viewedAt) return false;
      const d = new Date(v.viewedAt);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return iso === visitorLogDate;
    });
    dayEvents.sort((a, b) => String(b.viewedAt || "").localeCompare(String(a.viewedAt || "")));
    if (analyticsUniqueOnly) {
      const seen = new Set();
      dayEvents = dayEvents.filter((ev) => {
        const key = getAnalyticsUniqueKey(ev);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    const [vy, vm, vd] = visitorLogDate.split("-").map(Number);
    const formattedLogDate = new Date(vy, vm - 1, vd).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    const totalCount = dayEvents.length;
    const countWord = analyticsUniqueOnly
      ? (totalCount === 1 ? "unique visitor" : "unique visitors")
      : (totalCount === 1 ? "visit" : "visits");

    listWrap.innerHTML = `
      <div class="ana-visitor-head">
        <button type="button" id="anaLogPrevBtn" class="ana-log-nav-btn" title="Previous Day" aria-label="Previous Day">‹</button>
        <div class="ana-visitor-head-center">
          <strong style="font-size:13.5px; color:var(--bg-maroon);">Visitor Log (${escapeAttr(formattedLogDate)})</strong>
          <span class="helper-text" style="margin:0;">${totalCount} ${countWord}</span>
        </div>
        <button type="button" id="anaLogNextBtn" class="ana-log-nav-btn" title="Next Day" aria-label="Next Day">›</button>
      </div>
      ${totalCount ? `
        <div class="ana-visitor-table-wrap">
          <table class="ana-visitor-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Time (IST)</th>
                <th>Device / Browser</th>
                <th>IP Address</th>
                <th>Visitor ID</th>
              </tr>
            </thead>
            <tbody>
              ${dayEvents.map((ev, i) => {
                const serialNo = totalCount - i;
                const dt = ev.viewedAt ? new Date(ev.viewedAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }) : "—";
                const shortVid = String(ev.visitorId || "").slice(0, 12) || "—";
                return `
                  <tr>
                    <td>${serialNo}</td>
                    <td>${escapeAttr(dt)}</td>
                    <td>${escapeAttr(ev.deviceInfo || "Unknown Device")}</td>
                    <td><span class="ana-ip-pill">${escapeAttr(ev.ipAddress || "—")}</span></td>
                    <td style="color:var(--gold-muted); font-size:11.5px;">${escapeAttr(shortVid)}</td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      ` : `<p class="helper-text" style="margin:4px 0 0;">No user page visits recorded for ${escapeAttr(formattedLogDate)}.</p>`}
    `;

    listWrap.querySelector("#anaLogPrevBtn")?.addEventListener("click", () => shiftVisitorLogDate(-1));
    listWrap.querySelector("#anaLogNextBtn")?.addEventListener("click", () => shiftVisitorLogDate(1));
  }

  let anaCalView = null;
  function renderAnalyticsCalendar() {
    const pop = document.getElementById("analyticsCalPopover");
    const dateInp = document.getElementById("analyticsDateInput");
    if (!pop || !dateInp) return;
    const sel = dateInp.value || (() => {
      const n = new Date();
      return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
    })();
    if (!anaCalView) {
      const [y, m] = sel.split("-").map(Number);
      anaCalView = { year: y, month: m - 1 };
    }
    const { year, month } = anaCalView;
    const monthLabel = new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const activeDays = new Set();
    (cachedAnalytics.views || []).forEach((v) => {
      if (!v.viewedAt) return;
      const d = new Date(v.viewedAt);
      activeDays.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    });

    const cells = [];
    for (let e = 0; e < firstDow; e++) cells.push(`<span></span>`);
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const cls = ["ana-cal-day", iso === sel ? "is-selected" : "", activeDays.has(iso) ? "has-views" : ""].filter(Boolean).join(" ");
      cells.push(`<button type="button" class="${cls}" data-ana-day="${iso}">${day}</button>`);
    }

    pop.innerHTML = `
      <div class="ana-cal-head">
        <button type="button" class="btn btn-outline btn-sm" id="anaCalPrev" style="padding:2px 8px;">‹</button>
        <span>${escapeAttr(monthLabel)}</span>
        <button type="button" class="btn btn-outline btn-sm" id="anaCalNext" style="padding:2px 8px;">›</button>
      </div>
      <div class="ana-cal-grid">
        <span class="ana-cal-dow">S</span><span class="ana-cal-dow">M</span><span class="ana-cal-dow">T</span>
        <span class="ana-cal-dow">W</span><span class="ana-cal-dow">T</span><span class="ana-cal-dow">F</span><span class="ana-cal-dow">S</span>
        ${cells.join("")}
      </div>
    `;

    pop.querySelector("#anaCalPrev")?.addEventListener("click", (e) => {
      e.stopPropagation();
      anaCalView.month -= 1;
      if (anaCalView.month < 0) { anaCalView.month = 11; anaCalView.year -= 1; }
      renderAnalyticsCalendar();
    });
    pop.querySelector("#anaCalNext")?.addEventListener("click", (e) => {
      e.stopPropagation();
      anaCalView.month += 1;
      if (anaCalView.month > 11) { anaCalView.month = 0; anaCalView.year += 1; }
      renderAnalyticsCalendar();
    });
    pop.querySelectorAll("[data-ana-day]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dateInp.value = btn.getAttribute("data-ana-day");
        visitorLogDate = dateInp.value;
        pop.hidden = true;
        renderAnalyticsChart();
      });
    });
  }

  document.getElementById("analyticsDateBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const pop = document.getElementById("analyticsCalPopover");
    if (!pop) return;
    const willOpen = pop.hidden;
    if (willOpen) {
      anaCalView = null;
      renderAnalyticsCalendar();
    }
    pop.hidden = !willOpen;
  });

  document.addEventListener("click", (e) => {
    const wrap = document.querySelector(".ana-date-picker-wrap");
    const pop = document.getElementById("analyticsCalPopover");
    if (pop && wrap && !wrap.contains(e.target)) pop.hidden = true;
  });

  async function loadAnalytics() {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/analytics?_=${Date.now()}`, {
        cache: "no-store",
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
      });
      if (res.status === 403) {
        sessionStorage.setItem(AUTH_ROLE_KEY, "MEMBER");
        applyMemberRoleVisibility();
        return;
      }
      if (!res.ok) return;
      cachedAnalytics = await res.json();
      renderAnalyticsChart();
    } catch {}
  }

  document.querySelectorAll("[data-ana-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      analyticsMode = btn.dataset.anaMode;
      document.querySelectorAll("[data-ana-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      renderAnalyticsChart();
    });
  });
  document.getElementById("anaUniqueOnlyBtn")?.addEventListener("click", (e) => {
    analyticsUniqueOnly = !analyticsUniqueOnly;
    e.currentTarget.classList.toggle("active", analyticsUniqueOnly);
    renderAnalyticsChart();
  });
  document.querySelectorAll("[data-ana-hl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.anaHl;
      analyticsHighlight = analyticsHighlight === mode ? null : mode;
      document.querySelectorAll("[data-ana-hl]").forEach((b) => b.classList.toggle("active", b.dataset.anaHl === analyticsHighlight));
      renderAnalyticsChart();
    });
  });
  document.getElementById("analyticsDateInput")?.addEventListener("change", (e) => {
    visitorLogDate = e.target.value;
    renderAnalyticsChart();
  });
  document.getElementById("refreshAnalyticsBtn")?.addEventListener("click", loadAnalytics);

  // Auto-refresh Admin bookings, availability & active Site Analytics
  let lastAnalyticsAutoRefresh = 0;
  setInterval(() => {
    if (!sessionStorage.getItem(AUTH_HEADER_KEY)) return;
    const secAnalytics = document.getElementById("sec-analytics");
    if (secAnalytics && !secAnalytics.hidden && !dashboardView?.hidden) {
      const now = Date.now();
      if (now - lastAnalyticsAutoRefresh >= 5000) {
        lastAnalyticsAutoRefresh = now;
        loadAnalytics();
      }
    }
    const secBookings = document.getElementById("sec-bookings");
    if (secBookings && !secBookings.hidden) {
      loadBookings().then(() => markAllBookingsRead());
    } else {
      fetch(`${API_BASE_URL}/api/admin/bookings`, {
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((list) => {
          if (Array.isArray(list)) {
            cachedBookings = list;
            updateNotificationBell(cachedBookings);
          }
        })
        .catch(() => {});
    }
  }, 5000);

  document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
    collectAll();
    const blob = new Blob([JSON.stringify(siteData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "srinivasa-site-data.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  function getSyncBtnIdleText() {
    if (siteData?.syncedDefaultAt) {
      const dt = new Date(siteData.syncedDefaultAt);
      const formatted = Number.isNaN(dt.getTime())
        ? siteData.syncedDefaultAt
        : dt.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
      return `Sync Data (${formatted})`;
    }
    return "Sync Data";
  }

  function updateSyncDefaultStatus() {
    const syncBtn = document.getElementById("syncDefaultBtn");
    const labelEl = document.getElementById("syncProgressLabel");
    if (!labelEl) return;
    if (syncBtn && (syncBtn.classList.contains("is-syncing") || syncBtn.classList.contains("is-synced"))) return;
    labelEl.textContent = getSyncBtnIdleText();
  }

  function verifyFieldLockPinModal(descText = "Only authorized staff can perform this action.") {
    return new Promise((resolve) => {
      const pinModal = document.getElementById("adminPinModal");
      const pinInput = document.getElementById("adminPinInput");
      const pinErr = document.getElementById("adminPinError");
      const pinDesc = document.getElementById("adminPinDesc");
      const cancelBtn = document.getElementById("adminPinCancelBtn");
      const unlockBtn = document.getElementById("adminPinUnlockBtn");
      if (!pinModal || !pinInput) {
        resolve(true);
        return;
      }
      const prevDesc = pinDesc ? pinDesc.textContent : "";
      if (pinDesc) pinDesc.textContent = descText;
      pinInput.value = "";
      if (pinErr) pinErr.hidden = true;
      pinModal.hidden = false;
      setTimeout(() => pinInput.focus(), 50);

      const activePin = siteData.residency?.fieldLockPin || CAPACITY_PIN;
      const cleanup = () => {
        if (pinDesc) pinDesc.textContent = prevDesc || "Only authorized staff can update Room Guest Capacity.";
        pinInput.onkeydown = null;
      };
      cancelBtn.onclick = () => {
        pinModal.hidden = true;
        cleanup();
        resolve(false);
      };
      const attemptUnlock = () => {
        if (pinInput.value.trim() === activePin) {
          pinModal.hidden = true;
          cleanup();
          resolve(true);
        } else if (pinErr) {
          pinErr.hidden = false;
        }
      };
      unlockBtn.onclick = attemptUnlock;
      pinInput.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          attemptUnlock();
        }
      };
    });
  }

  document.getElementById("syncDefaultBtn")?.addEventListener("click", async () => {
    if (!serverDataLoaded) {
      showToast("Cannot sync while server data is not loaded.", "error");
      return;
    }
    const syncBtn = document.getElementById("syncDefaultBtn");
    const fillEl = document.getElementById("syncProgressFill");
    const labelEl = document.getElementById("syncProgressLabel");
    if (!syncBtn || syncBtn.classList.contains("is-syncing")) return;

    const pinOk = await verifyFieldLockPinModal("Enter your Field Lock PIN to sync all current Admin data as Default.");
    if (!pinOk) return;

    let pct = 0;
    const setProgress = (val, text) => {
      pct = Math.max(0, Math.min(100, Math.round(val)));
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (labelEl) labelEl.textContent = text || `Syncing... ${pct}%`;
      syncBtn.classList.toggle("is-fill-high", pct >= 50);
    };

    syncBtn.disabled = true;
    syncBtn.classList.remove("is-synced", "is-fill-high");
    syncBtn.classList.add("is-syncing");
    setProgress(0, "Syncing... 0%");

    let apiDone = false;
    let apiError = null;
    let apiData = null;

    const timer = setInterval(() => {
      if (!apiDone) {
        if (pct < 84) {
          setProgress(pct + 3, `Syncing... ${Math.min(84, pct + 3)}%`);
        }
      }
    }, 60);

    collectAll();
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/site-data/sync-default`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify(siteData),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Sync failed.");
      apiData = data;
      apiDone = true;
      clearInterval(timer);

      // Smoothly finish climbing from current pct to 100%
      await new Promise((resolve) => {
        const finishTimer = setInterval(() => {
          const next = Math.min(100, pct + 4);
          setProgress(next, next >= 100 ? "Sync Successfully" : `Syncing... ${next}%`);
          if (next >= 100) {
            clearInterval(finishTimer);
            resolve();
          }
        }, 45);
      });

      syncBtn.classList.remove("is-syncing");
      syncBtn.classList.add("is-synced");
      if (labelEl) labelEl.textContent = "Sync Successfully";

      if (apiData.data && typeof apiData.data === "object" && apiData.data.residency) {
        siteData = apiData.data;
        saveSiteData(siteData);
      } else if (apiData.syncedAt) {
        siteData.syncedDefaultAt = apiData.syncedAt;
      }
      setUnsavedChanges(false);

      setTimeout(() => {
        syncBtn.classList.remove("is-synced", "is-fill-high");
        if (fillEl) fillEl.style.width = "0%";
        if (labelEl) labelEl.textContent = getSyncBtnIdleText();
        syncBtn.disabled = false;
      }, 2000);
    } catch (err) {
      apiError = err;
      clearInterval(timer);
      syncBtn.classList.remove("is-syncing", "is-synced", "is-fill-high");
      if (fillEl) fillEl.style.width = "0%";
      if (labelEl) labelEl.textContent = getSyncBtnIdleText();
      syncBtn.disabled = false;
      showToast(apiError?.message || "Failed to sync default snapshot.", "error", 5000);
    }
  });

  document.getElementById("resetDataBtn")?.addEventListener("click", async () => {
    if (!serverDataLoaded) {
      showToast("Cannot reset while server data is not loaded.", "error");
      return;
    }
    const hasSynced = Boolean(siteData?.syncedDefaultAt);
    const promptMsg = hasSynced
      ? "Reset ALL Admin data (photos, videos, texts, rooms, prices, contact, packages) back to your last Synced Default snapshot?"
      : "No Synced Default snapshot found yet. Reset all data back to built-in defaults?";
    if (!confirm(promptMsg)) return;

    const resetBtn = document.getElementById("resetDataBtn");
    if (resetBtn) {
      resetBtn.disabled = true;
      resetBtn.textContent = "Resetting...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/site-data/reset-to-default`, {
        method: "POST",
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Reset failed.");
      if (data.restoredFromSync && data.data && typeof data.data === "object" && data.data.residency) {
        siteData = data.data;
        saveSiteData(siteData);
        populateForm();
        setUnsavedChanges(false);
        showToast("All data restored to your last Synced Default snapshot!", "success", 4500);
      } else {
        siteData = resetSiteData();
        populateForm();
        markPendingSave("Reset to built-in defaults — click Save Changes to apply permanently.");
      }
    } catch (err) {
      showToast(err?.message || "Failed to reset data.", "error", 5000);
    } finally {
      if (resetBtn) {
        resetBtn.disabled = false;
        resetBtn.textContent = "Reset to Default Data";
      }
    }
  });

  // Admin Members Management
  let cachedAdminMembers = [];
  let resettingMemberDbId = null;

  function generateMemberPassClient() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "Kpm@";
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function suggestNextMemberId() {
    const existing = new Set((cachedAdminMembers || []).map((m) => String(m.memberId || "").toLowerCase()));
    let n = (cachedAdminMembers?.length || 0) + 1;
    let candidate = `member${String(n).padStart(2, "0")}`;
    while (existing.has(candidate)) {
      n += 1;
      candidate = `member${String(n).padStart(2, "0")}`;
    }
    return candidate;
  }

  function renderAdminMembers() {
    const wrap = document.getElementById("adminMembersList");
    if (!wrap) return;
    if (!cachedAdminMembers.length) {
      wrap.innerHTML = `<p class="helper-text" style="margin:6px 0;">No admin members added yet. Click <strong>+ Add Member</strong> to create a staff login.</p>`;
      return;
    }
    wrap.innerHTML = `
      <div class="ana-visitor-table-wrap">
        <table class="ana-visitor-table">
          <thead>
            <tr>
              <th>Member ID</th>
              <th>Name</th>
              <th>Last Login</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${cachedAdminMembers.map((m) => {
              const lastLoginText = m.lastLoginAt
                ? new Date(m.lastLoginAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })
                : "Never logged in";
              return `
                <tr>
                  <td><strong>${escapeAttr(m.memberId)}</strong></td>
                  <td>${escapeAttr(m.name || "—")}</td>
                  <td>${escapeAttr(lastLoginText)}</td>
                  <td style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-outline btn-sm" data-reset-member-id="${m.id}" data-reset-member-code="${escapeAttr(m.memberId)}">Reset Password</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-member-id="${m.id}" data-del-member-code="${escapeAttr(m.memberId)}">Remove</button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;

    wrap.querySelectorAll("[data-reset-member-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        resettingMemberDbId = Number(btn.dataset.resetMemberId);
        const code = btn.dataset.resetMemberCode || "";
        const modalEl = document.getElementById("resetMemberPassModal");
        const subEl = document.getElementById("resetMemberPassSub");
        const inpEl = document.getElementById("resetMemberPassInput");
        const msgEl = document.getElementById("resetMemberPassMsg");
        if (subEl) subEl.textContent = `Set a new password for Member ID: ${code}`;
        if (inpEl) inpEl.value = generateMemberPassClient();
        if (msgEl) msgEl.hidden = true;
        if (modalEl) modalEl.hidden = false;
        setTimeout(() => inpEl?.focus(), 50);
      });
    });

    wrap.querySelectorAll("[data-del-member-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.delMemberId);
        const code = btn.dataset.delMemberCode || "this member";
        const modalEl = document.getElementById("removeMemberModal");
        const subEl = document.getElementById("removeMemberSub");
        const cancelBtn = document.getElementById("removeMemberCancelBtn");
        const confirmBtn = document.getElementById("removeMemberConfirmBtn");
        if (!modalEl || !cancelBtn || !confirmBtn) return;

        if (subEl) {
          subEl.innerHTML = `Are you sure you want to remove <strong>${escapeAttr(code)}</strong>? They will no longer be able to log in to the Admin Portal.`;
        }
        modalEl.hidden = false;

        cancelBtn.onclick = () => {
          modalEl.hidden = true;
        };

        confirmBtn.onclick = async () => {
          confirmBtn.disabled = true;
          confirmBtn.textContent = "Removing...";
          try {
            const res = await fetch(`${API_BASE_URL}/api/admin/members/${id}`, {
              method: "DELETE",
              headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
            });
            if (!res.ok) throw new Error("Delete failed");
            modalEl.hidden = true;
            showToast(`Removed member ${code}.`, "success");
            loadAdminMembers();
          } catch {
            showToast("Failed to remove member.", "error");
          } finally {
            confirmBtn.disabled = false;
            confirmBtn.textContent = "Yes, Remove";
          }
        };
      });
    });
  }

  async function loadAdminMembers() {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/members?_=${Date.now()}`, {
        cache: "no-store",
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
      });
      if (res.status === 403) {
        sessionStorage.setItem(AUTH_ROLE_KEY, "MEMBER");
        applyMemberRoleVisibility();
        return;
      }
      if (!res.ok) return;
      const list = await res.json();
      if (Array.isArray(list)) {
        cachedAdminMembers = list;
        renderAdminMembers();
      }
    } catch {}
  }

  document.getElementById("addAdminMemberBtn")?.addEventListener("click", async () => {
    await loadAdminMembers();
    const modalEl = document.getElementById("addMemberModal");
    const idInp = document.getElementById("newMemberIdInput");
    const nameInp = document.getElementById("newMemberNameInput");
    const passInp = document.getElementById("newMemberPassInput");
    const msgEl = document.getElementById("addMemberMsg");
    if (idInp) idInp.value = suggestNextMemberId();
    if (nameInp) nameInp.value = "";
    if (passInp) passInp.value = generateMemberPassClient();
    if (msgEl) msgEl.hidden = true;
    if (modalEl) modalEl.hidden = false;
    setTimeout(() => idInp?.focus(), 50);
  });

  document.getElementById("regenMemberPassBtn")?.addEventListener("click", () => {
    const passInp = document.getElementById("newMemberPassInput");
    if (passInp) passInp.value = generateMemberPassClient();
  });

  document.getElementById("addMemberCancelBtn")?.addEventListener("click", () => {
    const modalEl = document.getElementById("addMemberModal");
    if (modalEl) modalEl.hidden = true;
  });

  document.getElementById("addMemberSaveBtn")?.addEventListener("click", async () => {
    const memberId = document.getElementById("newMemberIdInput")?.value.trim() || "";
    const name = document.getElementById("newMemberNameInput")?.value.trim() || "";
    const password = document.getElementById("newMemberPassInput")?.value || "";
    const msgEl = document.getElementById("addMemberMsg");
    const saveBtn = document.getElementById("addMemberSaveBtn");
    if (msgEl) msgEl.hidden = true;
    if (!memberId) {
      if (msgEl) { msgEl.textContent = "Please enter a Member ID."; msgEl.hidden = false; }
      return;
    }
    if (password.length < 6) {
      if (msgEl) { msgEl.textContent = "Password must be at least 6 characters."; msgEl.hidden = false; }
      return;
    }
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Creating..."; }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify({ memberId, name, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to create member.");
      const modalEl = document.getElementById("addMemberModal");
      if (modalEl) modalEl.hidden = true;
      showToast(`Member "${data.memberId}" created! Password: ${data.password}`, "success", 6000);
      loadAdminMembers();
    } catch (err) {
      if (msgEl) { msgEl.textContent = err?.message || "Failed to create member."; msgEl.hidden = false; }
    } finally {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Create Member"; }
    }
  });

  document.getElementById("regenResetMemberPassBtn")?.addEventListener("click", () => {
    const inpEl = document.getElementById("resetMemberPassInput");
    if (inpEl) inpEl.value = generateMemberPassClient();
  });

  document.getElementById("resetMemberPassCancelBtn")?.addEventListener("click", () => {
    const modalEl = document.getElementById("resetMemberPassModal");
    if (modalEl) modalEl.hidden = true;
    resettingMemberDbId = null;
  });

  document.getElementById("resetMemberPassSaveBtn")?.addEventListener("click", async () => {
    if (!resettingMemberDbId) return;
    const newPassword = document.getElementById("resetMemberPassInput")?.value || "";
    const msgEl = document.getElementById("resetMemberPassMsg");
    const saveBtn = document.getElementById("resetMemberPassSaveBtn");
    if (msgEl) msgEl.hidden = true;
    if (newPassword.length < 6) {
      if (msgEl) { msgEl.textContent = "Password must be at least 6 characters."; msgEl.hidden = false; }
      return;
    }
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Updating..."; }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/members/${resettingMemberDbId}/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to reset password.");
      const modalEl = document.getElementById("resetMemberPassModal");
      if (modalEl) modalEl.hidden = true;
      resettingMemberDbId = null;
      showToast(`Password updated for ${data.memberId}! New Password: ${data.password}`, "success", 6000);
    } catch (err) {
      if (msgEl) { msgEl.textContent = err?.message || "Failed to reset password."; msgEl.hidden = false; }
    } finally {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Update Password"; }
    }
  });

  document.getElementById("secSendOtpBtn")?.addEventListener("click", async () => {
    const sendBtn = document.getElementById("secSendOtpBtn");
    const msgEl = document.getElementById("secPassMsg");
    const otpBox = document.getElementById("secOtpResetBox");
    const otpInfo = document.getElementById("secOtpInfo");
    if (msgEl) msgEl.hidden = true;
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = "Sending OTP...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/security/send-otp`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send OTP.");
      if (otpInfo) {
        otpInfo.textContent = `A 6-digit OTP has been sent to ${data.maskedEmail || "your Admin email"} (valid for 10 minutes).`;
      }
      if (otpBox) otpBox.hidden = false;
      showToast("OTP sent to Admin email!", "success");
    } catch (err) {
      if (msgEl) {
        msgEl.textContent = err?.message || "Failed to send OTP.";
        msgEl.hidden = false;
      }
    } finally {
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = "Reset via Email OTP";
      }
    }
  });

  document.getElementById("secVerifyOtpBtn")?.addEventListener("click", async () => {
    const otpEl = document.getElementById("secOtpCode");
    const newEl = document.getElementById("secOtpNewPass");
    const confEl = document.getElementById("secOtpConfirmPass");
    const msgEl = document.getElementById("secOtpMsg");
    const verifyBtn = document.getElementById("secVerifyOtpBtn");
    if (!otpEl || !newEl || !confEl || !msgEl) return;
    msgEl.hidden = true;

    const otp = otpEl.value.trim();
    const newPass = newEl.value;
    const confPass = confEl.value;
    if (!/^\d{6}$/.test(otp)) {
      msgEl.textContent = "Please enter the 6-digit OTP sent to your email.";
      msgEl.hidden = false;
      return;
    }
    if (newPass.length < 6) {
      msgEl.textContent = "New password must be at least 6 characters.";
      msgEl.hidden = false;
      return;
    }
    if (newPass !== confPass) {
      msgEl.textContent = "New password and confirm password do not match.";
      msgEl.hidden = false;
      return;
    }

    if (verifyBtn) {
      verifyBtn.disabled = true;
      verifyBtn.textContent = "Resetting...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/security/reset-with-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp, newPassword: newPass }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to reset password.");
      const user = (sessionStorage.getItem(AUTH_SESSION_KEY) && atob(sessionStorage.getItem(AUTH_HEADER_KEY)?.replace("Basic ", "") || "").split(":")[0]) || "admin";
      sessionStorage.setItem(AUTH_HEADER_KEY, `Basic ${btoa(`${user}:${newPass}`)}`);
      otpEl.value = "";
      newEl.value = "";
      confEl.value = "";
      const otpBox = document.getElementById("secOtpResetBox");
      if (otpBox) otpBox.hidden = true;
      showToast("Admin password reset successfully!", "success");
    } catch (err) {
      msgEl.textContent = err?.message || "Failed to reset password.";
      msgEl.hidden = false;
    } finally {
      if (verifyBtn) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = "Verify OTP & Reset Password";
      }
    }
  });

  document.getElementById("secUpdatePassBtn")?.addEventListener("click", async () => {
    const curEl = document.getElementById("secCurrentPass");
    const newEl = document.getElementById("secNewPass");
    const confEl = document.getElementById("secConfirmPass");
    const msgEl = document.getElementById("secPassMsg");
    if (!curEl || !newEl || !confEl || !msgEl) return;

    const curPass = curEl.value;
    const newPass = newEl.value;
    const confPass = confEl.value;
    msgEl.hidden = true;

    if (!curPass) {
      msgEl.textContent = "Please enter your current password.";
      msgEl.hidden = false;
      return;
    }
    if (newPass.length < 6) {
      msgEl.textContent = "New password must be at least 6 characters.";
      msgEl.hidden = false;
      return;
    }
    if (newPass !== confPass) {
      msgEl.textContent = "New password and confirmation do not match.";
      msgEl.hidden = false;
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/security/password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        msgEl.textContent = err.error || "Failed to update password.";
        msgEl.hidden = false;
        return;
      }
      sessionStorage.setItem(AUTH_HEADER_KEY, "Basic " + btoa(`${getLoggedInUsername() || ADMIN_USER}:${newPass}`));
      curEl.value = "";
      newEl.value = "";
      confEl.value = "";
      showToast("Admin login password updated permanently!", "success", 3500);
    } catch {
      msgEl.textContent = "Server unreachable. Password was not updated.";
      msgEl.hidden = false;
    }
  });

  document.getElementById("secSendPinOtpBtn")?.addEventListener("click", async () => {
    const sendBtn = document.getElementById("secSendPinOtpBtn");
    const msgEl = document.getElementById("secPinMsg");
    const otpBox = document.getElementById("secPinOtpResetBox");
    const otpInfo = document.getElementById("secPinOtpInfo");
    if (msgEl) msgEl.hidden = true;
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = "Sending OTP...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/security/send-pin-otp`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send OTP.");
      if (otpInfo) {
        otpInfo.textContent = `A 6-digit OTP has been sent to ${data.maskedEmail || "your Admin email"} (valid for 10 minutes).`;
      }
      if (otpBox) otpBox.hidden = false;
      showToast("PIN reset OTP sent to Admin email!", "success");
    } catch (err) {
      if (msgEl) {
        msgEl.textContent = err?.message || "Failed to send OTP.";
        msgEl.hidden = false;
      }
    } finally {
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = "Reset via Email OTP";
      }
    }
  });

  document.getElementById("secVerifyPinOtpBtn")?.addEventListener("click", async () => {
    const otpEl = document.getElementById("secPinOtpCode");
    const newEl = document.getElementById("secPinOtpNewPin");
    const confEl = document.getElementById("secPinOtpConfirmPin");
    const msgEl = document.getElementById("secPinOtpMsg");
    const verifyBtn = document.getElementById("secVerifyPinOtpBtn");
    if (!otpEl || !newEl || !confEl || !msgEl) return;
    msgEl.hidden = true;

    const otp = otpEl.value.trim();
    const newPin = newEl.value.trim();
    const confPin = confEl.value.trim();
    if (!/^\d{6}$/.test(otp)) {
      msgEl.textContent = "Please enter the 6-digit OTP sent to your email.";
      msgEl.hidden = false;
      return;
    }
    if (newPin.length < 4) {
      msgEl.textContent = "New PIN must be at least 4 characters.";
      msgEl.hidden = false;
      return;
    }
    if (newPin !== confPin) {
      msgEl.textContent = "New PIN and confirm PIN do not match.";
      msgEl.hidden = false;
      return;
    }

    if (verifyBtn) {
      verifyBtn.disabled = true;
      verifyBtn.textContent = "Resetting...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/security/reset-pin-with-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp, newPin }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to reset PIN.");
      if (siteData.residency) siteData.residency.fieldLockPin = newPin;
      otpEl.value = "";
      newEl.value = "";
      confEl.value = "";
      const otpBox = document.getElementById("secPinOtpResetBox");
      if (otpBox) otpBox.hidden = true;
      showToast("Field Lock PIN reset successfully!", "success");
    } catch (err) {
      msgEl.textContent = err?.message || "Failed to reset PIN.";
      msgEl.hidden = false;
    } finally {
      if (verifyBtn) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = "Verify OTP & Reset PIN";
      }
    }
  });

  document.getElementById("secUpdatePinBtn")?.addEventListener("click", async () => {
    const curEl = document.getElementById("secCurrentPin");
    const newEl = document.getElementById("secNewPin");
    const confEl = document.getElementById("secConfirmPin");
    const msgEl = document.getElementById("secPinMsg");
    if (!curEl || !newEl || !confEl || !msgEl) return;

    if (!serverDataLoaded) {
      msgEl.textContent = "Server data not loaded. Click Retry Loading Data first.";
      msgEl.hidden = false;
      return;
    }

    const curPin = curEl.value.trim();
    const newPin = newEl.value.trim();
    const confPin = confEl.value.trim();
    const activePin = siteData.residency.fieldLockPin || CAPACITY_PIN;
    msgEl.hidden = true;

    if (curPin !== activePin) {
      msgEl.textContent = "Current PIN is incorrect.";
      msgEl.hidden = false;
      return;
    }
    if (newPin.length < 4) {
      msgEl.textContent = "New PIN must be at least 4 characters.";
      msgEl.hidden = false;
      return;
    }
    if (newPin !== confPin) {
      msgEl.textContent = "New PIN and confirmation do not match.";
      msgEl.hidden = false;
      return;
    }

    const prevPin = siteData.residency.fieldLockPin;
    siteData.residency.fieldLockPin = newPin;
    const saved = await persistAllToServer("Field lock PIN updated and saved permanently!");
    if (!saved) {
      siteData.residency.fieldLockPin = prevPin;
      msgEl.textContent = "Failed to save new PIN to server.";
      msgEl.hidden = false;
      return;
    }

    curEl.value = "";
    newEl.value = "";
    confEl.value = "";
  });

  function stripInrPrefix(val) {
    return String(val ?? "").replace(/^₹\s*/g, "").trim();
  }

  function ensureInrPrefix(val) {
    const s = String(val ?? "").trim();
    if (!s) return "";
    if (s.startsWith("₹")) return s;
    return /\d/.test(s) ? `₹ ${s}` : s;
  }

  function escapeAttr(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
  document.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-r-guest-limit-enabled]");
    if (!cb) return;
    const capInput = cb.closest(".field")?.querySelector('[data-r-field="capacity"]');
    if (!capInput) return;
    capInput.readOnly = !cb.checked;
    if (cb.checked) {
      capInput.style.background = "";
      capInput.style.color = "";
      capInput.style.cursor = "";
    } else {
      capInput.style.background = "#f5f2ed";
      capInput.style.color = "#6b5c54";
      capInput.style.cursor = "default";
    }
    setUnsavedChanges(true);
  });

  // Booking Alerts & Excel Export
  function ensureBookingAlerts() {
    if (!siteData.bookingAlerts || typeof siteData.bookingAlerts !== "object") {
      siteData.bookingAlerts = {};
    }
    const ba = siteData.bookingAlerts;
    ba.whatsappEnabled = Boolean(ba.whatsappEnabled);
    ba.emailEnabled = Boolean(ba.emailEnabled);
    ba.excelLink = String(ba.excelLink || "");
    if (!Array.isArray(ba.whatsappNumbers)) ba.whatsappNumbers = [];
    if (!Array.isArray(ba.emailIds)) ba.emailIds = [];
    return ba;
  }

  function renderAlertRecipientList(listElId, items, keyField, emptyText) {
    const listEl = document.getElementById(listElId);
    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = `<p class="helper-text" style="margin:4px 0;">${escapeAttr(emptyText)}</p>`;
      return;
    }
    listEl.innerHTML = items
      .map(
        (item, idx) => `
      <div class="alert-recipient-item" data-alert-idx="${idx}">
        <label class="alert-recipient-left" style="cursor:pointer;">
          <input type="checkbox" data-alert-toggle="${idx}" ${item.enabled !== false ? "checked" : ""} />
          <span class="alert-recipient-text">${escapeAttr(item[keyField] || "")}</span>
          ${keyField === "number" ? `<span class="helper-text" style="font-size:11px; margin-left:8px;">${item.apiKey ? `API Key: ${escapeAttr(item.apiKey)}` : "No API Key"}</span>` : ""}
        </label>
        <div class="alert-item-actions">
          <button type="button" class="btn btn-outline btn-sm" data-alert-edit="${idx}">Update</button>
          <button type="button" class="btn btn-danger btn-sm" data-alert-del="${idx}">Delete</button>
        </div>
      </div>
    `
      )
      .join("");

    listEl.querySelectorAll("[data-alert-toggle]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const i = Number(cb.dataset.alertToggle);
        if (items[i]) {
          items[i].enabled = cb.checked;
          setUnsavedChanges(true);
        }
      });
    });

    listEl.querySelectorAll("[data-alert-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.alertEdit);
        const current = items[i]?.[keyField] || "";
        const next = window.prompt(keyField === "number" ? "Update WhatsApp Number:" : "Update Mail ID:", current);
        if (next === null) return;
        const trimmed = next.trim();
        if (!trimmed) return;
        items[i][keyField] = trimmed;
        if (keyField === "number") {
          const curKey = items[i].apiKey || "";
          const nextKey = window.prompt("Update CallMeBot API Key (optional):", curKey);
          if (nextKey !== null) items[i].apiKey = nextKey.trim();
        }
        renderBookingAlertsEditor();
    renderPaymentSettingsEditor();
    updateSyncDefaultStatus();
        setUnsavedChanges(true);
      });
    });

    listEl.querySelectorAll("[data-alert-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.alertDel);
        items.splice(i, 1);
        renderBookingAlertsEditor();
    renderPaymentSettingsEditor();
    updateSyncDefaultStatus();
        setUnsavedChanges(true);
      });
    });
  }

  function renderBookingAlertsEditor() {
    const ba = ensureBookingAlerts();
    const waEl = document.getElementById("alertWaEnabled");
    const emEl = document.getElementById("alertEmailEnabled");
    const exEl = document.getElementById("alertExcelLinkInput");
    const feedEl = document.getElementById("alertExcelFeedUrl");
    if (waEl) waEl.checked = ba.whatsappEnabled;
    if (emEl) emEl.checked = ba.emailEnabled;
    if (exEl) exEl.value = ba.excelLink || "";
    const metaPhoneEl = document.getElementById("alertWaMetaPhoneId");
    const metaTokenEl = document.getElementById("alertWaMetaToken");
    const metaTplEl = document.getElementById("alertWaMetaTemplate");
    const metaLangEl = document.getElementById("alertWaMetaLang");
    if (metaPhoneEl) metaPhoneEl.value = ba.metaPhoneId || "";
    if (metaTokenEl) {
      metaTokenEl.value = "";
      metaTokenEl.placeholder = ba.metaTokenConfigured
        ? "•••••••• (Saved securely on server — leave blank to keep)"
        : "Paste Meta WhatsApp Access Token (kept private)";
    }
    if (metaTplEl) metaTplEl.value = ba.metaTemplate || "hello_world";
    if (metaLangEl) metaLangEl.value = ba.metaLang || "en_US";
    if (feedEl) {
      const origin = window.location.origin;
      feedEl.value = `${API_BASE_URL || origin}/api/bookings/live-feed.csv?key=kpm-live-2026`;
    }
    renderAlertRecipientList("alertWaList", ba.whatsappNumbers, "number", "No WhatsApp numbers added yet.");
    renderAlertRecipientList("alertEmailList", ba.emailIds, "email", "No Mail IDs added yet.");
  }

  let compareCalMonth = (() => {
    const n = new Date();
    return { year: n.getFullYear(), month: n.getMonth() };
  })();

  function renderCompareAvailabilityGrid() {
    const toggle = document.getElementById("compareAvailabilityToggle");
    const wrap = document.getElementById("compareAvailabilityWrap");
    const grid = document.getElementById("compareAvailabilityGrid");
    const monthLabel = document.getElementById("compareMonthLabel");
    if (!wrap || !grid) return;

    const isOn = Boolean(toggle?.checked);
    wrap.hidden = !isOn;
    if (!isOn) return;

    const rooms = siteData.residency?.roomOptions || [];
    const bookingsList = Array.isArray(cachedBookings) ? cachedBookings : [];
    const { year, month } = compareCalMonth;
    if (monthLabel) {
      monthLabel.textContent = new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    grid.innerHTML = rooms.map((r, idx) => {
      const roomId = r.id;
      const isFullLocked = r.availability === "Unavailable";
      const activeBookings = bookingsList.filter(
        (b) => b.bookingType === "RESIDENCY" && b.roomId === roomId && b.status !== "Cancelled" && b.status !== "Completed"
      );
      const onlineMap = new Map();
      activeBookings.forEach((b) => {
        if (b.preferredDate) onlineMap.set(b.preferredDate, b.customerName || "Booked");
      });
      const manualSet = new Set((siteData.residency?.bookedDatesByRoom || {})[roomId] || []);
      const roomOffers = (siteData.residency?.scheduledOffersByRoom || {})[roomId] || [];

      let bookedInMonth = 0;
      const cells = [];
      for (let e = 0; e < firstDow; e++) {
        cells.push(`<span class="compare-cal-day is-empty"></span>`);
      }
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const guest = onlineMap.get(iso);
        const isBooked = Boolean(guest) || manualSet.has(iso);
        if (isBooked) bookedInMonth++;

        const dayStartMs = new Date(`${iso}T00:00:00`).getTime();
        const dayEndMs = new Date(`${iso}T23:59:59`).getTime();
        let hasOffer = false;
        roomOffers.forEach((o) => {
          if (!o?.label || !o?.startDateTime || !o?.endDateTime) return;
          const sMs = new Date(o.startDateTime).getTime();
          const eMs = new Date(o.endDateTime).getTime();
          if (!Number.isNaN(sMs) && !Number.isNaN(eMs) && eMs >= dayStartMs && sMs <= dayEndMs) {
            hasOffer = true;
          }
        });

        const cls = [
          "compare-cal-day",
          isBooked ? "is-booked" : (isFullLocked ? "is-locked" : (hasOffer ? "is-offer" : "")),
          iso === todayIso ? "is-today" : "",
        ].filter(Boolean).join(" ");
        const tip = isBooked
          ? (guest ? `Booked: ${escapeAttr(guest)}` : "Booked")
          : (isFullLocked ? "Room Unavailable" : (hasOffer ? "Offer Active" : "Available"));
        cells.push(`<span class="${cls}" title="${tip}">${d}</span>`);
      }

      const badgeText = isFullLocked
        ? "Unavailable"
        : (bookedInMonth > 0 ? `${bookedInMonth} Booked` : "All Available");
      return `
        <div class="compare-room-card">
          <div class="compare-room-head">
            <span class="compare-room-name">${escapeAttr(r.name || `Room ${idx + 1}`)}</span>
            <span class="compare-room-badge ${isFullLocked ? "is-locked" : ""}">${escapeAttr(badgeText)}</span>
          </div>
          <div class="compare-cal-dow">
            <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
          </div>
          <div class="compare-cal-days">${cells.join("")}</div>
        </div>
      `;
    }).join("");
  }

  document.getElementById("compareAvailabilityToggle")?.addEventListener("change", renderCompareAvailabilityGrid);
  document.getElementById("comparePrevMonthBtn")?.addEventListener("click", () => {
    compareCalMonth.month -= 1;
    if (compareCalMonth.month < 0) {
      compareCalMonth.month = 11;
      compareCalMonth.year -= 1;
    }
    renderCompareAvailabilityGrid();
  });
  document.getElementById("compareNextMonthBtn")?.addEventListener("click", () => {
    compareCalMonth.month += 1;
    if (compareCalMonth.month > 11) {
      compareCalMonth.month = 0;
      compareCalMonth.year += 1;
    }
    renderCompareAvailabilityGrid();
  });
  document.getElementById("compareCurrentMonthBtn")?.addEventListener("click", () => {
    const n = new Date();
    compareCalMonth = { year: n.getFullYear(), month: n.getMonth() };
    renderCompareAvailabilityGrid();
  });

  function ensurePaymentSettings() {
    if (!siteData.paymentSettings || typeof siteData.paymentSettings !== "object") {
      siteData.paymentSettings = structuredClone(DEFAULT_SITE_DATA.paymentSettings);
    }
    return siteData.paymentSettings;
  }

  function syncAdvancePaymentUi(pct) {
    const val = Math.min(100, Math.max(1, Math.round(Number(pct || 100))));
    const slider = document.getElementById("payAdvanceSlider");
    const numInp = document.getElementById("payAdvancePercent");
    const badge = document.getElementById("payAdvanceBadge");
    if (slider) {
      slider.value = String(val);
      slider.style.background = `linear-gradient(90deg, #5c0e14 ${val}%, #e4d4be ${val}%)`;
    }
    if (numInp && document.activeElement !== numInp) {
      numInp.value = String(val);
    }
    if (badge) {
      badge.textContent = val >= 100 ? "Full Payment" : `${val}% Advance`;
    }
    document.querySelectorAll("#payAdvancePresets .pay-preset-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.getAttribute("data-adv")) === val);
    });
  }

  function renderPaymentSettingsEditor() {
    const ps = ensurePaymentSettings();
    const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = val !== false; };
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ""; };
    setChk("payEnabled", ps.enabled);
    setChk("payUpiEnabled", ps.upiEnabled);
    setChk("payCardEnabled", ps.cardEnabled);
    setChk("payNetbankingEnabled", ps.netbankingEnabled);
    setChk("payAtPropertyEnabled", ps.payAtPropertyEnabled);
    setVal("payUpiId", ps.upiId || "");
    setVal("payPayeeName", ps.payeeName || "");
    const pct = Math.min(100, Math.max(1, Number(ps.advancePercent || 100)));
    setVal("payAdvancePercent", String(pct));
    syncAdvancePaymentUi(pct);
    setVal("payQrUrl", ps.qrImageUrl || "");
    setVal("payRazorpayKeyId", ps.razorpayKeyId || "");
    const secretEl = document.getElementById("payRazorpayKeySecret");
    if (secretEl) {
      secretEl.value = "";
      secretEl.placeholder = ps.razorpaySecretConfigured
        ? "•••••••• (Saved securely on server — leave blank to keep)"
        : "Enter Razorpay Key Secret (kept private on server)";
    }
    setVal("payGatewayProvider", ps.gatewayProvider || "auto");
    setVal("payPhonepeEnv", ps.phonepeEnv || "LIVE");
    setVal("payPhonepeClientId", ps.phonepeClientId || "");
    setVal("payPhonepeClientVersion", ps.phonepeClientVersion || "1");
    const ppSecretEl = document.getElementById("payPhonepeClientSecret");
    if (ppSecretEl) {
      ppSecretEl.value = "";
      ppSecretEl.placeholder = ps.phonepeSecretConfigured
        ? "•••••••• (Saved securely on server — leave blank to keep)"
        : "Enter PhonePe Client Secret (kept private on server)";
    }
    setVal("payNote", ps.paymentNote || "");
  }

  function collectPaymentSettings() {
    const ps = ensurePaymentSettings();
    const getChk = (id, def = true) => { const el = document.getElementById(id); return el ? el.checked : def; };
    const getVal = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ""; };
    ps.enabled = getChk("payEnabled", true);
    ps.upiEnabled = getChk("payUpiEnabled", true);
    ps.cardEnabled = getChk("payCardEnabled", true);
    ps.netbankingEnabled = getChk("payNetbankingEnabled", true);
    ps.payAtPropertyEnabled = getChk("payAtPropertyEnabled", true);
    ps.upiId = getVal("payUpiId");
    ps.payeeName = getVal("payPayeeName");
    ps.advancePercent = Math.min(100, Math.max(1, Number(getVal("payAdvancePercent") || 100)));
    ps.qrImageUrl = getVal("payQrUrl");
    ps.razorpayKeyId = getVal("payRazorpayKeyId");
    const secretVal = getVal("payRazorpayKeySecret");
    if (secretVal) {
      ps.razorpayKeySecret = secretVal;
    } else {
      delete ps.razorpayKeySecret;
    }
    ps.gatewayProvider = getVal("payGatewayProvider") || "auto";
    ps.phonepeEnv = getVal("payPhonepeEnv") || "LIVE";
    ps.phonepeClientId = getVal("payPhonepeClientId");
    ps.phonepeClientVersion = getVal("payPhonepeClientVersion") || "1";
    const ppSecretVal = getVal("payPhonepeClientSecret");
    if (ppSecretVal) {
      ps.phonepeClientSecret = ppSecretVal;
    } else {
      delete ps.phonepeClientSecret;
    }
    ps.paymentNote = getVal("payNote");
  }

  ["payEnabled", "payUpiEnabled", "payCardEnabled", "payNetbankingEnabled", "payAtPropertyEnabled"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => {
      collectPaymentSettings();
      setUnsavedChanges(true);
    });
  });

  let lastSliderDetent10 = -1;
  document.getElementById("payAdvanceSlider")?.addEventListener("input", (e) => {
    const slider = e.currentTarget;
    let v = Math.min(100, Math.max(1, Number(slider.value || 100)));
    const nearest10 = Math.round(v / 10) * 10;
    if (nearest10 >= 10 && nearest10 <= 100 && Math.abs(v - nearest10) <= 2) {
      v = nearest10;
      if (lastSliderDetent10 !== nearest10) {
        lastSliderDetent10 = nearest10;
        try { navigator.vibrate?.(12); } catch {}
        slider.classList.add("is-detent");
        setTimeout(() => slider.classList.remove("is-detent"), 130);
      }
    }
    const numInp = document.getElementById("payAdvancePercent");
    if (numInp) numInp.value = String(v);
    syncAdvancePaymentUi(v);
    collectPaymentSettings();
    setUnsavedChanges(true);
  });

  document.getElementById("payAdvancePercent")?.addEventListener("input", (e) => {
    const raw = Number(e.currentTarget.value);
    if (!Number.isFinite(raw)) return;
    const clamped = Math.min(100, Math.max(1, Math.round(raw)));
    if (raw > 100) e.currentTarget.value = "100";
    syncAdvancePaymentUi(clamped);
    collectPaymentSettings();
    setUnsavedChanges(true);
  });

  document.querySelectorAll("#payAdvancePresets .pay-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = Number(btn.getAttribute("data-adv") || 100);
      const numInp = document.getElementById("payAdvancePercent");
      if (numInp) numInp.value = String(val);
      syncAdvancePaymentUi(val);
      collectPaymentSettings();
      setUnsavedChanges(true);
    });
  });

  ["payUpiId", "payPayeeName", "payQrUrl", "payRazorpayKeyId", "payRazorpayKeySecret", "payPhonepeClientId", "payPhonepeClientVersion", "payPhonepeClientSecret", "payNote"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => {
      collectPaymentSettings();
      setUnsavedChanges(true);
    });
  });

  ["payGatewayProvider", "payPhonepeEnv"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => {
      collectPaymentSettings();
      setUnsavedChanges(true);
    });
  });

  document.getElementById("payQrUploadBtn")?.addEventListener("click", () => {
    document.getElementById("payQrFileInput")?.click();
  });

  document.getElementById("payQrFileInput")?.addEventListener("change", async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file, file.name);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/media`, {
        method: "POST",
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
        body: formData,
      });
      if (!res.ok) throw new Error("Upload failed");
      const data = await res.json();
      const url = `${API_BASE_URL}${data.url}`;
      const qrInp = document.getElementById("payQrUrl");
      if (qrInp) qrInp.value = url;
      collectPaymentSettings();
      setUnsavedChanges(true);
      showToast("QR image uploaded — click Save Changes to save permanently.", "warning");
    } catch {
      showToast("QR upload failed. Please check server connection.", "error");
    } finally {
      e.target.value = "";
    }
  });

  function collectBookingAlerts() {
    const ba = ensureBookingAlerts();
    const waEl = document.getElementById("alertWaEnabled");
    const emEl = document.getElementById("alertEmailEnabled");
    const exEl = document.getElementById("alertExcelLinkInput");
    if (waEl) ba.whatsappEnabled = waEl.checked;
    if (emEl) ba.emailEnabled = emEl.checked;
    if (exEl) ba.excelLink = exEl.value.trim();
    const metaPhoneEl = document.getElementById("alertWaMetaPhoneId");
    const metaTokenEl = document.getElementById("alertWaMetaToken");
    const metaTplEl = document.getElementById("alertWaMetaTemplate");
    const metaLangEl = document.getElementById("alertWaMetaLang");
    if (metaPhoneEl) ba.metaPhoneId = metaPhoneEl.value.trim();
    if (metaTokenEl) {
      const tok = metaTokenEl.value.trim();
      if (tok) ba.metaToken = tok;
      else delete ba.metaToken;
    }
    if (metaTplEl) ba.metaTemplate = metaTplEl.value.trim() || "hello_world";
    if (metaLangEl) ba.metaLang = metaLangEl.value.trim() || "en_US";
  }

  document.getElementById("alertWaEnabled")?.addEventListener("change", () => {
    collectBookingAlerts();
    setUnsavedChanges(true);
  });
  document.getElementById("alertEmailEnabled")?.addEventListener("change", () => {
    collectBookingAlerts();
    setUnsavedChanges(true);
  });
  document.getElementById("alertExcelLinkInput")?.addEventListener("input", () => {
    collectBookingAlerts();
    setUnsavedChanges(true);
  });
  ["alertWaMetaPhoneId", "alertWaMetaToken", "alertWaMetaTemplate", "alertWaMetaLang"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => {
      collectBookingAlerts();
      setUnsavedChanges(true);
    });
  });

  document.getElementById("alertWaNewInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      document.getElementById("alertWaAddBtn")?.click();
    }
  });
  document.getElementById("alertEmailNewInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      document.getElementById("alertEmailAddBtn")?.click();
    }
  });

  document.getElementById("alertWaAddBtn")?.addEventListener("click", () => {
    const inp = document.getElementById("alertWaNewInput");
    const keyInp = document.getElementById("alertWaApiKeyInput");
    const val = (inp?.value || "").trim();
    const apiKey = (keyInp?.value || "").trim();
    if (!val) {
      showToast("Enter a WhatsApp number first.", "warning");
      return;
    }
    const ba = ensureBookingAlerts();
    ba.whatsappNumbers.push({ id: `wa-${Date.now()}`, number: val, apiKey, enabled: true });
    if (inp) inp.value = "";
    if (keyInp) keyInp.value = "";
    renderBookingAlertsEditor();
    renderPaymentSettingsEditor();
    updateSyncDefaultStatus();
    setUnsavedChanges(true);
  });

  document.getElementById("alertWaTestBtn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const ba = ensureBookingAlerts();
    const recipients = (ba.whatsappNumbers || [])
      .filter((item) => item && item.enabled !== false && String(item.number || "").trim())
      .map((item) => ({ number: String(item.number).trim(), apiKey: String(item.apiKey || "").trim() }));
    const typedNum = (document.getElementById("alertWaNewInput")?.value || "").trim();
    const typedKey = (document.getElementById("alertWaApiKeyInput")?.value || "").trim();
    if (!recipients.length && typedNum) {
      recipients.push({ number: typedNum, apiKey: typedKey });
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Sending...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/booking-alerts/test-whatsapp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify({
          recipients,
          metaPhoneId: (document.getElementById("alertWaMetaPhoneId")?.value || "").trim(),
          metaToken: (document.getElementById("alertWaMetaToken")?.value || "").trim(),
          metaTemplate: (document.getElementById("alertWaMetaTemplate")?.value || "").trim(),
          metaLang: (document.getElementById("alertWaMetaLang")?.value || "").trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Failed to send test WhatsApp.", "warning");
      } else {
        const toList = Array.isArray(data.sentTo) ? data.sentTo.join(", ") : "configured number";
        showToast(`Test WhatsApp sent to ${toList}`, "success");
      }
    } catch {
      showToast("Network error sending test WhatsApp.", "warning");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Send Test WhatsApp";
      }
    }
  });

  document.getElementById("alertEmailAddBtn")?.addEventListener("click", () => {
    const inp = document.getElementById("alertEmailNewInput");
    const val = (inp?.value || "").trim();
    if (!val || !val.includes("@")) {
      showToast("Enter a valid Mail ID first.", "warning");
      return;
    }
    const ba = ensureBookingAlerts();
    ba.emailIds.push({ id: `em-${Date.now()}`, email: val, enabled: true });
    if (inp) inp.value = "";
    renderBookingAlertsEditor();
    renderPaymentSettingsEditor();
    updateSyncDefaultStatus();
    setUnsavedChanges(true);
  });

  document.getElementById("alertEmailTestBtn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const ba = ensureBookingAlerts();
    const enabledEmails = (ba.emailIds || [])
      .filter((item) => item && item.enabled !== false && String(item.email || "").includes("@"))
      .map((item) => String(item.email).trim());
    const typed = (document.getElementById("alertEmailNewInput")?.value || "").trim();
    if (!enabledEmails.length && typed.includes("@")) {
      enabledEmails.push(typed);
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Sending...";
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/booking-alerts/test-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify({ emails: enabledEmails }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Failed to send test email.", "warning");
      } else {
        const toList = Array.isArray(data.sentTo) ? data.sentTo.join(", ") : "configured email";
        showToast(`Test email sent to ${toList}`, "success");
      }
    } catch (err) {
      showToast("Network error sending test email.", "warning");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Send Test Mail";
      }
    }
  });

  document.getElementById("alertExcelCopyFeedBtn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const val = document.getElementById("alertExcelFeedUrl")?.value || "";
    if (!val || !btn) return;
    try {
      await navigator.clipboard.writeText(val);
      btn.textContent = "Link Copied";
      btn.style.backgroundColor = "#166534";
      btn.style.color = "#ffffff";
      btn.style.borderColor = "#166534";
      setTimeout(() => {
        btn.textContent = "Copy Feed Link";
        btn.style.backgroundColor = "";
        btn.style.color = "";
        btn.style.borderColor = "";
      }, 2000);
    } catch {
      showToast("Copy failed — please copy manually.", "warning");
    }
  });

  document.getElementById("alertExcelOpenBtn")?.addEventListener("click", () => {
    const url = (document.getElementById("alertExcelLinkInput")?.value || "").trim();
    if (!url) {
      showToast("Paste your Excel / Google Sheet link first.", "warning");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  });

  document.getElementById("alertExcelDownloadBtn")?.addEventListener("click", async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/bookings/export.csv`, {
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
      });
      if (!res.ok) {
        showToast("Unable to download bookings CSV.", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kpmtourism-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      showToast("Network error while downloading Excel CSV.", "error");
    }
  });

  let ebSelectedAddons = new Map();

  function parseRupeeInt(str) {
    const m = String(str || "").replace(/,/g, "").match(/\d+/);
    return m ? Number(m[0]) : 0;
  }

  function formatRupeeVal(n) {
    return `₹ ${Math.max(0, Number(n || 0)).toLocaleString("en-IN")}`;
  }

  function getRoomsListForEdit() {
    return Array.isArray(siteData.residency?.roomOptions) && siteData.residency.roomOptions.length
      ? siteData.residency.roomOptions
      : DEFAULT_SITE_DATA.residency.roomOptions;
  }

  function syncEditBookingDynamicUI() {
    const rooms = getRoomsListForEdit();
    const roomSel = document.getElementById("ebRoom");
    const acSel = document.getElementById("ebAc");
    const guestsInp = document.getElementById("ebGuests");
    const guestsLbl = document.getElementById("ebGuestsLabel");
    const checkInInp = document.getElementById("ebCheckIn");
    const checkOutInp = document.getElementById("ebCheckOut");
    const totalInp = document.getElementById("ebTotal");
    const addonsBox = document.getElementById("ebAddonsContainer");
    const availNote = document.getElementById("ebAvailNote");

    const room = rooms.find((r) => r.id === roomSel?.value) || rooms[0];
    if (!room) return;

    // 1. AC / Non-AC options based on room availability
    const acOk = room.acAvailable !== false;
    const nonAcOk = room.nonAcAvailable !== false;
    const prevAc = acSel.value;
    const acOpts = [];
    if (acOk) acOpts.push(`<option value="AC">AC (${escapeAttr(room.acPrice || "₹ 1,800")})</option>`);
    if (nonAcOk) acOpts.push(`<option value="Non-AC">Non-AC (${escapeAttr(room.nonAcPrice || "₹ 1,200")})</option>`);
    if (!acOpts.length) acOpts.push(`<option value="AC">Standard</option>`);
    acSel.innerHTML = acOpts.join("");
    if ([...acSel.options].some((o) => o.value === prevAc)) acSel.value = prevAc;

    // 2. Check-in / Check-out nights & availability warning
    const inVal = checkInInp.value;
    if (inVal) {
      if (!checkOutInp.value || checkOutInp.value < inVal) checkOutInp.value = inVal;
    }
    const inTextEl = document.getElementById("ebCheckInText");
    const outTextEl = document.getElementById("ebCheckOutText");
    if (inTextEl) inTextEl.textContent = checkInInp.value || "Select Check-in";
    if (outTextEl) outTextEl.textContent = checkOutInp.value || "Select Check-out";
    const nights = (/^\d{4}-\d{2}-\d{2}$/.test(checkInInp.value) && /^\d{4}-\d{2}-\d{2}$/.test(checkOutInp.value))
      ? Math.max(1, Math.round((new Date(checkOutInp.value) - new Date(checkInInp.value)) / 86400000))
      : 1;

    // Check if room is unavailable or booked by another active booking on these nights
    const editId = Number(document.getElementById("adminEditBookingModal")?.dataset.bookingId || 0);
    const conflictBooking = cachedBookings.find((other) => {
      if (Number(other.id) === editId) return false;
      if (String(other.bookingType || "").toUpperCase() !== "RESIDENCY") return false;
      if (["Cancelled", "Completed"].includes(other.status)) return false;
      if (String(other.roomId || "").toLowerCase() !== String(room.id || "").toLowerCase()) return false;
      const op = parseBookingGuestNotes(other.notes);
      const oIn = other.preferredDate;
      const oNights = op.days || 1;
      for (let i = 0; i < nights; i++) {
        const dStr = addDaysIso(inVal, i);
        for (let j = 0; j < oNights; j++) {
          if (dStr === addDaysIso(oIn, j)) return true;
        }
      }
      return false;
    });
    if (availNote) availNote.hidden = true;

    // 3. Add-ons applicable to this room
    const masterAddons = Array.isArray(siteData.residency?.roomAddons) ? siteData.residency.roomAddons : [];
    const appAddons = masterAddons.filter((a) => !Array.isArray(a.roomIds) || a.roomIds.includes(room.id));
    addonsBox.innerHTML = appAddons.length
      ? appAddons
          .map((a) => {
            const isSel = ebSelectedAddons.has(a.id);
            const qty = ebSelectedAddons.get(a.id) || 1;
            const maxQ = a.limitEnabled ? Math.max(1, Number(a.maxCount || 1)) : 1;
            const pLabel = a.pricingType === "variable" ? "As per order" : formatRupeeVal(Number(a.price || 0) * qty * nights);
            return `
              <div class="eb-addon-row">
                <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
                  <input type="checkbox" data-eba-cb="${escapeAttr(a.id)}" ${isSel ? "checked" : ""} />
                  <span>${escapeAttr(a.label)}</span>
                </label>
                <span style="display:inline-flex; align-items:center; gap:8px;">
                  ${isSel && a.limitEnabled ? `
                    <span class="eb-addon-stepper">
                      <button type="button" data-eba-minus="${escapeAttr(a.id)}">−</button>
                      <span>${qty}</span>
                      <button type="button" data-eba-plus="${escapeAttr(a.id)}" ${qty >= maxQ ? "disabled" : ""}>+</button>
                    </span>
                  ` : ""}
                  <span class="helper-text" style="font-size:12px;">${pLabel}</span>
                </span>
              </div>
            `;
          })
          .join("")
      : `<span class="helper-text">No add-ons for this room.</span>`;

    addonsBox.querySelectorAll("[data-eba-cb]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const aid = cb.dataset.ebaCb;
        if (cb.checked) ebSelectedAddons.set(aid, 1);
        else ebSelectedAddons.delete(aid);
        syncEditBookingDynamicUI();
      });
    });
    addonsBox.querySelectorAll("[data-eba-minus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const aid = btn.dataset.ebaMinus;
        const cur = ebSelectedAddons.get(aid) || 1;
        if (cur > 1) ebSelectedAddons.set(aid, cur - 1);
        syncEditBookingDynamicUI();
      });
    });
    addonsBox.querySelectorAll("[data-eba-plus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const aid = btn.dataset.ebaPlus;
        const a = appAddons.find((x) => x.id === aid);
        const maxQ = a?.limitEnabled ? Math.max(1, Number(a.maxCount || 1)) : 1;
        const cur = ebSelectedAddons.get(aid) || 1;
        ebSelectedAddons.set(aid, Math.min(maxQ, cur + 1));
        syncEditBookingDynamicUI();
      });
    });

    // 4. Guests max limit = Allowed Guests + Extra Bed Limit
    const limitOn = room.guestLimitEnabled !== false;
    const baseCap = limitOn ? Math.max(1, Number(String(room.capacity || "2").match(/\d+/)?.[0] || 2)) : 30;
    const bedAddon = appAddons.find((a) => a.id === "addon-bed" || /\bbed\b/i.test(a.label || ""));
    const bedMax = bedAddon ? (bedAddon.limitEnabled ? Math.max(1, Number(bedAddon.maxCount || 1)) : 1) : 0;
    const maxGuests = limitOn ? baseCap + bedMax : 30;
    guestsInp.min = "1";
    guestsInp.max = String(maxGuests);
    if (Number(guestsInp.value || 1) > maxGuests) guestsInp.value = String(maxGuests);
    if (guestsLbl) guestsLbl.textContent = limitOn ? `Guests (Max ${maxGuests})` : "Guests";

    // 5. Auto-calculate Estimated Amount (read-only)
    const unitRoomPrice = acSel.value === "Non-AC" ? parseRupeeInt(room.nonAcPrice) : parseRupeeInt(room.acPrice);
    let addonSum = 0;
    let hasVarAddon = false;
    appAddons.forEach((a) => {
      if (ebSelectedAddons.has(a.id)) {
        if (a.pricingType === "variable") hasVarAddon = true;
        else addonSum += Number(a.price || 0) * (ebSelectedAddons.get(a.id) || 1) * nights;
      }
    });
    const totalAmount = unitRoomPrice * nights + addonSum;
    totalInp.value = `${formatRupeeVal(totalAmount)}${hasVarAddon ? " + Variable Add-ons" : ""}`;
  }

  function openEditBookingModal(id) {
    const b = cachedBookings.find((x) => Number(x.id) === id);
    if (!b) return;
    const modal = document.getElementById("adminEditBookingModal");
    if (!modal) return;
    modal.dataset.bookingId = String(id);
    const parsed = parseBookingGuestNotes(b.notes);

    const rooms = getRoomsListForEdit();
    const roomSel = document.getElementById("ebRoom");
    roomSel.innerHTML = rooms.map((r) => `<option value="${escapeAttr(r.id)}">${escapeAttr(r.name || r.id)}</option>`).join("");
    const matchedRoom = rooms.find((r) => r.id === b.roomId || (r.name && r.name === b.roomName)) || rooms[0];
    if (matchedRoom) roomSel.value = matchedRoom.id;

    document.getElementById("ebName").value = b.customerName || "";
    document.getElementById("ebPhone").value = b.phone || "";
    document.getElementById("ebAc").value = b.acMode === "Non-AC" ? "Non-AC" : "AC";
    document.getElementById("ebCheckIn").value = b.preferredDate || "";
    const days = parsed.days || 1;
    document.getElementById("ebCheckOut").value = parsed.checkOut || (b.preferredDate ? addDaysIso(b.preferredDate, days) : "");
    document.getElementById("ebGuests").value = String(b.guestCount || 1);
    document.getElementById("ebStatus").value = b.status || "Confirmed";

    // Pre-populate selected add-ons from booking's addons string
    ebSelectedAddons = new Map();
    const masterAddons = Array.isArray(siteData.residency?.roomAddons) ? siteData.residency.roomAddons : [];
    String(b.addons || "").split(",").map((s) => s.trim()).filter(Boolean).forEach((tok) => {
      const m = tok.match(/^(.+?)\s*(?:\((\d+)×\))?$/);
      if (!m) return;
      const lbl = m[1].trim().toLowerCase();
      const qty = m[2] ? Math.max(1, Number(m[2])) : 1;
      const found = masterAddons.find((a) => (a.label || "").trim().toLowerCase() === lbl);
      if (found) ebSelectedAddons.set(found.id, qty);
    });

    syncEditBookingDynamicUI();
    modal.hidden = false;
  }

  let ebCalView = { in: null, out: null };

  function getEbRoomBookedSet(roomId, excludeBookingId) {
    const set = new Set();
    cachedBookings.forEach((other) => {
      if (Number(other.id) === excludeBookingId) return;
      if (String(other.bookingType || "").toUpperCase() !== "RESIDENCY") return;
      if (["Cancelled", "Completed"].includes(other.status)) return;
      if (String(other.roomId || "").toLowerCase() !== String(roomId || "").toLowerCase()) return;
      const op = parseBookingGuestNotes(other.notes);
      const oIn = other.preferredDate;
      const oNights = op.days || 1;
      for (let j = 0; j < oNights; j++) {
        if (oIn) set.add(addDaysIso(oIn, j));
      }
    });
    return set;
  }

  function renderEbCalPopover(mode) {
    const pop = document.getElementById(mode === "out" ? "ebCheckOutCal" : "ebCheckInCal");
    if (!pop) return;
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const checkIn = document.getElementById("ebCheckIn").value || todayIso;
    const checkOut = document.getElementById("ebCheckOut").value || checkIn;
    const minSelectableIso = mode === "out" ? checkIn : todayIso;
    const minParts = minSelectableIso.split("-").map(Number);
    const minYear = minParts[0];
    const minMonth = minParts[1] - 1;

    if (!ebCalView[mode]) {
      const targetIso = mode === "out" ? checkOut : checkIn;
      const p = targetIso.split("-").map(Number);
      ebCalView[mode] = { year: p[0] || minYear, month: (p[1] ? p[1] - 1 : minMonth) };
    }
    const viewObj = ebCalView[mode];
    if (viewObj.year < minYear || (viewObj.year === minYear && viewObj.month < minMonth)) {
      viewObj.year = minYear;
      viewObj.month = minMonth;
    }
    const { year, month } = viewObj;
    const isPrevBlocked = year < minYear || (year === minYear && month <= minMonth);
    const monthTitle = new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const roomId = document.getElementById("ebRoom")?.value || "";
    const editId = Number(document.getElementById("adminEditBookingModal")?.dataset.bookingId || 0);
    const rooms = getRoomsListForEdit();
    const room = rooms.find((r) => r.id === roomId) || rooms[0];
    const isFullLocked = room?.availability === "Unavailable";
    const bookedDates = getEbRoomBookedSet(roomId, editId);

    const hasConflict = (startIso, endInclusiveIso) => {
      if (isFullLocked) return true;
      let cur = startIso;
      for (let g = 0; g < 60 && cur <= endInclusiveIso; g++) {
        if (bookedDates.has(cur)) return true;
        cur = addDaysIso(cur, 1);
      }
      return false;
    };

    const cells = [];
    for (let e = 0; e < firstDow; e++) cells.push(`<div class="eb-cal-day is-empty"></div>`);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isPast = iso < minSelectableIso;
      const isBooked = isFullLocked || bookedDates.has(iso);
      const isConflict = mode === "out" && !isPast && hasConflict(checkIn, iso);
      const isBlocked = isPast || (mode === "in" && isBooked);
      const isSel = mode === "in" ? iso === checkIn : iso === checkOut;
      const cls = ["eb-cal-day", isPast ? "is-past" : "", isBooked && !isPast ? "is-booked" : "", isConflict ? "is-range-blocked" : "", isSel ? "is-selected" : ""].filter(Boolean).join(" ");
      cells.push(`<button type="button" class="${cls}" data-ebcal-day="${iso}" ${isBlocked ? "disabled" : ""}>${d}</button>`);
    }

    pop.innerHTML = `
      <div class="eb-cal-head">
        <button type="button" class="eb-cal-nav-btn" data-ebcal-prev ${isPrevBlocked ? "disabled" : ""}>‹</button>
        <span class="eb-cal-title">${escapeAttr(monthTitle)}</span>
        <button type="button" class="eb-cal-nav-btn" data-ebcal-next>›</button>
      </div>
      <div class="eb-cal-grid">
        <div class="eb-cal-dow">S</div><div class="eb-cal-dow">M</div><div class="eb-cal-dow">T</div>
        <div class="eb-cal-dow">W</div><div class="eb-cal-dow">T</div><div class="eb-cal-dow">F</div><div class="eb-cal-dow">S</div>
        ${cells.join("")}
      </div>
    `;

    const applyRange = (endIso) => {
      pop.querySelectorAll("[data-ebcal-day]").forEach((btn) => btn.classList.remove("range-hover-ok", "range-hover-conflict"));
      if (mode !== "out" || !endIso || endIso < checkIn) return;
      const cls = hasConflict(checkIn, endIso) ? "range-hover-conflict" : "range-hover-ok";
      pop.querySelectorAll("[data-ebcal-day]").forEach((btn) => {
        const dIso = btn.dataset.ebcalDay;
        if (dIso >= checkIn && dIso <= endIso) btn.classList.add(cls);
      });
    };
    if (mode === "out" && checkOut >= checkIn) applyRange(checkOut);

    pop.querySelector("[data-ebcal-prev]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isPrevBlocked) return;
      viewObj.month -= 1;
      if (viewObj.month < 0) { viewObj.month = 11; viewObj.year -= 1; }
      renderEbCalPopover(mode);
    });
    pop.querySelector("[data-ebcal-next]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      viewObj.month += 1;
      if (viewObj.month > 11) { viewObj.month = 0; viewObj.year += 1; }
      renderEbCalPopover(mode);
    });

    const grid = pop.querySelector(".eb-cal-grid");
    if (mode === "out" && grid) {
      grid.addEventListener("mouseleave", () => applyRange(checkOut));
    }

    pop.querySelectorAll("[data-ebcal-day]:not(:disabled)").forEach((btn) => {
      if (mode === "out") {
        btn.addEventListener("mouseenter", () => applyRange(btn.dataset.ebcalDay));
      }
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const picked = btn.dataset.ebcalDay;
        if (picked < minSelectableIso) return;
        if (mode === "in" && (isFullLocked || bookedDates.has(picked))) return;
        if (mode === "out" && hasConflict(checkIn, picked)) return;
        if (mode === "in") {
          document.getElementById("ebCheckIn").value = picked;
          if (!document.getElementById("ebCheckOut").value || document.getElementById("ebCheckOut").value < picked) {
            document.getElementById("ebCheckOut").value = picked;
          }
        } else {
          document.getElementById("ebCheckOut").value = picked;
        }
        pop.hidden = true;
        syncEditBookingDynamicUI();
      });
    });
  }

  document.getElementById("ebCheckInField")?.addEventListener("click", (e) => {
    if (e.target.closest("#ebCheckInCal")) return;
    e.stopPropagation();
    const pop = document.getElementById("ebCheckInCal");
    const other = document.getElementById("ebCheckOutCal");
    if (other) other.hidden = true;
    if (!pop) return;
    const willOpen = pop.hidden;
    if (willOpen) {
      ebCalView.in = null;
      renderEbCalPopover("in");
    }
    pop.hidden = !willOpen;
  });

  document.getElementById("ebCheckOutField")?.addEventListener("click", (e) => {
    if (e.target.closest("#ebCheckOutCal")) return;
    e.stopPropagation();
    const pop = document.getElementById("ebCheckOutCal");
    const other = document.getElementById("ebCheckInCal");
    if (other) other.hidden = true;
    if (!pop) return;
    const willOpen = pop.hidden;
    if (willOpen) {
      ebCalView.out = null;
      renderEbCalPopover("out");
    }
    pop.hidden = !willOpen;
  });

  document.addEventListener("click", (e) => {
    const inPop = document.getElementById("ebCheckInCal");
    const outPop = document.getElementById("ebCheckOutCal");
    if (inPop && !inPop.hidden && !e.target.closest("#ebCheckInField")) inPop.hidden = true;
    if (outPop && !outPop.hidden && !e.target.closest("#ebCheckOutField")) outPop.hidden = true;
  });

  ["ebRoom", "ebAc"].forEach((eid) => {
    document.getElementById(eid)?.addEventListener("change", syncEditBookingDynamicUI);
  });

  const closeEditBookingModal = () => {
    const m = document.getElementById("adminEditBookingModal");
    if (m) m.hidden = true;
  };
  document.getElementById("adminEditBookingCloseBtn")?.addEventListener("click", closeEditBookingModal);
  document.getElementById("adminEditBookingCancelBtn")?.addEventListener("click", closeEditBookingModal);
  document.getElementById("adminEditBookingSaveBtn")?.addEventListener("click", async () => {
    const modal = document.getElementById("adminEditBookingModal");
    const id = Number(modal?.dataset.bookingId || 0);
    const b = cachedBookings.find((x) => Number(x.id) === id);
    if (!b) return;
    const rooms = getRoomsListForEdit();
    const room = rooms.find((r) => r.id === document.getElementById("ebRoom").value) || rooms[0];
    const parsed = parseBookingGuestNotes(b.notes);
    const checkIn = document.getElementById("ebCheckIn").value.trim();
    const checkOut = document.getElementById("ebCheckOut").value.trim();
    let days = 1;
    if (/^\d{4}-\d{2}-\d{2}$/.test(checkIn) && /^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
      const diff = Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000);
      if (diff >= 1) days = diff;
    }
    parsed.days = days;
    parsed.checkOut = checkOut || (checkIn ? addDaysIso(checkIn, days) : "");

    const masterAddons = Array.isArray(siteData.residency?.roomAddons) ? siteData.residency.roomAddons : [];
    const appAddons = masterAddons.filter((a) => !Array.isArray(a.roomIds) || a.roomIds.includes(room?.id));
    const addonLabels = appAddons
      .filter((a) => ebSelectedAddons.has(a.id))
      .map((a) => {
        const qty = ebSelectedAddons.get(a.id) || 1;
        return a.limitEnabled && qty > 1 ? `${a.label} (${qty}×)` : a.label;
      });
    const updatedNotes = rebuildBookingGuestNotes(parsed, parsed.guests);

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/bookings/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify({
          customerName: document.getElementById("ebName").value.trim(),
          phone: document.getElementById("ebPhone").value.trim(),
          roomId: room?.id || b.roomId,
          roomName: room?.name || b.roomName,
          acMode: document.getElementById("ebAc").value,
          preferredDate: checkIn,
          guestCount: Math.max(1, Math.min(Number(document.getElementById("ebGuests").max || 30), Number(document.getElementById("ebGuests").value || 1))),
          estimatedTotal: document.getElementById("ebTotal").value.trim(),
          addons: addonLabels.join(", "),
          status: document.getElementById("ebStatus").value,
          notes: updatedNotes,
        }),
      });
      if (!res.ok) {
        showToast("Failed to update booking.", "error");
        return;
      }
      closeEditBookingModal();
      showToast("Booking updated!");
      await loadBookings();
    } catch {
      showToast("Network error updating booking.", "error");
    }
  });

  document.getElementById("alertPdfDownloadBtn")?.addEventListener("click", async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/bookings/export.pdf`, {
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
      });
      if (!res.ok) {
        showToast("Unable to download bookings PDF.", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kpmtourism-bookings-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      showToast("Network error while downloading PDF.", "error");
    }
  });
});
