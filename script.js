document.addEventListener("DOMContentLoaded", async () => {
  // Always start at the very top of the page on load
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  window.scrollTo(0, 0);

  // Intro Splash Animation: centered big logo on white -> glides to top-left header logo
  const introSplash = document.getElementById("introSplash");
  const introLogo = document.getElementById("introSplashLogo");
  const introTagline = document.getElementById("introSplashTagline");
  const fogCanvas = document.getElementById("introFogCanvas");
  const headerLogo = document.querySelector(".logo-link .logo-img");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let introDonePromise = Promise.resolve();
  if (introSplash && introLogo && headerLogo && !prefersReducedMotion) {
    document.body.classList.add("intro-running");
    let resolveIntroDone = () => {};
    introDonePromise = new Promise((res) => { resolveIntroDone = res; });

    // Lightweight GPU-friendly fog burst using a single pre-rendered sprite stamp
    let fogRunning = true;
    const particles = [];
    const ctx = fogCanvas?.getContext("2d");

    function spawnFogBurst() {
      if (!fogCanvas || !ctx) return;
      const canvasRect = fogCanvas.getBoundingClientRect();
      fogCanvas.width = canvasRect.width || window.innerWidth;
      fogCanvas.height = canvasRect.height || window.innerHeight;

      const isMobile = window.innerWidth <= 768;
      const logoRect = introLogo.getBoundingClientRect();
      const cx = (logoRect.left + logoRect.width / 2) - canvasRect.left;
      const cy = (logoRect.top + logoRect.height / 2) - canvasRect.top;
      const rx = Math.max(logoRect.width * 0.42, isMobile ? 90 : 160);
      const ry = Math.max(logoRect.height * 0.38, isMobile ? 60 : 100);

      // Pre-render 1 soft dust puff sprite instead of 85 gradients per frame
      const stamp = document.createElement("canvas");
      stamp.width = 128;
      stamp.height = 128;
      const sctx = stamp.getContext("2d");
      const g = sctx.createRadialGradient(64, 64, 6, 64, 64, 64);
      g.addColorStop(0, "rgba(135, 108, 86, 0.38)");
      g.addColorStop(0.55, "rgba(135, 108, 86, 0.16)");
      g.addColorStop(1, "rgba(135, 108, 86, 0)");
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, 128, 128);

      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
        const speed = isMobile ? 2.0 + Math.random() * 3.0 : 3.2 + Math.random() * 5.0;
        particles.push({
          x: cx + Math.cos(angle) * rx * 0.75,
          y: cy + Math.sin(angle) * ry * 0.75,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.75,
          size: isMobile ? 70 + Math.random() * 60 : 110 + Math.random() * 100,
          growth: isMobile ? 1.4 : 2.2,
          life: 0,
          maxLife: 44 + Math.random() * 20,
        });
      }

      function renderFog() {
        if (!fogRunning) return;
        ctx.clearRect(0, 0, fogCanvas.width, fogCanvas.height);
        let alive = 0;
        for (const pt of particles) {
          pt.life += 1;
          if (pt.life >= pt.maxLife) continue;
          alive++;
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vx *= 0.94;
          pt.vy *= 0.94;
          pt.size += pt.growth;

          const t = pt.life / pt.maxLife;
          const fade = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
          ctx.globalAlpha = Math.max(0, fade);
          ctx.drawImage(stamp, pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        }
        ctx.globalAlpha = 1;
        if (alive > 0) requestAnimationFrame(renderFog);
      }
      requestAnimationFrame(renderFog);
    }

    const startAnimation = () => {
      introLogo.style.transition = "none";
      void introLogo.offsetWidth;
      const startRect = introLogo.getBoundingClientRect();
      const targetRect = headerLogo.getBoundingClientRect();

      const dx = (targetRect.left + targetRect.width / 2) - (startRect.left + startRect.width / 2);
      const dy = (targetRect.top + targetRect.height / 2) - (startRect.top + startRect.height / 2);
      const targetScale = startRect.width > 0 ? targetRect.width / startRect.width : 0.2;

      const duration = 800;
      const startTime = performance.now();

      function tick(now) {
        const raw = Math.min(1, (now - startTime) / duration);
        const p = 1 - Math.pow(1 - raw, 3);

        introLogo.style.transform = `translate(calc(-50% + ${dx * p}px), calc(-50% + ${dy * p}px)) scale(${1 + (targetScale - 1) * p})`;
        introSplash.style.backgroundColor = `rgba(255, 255, 255, ${1 - p})`;
        if (introTagline) introTagline.style.opacity = String(1 - p);
        if (fogCanvas) fogCanvas.style.opacity = String(1 - p);

        if (raw < 1) {
          requestAnimationFrame(tick);
        } else {
          fogRunning = false;
          document.body.classList.remove("intro-running");
          introSplash.remove();
          resolveIntroDone();
        }
      }

      introSplash.style.pointerEvents = "none";
      requestAnimationFrame(tick);
    };

    const runIntro = async () => {
      try { if (introLogo.decode) await introLogo.decode(); } catch {}
      requestAnimationFrame(() => {
        introLogo.classList.add("zoomed-in");
        setTimeout(() => {
          spawnFogBurst();
          introTagline?.classList.add("expand");
        }, 200);
      });
      setTimeout(startAnimation, 820);
    };
    runIntro();
  } else if (introSplash) {
    introSplash.remove();
  }

  function normalizeSiteData(raw) {
    const data = raw && typeof raw === "object" ? raw : structuredClone(DEFAULT_SITE_DATA);
    if (!data.residency || typeof data.residency !== "object") {
      data.residency = structuredClone(DEFAULT_SITE_DATA.residency);
    }

    // Replace bracketed placeholder strings with clean sample content ONLY if still in unedited placeholder state
    if (!data.darshan?.price || data.darshan.price.includes("[Price]")) {
      data.darshan = { ...DEFAULT_SITE_DATA.darshan, ...(data.darshan || {}), price: DEFAULT_SITE_DATA.darshan.price };
    }
    if (Array.isArray(data.packages)) {
      data.packages = data.packages.map((p, idx) => {
        const defPkg = DEFAULT_SITE_DATA.packages[idx];
        if (defPkg && (!p.price || p.price.includes("[Price]"))) {
          return { ...p, price: defPkg.price };
        }
        return p;
      });
    }
    if (!data.contact || typeof data.contact !== "object") {
      data.contact = { ...DEFAULT_SITE_DATA.contact };
    } else if (String(data.contact.phone || "").includes("[Phone")) {
      data.contact = {
        ...DEFAULT_SITE_DATA.contact,
        ...Object.fromEntries(
          Object.entries(data.contact).filter(([, v]) => (typeof v === "string" ? !v.includes("[") : v != null))
        ),
      };
    }

    const defaultRooms = DEFAULT_SITE_DATA.residency.roomOptions;
    if (!Array.isArray(data.residency.roomOptions)) {
      data.residency.roomOptions = structuredClone(defaultRooms);
    } else {
      data.residency.roomOptions = data.residency.roomOptions.map((r, idx) => {
        const fallback = defaultRooms[idx] || defaultRooms[0];
        return {
          ...fallback,
          ...r,
          benefits: Array.isArray(r.benefits) ? r.benefits : fallback.benefits,
          complimentary: Array.isArray(r.complimentary) ? r.complimentary : fallback.complimentary,
          photos: Array.isArray(r.photos) ? r.photos : fallback.photos,
          availability: r.availability || fallback.availability || "Available",
        };
      });
    }
    return data;
  }

  const fetchedSiteData = await fetchSiteDataFromApi();
  let siteData = normalizeSiteData(fetchedSiteData);
  let roomAddons = Array.isArray(siteData.residency.roomAddons)
    ? siteData.residency.roomAddons
    : DEFAULT_SITE_DATA.residency.roomAddons;

  let activeCategory = "residency";
  let selectedRoomIndex = 0;
  let selectedRoomCount = 1;
  let targetRoomCount = 1;
  let selectedGuestCount = 2;
  let selectedBookingRoomIds = new Set();
  let selectedBookingRoomOrder = [];
  function getTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function addDaysToIso(iso, days = 1) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return getTodayIso();
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + Number(days ?? 1));
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  function diffNights(inIso, outIso) {
    if (!inIso || !outIso) return 1;
    const diff = Math.round((new Date(outIso) - new Date(inIso)) / 86400000);
    return Math.max(0, diff || 0);
  }

  let selectedCheckDate = getTodayIso();
  let selectedCheckOutDate = selectedCheckDate;
  let selectedAcMode = "ac";
  let currentMediaIndex = 0;
  let pendingBookingType = "TOUR";
  let pendingRoomCount = 1;
  let pendingRoomId = "";
  let pendingBookingMeta = {};
  const selectedAddons = new Set();
  const addonQuantities = new Map();

  function getAddonMax(addon) {
    return Math.max(1, Number(addon.maxCount || 1));
  }

  function getAddonQty(addon) {
    if (!addon.limitEnabled) return 1;
    const raw = addonQuantities.get(addon.id) || 1;
    return Math.min(getAddonMax(addon), Math.max(1, raw));
  }

  // Elements
  const tabButtons = document.querySelectorAll(".category-tab");
  const panelResidency = document.getElementById("panel-residency");
  const panelTours = document.getElementById("panel-tours");

  const heroEyebrow = document.getElementById("heroEyebrow");
  const heroTitle = document.getElementById("heroTitle");
  const heroSubtitle = document.getElementById("heroSubtitle");
  const heroCtaBtn = document.getElementById("heroCtaBtn");
  const heroCtaText = document.getElementById("heroCtaText");

  const residencyFormCardEl = document.getElementById("residencyFormCard");
  const roomPhotoImgEl = document.getElementById("roomPhotoImg");
  const roomVideoEl = document.getElementById("roomVideoEl");
  const roomPhotoTitleEl = document.getElementById("roomPhotoTitle");
  const roomPhotoCounterEl = document.getElementById("roomPhotoCounter");
  const roomPhotoPrevBtn = document.getElementById("roomPhotoPrev");
  const roomPhotoNextBtn = document.getElementById("roomPhotoNext");

  const tourAccordionListEl = document.getElementById("tourAccordionList");
  const tourPhotoImgEl = document.getElementById("tourPhotoImg");
  const tourVideoEl = document.getElementById("tourVideoEl");
  const tourPhotoTitleEl = document.getElementById("tourPhotoTitle");
  const tourPhotoCounterEl = document.getElementById("tourPhotoCounter");
  const tourPhotoPrevBtn = document.getElementById("tourPhotoPrev");
  const tourPhotoNextBtn = document.getElementById("tourPhotoNext");
  const tourDurationBadgeEl = document.getElementById("tourDurationBadge");
  const tourCoveredTemplesEl = document.getElementById("tourCoveredTemples");
  const tourBreakdownListEl = document.getElementById("tourBreakdownList");
  const tourSelectedPriceEl = document.getElementById("tourSelectedPrice");
  const tourSelectedMetaEl = document.getElementById("tourSelectedMeta");
  const bookTourBtn = document.getElementById("bookTourBtn");
  const darshanDetailsEl = document.getElementById("darshanDetails");
  const facilitiesGridEl = document.getElementById("facilitiesGrid");
  const footerContactEl = document.getElementById("footerContact");

  let selectedTourIndex = -1; // -1 = no package selected until user chooses one
  let expandedTourIndex = -1; // -1 = all collapsed by default
  let currentTourPhotoIndex = 0;
  let tourAutoTimer = null;
  let selectedSilkSaree = false;
  const selectedCustomTemples = new Set();

  function getSilkSareeConfig() {
    const cfg = siteData.silkSareeOption || {};
    const defaultPerks = ["Original Kanchipuram Pattu", "Trusted Weaver Showrooms", "Special Guest Discount"];
    const perks = Array.isArray(cfg.perks)
      ? cfg.perks.map((x) => String(x || "").trim()).filter(Boolean)
      : defaultPerks;
    return {
      enabled: cfg.enabled !== false,
      title: (cfg.title || "").trim() || "Kanchipuram Silk Saree Shopping",
      subtitle: (cfg.subtitle || "").trim() || "Guided visit to authentic Kanchipuram handloom silk weavers.",
      price: Math.max(0, Number(cfg.price || 0)),
      contactPhone: (cfg.contactPhone || "").trim() || (siteData.contact?.phone || "").trim() || "+91 82482 55624",
      perks,
    };
  }

  // Modal elements
  const modal = document.getElementById("bookingModal");
  const modalCloseBtn = document.getElementById("modalCloseBtn");
  const modalDoneBtn = document.getElementById("modalDoneBtn");
  const bookingForm = document.getElementById("bookingForm");
  const bookingExperience = document.getElementById("bookingExperience");
  const modalSuccess = document.getElementById("modalSuccess");
  const planCustomTripBtn = document.getElementById("planCustomTripBtn");

  let modalPrimaryGuestIdx = 0;
  let modalGuestsState = [];

  function showUserCenterAlert(message, title = "Notice") {
    const alertModal = document.getElementById("userCenterAlertModal");
    const titleEl = document.getElementById("userCenterAlertTitle");
    const msgEl = document.getElementById("userCenterAlertMessage");
    const okBtn = document.getElementById("userCenterAlertOkBtn");
    if (!alertModal || !msgEl) {
      alert(message);
      return;
    }
    if (titleEl) titleEl.textContent = title;
    msgEl.textContent = message;
    alertModal.hidden = false;
    if (okBtn) {
      okBtn.onclick = () => {
        alertModal.hidden = true;
      };
    }
    alertModal.onclick = (e) => {
      if (e.target === alertModal) alertModal.hidden = true;
    };
  }

  let aadhaarCropState = null;
  let aadhaarCropBound = false;
  const AADHAAR_TARGET_W = 1000;
  const AADHAAR_TARGET_H = 630;
  const AADHAAR_TARGET_RATIO = AADHAAR_TARGET_W / AADHAAR_TARGET_H;

  let tesseractLoadPromise = null;
  function loadTesseractJs() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      s.async = true;
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => reject(new Error("OCR library unavailable"));
      document.head.appendChild(s);
    });
    return tesseractLoadPromise;
  }

  function matchGovtIdOcrText(rawText, idType) {
    const t = String(rawText || "").toUpperCase().replace(/\s+/g, " ");
    const compact = t.replace(/[^A-Z0-9]/g, "");
    const hasAadhaar = /AADHAAR|UIDAI|UNIQUE IDENTIFICATION|MERA AADHAAR|YOUR AADHAAR|\b\d{4}\s?\d{4}\s?\d{4}\b/.test(t);
    const hasDl = /DRIVING LICEN|INDIAN UNION DRIVING|MOTOR VEHICLE|TRANSPORT|DL\s*NO|\b[A-Z]{2}\d{2}\s?\d{4}\d{7}\b/.test(t)
      || /[A-Z]{2}\d{13,14}/.test(compact);
    const hasVoter = /ELECTION COMMISSION|ELECTOR|IDENTITY CARD|EPIC|\b[A-Z]{3}\d{7}\b/.test(t);
    const hasPassport = /PASSPORT|REPUBLIC OF INDIA|MINISTRY OF EXTERNAL|P<IND|\b[A-Z]\d{7}\b/.test(t);

    if (idType === "Aadhaar") {
      if (hasAadhaar) return { valid: true };
      if (hasDl || hasVoter || hasPassport) {
        return { valid: false, reason: "This image looks like a different ID card, not an Aadhaar Card." };
      }
      return { valid: false, reason: "The uploaded photo does not appear to be a valid Aadhaar Card. Please upload a clear Aadhaar Card photo." };
    }
    if (idType === "Driving License") {
      if (hasDl) return { valid: true };
      if (hasAadhaar || hasVoter || hasPassport) {
        return { valid: false, reason: "This image looks like a different ID card, not a Driving License." };
      }
      return { valid: false, reason: "The uploaded photo does not appear to be a valid Driving License. Please upload a clear Driving License photo." };
    }
    if (idType === "Voter ID") {
      if (hasVoter) return { valid: true };
      if (hasAadhaar || hasDl || hasPassport) {
        return { valid: false, reason: "This image looks like a different ID card, not a Voter ID." };
      }
      return { valid: false, reason: "The uploaded photo does not appear to be a valid Voter ID. Please upload a clear Voter ID photo." };
    }
    if (idType === "Passport") {
      if (hasPassport) return { valid: true };
      if (hasAadhaar || hasDl || hasVoter) {
        return { valid: false, reason: "This image looks like a different ID card, not a Passport." };
      }
      return { valid: false, reason: "The uploaded photo does not appear to be a valid Passport. Please upload a clear Passport photo." };
    }
    return { valid: true };
  }

  async function verifyGovtIdBlob(blob, idType) {
    try {
      const T = await Promise.race([
        loadTesseractJs(),
        new Promise((_, rej) => setTimeout(() => rej(new Error("OCR timeout")), 12000)),
      ]);
      const result = await Promise.race([
        T.recognize(blob, "eng"),
        new Promise((_, rej) => setTimeout(() => rej(new Error("OCR timeout")), 20000)),
      ]);
      const text = result?.data?.text || "";
      return matchGovtIdOcrText(text, idType);
    } catch {
      return { valid: true, skipped: true };
    }
  }

  function isAadhaarCropGreen() {
    if (!aadhaarCropState) return false;
    const r = aadhaarCropState.w / aadhaarCropState.h;
    return Math.abs(r - AADHAAR_TARGET_RATIO) <= 0.12;
  }

  function drawAadhaarCropper() {
    const cropCanvas = document.getElementById("aadhaarCropCanvas");
    const cropCtx = cropCanvas?.getContext("2d");
    const statusBadge = document.getElementById("aadhaarCropStatusBadge");
    if (!aadhaarCropState || !cropCtx) return;
    const { img: im, cw: w0, ch: h0, x, y, w, h, idType } = aadhaarCropState;
    const displayIdName = idType || "Aadhaar";
    cropCtx.clearRect(0, 0, w0, h0);
    cropCtx.drawImage(im, 0, 0, w0, h0);
    cropCtx.fillStyle = "rgba(0, 0, 0, 0.55)";
    cropCtx.fillRect(0, 0, w0, y);
    cropCtx.fillRect(0, y + h, w0, h0 - (y + h));
    cropCtx.fillRect(0, y, x, h);
    cropCtx.fillRect(x + w, y, w0 - (x + w), h);
    const matched = isAadhaarCropGreen();
    const color = matched ? "#16a34a" : "#dc2626";
    cropCtx.strokeStyle = color;
    cropCtx.lineWidth = 3;
    cropCtx.strokeRect(x, y, w, h);
    cropCtx.fillStyle = color;
    cropCtx.fillRect(x, y + h - 4, w, 5);
    if (statusBadge) {
      statusBadge.textContent = matched
        ? `Perfect ${displayIdName} size! Ready to upload`
        : `Adjust crop to fit ${displayIdName} size`;
      statusBadge.classList.toggle("green", matched);
      statusBadge.classList.toggle("red", !matched);
    }
  }

  function openAadhaarCropper(img, fileName, onReady, idType = "Aadhaar") {
    const cropModal = document.getElementById("aadhaarCropModal");
    const cropCanvas = document.getElementById("aadhaarCropCanvas");
    const wSlider = document.getElementById("aadhaarCropWidthSlider");
    const hSlider = document.getElementById("aadhaarCropHeightSlider");
    const snapBtn = document.getElementById("aadhaarCropSnapBtn");
    const cancelBtn = document.getElementById("aadhaarCropCancelBtn");
    const uploadBtn = document.getElementById("aadhaarCropUploadBtn");
    const eyebrowEl = document.getElementById("aadhaarCropEyebrow");
    const titleEl = document.getElementById("aadhaarCropTitle");
    const helperEl = document.getElementById("aadhaarCropHelper");
    if (!cropModal || !cropCanvas) return;

    const displayIdName = idType || "Aadhaar";
    if (eyebrowEl) eyebrowEl.textContent = `${displayIdName.toUpperCase()} PHOTO FIT`;
    if (titleEl) titleEl.textContent = `Crop ${displayIdName} Photo`;
    if (helperEl) {
      helperEl.innerHTML = `Drag the box or adjust Width/Height below. Border turns <strong>Green</strong> when the crop fits ${escapeHtml(displayIdName)} size (${AADHAAR_TARGET_W}×${AADHAAR_TARGET_H}).`;
    }
    if (snapBtn) snapBtn.textContent = `Fit ${displayIdName} Size (Green)`;

    const maxW = 580;
    const maxH = 340;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    const cw = Math.max(120, Math.round(img.width * scale));
    const ch = Math.max(90, Math.round(img.height * scale));
    cropCanvas.width = cw;
    cropCanvas.height = ch;

    let initW = Math.round(cw * 0.9);
    let initH = Math.round(initW / AADHAAR_TARGET_RATIO);
    if (initH > ch * 0.9) {
      initH = Math.round(ch * 0.9);
      initW = Math.round(initH * AADHAAR_TARGET_RATIO);
    }
    aadhaarCropState = {
      img,
      fileName,
      onReady,
      idType: displayIdName,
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

    if (!aadhaarCropBound) {
      aadhaarCropBound = true;
      wSlider?.addEventListener("input", () => {
        if (!aadhaarCropState) return;
        aadhaarCropState.w = Math.max(40, Math.round((aadhaarCropState.cw * Number(wSlider.value)) / 100));
        aadhaarCropState.x = Math.min(aadhaarCropState.x, aadhaarCropState.cw - aadhaarCropState.w);
        drawAadhaarCropper();
      });
      hSlider?.addEventListener("input", () => {
        if (!aadhaarCropState) return;
        aadhaarCropState.h = Math.max(40, Math.round((aadhaarCropState.ch * Number(hSlider.value)) / 100));
        aadhaarCropState.y = Math.min(aadhaarCropState.y, aadhaarCropState.ch - aadhaarCropState.h);
        drawAadhaarCropper();
      });
      snapBtn?.addEventListener("click", () => {
        if (!aadhaarCropState) return;
        let w = Math.round(aadhaarCropState.cw * 0.9);
        let h = Math.round(w / AADHAAR_TARGET_RATIO);
        if (h > aadhaarCropState.ch * 0.9) {
          h = Math.round(aadhaarCropState.ch * 0.9);
          w = Math.round(h * AADHAAR_TARGET_RATIO);
        }
        aadhaarCropState.w = w;
        aadhaarCropState.h = h;
        aadhaarCropState.x = Math.round((aadhaarCropState.cw - w) / 2);
        aadhaarCropState.y = Math.round((aadhaarCropState.ch - h) / 2);
        if (wSlider) wSlider.value = String(Math.round((w / aadhaarCropState.cw) * 100));
        if (hSlider) hSlider.value = String(Math.round((h / aadhaarCropState.ch) * 100));
        drawAadhaarCropper();
      });
      cropCanvas.addEventListener("pointerdown", (e) => {
        if (!aadhaarCropState) return;
        const rect = cropCanvas.getBoundingClientRect();
        const px = ((e.clientX - rect.left) * cropCanvas.width) / rect.width;
        const py = ((e.clientY - rect.top) * cropCanvas.height) / rect.height;
        const { x, y, w, h } = aadhaarCropState;
        if (px >= x && px <= x + w && py >= y && py <= y + h) {
          aadhaarCropState.dragging = true;
          aadhaarCropState.dragOffsetX = px - x;
          aadhaarCropState.dragOffsetY = py - y;
          cropCanvas.setPointerCapture(e.pointerId);
        }
      });
      cropCanvas.addEventListener("pointermove", (e) => {
        if (!aadhaarCropState?.dragging) return;
        const rect = cropCanvas.getBoundingClientRect();
        const px = ((e.clientX - rect.left) * cropCanvas.width) / rect.width;
        const py = ((e.clientY - rect.top) * cropCanvas.height) / rect.height;
        aadhaarCropState.x = Math.max(0, Math.min(aadhaarCropState.cw - aadhaarCropState.w, Math.round(px - aadhaarCropState.dragOffsetX)));
        aadhaarCropState.y = Math.max(0, Math.min(aadhaarCropState.ch - aadhaarCropState.h, Math.round(py - aadhaarCropState.dragOffsetY)));
        drawAadhaarCropper();
      });
      cropCanvas.addEventListener("pointerup", () => {
        if (aadhaarCropState) aadhaarCropState.dragging = false;
      });
      cancelBtn?.addEventListener("click", () => {
        cropModal.hidden = true;
        aadhaarCropState = null;
        document.querySelectorAll("[data-g-aadhaar-photo]").forEach((i) => { i.value = ""; });
      });
      uploadBtn?.addEventListener("click", () => {
        if (!aadhaarCropState) return;
        const { img: im, fileName: fn, onReady: cb, cw: w0, ch: h0, x, y, w, h } = aadhaarCropState;
        const scaleX = im.width / w0;
        const scaleY = im.height / h0;
        const srcW = Math.max(1, Math.round(w * scaleX));
        const srcH = Math.max(1, Math.round(h * scaleY));
        const outW = AADHAAR_TARGET_W;
        const outH = isAadhaarCropGreen() ? AADHAAR_TARGET_H : Math.max(200, Math.round(AADHAAR_TARGET_W / (w / h)));
        const outCanvas = document.createElement("canvas");
        outCanvas.width = outW;
        outCanvas.height = outH;
        const octx = outCanvas.getContext("2d");
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = "high";
        octx.drawImage(im, x * scaleX, y * scaleY, srcW, srcH, 0, 0, outW, outH);
        outCanvas.toBlob((blob) => {
          cropModal.hidden = true;
          aadhaarCropState = null;
          if (blob) cb(blob, String(fn || "aadhaar.jpg").replace(/\.[^.]+$/, ".jpg"));
        }, "image/jpeg", 0.88);
      });
    }

    if (wSlider) wSlider.value = String(Math.round((initW / cw) * 100));
    if (hSlider) hSlider.value = String(Math.round((initH / ch) * 100));
    cropModal.hidden = false;
    drawAadhaarCropper();
  }

  const GOVT_ID_CONFIGS = {
    Aadhaar: {
      label: "Aadhaar Number",
      placeholder: "Enter Aadhaar No.",
      maxlength: 14,
      inputmode: "numeric",
      pattern: "\\d{4}\\s\\d{4}\\s\\d{4}",
      title: "Enter 12-digit Aadhaar number (XXXX XXXX XXXX)",
      format: (raw) => String(raw || "").replace(/\D/g, "").slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 "),
    },
    "Driving License": {
      label: "Driving License No.",
      placeholder: "Enter DL Number",
      maxlength: 16,
      inputmode: "text",
      pattern: "[A-Z]{2}[0-9]{2}[A-Z0-9]{11,12}",
      title: "Enter valid Indian Driving License (15-16 chars: 2 letters + 2 digits + 11-12 alphanumeric)",
      format: (raw) => String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16),
    },
    Passport: {
      label: "Passport Number",
      placeholder: "Enter Passport No.",
      maxlength: 8,
      inputmode: "text",
      pattern: "[A-Z][0-9]{7}",
      title: "Enter valid 8-character Indian Passport number (1 letter followed by 7 digits)",
      format: (raw) => String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8),
    },
  };

  function syncModalGuestsStateFromDom() {
    const listEl = document.getElementById("guestDetailsList");
    if (!listEl) return;
    listEl.querySelectorAll(".guest-card").forEach((card, idx) => {
      const prev = modalGuestsState[idx] || {};
      modalGuestsState[idx] = {
        name: card.querySelector("[data-g-name]")?.value ?? prev.name ?? "",
        age: card.querySelector("[data-g-age]")?.value ?? prev.age ?? "",
        gender: card.querySelector("[data-g-gender]")?.value ?? prev.gender ?? "",
        idType: card.querySelector("[data-g-id-type]")?.value ?? prev.idType ?? "Aadhaar",
        aadhaar: card.querySelector("[data-g-aadhaar]")?.value ?? prev.aadhaar ?? "",
        phone: card.querySelector("[data-g-phone]")?.value ?? prev.phone ?? "",
        email: card.querySelector("[data-g-email]")?.value ?? prev.email ?? "",
        address: card.querySelector("[data-g-address]")?.value ?? prev.address ?? "",
        aadhaarPhotoUrl: prev.aadhaarPhotoUrl || "",
        aadhaarPhotoName: prev.aadhaarPhotoName || "",
      };
    });
  }

  function renderModalGuestCards() {
    const listEl = document.getElementById("guestDetailsList");
    const guestsInput = document.getElementById("modalGuestsCountInput");
    if (!listEl || !guestsInput) return;
    const maxAllowed = Math.max(1, Number(guestsInput.max || 30));
    let count = Math.max(1, Number(guestsInput.value || 1));
    if (count > maxAllowed) {
      count = maxAllowed;
      guestsInput.value = String(count);
    }
    if (modalPrimaryGuestIdx >= count) modalPrimaryGuestIdx = 0;

    while (modalGuestsState.length < count) {
      modalGuestsState.push({ name: "", age: "", gender: "", idType: "Aadhaar", aadhaar: "", phone: "", email: "", address: "", aadhaarPhotoUrl: "", aadhaarPhotoName: "" });
    }

    const isTourModal = pendingBookingType === "TOUR";

    listEl.innerHTML = Array.from({ length: count }, (_, idx) => {
      const g = modalGuestsState[idx] || {};
      const isPrimary = idx === modalPrimaryGuestIdx;
      if (isTourModal) {
        return `
          <div class="guest-card ${isPrimary ? "is-primary" : ""}" data-guest-idx="${idx}">
            <div class="guest-card-head">
              <span class="guest-card-title">Guest ${idx + 1}</span>
              <label class="guest-primary-radio">
                <input type="radio" name="primaryGuestIdx" value="${idx}" ${isPrimary ? "checked" : ""} />
                <span>Primary / Contact Guest</span>
              </label>
            </div>
            <div class="tour-guest-card-grid">
              <label class="form-field">
                <span>Full Name <span style="color:#b91c1c;">*</span></span>
                <input type="text" data-g-name maxlength="20" value="${escapeHtml(g.name || "")}" placeholder="Enter Name" required />
              </label>
              <label class="form-field">
                <span>Age <span style="color:#b91c1c;">*</span></span>
                <input type="text" data-g-age inputmode="numeric" maxlength="2" pattern="[1-9][0-9]?" title="Enter age between 1 and 99" value="${escapeHtml(g.age || "")}" placeholder="Enter Age" required />
              </label>
              <label class="form-field">
                <span>Gender <span style="color:#b91c1c;">*</span></span>
                <select data-g-gender required>
                  <option value="" ${!g.gender ? "selected" : ""}>Select</option>
                  <option value="Male" ${g.gender === "Male" ? "selected" : ""}>Male</option>
                  <option value="Female" ${g.gender === "Female" ? "selected" : ""}>Female</option>
                  <option value="Other" ${g.gender === "Other" ? "selected" : ""}>Other</option>
                </select>
              </label>
              <label class="form-field">
                <span>Phone Number <span style="color:#b91c1c;">*</span></span>
                <input type="tel" data-g-phone inputmode="numeric" maxlength="10" pattern="\\d{10}" title="Enter 10-digit Indian phone number" value="${escapeHtml(g.phone || "")}" placeholder="Enter Phone Number" required />
              </label>
            </div>
          </div>
        `;
      }
      const idType = GOVT_ID_CONFIGS[g.idType] ? g.idType : "Aadhaar";
      const idCfg = GOVT_ID_CONFIGS[idType];
      return `
        <div class="guest-card ${isPrimary ? "is-primary" : ""}" data-guest-idx="${idx}">
          <div class="guest-card-head">
            <span class="guest-card-title">Guest ${idx + 1}</span>
            <label class="guest-primary-radio">
              <input type="radio" name="primaryGuestIdx" value="${idx}" ${isPrimary ? "checked" : ""} />
              <span>Primary / Contact Guest</span>
            </label>
          </div>
          <div class="guest-card-grid">
            <label class="form-field">
              <span>Full Name <span style="color:#b91c1c;">*</span></span>
              <input type="text" data-g-name maxlength="20" value="${escapeHtml(g.name || "")}" placeholder="Enter Name" required />
            </label>
            <label class="form-field">
              <span>Age${isPrimary ? " (Min 18)" : ""} <span style="color:#b91c1c;">*</span></span>
              <input type="text" data-g-age inputmode="numeric" maxlength="2" pattern="${isPrimary ? "(1[89]|[2-9][0-9])" : "[1-9][0-9]?"}" title="${isPrimary ? "Primary guest must be at least 18 years old" : "Enter age between 1 and 99"}" value="${escapeHtml(g.age || "")}" placeholder="${isPrimary ? "Min 18" : "Enter Age"}" required />
            </label>
            <label class="form-field">
              <span>Govt ID Type <span style="color:#b91c1c;">*</span></span>
              <select data-g-id-type="${idx}" required>
                <option value="Aadhaar" ${idType === "Aadhaar" ? "selected" : ""}>Aadhaar Card</option>
                <option value="Passport" ${idType === "Passport" ? "selected" : ""}>Passport</option>
                <option value="Driving License" ${idType === "Driving License" ? "selected" : ""}>Driving License</option>
              </select>
            </label>
            <label class="form-field">
              <span>${escapeHtml(idCfg.label)} <span style="color:#b91c1c;">*</span></span>
              <input type="text" data-g-aadhaar data-id-idx="${idx}" inputmode="${idCfg.inputmode}" maxlength="${idCfg.maxlength}" pattern="${idCfg.pattern}" title="${escapeHtml(idCfg.title)}" value="${escapeHtml(g.aadhaar || "")}" placeholder="${escapeHtml(idCfg.placeholder)}" required />
            </label>
          </div>
          ${isPrimary ? `
          <div class="guest-contact-grid">
            <label class="form-field">
              <span>Phone / WhatsApp <span style="color:#b91c1c;">*</span></span>
              <input type="tel" data-g-phone inputmode="numeric" maxlength="10" pattern="\\d{10}" title="Enter 10-digit Indian phone number" value="${escapeHtml(g.phone || "")}" placeholder="Enter Phone Number" required />
            </label>
            <label class="form-field">
              <span>Email ID</span>
              <input type="email" data-g-email value="${escapeHtml(g.email || "")}" placeholder="name@example.com" />
            </label>
            <label class="form-field guest-address-field">
              <span>Address</span>
              <input type="text" data-g-address maxlength="40" value="${escapeHtml(g.address || "")}" placeholder="Full residential address (max 40 chars)" />
            </label>
            <div class="form-field guest-aadhaar-upload-field">
              <span>Govt ID Photo (Primary Guest)</span>
              <div class="guest-aadhaar-upload-box">
                <input type="file" data-g-aadhaar-photo="${idx}" accept="image/*" hidden />
                ${g.aadhaarPhotoUrl ? `
                  <div class="guest-aadhaar-preview">
                    <img src="${escapeHtml(g.aadhaarPhotoUrl.startsWith("http") ? g.aadhaarPhotoUrl : `${API_BASE_URL}${g.aadhaarPhotoUrl}`)}" alt="Govt ID preview" />
                    <span class="guest-aadhaar-filename">${escapeHtml(g.aadhaarPhotoName || "ID Photo uploaded")}</span>
                    <button type="button" class="guest-aadhaar-clear" data-g-aadhaar-clear="${idx}" title="Remove photo">✕</button>
                  </div>
                ` : `
                  <button type="button" class="guest-aadhaar-pick-btn" data-g-aadhaar-pick="${idx}">
                    + Upload ${escapeHtml(idType)} Photo (JPG / PNG)
                  </button>
                `}
              </div>
            </div>
          </div>` : ""}
        </div>
      `;
    }).join("");

    const EMAIL_REGEX = /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

    listEl.querySelectorAll("[data-g-name]").forEach((inp) => {
      const cleanName = (raw) => String(raw || "").replace(/[^\p{L}\s]/gu, "").replace(/^\s+/, "").replace(/\s{2,}/g, " ").slice(0, 20);
      inp.value = cleanName(inp.value);
      inp.addEventListener("input", () => {
        const cleaned = cleanName(inp.value);
        if (inp.value !== cleaned) inp.value = cleaned;
      });
    });

    listEl.querySelectorAll("[data-g-age]").forEach((inp) => {
      const cleanAge = (raw) => String(raw || "").replace(/\D/g, "").replace(/^0+/, "").slice(0, 2);
      inp.value = cleanAge(inp.value);
      inp.addEventListener("input", () => {
        const cleaned = cleanAge(inp.value);
        if (inp.value !== cleaned) inp.value = cleaned;
      });
    });

    listEl.querySelectorAll("[data-g-id-type]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const idx = Number(sel.getAttribute("data-g-id-type"));
        syncModalGuestsStateFromDom();
        if (modalGuestsState[idx]) {
          modalGuestsState[idx].idType = sel.value;
          modalGuestsState[idx].aadhaar = "";
        }
        renderModalGuestCards();
      });
    });

    listEl.querySelectorAll("[data-g-aadhaar]").forEach((inp) => {
      const idx = Number(inp.getAttribute("data-id-idx") || 0);
      const idType = modalGuestsState[idx]?.idType || "Aadhaar";
      const cfg = GOVT_ID_CONFIGS[idType] || GOVT_ID_CONFIGS.Aadhaar;
      inp.value = cfg.format(inp.value);
      inp.addEventListener("input", () => {
        const formatted = cfg.format(inp.value);
        if (inp.value !== formatted) inp.value = formatted;
      });
    });

    listEl.querySelectorAll("[data-g-phone]").forEach((inp) => {
      const cleanPhone = (raw) => String(raw || "").replace(/\D/g, "").slice(0, 10);
      inp.value = cleanPhone(inp.value);
      inp.addEventListener("input", () => {
        const cleaned = cleanPhone(inp.value);
        if (inp.value !== cleaned) inp.value = cleaned;
      });
    });

    listEl.querySelectorAll("[data-g-email]").forEach((inp) => {
      const validateEmailLive = () => {
        const cleaned = String(inp.value || "").replace(/[^a-zA-Z0-9@._+-]/g, "");
        if (inp.value !== cleaned) inp.value = cleaned;
        const invalid = cleaned.length > 0 && !EMAIL_REGEX.test(cleaned);
        inp.setCustomValidity(invalid ? "Enter a valid email address with domain ending (e.g. name@example.com)" : "");
        inp.classList.toggle("is-invalid-field", invalid);
      };
      validateEmailLive();
      inp.addEventListener("input", validateEmailLive);
      inp.addEventListener("blur", validateEmailLive);
    });

    listEl.querySelectorAll("[data-g-address]").forEach((inp) => {
      const cleanAddress = (raw) => String(raw || "").replace(/[^\p{L}\p{N}\s,.\-/#()]/gu, "").slice(0, 40);
      inp.value = cleanAddress(inp.value);
      inp.addEventListener("input", () => {
        const cleaned = cleanAddress(inp.value);
        if (inp.value !== cleaned) inp.value = cleaned;
      });
    });

    listEl.querySelectorAll("[data-g-aadhaar-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = btn.getAttribute("data-g-aadhaar-pick");
        listEl.querySelector(`[data-g-aadhaar-photo="${idx}"]`)?.click();
      });
    });

    listEl.querySelectorAll("[data-g-aadhaar-clear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-g-aadhaar-clear"));
        syncModalGuestsStateFromDom();
        if (modalGuestsState[idx]) {
          modalGuestsState[idx].aadhaarPhotoUrl = "";
          modalGuestsState[idx].aadhaarPhotoName = "";
        }
        renderModalGuestCards();
      });
    });

    listEl.querySelectorAll("[data-g-aadhaar-photo]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const file = inp.files?.[0];
        if (!file) return;
        const lowerName = String(file.name || "").toLowerCase();
        const isImg = (file.type && file.type.startsWith("image/")) || /\.(jpg|jpeg|png|webp)$/i.test(lowerName);
        if (!isImg) {
          showUserCenterAlert("Please select a valid image file (JPG, PNG, WEBP).", "Invalid File");
          inp.value = "";
          return;
        }
        const idx = Number(inp.getAttribute("data-g-aadhaar-photo"));
        const selectedIdType = modalGuestsState[idx]?.idType || "Aadhaar";
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            openAadhaarCropper(img, file.name, async (blob, outFileName) => {
              const pickBtn = listEl.querySelector(`[data-g-aadhaar-pick="${idx}"]`);
              const submitBtn = document.getElementById("confirmFinalBtn");
              if (pickBtn) {
                pickBtn.disabled = true;
                pickBtn.textContent = `Verifying ${selectedIdType} photo...`;
              }
              if (submitBtn) submitBtn.disabled = true;
              try {
                const verifyRes = await verifyGovtIdBlob(blob, selectedIdType);
                if (!verifyRes.valid) {
                  throw new Error(verifyRes.reason || `Uploaded photo does not match ${selectedIdType}.`);
                }
                if (pickBtn) pickBtn.textContent = `Uploading verified ${selectedIdType}...`;
                const fd = new FormData();
                fd.append("file", blob, outFileName);
                let res = null;
                for (let attempt = 0; attempt < 3; attempt++) {
                  res = await fetch(`${API_BASE_URL}/api/bookings/aadhaar-photo`, {
                    method: "POST",
                    body: fd,
                  });
                  if (![502, 503, 504].includes(res.status) || attempt === 2) break;
                  await new Promise((r) => setTimeout(r, 1500));
                }
                const rawText = await res.text();
                let data = {};
                try { data = JSON.parse(rawText); } catch {}
                if (!res.ok || !data.url) {
                  throw new Error(data.error || `Server returned ${res.status}. Please wait a moment and try again.`);
                }
                syncModalGuestsStateFromDom();
                if (!modalGuestsState[idx]) modalGuestsState[idx] = {};
                modalGuestsState[idx].aadhaarPhotoUrl = data.url;
                modalGuestsState[idx].aadhaarPhotoName = outFileName;
                renderModalGuestCards();
              } catch (err) {
                showUserCenterAlert(err?.message || `Failed to verify/upload ${selectedIdType} photo. Please try again.`, "Verification / Upload Failed");
                if (pickBtn) {
                  pickBtn.disabled = false;
                  pickBtn.textContent = `+ Upload ${selectedIdType} Photo (JPG / PNG)`;
                }
              } finally {
                inp.value = "";
                if (submitBtn) submitBtn.disabled = false;
              }
            }, selectedIdType);
          };
          img.onerror = () => {
            showUserCenterAlert("Unable to read the selected image file.", "Invalid Image");
            inp.value = "";
          };
          img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
      });
    });

    listEl.querySelectorAll('input[name="primaryGuestIdx"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        syncModalGuestsStateFromDom();
        modalPrimaryGuestIdx = Number(radio.value || 0);
        renderModalGuestCards();
      });
    });
  }

  let tourModalCheckIn = selectedCheckDate;
  let tourModalCheckOut = selectedCheckOutDate;
  let tourInCalView = null;
  let tourOutCalView = null;

  function renderTourModalCalPopover(mode) {
    const pop = document.getElementById(mode === "in" ? "modalTourInCalPop" : "modalTourOutCalPop");
    if (!pop) return;
    const baseIso = mode === "in" ? tourModalCheckIn : (tourModalCheckOut || tourModalCheckIn);
    let viewObj = mode === "in" ? tourInCalView : tourOutCalView;
    if (!viewObj) {
      const p = baseIso.split("-");
      viewObj = { year: Number(p[0]), month: Number(p[1]) - 1 };
      if (mode === "in") tourInCalView = viewObj;
      else tourOutCalView = viewObj;
    }
    renderSharedCalPopover({
      pop,
      mode,
      checkIn: tourModalCheckIn,
      checkOut: tourModalCheckOut,
      bookedDates: new Set(),
      isFullLocked: false,
      viewObj,
      onNavigate: () => renderTourModalCalPopover(mode),
      onSelect: (iso) => {
        if (mode === "in") {
          tourModalCheckIn = iso;
          if (!tourModalCheckOut || tourModalCheckOut < tourModalCheckIn) {
            tourModalCheckOut = tourModalCheckIn;
          }
        } else {
          tourModalCheckOut = iso < tourModalCheckIn ? tourModalCheckIn : iso;
        }
        pop.hidden = true;
        updateTourModalDateLabels();
        renderModalSummaryCard();
      },
    });
  }

  function updateTourModalDateLabels() {
    const inText = document.getElementById("modalTourInText");
    const outText = document.getElementById("modalTourOutText");
    if (inText) inText.textContent = formatDisplayDate(tourModalCheckIn);
    if (outText) outText.textContent = formatDisplayDate(tourModalCheckOut);
  }

  function renderModalSummaryCard() {
    const summaryEl = document.getElementById("confirmSummaryCard");
    if (!summaryEl) return;
    const meta = pendingBookingMeta || {};
    const guestLimitOn = meta?.guestLimitEnabled !== false;
    const maxLimit = guestLimitOn ? Math.max(1, Number(meta?.maxGuests || (pendingBookingType === "RESIDENCY" ? 2 : 30))) : 30;
    const allowedText = !guestLimitOn
      ? null
      : meta?.allowedBeds > 0
        ? `${meta.baseAllowedGuests} Guests + ${meta.allowedBeds} Extra Bed (Max ${maxLimit})`
        : pendingBookingType === "TOUR" && meta?.maxGuests
          ? `Max ${maxLimit} ${maxLimit === 1 ? "Member" : "Members"}`
          : `${meta?.baseAllowedGuests || maxLimit} Guests`;

    const inD = pendingBookingType === "RESIDENCY"
      ? (meta?.date || selectedCheckDate)
      : tourModalCheckIn;
    const outD = pendingBookingType === "RESIDENCY"
      ? (meta?.checkOut || selectedCheckOutDate || inD)
      : (tourModalCheckOut || inD);
    const rawNights = diffNights(inD, outD);
    const nights = Math.max(1, rawNights);
    const days = rawNights + 1;

    const transportPerDay = Number(meta?.transportPriceNum || 0);
    const templesPerDay = Number(meta?.templesTotal || 0);
    const sareeOnce = Number(meta?.sareePriceNum || 0);
    const transportTotal = transportPerDay * days;
    const templesTotal = templesPerDay * days;
    const computedTourTotal = transportTotal + templesTotal + sareeOnce;
    const tourPriceDisplay = computedTourTotal > 0 ? formatRupees(computedTourTotal) : (meta?.price || "");

    const transportRowValue = meta?.transport
      ? (transportPerDay > 0 && days > 1
          ? `${meta.transportShort || meta.transport} (${formatRupees(transportPerDay)} × ${days} Days = ${formatRupees(transportTotal)})`
          : meta.transport)
      : null;

    const templesPriceRowValue = templesPerDay > 0
      ? (days > 1
          ? `${formatRupees(templesTotal)} (${formatRupees(templesPerDay)} × ${days} Days)`
          : formatRupees(templesTotal))
      : null;

    const renderRow = ([k, v, places]) => {
      if (Array.isArray(places) && places.length) {
        return `<div class="confirm-row confirm-places-row">
          <div class="confirm-places-head">
            <strong>${escapeHtml(k)}</strong>
            <button type="button" class="confirm-places-toggle" aria-expanded="false">
              <span>${escapeHtml(v)}</span>
              <span class="confirm-places-toggle-arrow" aria-hidden="true">▾</span>
            </button>
          </div>
          <div class="confirm-places-collapse">
            <div class="confirm-places-collapse-inner">
              <ol class="confirm-places-list">${places.map((pl) => `<li>${escapeHtml(pl)}</li>`).join("")}</ol>
            </div>
          </div>
        </div>`;
      }
      return `<div class="confirm-row"><strong>${escapeHtml(k)}</strong><span>${escapeHtml(v)}</span></div>`;
    };

    if (pendingBookingType === "RESIDENCY") {
      summaryEl.classList.remove("is-tour-summary");
      const rows = [
        meta?.roomName ? ["Room", meta.roomName] : null,
        meta?.acMode ? ["Preference", meta.acMode] : null,
        ["Check-in / Out", `${formatDisplayDate(inD)} → ${formatDisplayDate(outD)}`],
        ["Stay Duration", `${days} ${days === 1 ? "Day" : "Days"} / ${nights} ${nights === 1 ? "Night" : "Nights"}`],
        allowedText ? ["Allowed Guests", allowedText] : null,
        meta?.addons ? ["Add-ons", meta.addons] : null,
        meta?.estimatedTotal ? ["Estimated Total", meta.estimatedTotal] : null,
      ].filter(Boolean);
      summaryEl.innerHTML = rows.map(renderRow).join("");
      return;
    }

    summaryEl.classList.add("is-tour-summary");

    const batch1 = [
      ["Package", meta?.packageName || meta.experience || "Temple Tour Package"],
      meta?.duration ? ["Temple Visits", meta.duration, Array.isArray(meta?.placesList) && meta.placesList.length ? meta.placesList : null] : null,
      !meta?.duration && meta?.temples ? ["Temples", meta.temples] : null,
      meta?.silkSaree ? ["Silk Saree", sareeOnce > 0 ? `${meta.silkSaree} (${formatRupees(sareeOnce)})` : meta.silkSaree] : null,
      templesPriceRowValue ? ["Temple Price", templesPriceRowValue] : null,
    ].filter(Boolean);

    const batch2 = [
      transportRowValue ? ["Transport Mode", transportRowValue] : null,
      allowedText ? ["Guest Limit", allowedText] : null,
      ["From – To", `${formatDisplayDate(inD)} → ${formatDisplayDate(outD)}`],
      ["Trip Days", `${days} ${days === 1 ? "Day" : "Days"}`],
    ].filter(Boolean);

    const batch3 = [
      tourPriceDisplay ? ["Total Price", tourPriceDisplay] : null,
    ].filter(Boolean);

    const batches = [
      batch1.length ? `<div class="confirm-batch confirm-batch-top">${batch1.map(renderRow).join("")}</div>` : "",
      batch2.length ? `<div class="confirm-batch">${batch2.map(renderRow).join("")}</div>` : "",
      batch3.length ? `<div class="confirm-batch confirm-batch-total">${batch3.map(renderRow).join("")}</div>` : "",
    ].filter(Boolean);

    summaryEl.innerHTML = batches.join("");

    summaryEl.querySelectorAll(".confirm-places-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const expanded = btn.getAttribute("aria-expanded") === "true";
        const next = !expanded;
        btn.setAttribute("aria-expanded", String(next));
        const collapse = btn.closest(".confirm-places-row")?.querySelector(".confirm-places-collapse");
        collapse?.classList.toggle("is-open", next);
      });
    });
  }

  function openModal(experienceLabel, bookingType = "TOUR", roomCount = 1, roomId = "", meta = {}) {
    pendingBookingType = bookingType;
    pendingRoomCount = roomCount;
    pendingRoomId = roomId;
    pendingBookingMeta = { ...(meta || {}), experience: experienceLabel };

    const guestsInput = document.getElementById("modalGuestsCountInput");
    const guestsLabel = document.getElementById("modalGuestsCountLabel");
    const limitHintEl = document.getElementById("modalGuestsLimitHint");
    const guestLimitOn = meta?.guestLimitEnabled !== false;
    const maxLimit = guestLimitOn ? Math.max(1, Number(meta?.maxGuests || (bookingType === "RESIDENCY" ? 2 : 30))) : 30;
    if (guestsInput) {
      guestsInput.min = "1";
      guestsInput.max = String(maxLimit);
      const initialGuests = Math.min(maxLimit, Math.max(1, Number(meta?.guests || 1)));
      guestsInput.value = String(initialGuests);
    }
    if (guestsLabel) {
      guestsLabel.textContent = "Number of Guests";
    }
    if (limitHintEl) {
      limitHintEl.hidden = true;
      limitHintEl.textContent = "";
    }

    const todayIso = getTodayIso();
    tourModalCheckIn = (meta?.date && meta.date >= todayIso) ? meta.date : (selectedCheckDate >= todayIso ? selectedCheckDate : todayIso);
    tourModalCheckOut = (meta?.checkOut && meta.checkOut >= tourModalCheckIn)
      ? meta.checkOut
      : (selectedCheckOutDate >= tourModalCheckIn ? selectedCheckOutDate : tourModalCheckIn);
    tourInCalView = null;
    tourOutCalView = null;
    updateTourModalDateLabels();
    const inPop = document.getElementById("modalTourInCalPop");
    const outPop = document.getElementById("modalTourOutCalPop");
    if (inPop) inPop.hidden = true;
    if (outPop) outPop.hidden = true;

    const tourDatesRow = document.getElementById("modalTourDatesRow");
    if (tourDatesRow) tourDatesRow.hidden = bookingType !== "TOUR";

    const extraDateField = document.getElementById("modalExtraDateField");
    const extraCheckOutField = document.getElementById("modalExtraCheckOutField");
    if (extraDateField) extraDateField.hidden = true;
    if (extraCheckOutField) extraCheckOutField.hidden = true;

    renderModalSummaryCard();

    modalPrimaryGuestIdx = 0;
    modalGuestsState = [];
    renderModalGuestCards();

    bookingForm.hidden = false;
    const consentCb = document.getElementById("bookingConsentCheckbox");
    if (consentCb) consentCb.checked = false;
    const confirmBtn = document.getElementById("confirmFinalBtn");
    const ps = siteData.paymentSettings || DEFAULT_SITE_DATA.paymentSettings || {};
    const payActive = ps.enabled !== false && (ps.upiEnabled !== false || ps.cardEnabled !== false || ps.netbankingEnabled !== false || ps.payAtPropertyEnabled !== false);
    if (confirmBtn) {
      confirmBtn.innerHTML = payActive
        ? `<span>Proceed to Payment  →</span>`
        : `<span>Confirm &amp; Submit Booking  ✓</span>`;
    }
    const mTitle = document.getElementById("modalTitle");
    const mSub = document.getElementById("modalSubtitle");
    if (mTitle) mTitle.hidden = false;
    if (mSub) mSub.hidden = false;
    modalSuccess.hidden = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function showBookingConfirmedSequence() {
    const existing = document.getElementById("bookingConfirmedPopup");
    if (existing) existing.remove();

    const el = document.createElement("div");
    el.id = "bookingConfirmedPopup";
    el.className = "booking-confirmed-popup";
    el.setAttribute("role", "status");
    el.innerHTML = `
      <span class="booking-confirmed-icon" aria-hidden="true">✓</span>
      <span class="booking-confirmed-text">Booking Confirmed</span>
    `;
    document.body.appendChild(el);

    // Phase 1: Stay centered for 2 seconds, then slow-motion glide to top-right corner
    setTimeout(() => {
      el.classList.add("is-corner");
    }, 2000);

    // Phase 2+3: 1.1s glide + 2s stay in top-right corner = 5100ms, then collapse from left to right
    setTimeout(() => {
      el.style.width = `${el.offsetWidth}px`;
      void el.offsetWidth;
      el.classList.add("is-collapsing");
    }, 5100);

    // Phase 4: Remove after 0.9s collapse finishes
    setTimeout(() => {
      el.remove();
    }, 6100);
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  let heroSlideTimer = null;
  const heroTabLayers = {};
  function switchCategory(category, scrollTargetId) {
    activeCategory = category;

    tabButtons.forEach((btn) => {
      const isMatch = btn.dataset.category === category;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

  function syncHeroCtaVisibility(st, category = activeCategory) {
    if (!heroCtaBtn) return;
    const showCta = category === "tours" ? st.showToursHeroCta !== false : st.showHeroCta !== false;
    heroCtaBtn.hidden = !showCta;
    heroCtaBtn.style.display = showCta ? "" : "none";
  }

  function applySiteTexts() {
    const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.textContent = val;
    };
    setTxt("tab1Eyebrow", st.tab1Eyebrow);
    setTxt("tab1Title", st.tab1Title);
    setTxt("tab2Eyebrow", st.tab2Eyebrow);
    setTxt("tab2Title", st.tab2Title);
    setTxt("heroLocation", st.heroLocation);
    setTxt("resSecEyebrow", st.resSecEyebrow);
    setTxt("resSecTitle", st.resSecTitle);
    setTxt("resSecSubtitle", st.resSecSubtitle);
    setTxt("toursSecEyebrow", st.toursSecEyebrow);
    setTxt("toursSecTitle", st.toursSecTitle);
    setTxt("toursSecSubtitle", st.toursSecSubtitle);
    setTxt("heroScrollLink", st.heroScrollText);
    setTxt("facilitiesTitle", st.facilitiesTitle);
    setTxt("footerTagline", st.footerTagline);
    const footerAboutEl = document.getElementById("footerAbout");
    if (footerAboutEl && st.footerDesc !== undefined && st.footerDesc !== null) {
      footerAboutEl.innerHTML = `<p>${escapeHtml(st.footerDesc)}</p>`;
    }
    syncHeroCtaVisibility(st, activeCategory);
  }
  applySiteTexts();

  // Hero Background Auto-Swipe (Right -> Left, supports Images & Videos, per active tab)
  function getHeroItemsForTab(tabName) {
    const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
    const tabRaw = tabName === "tours" ? st.heroToursImages : st.heroImages;
    const rawItems = Array.isArray(tabRaw) && tabRaw.length
      ? tabRaw
      : (Array.isArray(st.heroImages) && st.heroImages.length ? st.heroImages : ["assets/acea1.png"]);
    const items = rawItems
      .map((item) => {
        const url = typeof item === "string" ? item : (item?.url || "");
        const type = typeof item === "object" && item?.type
          ? item.type
          : (/\.(mp4|webm|ogg)(\?|$)/i.test(url) ? "video" : "image");
        return { url, type };
      })
      .filter((m) => m.url);
    if (!items.length) items.push({ url: "assets/acea1.png", type: "image" });
    return { items, intervalMs: Math.max(1, Number(st.heroSlideSeconds || 3)) * 1000 };
  }

  function ensureHeroTabLayer(tabName, { isActiveTab, force = false } = {}) {
    const slidesWrap = document.getElementById("heroBgSlides");
    if (!slidesWrap) return null;
    const { items, intervalMs } = getHeroItemsForTab(tabName);
    const sig = JSON.stringify({ items, intervalMs });
    let layer = heroTabLayers[tabName];

    if (!layer || force || layer.sig !== sig || !layer.el.isConnected) {
      if (layer?.el) {
        layer.el.querySelectorAll("video").forEach((v) => { try { v.pause(); } catch {} });
        layer.el.remove();
      }
      const layerEl = document.createElement("div");
      layerEl.className = "hero-tab-layer";
      layerEl.style.cssText = "position:absolute;inset:0;";

      // Reuse initial <video> from index.html if it already matches residency's single video
      const preExisting = tabName === "residency" && items.length === 1 && items[0].type === "video"
        ? Array.from(slidesWrap.children).find((el) => el.tagName === "VIDEO" && (el.getAttribute("src") || "") === items[0].url)
        : null;

      if (preExisting) {
        preExisting.className = "hero-bg-slide is-active";
        layerEl.appendChild(preExisting);
      } else {
        layerEl.innerHTML = items
          .map((m, idx) => {
            const isFirst = idx === 0;
            const cls = `hero-bg-slide ${isFirst ? "is-active" : ""}`;
            if (m.type === "video") {
              const autoAttrs = isActiveTab && isFirst ? "autoplay" : "";
              const loopAttr = items.length === 1 ? "loop" : "";
              return `<video src="${escapeHtml(m.url)}" poster="assets/acea1.png" class="${cls}" ${autoAttrs} muted ${loopAttr} playsinline preload="auto"></video>`;
            }
            return `<img src="${escapeHtml(m.url)}" alt="" class="${cls}" />`;
          })
          .join("");
      }

      slidesWrap.appendChild(layerEl);
      layer = {
        el: layerEl,
        sig,
        intervalMs,
        slideEls: Array.from(layerEl.querySelectorAll(".hero-bg-slide")),
        activeIdx: 0,
      };
      heroTabLayers[tabName] = layer;
    }
    return layer;
  }

  function initHeroSlideshow(force = false) {
    const slidesWrap = document.getElementById("heroBgSlides");
    if (!slidesWrap) return;

    if (heroSlideTimer) {
      clearTimeout(heroSlideTimer);
      heroSlideTimer = null;
    }

    // Pause and hide the inactive tab's layer without destroying its buffered video
    const otherTab = category === "tours" ? "residency" : "tours";
    const otherLayer = heroTabLayers[otherTab];
    if (otherLayer?.el) {
      otherLayer.el.style.display = "none";
      otherLayer.el.querySelectorAll("video").forEach((v) => { try { v.pause(); } catch {} });
    }

    const layer = ensureHeroTabLayer(category, { isActiveTab: true, force });
    if (!layer) return;
    layer.el.style.display = "";

    // Pre-warm the other tab's layer in the background so switching tabs is instant
    if (!heroTabLayers[otherTab]) {
      setTimeout(() => {
        if (activeCategory !== otherTab && !heroTabLayers[otherTab]) {
          const bgLayer = ensureHeroTabLayer(otherTab, { isActiveTab: false });
          if (bgLayer?.el) bgLayer.el.style.display = "none";
        }
      }, 1200);
    }

    const slideEls = layer.slideEls;

    const prevBtn = document.getElementById("heroPrevBtn");
    const nextBtn = document.getElementById("heroNextBtn");
    if (prevBtn) prevBtn.hidden = slideEls.length <= 1;
    if (nextBtn) nextBtn.hidden = slideEls.length <= 1;

    function goToHeroSlide(delta) {
      if (slideEls.length <= 1) return;
      const prevIdx = layer.activeIdx;
      layer.activeIdx = (layer.activeIdx + delta + slideEls.length) % slideEls.length;
      const prevEl = slideEls[prevIdx];
      const nextEl = slideEls[layer.activeIdx];

      slideEls.forEach((el) => el.classList.remove("is-exit"));
      nextEl.style.transition = "none";
      nextEl.classList.remove("is-active");
      nextEl.style.transform = delta >= 0 ? "translateX(100%)" : "translateX(-100%)";
      void nextEl.offsetWidth;
      nextEl.style.transition = "";
      nextEl.style.transform = "";

      if (prevEl.tagName === "VIDEO") prevEl.pause?.();
      prevEl.classList.remove("is-active");
      prevEl.classList.add("is-exit");
      nextEl.classList.add("is-active");
      scheduleNextHeroSlide();
    }

    function advanceHeroSlide() {
      goToHeroSlide(1);
    }

    if (prevBtn) prevBtn.onclick = () => goToHeroSlide(-1);
    if (nextBtn) nextBtn.onclick = () => goToHeroSlide(1);

    function scheduleNextHeroSlide() {
      if (heroSlideTimer) {
        clearTimeout(heroSlideTimer);
        heroSlideTimer = null;
      }
      const currentEl = slideEls[layer.activeIdx];
      if (!currentEl) return;

      if (currentEl.tagName === "VIDEO") {
        if (slideEls.length > 1) {
          try { currentEl.currentTime = 0; } catch {}
          currentEl.onended = () => advanceHeroSlide();
        }
        const tryPlay = () => currentEl.play?.().catch(() => {});
        tryPlay();
        if (currentEl.readyState < 3) {
          currentEl.addEventListener("canplay", tryPlay, { once: true });
        }
      } else if (slideEls.length > 1) {
        heroSlideTimer = setTimeout(advanceHeroSlide, layer.intervalMs);
      }
    }

    scheduleNextHeroSlide();
  }
  initHeroSlideshow();

  if (category === "residency") {
      panelResidency.hidden = false;
      panelTours.hidden = true;
      if (tourAutoTimer) {
        clearTimeout(tourAutoTimer);
        tourAutoTimer = null;
      }
      tourVideoEl?.pause?.();
      const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
      heroEyebrow.textContent = siteData.residency.eyebrow ?? "";
      heroTitle.innerHTML = `<span>${escapeHtml(st.heroTitle ?? "Your Peaceful Stay in the Heart of Kanchipuram")}</span>`;
      heroSubtitle.innerHTML = `<span>${escapeHtml(siteData.residency.subtitle ?? "")}</span>`;
      heroCtaText.textContent = st.heroCtaText ?? "Explore Rooms & Villa";
      syncHeroCtaVisibility(st, "residency");
    } else {
      panelResidency.hidden = true;
      panelTours.hidden = false;
      updateTourPreview();
      const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
      heroEyebrow.textContent = st.toursHeroEyebrow ?? "KANCHI TOURS & TRAVELS  /  TEMPLE TOURS";
      heroTitle.innerHTML = `<span>${escapeHtml(st.toursHeroTitle ?? "Explore the Spiritual Heritage of Kanchipuram")}</span>`;
      heroSubtitle.innerHTML = `<span>${escapeHtml(st.toursHeroSubtitle ?? "A sacred city. A thousand stories. Discover timeless temples with thoughtfully planned tours and a welcoming stay.")}</span>`;
      heroCtaText.textContent = st.toursHeroCtaText ?? "Explore Packages";
      syncHeroCtaVisibility(st, "tours");
    }

    if (scrollTargetId) {
      const target = document.getElementById(scrollTargetId);
      target?.scrollIntoView({ behavior: "smooth" });
    }
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      switchCategory(btn.dataset.category);
    });
  });

  heroCtaBtn?.addEventListener("click", () => {
    const targetId = activeCategory === "residency" ? "residency-rooms" : "packages";
    document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
  });

  document.querySelectorAll("[data-nav-tab]").forEach((link) => {
    link.addEventListener("click", (e) => {
      const targetTab = link.getAttribute("data-nav-tab");
      const href = link.getAttribute("href");
      if (targetTab && href && href.startsWith("#")) {
        e.preventDefault();
        switchCategory(targetTab, href.slice(1));
      }
    });
  });

  function parsePriceNumber(priceStr) {
    const digits = String(priceStr || "").replace(/[^\d]/g, "");
    return digits ? parseInt(digits, 10) : 0;
  }

  function formatRupees(amount) {
    return `₹ ${amount.toLocaleString("en-IN")}`;
  }

  function getRoomBenefits(room) {
    const master = Array.isArray(siteData.residency.masterBenefits)
      ? siteData.residency.masterBenefits
      : DEFAULT_SITE_DATA.residency.masterBenefits;
    return master.filter((b) => Array.isArray(b.roomIds) && b.roomIds.includes(room.id)).map((b) => b.label);
  }

  function getRoomComplimentary(room) {
    const master = Array.isArray(siteData.residency.masterComplimentary)
      ? siteData.residency.masterComplimentary
      : DEFAULT_SITE_DATA.residency.masterComplimentary;
    return master.filter((c) => Array.isArray(c.roomIds) && c.roomIds.includes(room.id)).map((c) => c.label);
  }

  function getRoomAddonsFor(room) {
    return roomAddons.filter((a) => !Array.isArray(a.roomIds) || a.roomIds.includes(room.id));
  }

  function getSelectedBookingRooms(roomsList) {
    const rooms = roomsList || siteData.residency.roomOptions || DEFAULT_SITE_DATA.residency.roomOptions;
    const validIds = new Set(rooms.map((r) => r.id));
    selectedBookingRoomOrder = selectedBookingRoomOrder.filter((id) => validIds.has(id));
    if (!selectedBookingRoomOrder.length && rooms[selectedRoomIndex]) {
      selectedBookingRoomOrder = [rooms[selectedRoomIndex].id];
    }
    if (selectedBookingRoomOrder.length > targetRoomCount) {
      selectedBookingRoomOrder = selectedBookingRoomOrder.slice(0, targetRoomCount);
    }
    selectedBookingRoomIds = new Set(selectedBookingRoomOrder);
    return rooms.filter((r) => selectedBookingRoomIds.has(r.id));
  }

  function isRoomBookedForStay(room, bookedDatesByRoom, checkIn, rawNights) {
    if (!room) return true;
    if (room.availability === "Unavailable") return true;
    const roomBookedSet = new Set(Array.isArray(bookedDatesByRoom[room.id]) ? bookedDatesByRoom[room.id] : []);
    for (let i = 0; i <= rawNights; i++) {
      if (roomBookedSet.has(addDaysToIso(checkIn, i))) return true;
    }
    return false;
  }

  function dedupeLabels(items) {
    const seen = new Set();
    const out = [];
    items.forEach((txt) => {
      const clean = String(txt || "").trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    });
    return out;
  }

  function getCombinedAddons(selectedRooms) {
    const map = new Map();
    selectedRooms.forEach((r) => {
      getRoomAddonsFor(r).forEach((a) => {
        const key = String(a.id || a.label || "").trim().toLowerCase();
        if (!key) return;
        const unitLimit = a.limitEnabled ? getAddonMax(a) : 1;
        if (!map.has(key)) {
          map.set(key, {
            ...a,
            maxCount: unitLimit,
            roomOccurrences: 1,
          });
        } else {
          const prev = map.get(key);
          prev.maxCount = Number(prev.maxCount || 1) + unitLimit;
          prev.roomOccurrences = (prev.roomOccurrences || 1) + 1;
          if (a.limitEnabled) prev.limitEnabled = true;
        }
      });
    });
    return Array.from(map.values());
  }

  function getRoomBaseGuests(room) {
    if (!room || room.guestLimitEnabled === false) return 0;
    const nums = String(room.capacity || "2").match(/\d+/g);
    return nums && nums.length ? Math.max(1, ...nums.map(Number)) : 2;
  }

  function ensureValidAcMode(room) {
    const acOk = room.acAvailable !== false;
    const nonAcOk = room.nonAcAvailable !== false;
    if (selectedAcMode === "ac" && !acOk && nonAcOk) selectedAcMode = "non-ac";
    else if (selectedAcMode === "non-ac" && !nonAcOk && acOk) selectedAcMode = "ac";
  }

  function getActiveAvailableRoom() {
    const rooms = siteData.residency.roomOptions || DEFAULT_SITE_DATA.residency.roomOptions;
    const total = Number(siteData.residency.totalRooms ?? rooms.length ?? 3);
    const avail = Number(siteData.residency.availableRooms ?? total);
    const bookedCount = Math.max(0, total - avail);
    return rooms[Math.min(bookedCount, rooms.length - 1)] || rooms[0];
  }

  function getRoomMediaList() {
    const rooms = siteData.residency.roomOptions || DEFAULT_SITE_DATA.residency.roomOptions;
    const selectedRooms = getSelectedBookingRooms(rooms);
    const byRoom = siteData.residency.roomMediaByRoom;
    const combined = [];
    const seenUrls = new Set();
    selectedRooms.forEach((r) => {
      const idx = rooms.indexOf(r);
      let list = [];
      if (byRoom && typeof byRoom === "object" && Array.isArray(byRoom[r.id])) {
        list = byRoom[r.id];
      } else if (idx === 0 && Array.isArray(siteData.residency.roomMedia) && siteData.residency.roomMedia.length) {
        list = siteData.residency.roomMedia;
      }
      list.forEach((m) => {
        if (m?.url && !seenUrls.has(m.url)) {
          seenUrls.add(m.url);
          combined.push(m);
        }
      });
    });
    return combined;
  }

  function getCombinedSelectedRoomsTitle(roomsList) {
    const rooms = roomsList || siteData.residency.roomOptions || DEFAULT_SITE_DATA.residency.roomOptions;
    const selectedRooms = getSelectedBookingRooms(rooms);
    return selectedRooms.map((r) => getCleanRoomName(rooms.indexOf(r))).join(" + ") || getCleanRoomName(selectedRoomIndex);
  }

  // Render Residency Section (Left: Single Direct Booking Form + Price Breakdown + Estimate, Right: Full Media Gallery)
  function renderResidency() {
    renderResidencyForm();
    updateRoomMedia();
  }

  function getCleanRoomName(idx) {
    const rooms = siteData.residency?.roomOptions || [];
    const name = (rooms[idx]?.name || "").trim();
    return name || `Room ${idx + 1}`;
  }

  function formatDisplayDate(iso) {
    if (!iso) return "";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }

  function renderResidencyForm() {
    if (!residencyFormCardEl) return;
    const rooms = siteData.residency.roomOptions && siteData.residency.roomOptions.length
      ? siteData.residency.roomOptions
      : DEFAULT_SITE_DATA.residency.roomOptions;
    if (selectedRoomIndex >= rooms.length) selectedRoomIndex = 0;
    if (selectedRoomIndex < 0) selectedRoomIndex = 0;

    if (!selectedCheckOutDate || selectedCheckOutDate < selectedCheckDate) {
      selectedCheckOutDate = selectedCheckDate;
    }
    const rawStayNights = diffNights(selectedCheckDate, selectedCheckOutDate);
    const stayNights = Math.max(1, rawStayNights);
    const stayDaysDisplay = rawStayNights + 1;

    const bookedDatesByRoom = siteData.residency.bookedDatesByRoom || {};
    const totalRooms = Number(siteData.residency.totalRooms ?? rooms.length ?? 3);
    const availableRooms = rooms.filter((r) => !isRoomBookedForStay(r, bookedDatesByRoom, selectedCheckDate, rawStayNights)).length;
    const room = rooms[selectedRoomIndex] || rooms[0];
    if (!room) return;

    const selectedRooms = getSelectedBookingRooms(rooms);
    const isMultiRoom = selectedRooms.length > 1;
    selectedRoomCount = selectedRooms.length;
    const roomTitle = getCombinedSelectedRoomsTitle(rooms);

    const selectableRooms = rooms.filter((r) => !isRoomBookedForStay(r, bookedDatesByRoom, selectedCheckDate, rawStayNights));
    const maxSelectableCount = Math.max(1, selectableRooms.length);
    if (targetRoomCount > maxSelectableCount) {
      targetRoomCount = maxSelectableCount;
    }

    const multiRoomBarHtml = `
      <div class="multi-room-bar">
        <div class="multi-room-left">
          <span class="temples-label multi-room-label">SELECT ROOMS TO BOOK</span>
          <div class="multi-room-stepper-wrap">
            <div class="multi-room-stepper" role="group" aria-label="Room count">
              <button type="button" class="multi-room-step-btn" id="roomCountMinusBtn" aria-label="Decrease rooms" ${targetRoomCount <= 1 ? "disabled" : ""}>−</button>
              <span class="multi-room-step-val" id="roomCountStepperVal">${targetRoomCount}</span>
              <button type="button" class="multi-room-step-btn" id="roomCountPlusBtn" aria-label="Increase rooms" ${targetRoomCount >= maxSelectableCount ? "disabled" : ""}>+</button>
            </div>
          </div>
        </div>
        <div class="multi-room-pills" role="group" aria-label="Select rooms">
          ${rooms
            .map((r, idx) => {
              const isSel = selectedBookingRoomIds.has(r.id);
              const rBooked = isRoomBookedForStay(r, bookedDatesByRoom, selectedCheckDate, rawStayNights);
              return `
                <button
                  type="button"
                  class="toggle-pill multi-room-pill ${isSel ? "active" : ""}"
                  data-book-room-toggle="${escapeHtml(r.id)}"
                  data-room-idx="${idx}"
                  aria-pressed="${isSel}"
                  ${rBooked ? 'disabled title="Booked for selected dates"' : ""}
                >
                  ${escapeHtml(getCleanRoomName(idx))}${rBooked ? " (Booked)" : ""}
                </button>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
    const roomTabsHtml = "";

    const bindMultiRoomControls = () => {
      document.getElementById("roomCountMinusBtn")?.addEventListener("click", () => {
        if (targetRoomCount <= 1) return;
        targetRoomCount = Math.max(1, targetRoomCount - 1);
        if (selectedBookingRoomOrder.length > targetRoomCount) {
          selectedBookingRoomOrder = selectedBookingRoomOrder.slice(0, targetRoomCount);
          selectedBookingRoomIds = new Set(selectedBookingRoomOrder);
        }
        currentMediaIndex = 0;
        renderResidencyForm();
        updateRoomMedia();
      });

      document.getElementById("roomCountPlusBtn")?.addEventListener("click", () => {
        if (targetRoomCount >= maxSelectableCount) return;
        targetRoomCount += 1;
        if (targetRoomCount >= maxSelectableCount) {
          selectedBookingRoomOrder = selectableRooms.map((r) => r.id);
          selectedBookingRoomIds = new Set(selectedBookingRoomOrder);
        }
        currentMediaIndex = 0;
        renderResidencyForm();
        updateRoomMedia();
      });

      residencyFormCardEl.querySelectorAll("[data-book-room-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.bookRoomToggle;
          const idx = Number(btn.dataset.roomIdx || 0);
          if (!id) return;
          if (selectedBookingRoomIds.has(id)) {
            if (selectedBookingRoomOrder.length > 1) {
              selectedBookingRoomOrder = selectedBookingRoomOrder.filter((x) => x !== id);
            }
          } else {
            if (selectedBookingRoomOrder.length >= targetRoomCount) {
              selectedBookingRoomOrder.shift();
            }
            selectedBookingRoomOrder.push(id);
            selectedRoomIndex = idx;
          }
          selectedBookingRoomIds = new Set(selectedBookingRoomOrder);
          currentMediaIndex = 0;
          renderResidencyForm();
          updateRoomMedia();
        });
      });
    };

    const stayDatesRowHtml = `
      <div class="stay-dates-row" id="roomDateNavWrap">
        <div class="stay-date-col">
          <p class="temples-label">CHECK-IN DATE</p>
          <div class="stay-date-picker-wrap">
            <button type="button" class="room-date-picker stay-date-btn" id="roomDatePickerLabel" title="Select Check-in Date">
              <span id="roomDateText">${escapeHtml(formatDisplayDate(selectedCheckDate))}</span>
              <span aria-hidden="true">📅</span>
            </button>
            <div id="userCalPopover" class="user-cal-popover" hidden></div>
          </div>
        </div>
        <div class="stay-date-col">
          <p class="temples-label">CHECK-OUT DATE</p>
          <div class="stay-date-picker-wrap">
            <button type="button" class="room-date-picker stay-date-btn" id="roomOutPickerLabel" title="Select Check-out Date">
              <span id="roomOutDateText">${escapeHtml(formatDisplayDate(selectedCheckOutDate))}</span>
              <span aria-hidden="true">📅</span>
            </button>
            <div id="userOutCalPopover" class="user-cal-popover" hidden></div>
          </div>
        </div>
      </div>
    `;

    ensureValidAcMode(room);

    const applicableAddons = getCombinedAddons(selectedRooms);
    const guestsOptionEnabled = selectedRooms.some((r) => r.guestsAvailable !== false);
    const guestLimitEnabled = selectedRooms.some((r) => r.guestLimitEnabled !== false);
    const baseAllowedGuests = guestLimitEnabled
      ? selectedRooms.reduce((sum, r) => sum + (r.guestLimitEnabled !== false ? getRoomBaseGuests(r) : 0), 0)
      : 0;
    const applicableBedAddon = applicableAddons.find(
      (a) => a.id === "addon-bed" || /\bbed\b/i.test(a.label || "")
    );
    const selectedBedQty = (applicableBedAddon && selectedAddons.has(applicableBedAddon.id))
      ? getAddonQty(applicableBedAddon)
      : 0;
    const allowedBeds = applicableBedAddon ? (applicableBedAddon.limitEnabled ? getAddonMax(applicableBedAddon) : 1) : 0;
    const maxGuests = guestLimitEnabled ? (baseAllowedGuests + selectedBedQty) : 30;
    const maxModalGuests = maxGuests;
    if (selectedGuestCount > maxGuests) selectedGuestCount = maxGuests;

    const acOk = selectedRooms.every((r) => r.acAvailable !== false);
    const nonAcOk = selectedRooms.every((r) => r.nonAcAvailable !== false);
    const hasClimate = acOk || nonAcOk;
    if (selectedAcMode === "ac" && !acOk && nonAcOk) selectedAcMode = "non-ac";
    else if (selectedAcMode === "non-ac" && !nonAcOk && acOk) selectedAcMode = "ac";

    const isRoomUnavailable = selectedRooms.some((r) => isRoomBookedForStay(r, bookedDatesByRoom, selectedCheckDate, rawStayNights));
    const benefitsList = dedupeLabels(selectedRooms.flatMap((r) => getRoomBenefits(r)));
    const compList = dedupeLabels(selectedRooms.flatMap((r) => getRoomComplimentary(r)));
    const metaBoxesHtml = [
      benefitsList.length
        ? `<div class="room-meta-box">
            <p class="temples-label">ROOM BENEFITS</p>
            <ul class="room-meta-list">
              ${benefitsList.map((b) => `<li>✓  ${escapeHtml(b)}</li>`).join("")}
            </ul>
          </div>`
        : "",
      compList.length
        ? `<div class="room-meta-box">
            <p class="temples-label">COMPLIMENTARY</p>
            <ul class="room-meta-list">
              ${compList.map((c) => `<li>✓  ${escapeHtml(c)}</li>`).join("")}
            </ul>
          </div>`
        : "",
    ].filter(Boolean).join("");
    const metaGridHtml = metaBoxesHtml ? `<div class="room-meta-grid">${metaBoxesHtml}</div>` : "";
    const getOfferForRoom = (r) => {
      const schedList = (siteData.residency.scheduledOffersByRoom || {})[r.id] || [];
      const activeSched = schedList.find((o) => {
        if (!o || !o.label || !o.startDateTime || !o.endDateTime) return false;
        const startD = o.startDateTime.slice(0, 10);
        const endD = o.endDateTime.slice(0, 10);
        if (selectedCheckDate < startD || selectedCheckDate > endD) return false;
        const now = new Date();
        const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        if (selectedCheckDate === todayIso) {
          const sMs = new Date(o.startDateTime).getTime();
          const eMs = new Date(o.endDateTime).getTime();
          if (!Number.isNaN(sMs) && !Number.isNaN(eMs)) {
            return now.getTime() >= sMs && now.getTime() <= eMs;
          }
        }
        return true;
      });
      return ((activeSched ? activeSched.label : r.offer) || "").trim();
    };

    const offerText = getOfferForRoom(room);
    const offerBadgeHtml = offerText ? `<span class="room-offer-badge">🏷️ ${escapeHtml(offerText)}</span>` : "";

    const modeLabel = selectedAcMode === "ac" ? "AC" : "Non-AC";
    const basePriceStr = selectedAcMode === "ac" ? room.acPrice : room.nonAcPrice;
    const baseNum = parsePriceNumber(basePriceStr);

    function calcOfferDiscount(priceNum, text) {
      if (!priceNum || !text) return 0;
      const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
      if (pctMatch) {
        return Math.min(priceNum, Math.round((priceNum * parseFloat(pctMatch[1])) / 100));
      }
      const amtMatch = text.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/i);
      if (amtMatch) {
        const flat = Number(amtMatch[1].replace(/,/g, ""));
        return Math.min(priceNum, flat);
      }
      return 0;
    }

    const roomPriceParts = selectedRooms.map((r) => {
      const idx = rooms.indexOf(r);
      const rName = getCleanRoomName(idx);
      const rStr = selectedAcMode === "ac" ? r.acPrice : r.nonAcPrice;
      const rBase = parsePriceNumber(rStr);
      const rOffer = getOfferForRoom(r);
      const rDisc = calcOfferDiscount(rBase, rOffer);
      return { rName, rBase, rDisc, rNet: Math.max(0, rBase - rDisc) };
    });
    const combinedBasePerNight = roomPriceParts.reduce((s, p) => s + p.rBase, 0);
    const totalDiscount = roomPriceParts.reduce((s, p) => s + p.rDisc, 0) * stayNights;
    const discountPerRoom = calcOfferDiscount(baseNum, offerText);
    const multiRoomTotalPerNight = roomPriceParts.reduce((s, p) => s + p.rNet, 0);
    const multiRoomBreakdownHtml = isMultiRoom
      ? `${roomPriceParts
          .map(
            (p) =>
              `<span style="color:#5c0e14; font-weight:700;">${escapeHtml(p.rName)}</span> <span style="color:#a16207; font-weight:600;">(${escapeHtml(formatRupees(p.rNet))})</span>`
          )
          .join(' <span style="color:#78716c;">+</span> ')} <span style="color:#78716c;">=</span> <span style="color:#15803d; font-weight:700;">${escapeHtml(formatRupees(multiRoomTotalPerNight))}</span>${stayNights > 1 ? ` <span style="color:#78716c;">× ${stayNights}N</span>` : ""}`
      : "";

    const wrapBooked = (innerHtml) => {
      if (!isRoomUnavailable) return `<div class="room-content-wrap">${innerHtml}</div>`;
      return `
        <div class="room-content-wrap is-booked">
          <div class="room-content-inner">${innerHtml}</div>
        </div>
      `;
    };

    if (isRoomUnavailable) {
      const innerUnavailable = `
        <div class="residency-form-head">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <h3 class="residency-form-title">${escapeHtml(roomTitle)}</h3>
            ${offerBadgeHtml}
          </div>
          <span class="availability-badge unavailable">Booked</span>
        </div>
        ${metaGridHtml}
        ${hasClimate ? `
        <div class="config-block">
          <p class="temples-label">ROOM PREFERENCE</p>
          <div class="ac-toggle-group" role="group" aria-label="AC or Non-AC">
            ${acOk ? `<button type="button" class="toggle-pill ${selectedAcMode === "ac" ? "active" : ""}" disabled>AC (${escapeHtml(room.acPrice)})</button>` : ""}
            ${nonAcOk ? `<button type="button" class="toggle-pill ${selectedAcMode === "non-ac" ? "active" : ""}" disabled>Non-AC (${escapeHtml(room.nonAcPrice)})</button>` : ""}
          </div>
        </div>` : ""}
        <div class="room-booking-footer">
          <div>
            <p class="price-label">Estimated Total</p>
            <p class="package-price-value">${baseNum > 0 ? escapeHtml(formatRupees(Math.max(0, baseNum - discountPerRoom))) : escapeHtml(basePriceStr)}</p>
            <p class="price-unit">${escapeHtml(roomTitle)} · ${modeLabel}</p>
          </div>
          <div class="room-booked-stamp is-footer-stamp">BOOKED</div>
        </div>
      `;
      residencyFormCardEl.innerHTML = `${multiRoomBarHtml}${roomTabsHtml}${stayDatesRowHtml}${wrapBooked(innerUnavailable)}`;
      bindMultiRoomControls();
      document.getElementById("roomCheckDateInput")?.addEventListener("change", (e) => {
        if (e.target.value) {
          selectedCheckDate = e.target.value;
          renderResidencyForm();
        }
      });
      bindRoomDateNav();
      return;
    }

    const roomCountButtons = Array.from({ length: availableRooms }, (_, i) => i + 1)
      .map(
        (n) => `
        <button type="button" class="toggle-pill ${selectedRoomCount === n ? "active" : ""}" data-room-count="${n}" aria-pressed="${selectedRoomCount === n}">
          ${n} ${n === 1 ? "Room" : "Rooms"}
        </button>
      `
      )
      .join("");

    const lines = [
      `<div class="price-line"><span>${selectedRoomCount} × Room (${modeLabel}) · ${stayNights} ${stayNights === 1 ? "Night" : "Nights"}</span><span>${baseNum > 0 ? formatRupees(baseNum * selectedRoomCount * stayNights) : escapeHtml(basePriceStr)}</span></div>`,
    ];

    let fixedAddonTotal = 0;
    const variableAddonNames = [];
    applicableAddons.forEach((addon) => {
      if (selectedAddons.has(addon.id)) {
        const qty = getAddonQty(addon);
        if (addon.pricingType === "variable") {
          variableAddonNames.push(qty > 1 ? `${addon.label} (${qty}×)` : addon.label);
        } else {
          const mult = addon.limitEnabled ? qty : (addon.roomOccurrences || 1);
          const p = Number(addon.price || 0) * mult * stayNights;
          fixedAddonTotal += p;
        }
      }
    });

    const originalTotal = combinedBasePerNight * stayNights + fixedAddonTotal;
    const grandTotal = Math.max(0, originalTotal - totalDiscount);
    const baseTotalStr = combinedBasePerNight > 0 ? formatRupees(grandTotal) : basePriceStr;
    const origTotalStr = combinedBasePerNight > 0 && totalDiscount > 0 ? `<span class="price-strike">${escapeHtml(formatRupees(originalTotal))}</span>` : "";
    const savingsHtml = totalDiscount > 0
      ? `<p class="offer-savings-note">Offer Applied: ${escapeHtml(offerText)} (You save ${escapeHtml(formatRupees(totalDiscount))})</p>`
      : (offerText ? `<p class="offer-savings-note">Offer Included: ${escapeHtml(offerText)}</p>` : "");
    const varSuffix = variableAddonNames.length ? ` + ${variableAddonNames.join(" & ")} (as per order)` : "";
    const totalDisplay = `${baseTotalStr}${varSuffix}`;

    const acTotalPerNight = selectedRooms.reduce((s, r) => s + parsePriceNumber(r.acPrice), 0);
    const nonAcTotalPerNight = selectedRooms.reduce((s, r) => s + parsePriceNumber(r.nonAcPrice), 0);

    residencyFormCardEl.innerHTML = `
      ${multiRoomBarHtml}
      ${roomTabsHtml}
      ${stayDatesRowHtml}
      <div class="residency-form-head">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <h3 class="residency-form-title">${escapeHtml(roomTitle)}</h3>
          ${offerBadgeHtml}
        </div>
      </div>

      ${metaGridHtml}

      <div class="${hasClimate ? "room-pref-guests-grid" : ""}">
        ${hasClimate ? `
        <div class="config-block">
          <p class="temples-label">ROOM PREFERENCE</p>
          <div class="ac-toggle-group" role="group" aria-label="AC or Non-AC">
            ${acOk ? `<button type="button" class="toggle-pill ${selectedAcMode === "ac" ? "active" : ""}" data-ac="ac" aria-pressed="${selectedAcMode === "ac"}">AC (${escapeHtml(isMultiRoom ? formatRupees(acTotalPerNight) : room.acPrice)})</button>` : ""}
            ${nonAcOk ? `<button type="button" class="toggle-pill ${selectedAcMode === "non-ac" ? "active" : ""}" data-ac="non-ac" aria-pressed="${selectedAcMode === "non-ac"}">Non-AC (${escapeHtml(isMultiRoom ? formatRupees(nonAcTotalPerNight) : room.nonAcPrice)})</button>` : ""}
          </div>
        </div>` : ""}

        ${guestsOptionEnabled ? `<div class="config-block">
          <p class="temples-label">GUESTS</p>
          <div class="guest-stepper">
            <button type="button" class="guest-step-btn" id="guestMinusBtn" aria-label="Decrease guests" ${selectedGuestCount <= 1 ? "disabled" : ""}>−</button>
            <span class="guest-step-val" id="guestCountVal">${selectedGuestCount} ${selectedGuestCount === 1 ? "Guest" : "Guests"}</span>
            <button type="button" class="guest-step-btn" id="guestPlusBtn" aria-label="Increase guests" ${selectedGuestCount >= maxGuests ? "disabled" : ""}>+</button>
          </div>
        </div>` : ""}
      </div>

      <div class="config-block">
        <p class="temples-label">ADD-ONS (OPTIONAL)</p>
        <div class="addons-grid">
          ${applicableAddons.length ? applicableAddons.map((addon) => {
            const checked = selectedAddons.has(addon.id);
            const isVar = addon.pricingType === "variable";
            const hasLimit = Boolean(addon.limitEnabled);
            const maxQty = getAddonMax(addon);
            const qty = getAddonQty(addon);
            const unitPrice = Number(addon.price || 0);
            const priceLabel = isVar
              ? "As per order"
              : `+ ${formatRupees(checked && hasLimit ? unitPrice * qty : unitPrice)}`;
            const stepperHtml = checked && hasLimit ? `
              <span class="addon-stepper" role="group" aria-label="${escapeHtml(addon.label)} quantity">
                <button type="button" class="addon-step-btn" data-addon-minus="${escapeHtml(addon.id)}" ${qty <= 1 ? "disabled" : ""} aria-label="Decrease ${escapeHtml(addon.label)}">−</button>
                <span class="addon-step-val">${qty}</span>
                <button type="button" class="addon-step-btn" data-addon-plus="${escapeHtml(addon.id)}" ${qty >= maxQty ? "disabled" : ""} aria-label="Increase ${escapeHtml(addon.label)}">+</button>
              </span>
            ` : "";
            return `
              <div class="addon-row ${checked ? "selected" : ""}">
                <label class="addon-left">
                  <input type="checkbox" data-addon-id="${escapeHtml(addon.id)}" ${checked ? "checked" : ""} />
                  <span>${escapeHtml(addon.label)}</span>
                </label>
                <span class="addon-right">
                  ${stepperHtml}
                  <span class="addon-price">${priceLabel}</span>
                </span>
              </div>
            `;
          }).join("") : `<p class="room-option-desc">No add-ons available.</p>`}
        </div>
      </div>

      <div class="room-booking-footer">
        <div>
          <p class="price-label">Estimated Total</p>
          <p class="package-price-value">${origTotalStr}${escapeHtml(totalDisplay)}</p>
          ${multiRoomBreakdownHtml ? `<p class="offer-savings-note" style="line-height:1.45;">${multiRoomBreakdownHtml}</p>` : ""}
          ${savingsHtml}
          <p class="price-unit">${escapeHtml(roomTitle)} · ${modeLabel}</p>
        </div>
        <button type="button" class="btn btn-maroon" id="bookResidencyBtn">
          <span>${isMultiRoom ? `Book ${selectedRooms.length} Rooms` : `Book ${escapeHtml(roomTitle)}`}  ↗</span>
        </button>
      </div>
    `;

    bindMultiRoomControls();

    document.getElementById("roomCheckDateInput")?.addEventListener("change", (e) => {
      if (e.target.value) {
        selectedCheckDate = e.target.value;
        renderResidencyForm();
      }
    });
    bindRoomDateNav();

    residencyFormCardEl.querySelectorAll("[data-room-count]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedRoomCount = Number(btn.dataset.roomCount);
        renderResidencyForm();
      });
    });

    residencyFormCardEl.querySelectorAll("[data-ac]:not(:disabled)").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedAcMode = btn.dataset.ac;
        renderResidencyForm();
      });
    });

    residencyFormCardEl.querySelectorAll("[data-addon-id]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.addonId;
        if (cb.checked) {
          selectedAddons.add(id);
          if (!addonQuantities.has(id)) addonQuantities.set(id, 1);
        } else {
          selectedAddons.delete(id);
        }
        renderResidencyForm();
      });
    });

    residencyFormCardEl.querySelectorAll("[data-addon-minus]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.dataset.addonMinus;
        const cur = addonQuantities.get(id) || 1;
        addonQuantities.set(id, Math.max(1, cur - 1));
        renderResidencyForm();
      });
    });

    residencyFormCardEl.querySelectorAll("[data-addon-plus]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.dataset.addonPlus;
        const addon = applicableAddons.find((a) => a.id === id);
        const maxQty = addon ? getAddonMax(addon) : 1;
        const cur = addonQuantities.get(id) || 1;
        addonQuantities.set(id, Math.min(maxQty, cur + 1));
        renderResidencyForm();
      });
    });

    document.getElementById("guestMinusBtn")?.addEventListener("click", () => {
      selectedGuestCount = Math.max(1, selectedGuestCount - 1);
      renderResidencyForm();
    });

    document.getElementById("guestPlusBtn")?.addEventListener("click", () => {
      selectedGuestCount = Math.min(maxGuests, selectedGuestCount + 1);
      renderResidencyForm();
    });

    document.getElementById("bookResidencyBtn")?.addEventListener("click", () => {
      const addonLabels = applicableAddons
        .filter((a) => selectedAddons.has(a.id))
        .map((a) => {
          const qty = getAddonQty(a);
          return a.limitEnabled && qty > 1 ? `${a.label} (${qty}×)` : a.label;
        });
      const addonText = addonLabels.length ? ` | Add-ons: ${addonLabels.join(", ")}` : "";
      openRoomPolicyModal(() => {
        openModal(
          `Srinivasa Residency — ${roomTitle} (${modeLabel}) · ${selectedGuestCount} ${selectedGuestCount === 1 ? "Guest" : "Guests"}${addonText} — Est. ${totalDisplay}`,
          "RESIDENCY",
          selectedRooms.length,
          selectedRooms.map((r) => r.id).join(","),
          {
            roomName: roomTitle,
            acMode: modeLabel,
            date: selectedCheckDate,
            checkOut: selectedCheckOutDate,
            nights: stayNights,
            guests: guestsOptionEnabled ? selectedGuestCount : 1,
            guestsOptionEnabled,
            guestLimitEnabled,
            baseAllowedGuests,
            allowedBeds: selectedBedQty,
            maxGuests: maxModalGuests,
            addons: addonLabels.join(", "),
            estimatedTotal: totalDisplay,
          }
        );
      });
    });
  }

  let roomAutoTimer = null;
  function resetRoomAutoTimer() {
    if (roomAutoTimer) clearInterval(roomAutoTimer);
    const mediaList = getRoomMediaList();
    if (mediaList.length <= 1) return;
    const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
    const intervalMs = Math.max(1, Number(st.roomSlideSeconds || 5)) * 1000;
    roomAutoTimer = setInterval(() => {
      if (roomVideoEl && !roomVideoEl.hidden && !roomVideoEl.paused && !roomVideoEl.ended) return;
      const len = getRoomMediaList().length;
      if (len <= 1) return;
      currentMediaIndex = (currentMediaIndex + 1) % len;
      updateRoomMedia(true);
    }, intervalMs);
  }

  function shiftCheckDate(deltaDays) {
    const todayIso = getTodayIso();
    const parts = selectedCheckDate.split("-");
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    d.setDate(d.getDate() + deltaDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const nextIso = `${y}-${m}-${day}`;
    selectedCheckDate = nextIso < todayIso ? todayIso : nextIso;
    renderResidencyForm();
  }

  let userCalView = null;
  let userOutCalView = null;

  function renderSharedCalPopover({ pop, mode, checkIn, checkOut, bookedDates, isFullLocked, viewObj, onNavigate, onSelect }) {
    if (!pop) return;
    const todayIso = getTodayIso();
    const minSelectableIso = mode === "out" ? checkIn : todayIso;
    const minParts = minSelectableIso.split("-").map(Number);
    const minYear = minParts[0];
    const minMonth = minParts[1] - 1;

    if (viewObj.year < minYear || (viewObj.year === minYear && viewObj.month < minMonth)) {
      viewObj.year = minYear;
      viewObj.month = minMonth;
    }
    const { year, month } = viewObj;
    const isPrevMonthBlocked = year < minYear || (year === minYear && month <= minMonth);
    const monthTitle = new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const hasConflictInRange = (startIso, endInclusiveIso) => {
      if (isFullLocked) return true;
      let cur = startIso;
      for (let guard = 0; guard < 60 && cur <= endInclusiveIso; guard++) {
        if (bookedDates.has(cur)) return true;
        cur = addDaysToIso(cur, 1);
      }
      return false;
    };

    const cells = [];
    for (let e = 0; e < firstDow; e++) cells.push(`<div class="user-cal-day is-empty"></div>`);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isPast = iso < minSelectableIso;
      const isBooked = isFullLocked || bookedDates.has(iso);
      const isConflict = mode === "out" && !isPast && hasConflictInRange(checkIn, iso);
      const isBlocked = isPast || (mode === "in" && isBooked);
      const isSel = mode === "in" ? iso === checkIn : iso === checkOut;
      const cls = ["user-cal-day", isPast ? "is-past" : "", isBooked && !isPast ? "is-booked" : "", isConflict ? "is-range-blocked" : "", isSel ? "is-selected" : ""].filter(Boolean).join(" ");
      cells.push(`<button type="button" class="${cls}" data-ucal-day="${iso}" ${isBlocked ? "disabled" : ""}>${d}</button>`);
    }

    pop.innerHTML = `
      <div class="user-cal-head">
        <button type="button" class="user-cal-nav-btn" data-ucal-prev ${isPrevMonthBlocked ? "disabled" : ""}>‹</button>
        <span class="user-cal-title">${escapeHtml(monthTitle)}</span>
        <button type="button" class="user-cal-nav-btn" data-ucal-next>›</button>
      </div>
      <div class="user-cal-grid">
        <div class="user-cal-dow">S</div><div class="user-cal-dow">M</div><div class="user-cal-dow">T</div>
        <div class="user-cal-dow">W</div><div class="user-cal-dow">T</div><div class="user-cal-dow">F</div><div class="user-cal-dow">S</div>
        ${cells.join("")}
      </div>
    `;

    const applyRangeHighlight = (endIso) => {
      pop.querySelectorAll("[data-ucal-day]").forEach((btn) => {
        btn.classList.remove("range-hover-ok", "range-hover-conflict");
      });
      if (mode !== "out" || !endIso || endIso < checkIn) return;
      const conflict = hasConflictInRange(checkIn, endIso);
      const cls = conflict ? "range-hover-conflict" : "range-hover-ok";
      pop.querySelectorAll("[data-ucal-day]").forEach((btn) => {
        const dIso = btn.dataset.ucalDay;
        if (dIso >= checkIn && dIso <= endIso) {
          btn.classList.add(cls);
        }
      });
    };

    if (mode === "out" && checkOut >= checkIn) applyRangeHighlight(checkOut);

    pop.querySelector("[data-ucal-prev]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isPrevMonthBlocked) return;
      viewObj.month -= 1;
      if (viewObj.month < 0) { viewObj.month = 11; viewObj.year -= 1; }
      onNavigate();
    });
    pop.querySelector("[data-ucal-next]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      viewObj.month += 1;
      if (viewObj.month > 11) { viewObj.month = 0; viewObj.year += 1; }
      onNavigate();
    });

    const grid = pop.querySelector(".user-cal-grid");
    if (mode === "out" && grid) {
      grid.addEventListener("mouseleave", () => applyRangeHighlight(checkOut));

      // Mobile touch-hover / drag range highlight support
      grid.style.touchAction = "none";
      let touchMoved = false;
      let lastTouchDay = "";
      let touchStartX = 0;
      let touchStartY = 0;

      const handleTouchHover = (touch) => {
        if (!touch) return;
        const el = document.elementFromPoint(touch.clientX, touch.clientY);
        const dayBtn = el && el.closest ? el.closest("[data-ucal-day]:not(:disabled)") : null;
        if (dayBtn && grid.contains(dayBtn)) {
          lastTouchDay = dayBtn.dataset.ucalDay || "";
          applyRangeHighlight(lastTouchDay);
        }
      };

      grid.addEventListener("touchstart", (e) => {
        const t = e.touches && e.touches[0];
        if (!t) return;
        touchMoved = false;
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        handleTouchHover(t);
      }, { passive: true });

      grid.addEventListener("touchmove", (e) => {
        const t = e.touches && e.touches[0];
        if (!t) return;
        if (Math.abs(t.clientX - touchStartX) > 4 || Math.abs(t.clientY - touchStartY) > 4) {
          touchMoved = true;
        }
        e.preventDefault();
        handleTouchHover(t);
      }, { passive: false });

      grid.addEventListener("touchend", () => {
        if (touchMoved && lastTouchDay) {
          if (lastTouchDay >= minSelectableIso && !hasConflictInRange(checkIn, lastTouchDay)) {
            onSelect(lastTouchDay);
          } else {
            applyRangeHighlight(checkOut);
          }
        }
        touchMoved = false;
        lastTouchDay = "";
      });
    }

    pop.querySelectorAll("[data-ucal-day]:not(:disabled)").forEach((btn) => {
      if (mode === "out") {
        btn.addEventListener("mouseenter", () => applyRangeHighlight(btn.dataset.ucalDay));
      }
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (btn.dataset.ucalDay < minSelectableIso) return;
        if (mode === "in" && (isFullLocked || bookedDates.has(btn.dataset.ucalDay))) return;
        if (mode === "out" && hasConflictInRange(checkIn, btn.dataset.ucalDay)) return;
        onSelect(btn.dataset.ucalDay);
      });
    });
  }

  function renderUserCalPopover() {
    const pop = document.getElementById("userCalPopover");
    const todayIso = getTodayIso();
    if (selectedCheckDate < todayIso) selectedCheckDate = todayIso;
    const rooms = siteData.residency.roomOptions && siteData.residency.roomOptions.length ? siteData.residency.roomOptions : DEFAULT_SITE_DATA.residency.roomOptions;
    const selectedRooms = getSelectedBookingRooms(rooms);
    const bookedDates = new Set();
    selectedRooms.forEach((r) => {
      ((siteData.residency.bookedDatesByRoom || {})[r.id] || []).forEach((d) => bookedDates.add(d));
    });
    const isFullLocked = selectedRooms.some((r) => r?.availability === "Unavailable");
    if (!userCalView) {
      const p = selectedCheckDate.split("-");
      userCalView = { year: Number(p[0]), month: Number(p[1]) - 1 };
    }
    renderSharedCalPopover({
      pop,
      mode: "in",
      checkIn: selectedCheckDate,
      checkOut: selectedCheckOutDate,
      bookedDates,
      isFullLocked,
      viewObj: userCalView,
      onNavigate: renderUserCalPopover,
      onSelect: (iso) => {
        selectedCheckDate = iso;
        if (!selectedCheckOutDate || selectedCheckOutDate < selectedCheckDate) {
          selectedCheckOutDate = selectedCheckDate;
        }
        if (pop) pop.hidden = true;
        renderResidencyForm();
      },
    });
  }

  function renderUserOutCalPopover() {
    const pop = document.getElementById("userOutCalPopover");
    const rooms = siteData.residency.roomOptions && siteData.residency.roomOptions.length ? siteData.residency.roomOptions : DEFAULT_SITE_DATA.residency.roomOptions;
    const selectedRooms = getSelectedBookingRooms(rooms);
    const bookedDates = new Set();
    selectedRooms.forEach((r) => {
      ((siteData.residency.bookedDatesByRoom || {})[r.id] || []).forEach((d) => bookedDates.add(d));
    });
    const isFullLocked = selectedRooms.some((r) => r?.availability === "Unavailable");
    if (!userOutCalView) {
      const p = (selectedCheckOutDate || addDaysToIso(selectedCheckDate, 1)).split("-");
      userOutCalView = { year: Number(p[0]), month: Number(p[1]) - 1 };
    }
    renderSharedCalPopover({
      pop,
      mode: "out",
      checkIn: selectedCheckDate,
      checkOut: selectedCheckOutDate,
      bookedDates,
      isFullLocked,
      viewObj: userOutCalView,
      onNavigate: renderUserOutCalPopover,
      onSelect: (iso) => {
        selectedCheckOutDate = iso;
        if (pop) pop.hidden = true;
        renderResidencyForm();
      },
    });
  }

  function bindRoomDateNav() {
    document.getElementById("roomDatePickerLabel")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const pop = document.getElementById("userCalPopover");
      const outPop = document.getElementById("userOutCalPopover");
      if (outPop) outPop.hidden = true;
      if (!pop) return;
      const willOpen = pop.hidden;
      if (willOpen) {
        const parts = selectedCheckDate.split("-");
        userCalView = { year: Number(parts[0]), month: Number(parts[1]) - 1 };
        renderUserCalPopover();
      }
      pop.hidden = !willOpen;
    });

    document.getElementById("roomOutPickerLabel")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const pop = document.getElementById("userOutCalPopover");
      const inPop = document.getElementById("userCalPopover");
      if (inPop) inPop.hidden = true;
      if (!pop) return;
      const willOpen = pop.hidden;
      if (willOpen) {
        const parts = (selectedCheckOutDate || addDaysToIso(selectedCheckDate, 1)).split("-");
        userOutCalView = { year: Number(parts[0]), month: Number(parts[1]) - 1 };
        renderUserOutCalPopover();
      }
      pop.hidden = !willOpen;
    });
  }

  document.addEventListener("click", (e) => {
    const pop = document.getElementById("userCalPopover");
    const outPop = document.getElementById("userOutCalPopover");
    const navWrap = document.getElementById("roomDateNavWrap");
    if (navWrap && !navWrap.contains(e.target)) {
      if (pop && !pop.hidden) pop.hidden = true;
      if (outPop && !outPop.hidden) outPop.hidden = true;
    }
  });

  function updateRoomMedia(animateSwipe = false) {
    if (!roomPhotoImgEl || !roomVideoEl) return;
    const mediaList = getRoomMediaList();
    const emptyEl = document.getElementById("roomMediaEmpty");
    const emptyTextEl = document.getElementById("roomMediaEmptyText");
    const stageEl = roomPhotoImgEl.closest(".room-photo-stage");

    if (!mediaList.length) {
      roomPhotoImgEl.hidden = true;
      roomVideoEl.hidden = true;
      roomVideoEl.pause?.();
      if (roomPhotoPrevBtn) roomPhotoPrevBtn.hidden = true;
      if (roomPhotoNextBtn) roomPhotoNextBtn.hidden = true;
      stageEl?.classList.remove("is-video");
      if (emptyEl) emptyEl.hidden = false;
      if (emptyTextEl) emptyTextEl.textContent = `No photos or videos added for ${getCombinedSelectedRoomsTitle()} yet.`;
      roomPhotoTitleEl.textContent = getCombinedSelectedRoomsTitle();
      roomPhotoCounterEl.textContent = "0 / 0";
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (roomPhotoPrevBtn) roomPhotoPrevBtn.hidden = mediaList.length <= 1;
    if (roomPhotoNextBtn) roomPhotoNextBtn.hidden = mediaList.length <= 1;

    if (currentMediaIndex >= mediaList.length) currentMediaIndex = 0;
    if (currentMediaIndex < 0) currentMediaIndex = mediaList.length - 1;

    const item = mediaList[currentMediaIndex];
    const isVideo = item.type === "video" || /\.(mp4|webm|ogg)(\?|$)/i.test(item.url);
    stageEl?.classList.toggle("is-video", isVideo);

    if (isVideo) {
      roomPhotoImgEl.hidden = true;
      roomVideoEl.hidden = false;
      roomVideoEl.muted = true;
      if (roomVideoEl.getAttribute("src") !== item.url) {
        roomVideoEl.setAttribute("src", item.url);
        roomVideoEl.load();
      }
      roomVideoEl.play().catch(() => {});
    } else {
      roomVideoEl.hidden = true;
      roomVideoEl.pause?.();
      roomPhotoImgEl.hidden = false;
      roomPhotoImgEl.classList.remove("swipe-lr");
      if (animateSwipe) {
        void roomPhotoImgEl.offsetWidth;
        roomPhotoImgEl.classList.add("swipe-lr");
      }
      roomPhotoImgEl.src = item.url;
      roomPhotoImgEl.alt = item.caption || "Srinivasa Residency";
    }

    roomPhotoTitleEl.textContent = item.caption || "Srinivasa Residency";
    roomPhotoCounterEl.textContent = `${currentMediaIndex + 1} / ${mediaList.length}`;
    resetRoomAutoTimer();
  }

  roomPhotoPrevBtn?.addEventListener("click", () => {
    const len = getRoomMediaList().length;
    if (!len) return;
    currentMediaIndex = (currentMediaIndex - 1 + len) % len;
    updateRoomMedia(true);
  });

  roomPhotoNextBtn?.addEventListener("click", () => {
    const len = getRoomMediaList().length;
    if (!len) return;
    currentMediaIndex = (currentMediaIndex + 1) % len;
    updateRoomMedia(true);
  });

  // Render Special Darshan
  function renderDarshan() {
    if (!darshanDetailsEl) return;
    const d = siteData.darshan;
    darshanDetailsEl.innerHTML = `
      <p class="eyebrow">${escapeHtml(d.eyebrow)}</p>
      <h2 class="darshan-heading">
        <span>${escapeHtml(d.headingLine1)}</span>
        <span>${escapeHtml(d.headingLine2)}</span>
      </h2>
      <h3 class="darshan-temple">${escapeHtml(d.templeName)}</h3>
      <p class="darshan-desc">${escapeHtml(d.description)}</p>
      <div class="darshan-inclusions">
        ${d.inclusions.map((inc) => `<span>✓  ${escapeHtml(inc)}</span>`).join("")}
      </div>
      <div class="darshan-booking">
        <div class="darshan-price">
          <p class="price-label">Special darshan from</p>
          <p class="price-value">${escapeHtml(d.price)}</p>
        </div>
        <button type="button" class="btn btn-maroon btn-darshan" data-book="Special Darshan — ${escapeHtml(d.templeName)}">
          <span>Book Darshan  ↗</span>
        </button>
      </div>
      <div class="darshan-note">
        <p>${escapeHtml(d.noteLine1)}</p>
        <p>${escapeHtml(d.noteLine2)}</p>
      </div>
    `;
  }

  // Map temple names to photos for the Tour Photo Carousel
  function getTemplePhoto(templeName, fallbackImg) {
    const lower = String(templeName || "").toLowerCase();
    if (lower.includes("kamakshi")) return "assets/34efc.png";
    if (lower.includes("ekambareswarar")) return "assets/acea1.png";
    if (lower.includes("kailasanathar")) return "assets/ac226.png";
    if (lower.includes("varadharaja")) return "assets/34efc.png";
    if (lower.includes("kachapeshwarar")) return "assets/acea1.png";
    if (lower.includes("ulagalantha")) return "assets/ac226.png";
    if (lower.includes("kumarakottam")) return "assets/34efc.png";
    return fallbackImg || "assets/acea1.png";
  }

  const TRANSPORT_OPTIONS = [
    { id: "Auto (Max 3 Members)", label: "Auto (Max 3 Members) — ₹ 1,500", price: "₹ 1,500" },
    { id: "4-Seater Car (Non-AC)", label: "4-Seater Car (Non-AC) — ₹ 2,500", price: "₹ 2,500" },
    { id: "4-Seater Car (AC)", label: "4-Seater Car (AC) — ₹ 3,000", price: "₹ 3,000" },
    { id: "7-Seater Car (4–6 Members, Non-AC)", label: "7-Seater Car (4–6 Members, Non-AC) — ₹ 4,500", price: "₹ 4,500" },
    { id: "7-Seater Car (4–6 Members, AC)", label: "7-Seater Car (4–6 Members, AC) — ₹ 5,000", price: "₹ 5,000" },
  ];
  let selectedTransport = "";

  function getEnabledTransportOptions() {
    if (Array.isArray(siteData.transportOptions)) {
      return siteData.transportOptions
        .filter((t) => t.enabled !== false && (t.name || t.id))
        .map((t) => {
          const name = t.name || t.id;
          const rawPrice = String(t.price || "").trim();
          const price = rawPrice && !rawPrice.startsWith("₹") && /\d/.test(rawPrice) ? `₹ ${rawPrice}` : rawPrice;
          return {
            id: t.id || name,
            label: name,
            price,
          };
        });
    }
    return TRANSPORT_OPTIONS;
  }

  // Get temples list from siteData.customTemples (managed via Admin Tool)
  function getUniqueTemplesList() {
    const map = new Map();
    (siteData.customTemples || []).forEach((t) => {
      const key = t.name.trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, { name: t.name.trim(), defaultSelected: Boolean(t.defaultSelected) });
      }
    });
    return Array.from(map.values());
  }

  const selectedPkgTemples = new Map();
  const customExtraTemplesByPkg = new Map();
  let focusedTempleName = "";

  function normalizeTemple(t) {
    if (typeof t === "string") return { name: t.trim(), price: 0 };
    return {
      name: String(t?.name || "").trim(),
      price: Math.max(0, Number(t?.price || 0)),
    };
  }

  function getTemplesForPkg(pkg) {
    let baseList;
    if (Array.isArray(siteData.masterTemples)) {
      const allPkgIds = new Set((siteData.packages || []).map((p) => p.id));
      baseList = siteData.masterTemples
        .filter((t) => {
          if (!t.name) return false;
          const pkgIds = Array.isArray(t.packageIds) ? t.packageIds : [];
          const byId = pkgIds.includes(pkg.id);
          const hasValidId = pkgIds.some((id) => allPkgIds.has(id));
          const byName = !hasValidId && pkg.name && Array.isArray(t.packageNames) && t.packageNames.includes(pkg.name);
          return byId || byName;
        })
        .map((t) => ({
          name: String(t.name).trim(),
          price: Math.max(0, Number(t.price || 0)),
          media: Array.isArray(t.media) ? t.media : [],
        }));
    } else {
      baseList = (Array.isArray(pkg.temples) ? pkg.temples : []).map(normalizeTemple).filter((t) => t.name);
    }
    const extraList = customExtraTemplesByPkg.get(pkg.id);
    if (Array.isArray(extraList) && extraList.length) {
      const existingLower = new Set(baseList.map((t) => t.name.toLowerCase()));
      extraList.forEach((customName) => {
        const clean = String(customName || "").trim();
        if (clean && !existingLower.has(clean.toLowerCase())) {
          existingLower.add(clean.toLowerCase());
          baseList.push({ name: clean, price: 0, media: [], isCustomAdded: true });
        }
      });
    }
    return baseList;
  }

  function getSelectedTemplesForPkg(pkg) {
    const list = getTemplesForPkg(pkg);
    if (pkg?.fixedTemples) {
      return list;
    }
    if (!selectedPkgTemples.has(pkg.id)) {
      selectedPkgTemples.set(pkg.id, new Set(list.map((t) => t.name)));
    }
    const set = selectedPkgTemples.get(pkg.id);
    return list.filter((t) => set.has(t.name));
  }

  // Render Packages Accordion
  function getTempleTourPackages() {
    const rawPkgs = Array.isArray(siteData.packages) ? siteData.packages : [];
    return rawPkgs.filter((p) => {
      const temples = getTemplesForPkg(p);
      const isSilkPkg = /\b(silk|saree|sarees|pattu)\b/i.test(p?.name || "") && temples.length === 0;
      return !isSilkPkg;
    });
  }

  function renderSilkSareeSpotlight() {
    const mount = document.getElementById("silkSareeSpotlightMount");
    if (!mount) return;
    const saree = getSilkSareeConfig();
    if (!saree.enabled) {
      if (selectedSilkSaree) selectedSilkSaree = false;
      mount.innerHTML = "";
      return;
    }
    mount.innerHTML = `
      <div class="silk-saree-spotlight ${selectedSilkSaree ? "is-added" : ""}" data-silk-saree-card role="button" tabindex="0" aria-pressed="${selectedSilkSaree}" style="cursor:pointer;">
        <div class="silk-saree-head">
          <div>
            <span class="silk-saree-eyebrow">Separate Package · Saree Shopping</span>
            <h3 class="silk-saree-title">${escapeHtml(saree.title)}</h3>
          </div>
          <span class="silk-saree-price-tag">${selectedSilkSaree ? "Selected ✓" : "View Details →"}</span>
        </div>
        <p class="silk-saree-desc">${escapeHtml(saree.subtitle)}</p>
        ${saree.perks.length ? `
          <div class="silk-saree-perks">
            ${saree.perks.map((perk) => `<span class="silk-saree-perk">✓ ${escapeHtml(perk)}</span>`).join("")}
          </div>
        ` : ""}
      </div>
    `;
    const selectSareePkg = () => {
      selectedSilkSaree = true;
      selectedTourIndex = -1;
      expandedTourIndex = -1;
      focusedTempleName = "";
      tourAccordionListEl?.querySelectorAll(".room-acc-item").forEach((el) => {
        el.classList.remove("expanded", "selected");
        el.querySelector(".room-acc-header")?.setAttribute("aria-expanded", "false");
      });
      renderSilkSareeSpotlight();
      updateTourPreview(true);
    };
    const card = mount.querySelector("[data-silk-saree-card]");
    card?.addEventListener("click", selectSareePkg);
    card?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectSareePkg();
      }
    });
  }

  function renderPackages() {
    if (!tourAccordionListEl) return;
    const pkgs = getTempleTourPackages();
    if (!pkgs.length) {
      tourAccordionListEl.innerHTML = `<p class="room-option-desc">No packages available.</p>`;
      renderSilkSareeSpotlight();
      return;
    }

    if (expandedTourIndex >= pkgs.length) expandedTourIndex = -1;
    if (selectedTourIndex >= pkgs.length) selectedTourIndex = -1;

    const transportOptions = getEnabledTransportOptions();
    if (!selectedTransport || !transportOptions.some((t) => t.id === selectedTransport)) {
      const autoOpt = transportOptions.find((t) => /\bauto\b/i.test(t.label || t.id || ""));
      selectedTransport = autoOpt ? autoOpt.id : (transportOptions[0]?.id || "");
    }

    const pkgsHtml = pkgs.map((pkg, idx) => {
      const isExp = expandedTourIndex === idx;
      const temples = getTemplesForPkg(pkg);
      const activeSet = selectedPkgTemples.get(pkg.id) || new Set(temples.map((t) => t.name));
      if (!selectedPkgTemples.has(pkg.id)) {
        selectedPkgTemples.set(pkg.id, activeSet);
      }

      const isFixed = Boolean(pkg.fixedTemples);
      const allowCustom = Boolean(pkg.allowCustomTemples);
      const customInputBlock = allowCustom
        ? `
          <div style="margin-top: 12px;">
            <label class="form-field" style="gap: 6px;">
              <span style="font-size: 12.5px; font-weight: 600; color: var(--bg-maroon);">Apart from the above list, would you like to visit any other temple(s)?</span>
              <div style="display:flex; gap:8px; align-items:center;">
                <input type="text" class="custom-place-input" data-custom-place-pkg="${escapeHtml(pkg.id)}" placeholder="Enter temple name" style="flex:1; min-width:0; padding: 8px 11px; border: 1px solid #d5c1a4; border-radius: 6px; background: #fffdf9; font-size: 13px;" />
                <button type="button" class="btn btn-maroon btn-sm" data-custom-place-add="${escapeHtml(pkg.id)}" style="white-space:nowrap; padding:8px 14px;">+ Add</button>
              </div>
            </label>
          </div>
        `
        : "";
      const templesHtml = isFixed
        ? `
          <p class="room-option-desc">Included temples in this package:</p>
          <div class="temple-choices">
            ${temples.map((t) => {
              const isFocused = focusedTempleName === t.name;
              return `
                <div class="temple-choice selected is-fixed" data-pkg-id="${escapeHtml(pkg.id)}" data-temple="${escapeHtml(t.name)}" style="justify-content: space-between; width: 100%; cursor: pointer; ${isFocused ? "outline: 2px solid var(--gold-muted);" : ""}">
                  <span style="display:flex; align-items:center; gap:8px;">
                    <span style="color:var(--bg-maroon); font-weight:700; font-size:13px;">✓</span>
                    <span class="temple-label">${escapeHtml(t.name)}</span>
                  </span>
                  ${t.price > 0 ? `<span style="font-size:12px; font-weight:600; color:var(--gold-muted); margin-left:auto;">${escapeHtml(formatRupees(t.price))}</span>` : ""}
                </div>
              `;
            }).join("")}
          </div>
          ${customInputBlock}
        `
        : `
          <p class="room-option-desc">Select the temples you wish to visit:</p>
          <div class="temple-choices">
            ${temples.map((t) => {
              const isSel = activeSet.has(t.name);
              const isFocused = focusedTempleName === t.name;
              return `
                <div class="temple-choice ${isSel ? "selected" : ""}" data-pkg-id="${escapeHtml(pkg.id)}" data-temple="${escapeHtml(t.name)}" style="justify-content: space-between; width: 100%; cursor: pointer; ${isFocused ? "outline: 2px solid var(--gold-muted);" : ""}">
                  <span style="display:flex; align-items:center; gap:8px;">
                    <button type="button" class="temple-checkbox" data-temple-cb aria-pressed="${isSel}" aria-label="Toggle ${escapeHtml(t.name)}" style="cursor:pointer;">${isSel ? "✓" : ""}</button>
                    <span class="temple-label">${escapeHtml(t.name)}</span>
                  </span>
                  ${t.price > 0 ? `<span style="font-size:12px; font-weight:600; color:var(--gold-muted); margin-left:auto;">${escapeHtml(formatRupees(t.price))}</span>` : ""}
                </div>
              `;
            }).join("")}
          </div>
          ${customInputBlock}
        `;

      return `
        <div class="room-acc-item ${isExp ? "expanded" : ""}" data-tour-idx="${idx}">
          <button type="button" class="room-acc-header" aria-expanded="${isExp}">
            <div class="room-acc-title-wrap">
              <span class="room-acc-name">${escapeHtml(pkg.name || "Tour Package")}</span>
              <span class="room-acc-sub">${escapeHtml(pkg.summary || `${temples.length} Temples · ${pkg.duration || "1 day"}`)}</span>
            </div>
            <div class="room-acc-right">
              <span class="availability-badge ${isFixed ? "available" : "request"}">${isFixed ? "Fixed Package" : "Customizable"}</span>
              <span class="room-acc-chevron" aria-hidden="true">▾</span>
            </div>
          </button>
          <div class="room-acc-collapse">
            <div class="room-acc-collapse-inner">
              <div class="room-acc-body">
                ${templesHtml}
                <p class="room-option-desc" style="margin-top: 14px;">Select Transport <span style="color:#b91c1c;">*</span></p>
                <div id="transportChoices" style="display: flex; flex-direction: column; gap: 8px;">
                  ${(() => {
                    const groups = [];
                    const groupMap = new Map();
                    transportOptions.forEach((tr) => {
                      const base = (tr.id || "")
                        .replace(/,?\s*(Non-AC|AC)\b/gi, "")
                        .replace(/\(\s*\)/g, "")
                        .replace(/\s+/g, " ")
                        .trim()
                        .toLowerCase();
                      if (!groupMap.has(base)) {
                        const arr = [];
                        groupMap.set(base, arr);
                        groups.push(arr);
                      }
                      groupMap.get(base).push(tr);
                    });
                    return groups.length
                      ? groups
                      .map((grp) => {
                        const cols = grp.length > 1 ? "repeat(2, minmax(0, 1fr))" : "1fr";
                        return `
                          <div style="display: grid; grid-template-columns: ${cols}; gap: 8px;">
                            ${grp
                              .map((tr) => {
                                const isSel = selectedTransport === tr.id;
                                return `
                                  <button type="button" class="temple-choice ${isSel ? "selected" : ""}" data-transport="${escapeHtml(tr.id)}" aria-pressed="${isSel}" style="justify-content: space-between; width: 100%;">
                                    <span style="display:flex; align-items:center; gap:8px;">
                                      <span class="temple-checkbox" aria-hidden="true">${isSel ? "✓" : ""}</span>
                                      <span class="temple-label">${escapeHtml(tr.label)}</span>
                                    </span>
                                    <span style="font-size:12px; font-weight:600; color:var(--gold-muted);">${escapeHtml(tr.price)}</span>
                                  </button>
                                `;
                              })
                              .join("")}
                          </div>
                        `;
                      })
                      .join("")
                      : `<p class="room-option-desc">No transport options enabled.</p>`;
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join("");

    tourAccordionListEl.innerHTML = pkgsHtml;
    renderSilkSareeSpotlight();

    tourAccordionListEl.querySelectorAll("[data-transport]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const clickedId = btn.dataset.transport;
        if (!clickedId || selectedTransport === clickedId) return;
        selectedTransport = clickedId;
        tourAccordionListEl.querySelectorAll("[data-transport]").forEach((b) => {
          const active = b.dataset.transport === selectedTransport;
          b.classList.toggle("selected", active);
          b.setAttribute("aria-pressed", String(active));
          const cb = b.querySelector(".temple-checkbox");
          if (cb) cb.textContent = active ? "✓" : "";
        });
        updateTourPreview();
      });
    });

    // Bind simultaneous smooth open/close for Tours accordion (click again to collapse; right keeps last selected)
    tourAccordionListEl.querySelectorAll(".room-acc-header").forEach((hdr) => {
      hdr.addEventListener("click", () => {
        const item = hdr.closest(".room-acc-item");
        const idx = Number(item.dataset.tourIdx);
        const willExpand = expandedTourIndex !== idx;
        expandedTourIndex = willExpand ? idx : -1;

        if (selectedTourIndex !== idx) {
          selectedTourIndex = idx;
          currentTourPhotoIndex = 0;
        }
        if (selectedSilkSaree) {
          selectedSilkSaree = false;
          renderSilkSareeSpotlight();
        }
        focusedTempleName = "";

        tourAccordionListEl.querySelectorAll(".room-acc-item").forEach((el) => {
          const itemIdx = Number(el.dataset.tourIdx);
          const isMatch = itemIdx === expandedTourIndex;
          el.classList.toggle("expanded", isMatch);
          el.classList.toggle("selected", itemIdx === selectedTourIndex);
          el.querySelector(".room-acc-header")?.setAttribute("aria-expanded", String(isMatch));
        });

        if (willExpand) {
          item.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
        updateTourPreview();
      });
    });

    // Bind custom temple checkbox toggle vs row focus
    tourAccordionListEl.querySelectorAll(".temple-choice[data-pkg-id]").forEach((row) => {
      const pkgId = row.dataset.pkgId;
      const name = row.dataset.temple;
      const cbBtn = row.querySelector("[data-temple-cb]");

      const toggleTempleRow = () => {
        if (!cbBtn) return;
        const set = selectedPkgTemples.get(pkgId) || new Set();
        const isSel = row.classList.toggle("selected");
        cbBtn.setAttribute("aria-pressed", String(isSel));
        cbBtn.textContent = isSel ? "✓" : "";
        if (isSel) set.add(name);
        else set.delete(name);
        selectedPkgTemples.set(pkgId, set);
        currentTourPhotoIndex = 0;
        updateTourPreview();
      };

      cbBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleTempleRow();
      });

      row.addEventListener("click", () => {
        if (cbBtn) {
          toggleTempleRow();
          return;
        }
        focusedTempleName = focusedTempleName === name ? "" : name;
        tourAccordionListEl.querySelectorAll(".temple-choice[data-pkg-id]").forEach((r) => {
          r.style.outline = r.dataset.temple === focusedTempleName ? "2px solid var(--gold-muted)" : "";
        });
        currentTourPhotoIndex = 0;
        updateTourPreview();
      });
    });

    const addCustomTempleForPkg = (pkgId, rawVal) => {
      const name = String(rawVal || "").trim();
      if (!pkgId || !name) return;
      const existing = customExtraTemplesByPkg.get(pkgId) || [];
      if (!existing.some((x) => x.toLowerCase() === name.toLowerCase())) {
        existing.push(name);
        customExtraTemplesByPkg.set(pkgId, existing);
      }
      const set = selectedPkgTemples.get(pkgId) || new Set();
      set.add(name);
      selectedPkgTemples.set(pkgId, set);
      renderPackages();
      const inpAfter = tourAccordionListEl.querySelector(`[data-custom-place-pkg="${pkgId}"]`);
      inpAfter?.focus();
    };

    tourAccordionListEl.querySelectorAll("[data-custom-place-pkg]").forEach((inp) => {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addCustomTempleForPkg(inp.getAttribute("data-custom-place-pkg"), inp.value);
        }
      });
    });

    tourAccordionListEl.querySelectorAll("[data-custom-place-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pkgId = btn.getAttribute("data-custom-place-add");
        const inp = tourAccordionListEl.querySelector(`[data-custom-place-pkg="${pkgId}"]`);
        addCustomTempleForPkg(pkgId, inp?.value || "");
      });
    });
    updateTourPreview();
  }

  function renderCustomTemples() {
    // Handled inside renderPackages() Custom Package accordion item
  }

  function getCurrentTourSlides() {
    const pkgs = getTempleTourPackages();
    const pkg = selectedTourIndex >= 0 ? pkgs[selectedTourIndex] : null;
    if (!pkg) return [{ name: "Select a Tour Package", src: pkgs[0]?.image || "assets/acea1.png", type: "image" }];
    const title = pkg.name || "Tour Package";
    const fallbackImg = pkg.image || "assets/acea1.png";
    const selectedTemples = getSelectedTemplesForPkg(pkg);
    const allPkgTemples = getTemplesForPkg(pkg);
    const focusedObj = focusedTempleName ? allPkgTemples.find((t) => t.name === focusedTempleName) : null;
    const slideSources = focusedObj ? [focusedObj] : selectedTemples;

    const slides = [];
    slideSources.forEach((t) => {
      const mediaItems = Array.isArray(t.media) ? t.media.filter((m) => m && m.url) : [];
      if (mediaItems.length) {
        mediaItems.forEach((m) => {
          const isVid = m.type === "video" || /\.(mp4|webm|ogg)(\?|$)/i.test(m.url);
          slides.push({ name: t.name, src: m.url, type: isVid ? "video" : "image" });
        });
      } else {
        slides.push({ name: t.name, src: getTemplePhoto(t.name, fallbackImg), type: "image" });
      }
    });
    if (!slides.length) {
      slides.push({ name: title, src: fallbackImg, type: "image" });
    }
    return slides;
  }

  function scheduleTourSlideAdvance(slides) {
    if (tourAutoTimer) {
      clearTimeout(tourAutoTimer);
      tourAutoTimer = null;
    }
    if (tourVideoEl) {
      tourVideoEl.onended = null;
    }
    if (!slides || slides.length <= 1) {
      if (tourVideoEl && slides?.[0]?.type === "video") {
        tourVideoEl.loop = true;
      }
      return;
    }
    const currentSlide = slides[currentTourPhotoIndex];
    if (currentSlide?.type === "video" && tourVideoEl) {
      tourVideoEl.loop = false;
      tourVideoEl.onended = () => {
        currentTourPhotoIndex = (currentTourPhotoIndex + 1) % slides.length;
        updateTourPreview(true);
      };
    } else {
      tourAutoTimer = setTimeout(() => {
        const latestSlides = getCurrentTourSlides();
        if (latestSlides.length <= 1) return;
        currentTourPhotoIndex = (currentTourPhotoIndex + 1) % latestSlides.length;
        updateTourPreview(true);
      }, 5000);
    }
  }

  function updateTourPreview(animateSwipe = false) {
    if (!tourPhotoImgEl) return;

    const amountBlockEl = document.getElementById("tourAmountBlock");
    const sareeContactBtn = document.getElementById("tourSareeContactBtn");
    const sareeContactTextEl = document.getElementById("tourSareeContactText");
    const saree = getSilkSareeConfig();

    if (selectedSilkSaree && saree.enabled) {
      const stageEl = tourPhotoImgEl.closest(".room-photo-stage");
      stageEl?.classList.remove("is-video");
      if (tourVideoEl) {
        tourVideoEl.hidden = true;
        tourVideoEl.pause?.();
      }
      tourPhotoImgEl.hidden = false;
      tourPhotoImgEl.src = "assets/acea1.png";
      tourPhotoImgEl.alt = saree.title;
      if (tourPhotoPrevBtn) tourPhotoPrevBtn.hidden = true;
      if (tourPhotoNextBtn) tourPhotoNextBtn.hidden = true;
      tourPhotoTitleEl.textContent = saree.title;
      tourPhotoCounterEl.textContent = "1 / 1";
      tourDurationBadgeEl.textContent = "Saree Shopping · Contact Only";
      tourCoveredTemplesEl.innerHTML = saree.perks.length
        ? saree.perks.map((perk) => `<span class="tour-temple-chip">✓ ${escapeHtml(perk)}</span>`).join("")
        : `<span class="tour-temple-chip">${escapeHtml(saree.subtitle)}</span>`;
      tourBreakdownListEl.innerHTML = `<div class="price-line muted"><span>${escapeHtml(saree.subtitle)}</span></div>`;
      tourBreakdownListEl.hidden = false;
      if (amountBlockEl) amountBlockEl.hidden = true;
      if (bookTourBtn) bookTourBtn.hidden = true;
      if (sareeContactBtn) {
        const digits = String(saree.contactPhone || "").replace(/[^\d+]/g, "");
        sareeContactBtn.href = digits ? `tel:${digits}` : "tel:+918248255624";
        if (sareeContactTextEl) sareeContactTextEl.textContent = `Contact (${saree.contactPhone})`;
        sareeContactBtn.hidden = false;
      }
      return;
    }

    if (amountBlockEl) amountBlockEl.hidden = false;
    if (bookTourBtn) bookTourBtn.hidden = false;
    if (sareeContactBtn) sareeContactBtn.hidden = true;

    const pkgs = getTempleTourPackages();
    const pkg = selectedTourIndex >= 0 ? pkgs[selectedTourIndex] : null;
    if (!pkg) {
      const slides = getCurrentTourSlides();
      const stageEl = tourPhotoImgEl.closest(".room-photo-stage");
      stageEl?.classList.remove("is-video");
      if (tourVideoEl) {
        tourVideoEl.hidden = true;
        tourVideoEl.pause?.();
      }
      tourPhotoImgEl.hidden = false;
      tourPhotoImgEl.src = slides[0]?.src || "assets/acea1.png";
      tourPhotoImgEl.alt = "Select a Tour Package";
      if (tourPhotoPrevBtn) tourPhotoPrevBtn.hidden = true;
      if (tourPhotoNextBtn) tourPhotoNextBtn.hidden = true;
      tourPhotoTitleEl.textContent = "Select a Tour Package";
      tourPhotoCounterEl.textContent = "1 / 1";
      scheduleTourSlideAdvance(slides);
      tourDurationBadgeEl.textContent = "Select a Package";
      tourCoveredTemplesEl.innerHTML = `<span class="tour-temple-chip">Please select a package on the left</span>`;
      tourBreakdownListEl.innerHTML = "";
      tourBreakdownListEl.hidden = true;
      tourSelectedPriceEl.textContent = "₹ 0";
      tourSelectedMetaEl.textContent = "Choose a package on the left to view temples & pricing";
      const sareeTagEl = document.getElementById("tourSareeAddedTag");
      if (sareeTagEl) sareeTagEl.hidden = true;
      return;
    }

    const title = pkg.name || "Tour Package";
    const enabledTransports = getEnabledTransportOptions();
    const selectedTr = selectedTransport ? (enabledTransports.find((t) => t.id === selectedTransport) || null) : null;

    const selectedTemples = getSelectedTemplesForPkg(pkg);
    const templeNames = selectedTemples.map((t) => t.name);

    const templesTotal = selectedTemples.reduce((sum, t) => sum + Number(t.price || 0), 0);
    const transportPriceNum = selectedTr ? parsePriceNumber(selectedTr.price) : 0;
    const grandTotal = templesTotal + transportPriceNum;
    const priceDisplay = grandTotal > 0 ? formatRupees(grandTotal) : (selectedTr?.price || "₹ 0");

    const duration = `${templeNames.length} ${templeNames.length === 1 ? "Place" : "Places"} Selected`;
    const meta = [title, selectedTr?.label].filter(Boolean).join(" · ");

    const slides = getCurrentTourSlides();
    const stageEl = tourPhotoImgEl.closest(".room-photo-stage");

    if (currentTourPhotoIndex >= slides.length) currentTourPhotoIndex = 0;
    if (currentTourPhotoIndex < 0) currentTourPhotoIndex = slides.length - 1;

    if (tourPhotoPrevBtn) tourPhotoPrevBtn.hidden = slides.length <= 1;
    if (tourPhotoNextBtn) tourPhotoNextBtn.hidden = slides.length <= 1;

    const currentSlide = slides[currentTourPhotoIndex];
    const isVideo = currentSlide.type === "video";
    stageEl?.classList.toggle("is-video", isVideo);

    if (isVideo && tourVideoEl) {
      tourPhotoImgEl.hidden = true;
      tourVideoEl.hidden = false;
      tourVideoEl.muted = true;
      tourVideoEl.loop = slides.length <= 1;
      if (tourVideoEl.getAttribute("src") !== currentSlide.src) {
        tourVideoEl.setAttribute("src", currentSlide.src);
        tourVideoEl.load();
      } else {
        try { tourVideoEl.currentTime = 0; } catch {}
      }
      tourVideoEl.play().catch(() => {});
    } else {
      if (tourVideoEl) {
        tourVideoEl.hidden = true;
        tourVideoEl.pause?.();
      }
      tourPhotoImgEl.hidden = false;
      tourPhotoImgEl.classList.remove("swipe-lr");
      if (animateSwipe) {
        void tourPhotoImgEl.offsetWidth;
        tourPhotoImgEl.classList.add("swipe-lr");
      }
      tourPhotoImgEl.src = currentSlide.src;
      tourPhotoImgEl.alt = currentSlide.name;
    }

    tourPhotoTitleEl.textContent = currentSlide.name;
    tourPhotoCounterEl.textContent = `${currentTourPhotoIndex + 1} / ${slides.length}`;
    scheduleTourSlideAdvance(slides);

    tourDurationBadgeEl.textContent = duration;
    tourCoveredTemplesEl.innerHTML = templeNames.length
      ? templeNames.map((t) => `<span class="tour-temple-chip" title="${escapeHtml(t)}">${escapeHtml(t)}</span>`).join("")
      : `<span class="tour-temple-chip">Select temples on the left</span>`;

    const breakdownRows = [];
    if (selectedTr) {
      breakdownRows.push(
        `<div class="price-line muted"><span>✓ Transport: ${escapeHtml(selectedTr.label)}</span><span>${escapeHtml(selectedTr.price || "Included")}</span></div>`
      );
    }
    tourBreakdownListEl.innerHTML = breakdownRows.join("");
    tourBreakdownListEl.hidden = breakdownRows.length === 0;

    tourSelectedPriceEl.textContent = priceDisplay;
    tourSelectedMetaEl.textContent = meta;
    const sareeTagEl = document.getElementById("tourSareeAddedTag");
    if (sareeTagEl) sareeTagEl.hidden = true;
  }

  tourPhotoPrevBtn?.addEventListener("click", () => {
    const len = Math.max(getCurrentTourSlides().length, 1);
    currentTourPhotoIndex = (currentTourPhotoIndex - 1 + len) % len;
    updateTourPreview(true);
  });

  tourPhotoNextBtn?.addEventListener("click", () => {
    const len = Math.max(getCurrentTourSlides().length, 1);
    currentTourPhotoIndex = (currentTourPhotoIndex + 1) % len;
    updateTourPreview(true);
  });

  function getTransportGuestLimit(transportText) {
    const t = String(transportText || "").toLowerCase();
    if (!t) return 30;
    if (/\bvan\b|tempo|traveller|minibus|\bbus\b/.test(t)) return 50;
    if (/7[\s-]*seater|innova|ertiga|xuv|suv|4\s*[–-]\s*6/.test(t)) return 6;
    if (/4[\s-]*seater|sedan|hatchback|\bauto\b|max\s*3/.test(t)) return 3;
    const explicitMax = t.match(/max\s*(\d+)/);
    if (explicitMax) return Math.max(1, Number(explicitMax[1]));
    return 30;
  }

  function getShortTransportName(tr) {
    if (!tr) return "";
    const raw = String(tr.label || tr.id || "").trim();
    const lower = raw.toLowerCase();
    if (/\bauto\b/.test(lower)) return "Auto";
    if (/7[\s-]*seater/.test(lower)) return "7 Seater";
    if (/4[\s-]*seater/.test(lower)) return "4 Seater";
    if (/\bvan\b/.test(lower)) return "Van";
    return raw.replace(/\s*\([^)]*\)/g, "").trim();
  }

  function formatModalTransportLabel(tr) {
    if (!tr) return "";
    const shortName = getShortTransportName(tr);
    return tr.price ? `${shortName} (${tr.price})` : shortName;
  }

  bookTourBtn?.addEventListener("click", () => {
    const pkgs = getTempleTourPackages();
    if (selectedTourIndex < 0 || selectedTourIndex >= pkgs.length || !pkgs[selectedTourIndex]) {
      showUserCenterAlert("Please select a tour package on the left before booking.", "Select Tour Package");
      return;
    }
    const enabledTransports = getEnabledTransportOptions();
    if (enabledTransports.length && !selectedTransport) {
      showUserCenterAlert("Please select a transport option to continue.", "Transport Mandatory");
      return;
    }
    const p = pkgs[selectedTourIndex];
    const selectedTr = enabledTransports.find((t) => t.id === selectedTransport) || null;
    const transportShort = getShortTransportName(selectedTr);
    const transportText = formatModalTransportLabel(selectedTr);
    const maxGuests = getTransportGuestLimit(selectedTr?.label || selectedTr?.id || "");
    const durText = tourDurationBadgeEl?.textContent || p.duration || "";
    const priceText = tourSelectedPriceEl?.textContent || p.price || "";
    const selectedTempleObjs = getSelectedTemplesForPkg(p);
    const selectedPlaces = selectedTempleObjs.map((t) => t.name).filter(Boolean);
    const templesText = selectedPlaces.join(", ");
    const templesTotal = selectedTempleObjs.reduce((sum, t) => sum + Number(t.price || 0), 0);
    const transportPriceNum = selectedTr ? parsePriceNumber(selectedTr.price) : 0;
    openModal(
      `${p.name}${durText ? ` (${durText})` : ""}${priceText ? ` — ${priceText}` : ""}`,
      "TOUR",
      1,
      "",
      {
        packageName: p.name,
        duration: durText,
        placesList: selectedPlaces,
        temples: templesText,
        transport: transportText,
        transportShort,
        transportPriceNum,
        templesTotal,
        sareePriceNum: 0,
        silkSaree: "",
        price: priceText,
        maxGuests,
        guestLimitEnabled: true,
      }
    );
  });

  // Render Facilities
  function renderFacilities() {
    if (!facilitiesGridEl) return;
    facilitiesGridEl.innerHTML = siteData.residency.facilities
      .map(
        (f) => `
      <div class="facility-item">
        <img src="${escapeHtml(f.icon || "assets/0b69a.svg")}" alt="" width="36" height="36" class="facility-icon" />
        <p class="facility-name">${escapeHtml(f.name)}</p>
      </div>
    `
      )
      .join("");
  }

  // Render Footer Contact & Interactive Google Map
  function renderFooterContact() {
    const c = siteData.contact;
    const singleAddr = [c.addressLine1, c.addressLine2].filter((s) => s && !s.includes("[Street address]")).join(", ");
    footerContactEl.innerHTML = `
      <h3 class="footer-col-title">Let’s plan your visit</h3>
      <p class="footer-contact-line"><span class="footer-contact-key">Phone</span> <span class="footer-contact-val">${escapeHtml(c.phone)}</span></p>
      <p class="footer-contact-line"><span class="footer-contact-key">WhatsApp</span> <span class="footer-contact-val">${escapeHtml(c.whatsapp)}</span></p>
      <p class="footer-contact-line"><span class="footer-contact-key">Email</span> <span class="footer-contact-val">${escapeHtml(c.email)}</span></p>
      <div class="footer-address">
        <p><span class="footer-contact-key">Address</span> <span class="footer-contact-val">${escapeHtml(singleAddr || c.addressLine1 || "")}</span></p>
      </div>
    `;

    const topContactEl = document.getElementById("topUtilityContact");
    if (topContactEl) {
      const addrText = singleAddr || c.addressLine1 || "Kanchipuram, Tamil Nadu";
      const pinnedQuery = c.mapEmbedQuery || c.mapLocation || addrText;
      const mapHref =
        c.mapLink && !c.mapLink.includes("/maps/embed")
          ? c.mapLink
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pinnedQuery)}`;
      const phoneHref = c.phone ? `tel:${c.phone.replace(/[^+\d]/g, "")}` : "#";
      const emailHref = c.email ? `mailto:${c.email}` : "#";
      topContactEl.innerHTML = `
        <a href="${escapeHtml(mapHref)}" target="_blank" rel="noopener noreferrer" class="top-utility-item top-utility-map" aria-label="Open location in Google Maps" title="Open in Google Maps">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
          <span class="top-utility-addr" title="${escapeHtml(addrText)}">${escapeHtml(addrText)}</span>
        </a>
        ${c.phone ? `<a href="${escapeHtml(phoneHref)}" class="top-utility-item top-utility-phone" aria-label="Call ${escapeHtml(c.phone)}" title="Call ${escapeHtml(c.phone)}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg><span class="top-utility-text">${escapeHtml(c.phone)}</span></a>` : ""}
        ${c.email ? `<a href="${escapeHtml(emailHref)}" class="top-utility-item top-utility-email" aria-label="Email ${escapeHtml(c.email)}" title="Email ${escapeHtml(c.email)}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg><span class="top-utility-text">${escapeHtml(c.email)}</span></a>` : ""}
      `;
    }
    const waLink = document.getElementById("topWhatsappLink");
    if (waLink && c.whatsapp) {
      const digits = c.whatsapp.replace(/\D/g, "");
      if (digits) waLink.href = `https://wa.me/${digits}`;
    }

    const mapWrap = document.getElementById("footerMapWrap");
    if (mapWrap) {
      const cleanLine1 = (c.addressLine1 && !c.addressLine1.includes("[Street address]")) ? c.addressLine1 : "";
      const fallbackAddr = [cleanLine1, c.addressLine2].filter(Boolean).join(", ") || "Kanchipuram";
      const query = (c.mapEmbedQuery || c.mapLocation || fallbackAddr).trim();
      const encoded = encodeURIComponent(query);
      const embedSrc =
        c.mapLink && c.mapLink.includes("/maps/embed")
          ? c.mapLink
          : `https://maps.google.com/maps?q=${encoded}&t=&z=17&ie=UTF8&iwloc=&output=embed`;
      const directHref =
        c.mapLink && !c.mapLink.includes("/maps/embed")
          ? c.mapLink
          : `https://www.google.com/maps/search/?api=1&query=${encoded}`;

      mapWrap.innerHTML = `
        <div class="footer-map-head">
          <h3 class="footer-col-title">Find us on Google Maps</h3>
          <a href="${escapeHtml(directHref)}" target="_blank" rel="noopener noreferrer" class="footer-map-link">Open in Maps ↗</a>
        </div>
        <iframe
          class="footer-map-frame"
          src="${escapeHtml(embedSrc)}"
          title="Srinivasa Residency Location Map"
          loading="lazy"
          referrerpolicy="no-referrer-when-downgrade"
          allowfullscreen
        ></iframe>
      `;
    }
  }

  function bindDynamicBookButtons() {
    document.querySelectorAll("[data-book]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isHeader = btn.getAttribute("data-book-header") === "true";
        if (isHeader) {
          const targetId = activeCategory === "tours" ? "toursBookingBox" : "residencyBookingForm";
          const targetEl = document.getElementById(targetId);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
            targetEl.classList.remove("booking-focus-pulse");
            void targetEl.offsetWidth;
            targetEl.classList.add("booking-focus-pulse");
            setTimeout(() => targetEl.classList.remove("booking-focus-pulse"), 1100);
          }
          return;
        }
        openModal(
          btn.getAttribute("data-book") || "General Booking",
          "TOUR",
          1,
          "",
          {}
        );
      });
    });
  }

  if (planCustomTripBtn) {
    planCustomTripBtn.addEventListener("click", () => {
      const selected = Array.from(document.querySelectorAll(".temple-choice.selected"))
        .map((el) => el.getAttribute("data-temple"))
        .filter(Boolean);
      const extraPlace = customPlaceInput?.value.trim();
      if (extraPlace) {
        selected.push(`Custom: ${extraPlace}`);
      }
      const label =
        selected.length > 0
          ? `Custom Tour (${selected.join(", ")})`
          : "Custom Tour — Kanchipuram";
      openModal(label, "TOUR", 1, "", {
        packageName: "Custom Temple Tour",
        temples: selected.join(", "),
        maxGuests: 50,
        guestLimitEnabled: true,
      });
    });
  }

  modalCloseBtn?.addEventListener("click", closeModal);
  modalDoneBtn?.addEventListener("click", closeModal);

  modal?.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });

  document.getElementById("modalGuestsCountInput")?.addEventListener("input", (e) => {
    const inp = e.currentTarget;
    const maxLimit = Math.max(1, Number(inp.max || 30));
    if (Number(inp.value) > maxLimit) {
      inp.value = String(maxLimit);
      showUserCenterAlert(`Maximum ${maxLimit} ${maxLimit === 1 ? "guest is" : "guests are"} allowed for the selected transport mode.`, "Guest Limit Reached");
    }
    syncModalGuestsStateFromDom();
    renderModalGuestCards();
  });

  document.getElementById("modalGuestsMinusBtn")?.addEventListener("click", (e) => {
    e.preventDefault();
    const inp = document.getElementById("modalGuestsCountInput");
    if (!inp) return;
    const cur = Math.max(1, Number(inp.value || 1));
    if (cur > 1) {
      inp.value = String(cur - 1);
      syncModalGuestsStateFromDom();
      renderModalGuestCards();
    }
  });

  document.getElementById("modalGuestsPlusBtn")?.addEventListener("click", (e) => {
    e.preventDefault();
    const inp = document.getElementById("modalGuestsCountInput");
    if (!inp) return;
    const maxLimit = Math.max(1, Number(inp.max || 30));
    const cur = Math.max(1, Number(inp.value || 1));
    if (cur < maxLimit) {
      inp.value = String(cur + 1);
      syncModalGuestsStateFromDom();
      renderModalGuestCards();
    } else {
      showUserCenterAlert(`Maximum ${maxLimit} ${maxLimit === 1 ? "guest is" : "guests are"} allowed for the selected transport mode.`, "Guest Limit Reached");
    }
  });

  document.getElementById("modalTourInBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const inPop = document.getElementById("modalTourInCalPop");
    const outPop = document.getElementById("modalTourOutCalPop");
    if (outPop) outPop.hidden = true;
    if (!inPop) return;
    const willOpen = inPop.hidden;
    if (willOpen) {
      const p = tourModalCheckIn.split("-");
      tourInCalView = { year: Number(p[0]), month: Number(p[1]) - 1 };
      renderTourModalCalPopover("in");
    }
    inPop.hidden = !willOpen;
  });

  document.getElementById("modalTourOutBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const inPop = document.getElementById("modalTourInCalPop");
    const outPop = document.getElementById("modalTourOutCalPop");
    if (inPop) inPop.hidden = true;
    if (!outPop) return;
    const willOpen = outPop.hidden;
    if (willOpen) {
      const p = (tourModalCheckOut || tourModalCheckIn).split("-");
      tourOutCalView = { year: Number(p[0]), month: Number(p[1]) - 1 };
      renderTourModalCalPopover("out");
    }
    outPop.hidden = !willOpen;
  });

  document.addEventListener("click", (e) => {
    const row = document.getElementById("modalTourDatesRow");
    if (row && !row.contains(e.target)) {
      const inPop = document.getElementById("modalTourInCalPop");
      const outPop = document.getElementById("modalTourOutCalPop");
      if (inPop) inPop.hidden = true;
      if (outPop) outPop.hidden = true;
    }
  });

  const modalExtraDateInputEl = document.getElementById("modalExtraDateInput");
  const modalExtraCheckOutInputEl = document.getElementById("modalExtraCheckOutInput");
  modalExtraDateInputEl?.addEventListener("change", () => {
    const inVal = modalExtraDateInputEl.value || getTodayIso();
    if (modalExtraCheckOutInputEl) {
      modalExtraCheckOutInputEl.min = inVal;
      if (!modalExtraCheckOutInputEl.value || modalExtraCheckOutInputEl.value < inVal) {
        modalExtraCheckOutInputEl.value = inVal;
      }
      pendingBookingMeta.checkOut = modalExtraCheckOutInputEl.value;
    }
    pendingBookingMeta.date = inVal;
    renderModalSummaryCard();
  });
  modalExtraCheckOutInputEl?.addEventListener("change", () => {
    const inVal = modalExtraDateInputEl?.value || getTodayIso();
    let outVal = modalExtraCheckOutInputEl.value || inVal;
    if (outVal < inVal) {
      outVal = inVal;
      modalExtraCheckOutInputEl.value = outVal;
    }
    pendingBookingMeta.checkOut = outVal;
    renderModalSummaryCard();
  });

  bookingForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    syncModalGuestsStateFromDom();
    const guestsInput = document.getElementById("modalGuestsCountInput");
    const maxLimit = Math.max(1, Number(guestsInput?.max || 30));
    const count = Math.min(maxLimit, Math.max(1, Number(guestsInput?.value || 1)));
    const guests = modalGuestsState.slice(0, count);
    const primary = guests[modalPrimaryGuestIdx] || guests[0] || {};
    if (pendingBookingType === "RESIDENCY" && Number(primary.age || 0) < 18) {
      showUserCenterAlert("Primary guest must be at least 18 years old.", "Age Requirement");
      return;
    }
    const guestSummary = pendingBookingType === "TOUR"
      ? guests
          .map((g, i) => `${i + 1}) ${g.name} (Age ${g.age}, ${g.gender || "-"}, Ph ${g.phone}${i === modalPrimaryGuestIdx ? ", Primary" : ""})`)
          .join("; ")
      : guests
          .map((g, i) => `${i + 1}) ${g.name} (Age ${g.age}, ${g.idType || "Aadhaar"} ${g.aadhaar}${i === modalPrimaryGuestIdx ? ", Primary" : ""})`)
          .join("; ");
    const tourDays = Math.max(1, diffNights(tourModalCheckIn, tourModalCheckOut || tourModalCheckIn) + 1);
    const tourComputedTotal =
      (Number(pendingBookingMeta.transportPriceNum || 0) * tourDays) +
      (Number(pendingBookingMeta.templesTotal || 0) * tourDays) +
      Number(pendingBookingMeta.sareePriceNum || 0);
    const tourEstimatedTotal = tourComputedTotal > 0 ? formatRupees(tourComputedTotal) : (pendingBookingMeta.price || "");

    const combinedNotes = [
      primary.email ? `Email: ${primary.email}` : "",
      primary.address ? `Address: ${primary.address}` : "",
      pendingBookingType === "RESIDENCY" && pendingBookingMeta.checkOut ? `Check-out: ${pendingBookingMeta.checkOut}` : "",
      pendingBookingType === "RESIDENCY" && pendingBookingMeta.nights ? `Days: ${pendingBookingMeta.nights}` : "",
      pendingBookingType === "TOUR" ? `From: ${tourModalCheckIn}` : "",
      pendingBookingType === "TOUR" ? `To: ${tourModalCheckOut || tourModalCheckIn}` : "",
      pendingBookingType === "TOUR" ? `Days: ${tourDays}` : "",
      pendingBookingType === "TOUR" && pendingBookingMeta.transport ? `Transport: ${pendingBookingMeta.transport}` : "",
      guestSummary ? `Guests: ${guestSummary}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const btn = document.getElementById("confirmFinalBtn");
    if (btn) btn.disabled = true;
    const payload = {
      bookingType: pendingBookingType,
      roomCount: pendingRoomCount,
      roomId: pendingRoomId,
      roomName: pendingBookingMeta.roomName || "",
      acMode: pendingBookingMeta.acMode || "",
      addons: pendingBookingMeta.addons || "",
      estimatedTotal: pendingBookingType === "TOUR" ? tourEstimatedTotal : (pendingBookingMeta.estimatedTotal || ""),
      experience: pendingBookingMeta.experience || "Booking",
      name: primary.name || "",
      phone: primary.phone || "",
      date: pendingBookingType === "RESIDENCY" ? (pendingBookingMeta.date || selectedCheckDate) : tourModalCheckIn,
      guests: count,
      notes: combinedNotes,
      aadhaarPhotoUrl: primary.aadhaarPhotoUrl || "",
    };

    const ps = siteData.paymentSettings || DEFAULT_SITE_DATA.paymentSettings || {};
    const hasAnyMethod = ps.upiEnabled !== false || ps.cardEnabled !== false || ps.netbankingEnabled !== false || ps.payAtPropertyEnabled !== false;
    if (ps.enabled !== false && hasAnyMethod) {
      if (btn) btn.disabled = false;
      closeModal();
      openPaymentModal(payload, pendingBookingMeta);
      return;
    }

    await finalizeBookingSubmission(payload, btn);
    // Note: if finalizeBookingSubmission fails, keep modal open; alert is shown if needed
  });

  async function finalizeBookingSubmission(payload, actionBtn) {
    if (actionBtn) actionBtn.disabled = true;
    try {
      const result = await submitBookingToApi(payload);
      if (!result?.ok) {
        return result || { ok: false, error: "Booking could not be confirmed on server." };
      }
      if (payload.bookingType === "RESIDENCY") {
        const res = await fetchSiteDataStrict({ retries: 1 });
        if (res.ok && res.data?.residency) {
          saveSiteData(res.data);
          const fresh = normalizeSiteData(res.data);
          siteData.residency.availableRooms = fresh.residency.availableRooms ?? siteData.residency.availableRooms;
          if (fresh.residency.bookedDatesByRoom) {
            siteData.residency.bookedDatesByRoom = fresh.residency.bookedDatesByRoom;
          }
          if (Array.isArray(fresh.residency.roomOptions)) {
            siteData.residency.roomOptions = fresh.residency.roomOptions;
          }
        }
        renderResidencyForm();
      }
      bookingForm.hidden = true;
      closeModal();
      closePaymentModal();
      showBookingConfirmedSequence();
      return { ok: true, data: result.data };
    } finally {
      if (actionBtn) actionBtn.disabled = false;
    }
  }

  // Single Shared Payment Modal (Used by BOTH Residency & Tours & Travels)
  const paymentModal = document.getElementById("paymentModal");
  let activePaymentPayload = null;
  let activePaymentMeta = null;
  let selectedPaymentMethod = "upi";

  function closePaymentModal() {
    if (!paymentModal) return;
    paymentModal.hidden = true;
    document.body.style.overflow = "";
  }

  function getEnabledPaymentMethods() {
    const ps = { ...(DEFAULT_SITE_DATA.paymentSettings || {}), ...(siteData.paymentSettings || {}) };
    const list = [];
    if (ps.upiEnabled !== false) list.push({ id: "upi", label: "UPI / QR Code" });
    if (ps.cardEnabled !== false) list.push({ id: "card", label: "Credit / Debit Card" });
    if (ps.netbankingEnabled !== false) list.push({ id: "netbanking", label: "NetBanking" });
    if (ps.payAtPropertyEnabled !== false) list.push({ id: "property", label: "Pay at Property" });
    return list;
  }

  function renderPaymentModalBody() {
    const ps = { ...(DEFAULT_SITE_DATA.paymentSettings || {}), ...(siteData.paymentSettings || {}) };
    const methods = getEnabledPaymentMethods();
    if (!methods.some((m) => m.id === selectedPaymentMethod)) {
      selectedPaymentMethod = methods[0]?.id || "upi";
    }

    const totalNum = parsePriceNumber(activePaymentPayload?.estimatedTotal || "");
    const advPct = Math.min(100, Math.max(1, Number(ps.advancePercent || 100)));
    const payableNowNum = totalNum > 0 ? Math.round((totalNum * advPct) / 100) : 0;
    const payableNowText = payableNowNum > 0 ? formatRupees(payableNowNum) : (activePaymentPayload?.estimatedTotal || "—");

    const summaryEl = document.getElementById("paymentSummaryCard");
    if (summaryEl && activePaymentPayload) {
      const isRes = activePaymentPayload.bookingType === "RESIDENCY";
      const rows = [
        ["Booking Type", isRes ? "Room Booking" : "Tour Package Booking"],
        ["Selection", isRes ? (activePaymentMeta?.roomName || activePaymentPayload.experience) : (activePaymentMeta?.packageName || activePaymentPayload.experience)],
        ["Guest", `${activePaymentPayload.name} (${activePaymentPayload.guests} ${activePaymentPayload.guests === 1 ? "Guest" : "Guests"})`],
        ["Phone", activePaymentPayload.phone || "—"],
        ["Total Amount", activePaymentPayload.estimatedTotal || "—"],
        advPct < 100 && totalNum > 0 ? [`Payable Now (${advPct}%)`, payableNowText] : null,
      ].filter(Boolean);
      summaryEl.innerHTML = rows
        .map(([k, v]) => `<div class="confirm-row"><strong>${escapeHtml(k)}</strong><span>${escapeHtml(v)}</span></div>`)
        .join("");
    }

    const subEl = document.getElementById("paymentModalSubtitle");
    if (subEl) {
      subEl.textContent = ps.paymentNote || "Select your preferred payment method to confirm your booking.";
    }

    const tabsEl = document.getElementById("paymentMethodTabs");
    if (tabsEl) {
      tabsEl.innerHTML = methods
        .map((m) => `<button type="button" class="payment-method-tab ${m.id === selectedPaymentMethod ? "active" : ""}" data-pay-method="${m.id}">${escapeHtml(m.label)}</button>`)
        .join("");
      tabsEl.querySelectorAll("[data-pay-method]").forEach((b) => {
        b.addEventListener("click", () => {
          selectedPaymentMethod = b.getAttribute("data-pay-method") || "upi";
          renderPaymentModalBody();
        });
      });
    }

    const getActiveOnlineGateway = () => {
      if (payableNowNum <= 0) return null;
      const phonepeReady = Boolean((ps.phonepeClientId || "").trim() && ps.phonepeSecretConfigured);
      const razorpayReady = Boolean((ps.razorpayKeyId || "").trim()) && typeof window.Razorpay === "function";
      const pref = (ps.gatewayProvider || "auto").toLowerCase();
      if (pref === "phonepe") return phonepeReady ? "phonepe" : null;
      if (pref === "razorpay") return razorpayReady ? "razorpay" : null;
      if (phonepeReady) return "phonepe";
      if (razorpayReady) return "razorpay";
      return null;
    };

    const panelEl = document.getElementById("paymentMethodPanel");
    const payBtn = document.getElementById("paymentConfirmBtn");
    const hasRazorpay = Boolean(getActiveOnlineGateway());
    if (!panelEl) return;

    const syncPayButtonState = () => {
      if (!payBtn) return;
      if (selectedPaymentMethod === "property") {
        payBtn.disabled = false;
        payBtn.innerHTML = `<span>Confirm &amp; Complete Booking  ✓</span>`;
        return;
      }
      if (hasRazorpay) {
        payBtn.disabled = false;
        payBtn.innerHTML = `<span>Pay ${escapeHtml(payableNowText)} Now  →</span>`;
        return;
      }
      payBtn.disabled = true;
      payBtn.innerHTML = `<span>Gateway Not Configured</span>`;
    };

    const gatewayNotConfiguredHtml = (methodLabel) => `
      <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:8px; padding:14px;">
        <strong style="color:#991b1b; font-size:14px;">Online ${escapeHtml(methodLabel)} Unavailable</strong>
        <p style="margin:6px 0 0; font-size:13px; color:#7f1d1d; line-height:1.5;">
          Please select <strong>Pay at Property</strong> to confirm your booking.
        </p>
      </div>
    `;

    if (selectedPaymentMethod === "upi") {
      panelEl.innerHTML = hasRazorpay
        ? `
          <div style="background:#fffaf2; border:1px solid #e2d1ba; border-radius:8px; padding:14px;">
            <strong style="color:var(--bg-maroon); font-size:14px;">Instant UPI / QR Payment (${escapeHtml(payableNowText)})</strong>
            <p style="margin:6px 0 0; font-size:13px; color:var(--text-dark); line-height:1.5;">
              Click <strong>Pay ${escapeHtml(payableNowText)} Now</strong> below to scan the live QR code or pay via GPay / PhonePe / Paytm. Once payment succeeds, your booking will be confirmed automatically.
            </p>
          </div>
        `
        : gatewayNotConfiguredHtml("UPI / QR");
    } else if (selectedPaymentMethod === "card") {
      panelEl.innerHTML = hasRazorpay
        ? `
          <div style="background:#fffaf2; border:1px solid #e2d1ba; border-radius:8px; padding:14px;">
            <strong style="color:var(--bg-maroon); font-size:14px;">Credit / Debit Card (${escapeHtml(payableNowText)})</strong>
            <p style="margin:6px 0 0; font-size:13px; color:var(--text-dark); line-height:1.5;">
              Click <strong>Pay ${escapeHtml(payableNowText)} Now</strong> to complete your card payment securely via the payment gateway. Your booking confirms automatically once verified.
            </p>
          </div>
        `
        : gatewayNotConfiguredHtml("Card");
    } else if (selectedPaymentMethod === "netbanking") {
      panelEl.innerHTML = hasRazorpay
        ? `
          <div style="background:#fffaf2; border:1px solid #e2d1ba; border-radius:8px; padding:14px;">
            <strong style="color:var(--bg-maroon); font-size:14px;">NetBanking (${escapeHtml(payableNowText)})</strong>
            <p style="margin:6px 0 0; font-size:13px; color:var(--text-dark); line-height:1.5;">
              Click <strong>Pay ${escapeHtml(payableNowText)} Now</strong> to pay via your bank securely. Your booking confirms automatically once verified.
            </p>
          </div>
        `
        : gatewayNotConfiguredHtml("NetBanking");
    } else {
      panelEl.innerHTML = `
        <div style="background:#fffaf2; border:1px solid #e2d1ba; border-radius:8px; padding:14px;">
          <strong style="color:var(--bg-maroon); font-size:14px;">Pay at Property / Cash on Arrival</strong>
          <p style="margin:6px 0 0; font-size:13px; color:var(--text-dark); line-height:1.5;">
            Confirm your booking now and pay <strong>${escapeHtml(activePaymentPayload?.estimatedTotal || "the total amount")}</strong> directly at check-in / trip start via Cash or UPI.
          </p>
        </div>
      `;
    }

    syncPayButtonState();
  }

  function openPaymentModal(payload, meta) {
    activePaymentPayload = payload;
    activePaymentMeta = meta || {};
    const methods = getEnabledPaymentMethods();
    selectedPaymentMethod = methods[0]?.id || "upi";
    renderPaymentModalBody();
    if (paymentModal) {
      paymentModal.hidden = false;
      document.body.style.overflow = "hidden";
    }
  }

  document.getElementById("paymentModalCloseBtn")?.addEventListener("click", closePaymentModal);
  paymentModal?.addEventListener("click", (e) => {
    if (e.target === paymentModal) closePaymentModal();
  });

  document.getElementById("paymentBackBtn")?.addEventListener("click", () => {
    closePaymentModal();
    if (modal) {
      modal.hidden = false;
      document.body.style.overflow = "hidden";
    }
  });

  document.getElementById("paymentConfirmBtn")?.addEventListener("click", async () => {
    if (!activePaymentPayload) return;
    const payBtn = document.getElementById("paymentConfirmBtn");
    const ps = { ...(DEFAULT_SITE_DATA.paymentSettings || {}), ...(siteData.paymentSettings || {}) };
    const totalNum = parsePriceNumber(activePaymentPayload?.estimatedTotal || "");
    const advPct = Math.min(100, Math.max(1, Number(ps.advancePercent || 100)));
    const payableNowNum = totalNum > 0 ? Math.round((totalNum * advPct) / 100) : 0;
    const payableNowText = payableNowNum > 0 ? formatRupees(payableNowNum) : (activePaymentPayload?.estimatedTotal || "—");
    const phonepeReady = Boolean((ps.phonepeClientId || "").trim() && ps.phonepeSecretConfigured);
    const razorpayReady = Boolean((ps.razorpayKeyId || "").trim()) && typeof window.Razorpay === "function";
    const prefGateway = (ps.gatewayProvider || "auto").toLowerCase();
    const activeGateway = payableNowNum <= 0 ? null
      : prefGateway === "phonepe" ? (phonepeReady ? "phonepe" : null)
      : prefGateway === "razorpay" ? (razorpayReady ? "razorpay" : null)
      : phonepeReady ? "phonepe"
      : razorpayReady ? "razorpay"
      : null;

    const methodNames = {
      upi: "UPI / QR Code",
      card: "Credit / Debit Card",
      netbanking: "NetBanking",
      property: "Pay at Property",
    };
    const methodLabel = methodNames[selectedPaymentMethod] || selectedPaymentMethod;

    if (selectedPaymentMethod === "property") {
      const payNote = `Payment: ${methodLabel} | PayStatus: Pay at Property`;
      const finalPayload = {
        ...activePaymentPayload,
        paymentMode: "property",
        notes: [activePaymentPayload.notes, payNote].filter(Boolean).join(" | "),
      };
      const submitRes = await finalizeBookingSubmission(finalPayload, payBtn);
      if (!submitRes?.ok) {
        showUserCenterAlert(submitRes?.error || "Unable to confirm booking. Please try again.", "Booking Not Confirmed");
      }
      return;
    }

    if (!activeGateway) {
      showUserCenterAlert("Online payment is currently unavailable. Please select Pay at Property to confirm your booking.", "Please Select Pay at Property");
      return;
    }

    if (activeGateway === "phonepe") {
      if (payBtn) payBtn.disabled = true;
      try {
        const ppRes = await fetch(`${API_BASE_URL}/api/payments/phonepe/create-order`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountPaise: payableNowNum * 100,
            redirectBaseUrl: window.location.origin + window.location.pathname,
            experience: activePaymentPayload.experience || "Booking Payment",
          }),
        });
        const ppData = await ppRes.json().catch(() => null);
        if (!ppRes.ok || !ppData?.redirectUrl || !ppData?.orderId) {
          throw new Error(ppData?.error || "Unable to initialize PhonePe payment.");
        }
        sessionStorage.setItem("kpm_pending_phonepe_booking", JSON.stringify({
          payload: activePaymentPayload,
          amountPaise: ppData.amount || payableNowNum * 100,
          methodLabel,
          merchantOrderId: ppData.orderId,
        }));
        window.location.href = ppData.redirectUrl;
        return;
      } catch (err) {
        if (payBtn) payBtn.disabled = false;
        showUserCenterAlert(err?.message || "PhonePe payment is not ready yet. Please try again or select Pay at Property.", "Payment Setup Incomplete");
        return;
      }
    }

    if (payBtn) payBtn.disabled = true;
    let orderData;
    try {
      const orderRes = await fetch(`${API_BASE_URL}/api/payments/razorpay/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountPaise: payableNowNum * 100,
          currency: "INR",
          experience: activePaymentPayload.experience || "Booking Payment",
        }),
      });
      orderData = await orderRes.json().catch(() => null);
      if (!orderRes.ok || !orderData?.orderId) {
        throw new Error(orderData?.error || "Unable to initialize secure payment order.");
      }
    } catch (err) {
      if (payBtn) payBtn.disabled = false;
      showUserCenterAlert(err?.message || "Online payment is not ready yet. Please try again or select Pay at Property.", "Payment Setup Incomplete");
      return;
    }
    if (payBtn) payBtn.disabled = false;

    const emailMatch = String(activePaymentPayload.notes || "").match(/(?:^|\|\s*)Email:\s*([^|]+)/i);
    const guestEmail = emailMatch ? emailMatch[1].trim() : "";

    const rzp = new window.Razorpay({
      key: orderData.keyId || ps.razorpayKeyId.trim(),
      amount: orderData.amount || payableNowNum * 100,
      currency: orderData.currency || "INR",
      order_id: orderData.orderId,
      name: ps.payeeName || "Srinivasa Residency & Kanchi Tours",
      description: activePaymentPayload.experience || "Booking Payment",
      prefill: {
        name: activePaymentPayload.name || "",
        contact: activePaymentPayload.phone || "",
        email: guestEmail,
      },
      theme: { color: "#5c0e14" },
      handler: async (resp) => {
        const paymentId = resp?.razorpay_payment_id || "";
        const panelEl = document.getElementById("paymentMethodPanel");
        if (panelEl) {
          panelEl.innerHTML = `<div style="background:#fffbeb; border:1px solid #fcd34d; color:#92400e; border-radius:8px; padding:16px; text-align:center; font-weight:700;">Payment received (${escapeHtml(paymentId)}). Verifying with server &amp; confirming your booking...</div>`;
        }
        const payNote = `Payment: ${methodLabel} | PayStatus: Paid (Gateway ID: ${paymentId})`;
        const finalPayload = {
          ...activePaymentPayload,
          paymentMode: "razorpay",
          paymentVerification: {
            razorpay_order_id: resp?.razorpay_order_id || orderData.orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: resp?.razorpay_signature || "",
            amountPaise: orderData.amount || payableNowNum * 100,
          },
          notes: [activePaymentPayload.notes, payNote].filter(Boolean).join(" | "),
        };
        const submitRes = await finalizeBookingSubmission(finalPayload, payBtn);
        if (!submitRes?.ok) {
          if (panelEl) {
            panelEl.innerHTML = `<div style="background:#fef2f2; border:1px solid #fca5a5; color:#991b1b; border-radius:8px; padding:14px; font-size:13px;"><strong>Verification Failed:</strong> ${escapeHtml(submitRes?.error || "Payment could not be verified on server. Booking was not confirmed.")}</div>`;
          }
        }
      },
    });

    rzp.on("payment.failed", (resp) => {
      const err = resp?.error || {};
      const reason = err.description || err.reason || "Payment failed or was declined.";
      const errorCode = err.code || "";
      const paymentId = err.metadata?.payment_id || "";
      const orderId = err.metadata?.order_id || "";

      const panelEl = document.getElementById("paymentMethodPanel");
      if (panelEl) {
        panelEl.innerHTML = `
          <div style="background:#fef2f2; border:1px solid #fca5a5; border-radius:8px; padding:14px; display:flex; flex-direction:column; gap:6px;">
            <strong style="color:#991b1b; font-size:14px;">Payment Failed ✕</strong>
            <p style="margin:0; font-size:13px; color:#7f1d1d;"><strong>Reason:</strong> ${escapeHtml(reason)}${errorCode ? ` (${escapeHtml(errorCode)})` : ""}</p>
            ${paymentId ? `<p style="margin:0; font-size:12.5px; color:#7f1d1d;"><strong>Payment Reference ID:</strong> ${escapeHtml(paymentId)}</p>` : ""}
            ${orderId ? `<p style="margin:0; font-size:12.5px; color:#7f1d1d;"><strong>Order ID:</strong> ${escapeHtml(orderId)}</p>` : ""}
            <p style="margin:4px 0 0; font-size:12px; color:#7f1d1d; line-height:1.45;">
              If any amount was debited, it will be auto-refunded within 5–7 business days. Failure details have been sent to your contact details. You may retry payment or select <strong>Pay at Property</strong>.
            </p>
          </div>
        `;
      }

      fetch(`${API_BASE_URL}/api/bookings/payment-failed-alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: activePaymentPayload.name || "",
          phone: activePaymentPayload.phone || "",
          email: guestEmail,
          experience: activePaymentPayload.experience || "",
          amount: payableNowText,
          paymentMethod: methodLabel,
          reason,
          errorCode,
          paymentId,
          orderId,
        }),
      }).catch(() => {});
    });

    rzp.open();
  });

  // Handle PhonePe PG redirect return
  (async () => {
    const params = new URLSearchParams(window.location.search);
    const returnedOrderId = params.get("phonepeOrderId");
    const rawPending = sessionStorage.getItem("kpm_pending_phonepe_booking");
    if (!returnedOrderId || !rawPending) return;
    sessionStorage.removeItem("kpm_pending_phonepe_booking");
    params.delete("phonepeOrderId");
    const newSearch = params.toString();
    const cleanUrl = window.location.pathname + (newSearch ? `?${newSearch}` : "") + window.location.hash;
    window.history.replaceState({}, document.title, cleanUrl);
    try {
      const pending = JSON.parse(rawPending);
      const orderId = pending?.merchantOrderId || returnedOrderId;
      const payNote = `Payment: ${pending?.methodLabel || "PhonePe UPI"} | PayStatus: Paid (PhonePe Order: ${orderId})`;
      const finalPayload = {
        ...(pending?.payload || {}),
        paymentMode: "phonepe",
        paymentVerification: {
          merchantOrderId: orderId,
          amountPaise: pending?.amountPaise || 0,
        },
        notes: [pending?.payload?.notes, payNote].filter(Boolean).join(" | "),
      };
      const submitRes = await finalizeBookingSubmission(finalPayload, null);
      if (!submitRes?.ok) {
        showUserCenterAlert(
          submitRes?.error || "PhonePe payment was not completed or could not be verified. Your room was NOT booked.",
          "Payment Not Completed"
        );
      }
    } catch (e) {
      showUserCenterAlert("Unable to verify PhonePe payment. Your room was NOT booked.", "Payment Verification Error");
    }
  })();

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Privacy Policy & Terms Modal
  const legalModal = document.getElementById("legalModal");
  const legalPrivacyBody = document.getElementById("legalPrivacyBody");
  const legalTermsBody = document.getElementById("legalTermsBody");
  const legalTabPrivacyBtn = document.getElementById("legalTabPrivacyBtn");
  const legalTabTermsBtn = document.getElementById("legalTabTermsBtn");

  function switchLegalTab(tab) {
    const isTerms = tab === "terms";
    if (legalPrivacyBody) legalPrivacyBody.hidden = isTerms;
    if (legalTermsBody) legalTermsBody.hidden = !isTerms;
    legalTabPrivacyBtn?.classList.toggle("active", !isTerms);
    legalTabTermsBtn?.classList.toggle("active", isTerms);
  }

  function openLegalModal(tab = "privacy") {
    switchLegalTab(tab);
    if (legalModal) legalModal.hidden = false;
  }

  function closeLegalModal() {
    if (legalModal) legalModal.hidden = true;
  }

  document.querySelectorAll("[data-legal-open]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openLegalModal(btn.getAttribute("data-legal-open") || "privacy");
    });
  });

  legalTabPrivacyBtn?.addEventListener("click", () => switchLegalTab("privacy"));
  legalTabTermsBtn?.addEventListener("click", () => switchLegalTab("terms"));
  document.getElementById("legalModalCloseBtn")?.addEventListener("click", closeLegalModal);
  document.getElementById("legalModalOkBtn")?.addEventListener("click", closeLegalModal);
  legalModal?.addEventListener("click", (e) => {
    if (e.target === legalModal) closeLegalModal();
  });

  // Room Policy Confirmation Modal
  const roomPolicyModal = document.getElementById("roomPolicyModal");
  const roomPolicyAgreeCheckbox = document.getElementById("roomPolicyAgreeCheckbox");
  let pendingRoomPolicyConfirm = null;

  function openRoomPolicyModal(onConfirm) {
    pendingRoomPolicyConfirm = typeof onConfirm === "function" ? onConfirm : null;
    if (roomPolicyAgreeCheckbox) roomPolicyAgreeCheckbox.checked = false;
    if (roomPolicyModal) {
      roomPolicyModal.hidden = false;
      document.body.style.overflow = "hidden";
    } else if (pendingRoomPolicyConfirm) {
      pendingRoomPolicyConfirm();
    }
  }

  function closeRoomPolicyModal() {
    if (roomPolicyModal) roomPolicyModal.hidden = true;
    document.body.style.overflow = "";
    pendingRoomPolicyConfirm = null;
  }

  document.getElementById("roomPolicyCloseBtn")?.addEventListener("click", closeRoomPolicyModal);
  document.getElementById("roomPolicyCancelBtn")?.addEventListener("click", closeRoomPolicyModal);
  roomPolicyModal?.addEventListener("click", (e) => {
    if (e.target === roomPolicyModal) closeRoomPolicyModal();
  });
  document.getElementById("roomPolicyProceedBtn")?.addEventListener("click", () => {
    if (roomPolicyAgreeCheckbox && !roomPolicyAgreeCheckbox.checked) {
      showUserCenterAlert("Please tick the checkbox to confirm that you agree to all Room Policy & House Rules.", "Confirm Room Policy");
      return;
    }
    const cb = pendingRoomPolicyConfirm;
    closeRoomPolicyModal();
    if (cb) cb();
  });

  // Back to Top floating button
  const backToTopBtn = document.getElementById("backToTopBtn");
  if (backToTopBtn) {
    const toggleBackToTop = () => {
      backToTopBtn.classList.toggle("visible", window.scrollY > 120);
    };
    window.addEventListener("scroll", toggleBackToTop, { passive: true });
    toggleBackToTop();
    backToTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // Initial render
  renderResidency();
  renderDarshan();
  renderPackages();
  renderCustomTemples();
  renderFacilities();
  renderFooterContact();
  bindDynamicBookButtons();
  switchCategory("residency");
  document.body.classList.add("site-hydrated");

  // Track page view silently (on initial open, every tab return/focus after 5s, or active session every 15m / day rollover)
  try {
    let vid = localStorage.getItem("kpm_visitor_id");
    if (!vid) {
      vid = (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem("kpm_visitor_id", vid);
    }
    let lastTrackedAt = 0;
    let lastTrackedDay = "";
    const sendAnalyticsTrack = (minGapMs = 5000) => {
      const now = Date.now();
      const today = getTodayIso();
      if (today === lastTrackedDay && now - lastTrackedAt < minGapMs) return;
      lastTrackedAt = now;
      lastTrackedDay = today;
      fetch(`${API_BASE_URL}/api/analytics/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: vid }),
      }).catch(() => {});
    };

    sendAnalyticsTrack(0);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        sendAnalyticsTrack(5000);
      }
    });

    window.addEventListener("focus", () => {
      sendAnalyticsTrack(5000);
    });

    setInterval(() => {
      if (document.visibilityState !== "visible") return;
      sendAnalyticsTrack(15 * 60 * 1000);
    }, 60 * 1000);
  } catch {}

  // Live background sync every 5 seconds (updates all Admin changes & bookings cleanly without ever reverting to defaults)
  let lastLiveHeroSig = JSON.stringify({
    h: siteData.siteTexts?.heroImages || [],
    ht: siteData.siteTexts?.heroToursImages || [],
    s: siteData.siteTexts?.heroSlideSeconds || 3,
  });
  let lastLiveFullSig = JSON.stringify({
    residency: siteData.residency,
    siteTexts: siteData.siteTexts,
    packages: siteData.packages,
    masterTemples: siteData.masterTemples,
    transportOptions: siteData.transportOptions,
    silkSareeOption: siteData.silkSareeOption,
    contact: siteData.contact,
  });
  setInterval(async () => {
    try {
      const res = await fetchSiteDataStrict({ retries: 0 });
      if (!res.ok) return;
      saveSiteData(res.data);
      const fresh = normalizeSiteData(res.data);
      const nextFullSig = JSON.stringify({
        residency: fresh.residency,
        siteTexts: fresh.siteTexts,
        packages: fresh.packages,
        masterTemples: fresh.masterTemples,
        transportOptions: fresh.transportOptions,
        silkSareeOption: fresh.silkSareeOption,
        contact: fresh.contact,
      });
      if (nextFullSig === lastLiveFullSig) return;

      const prevRes = siteData.residency;
      const prevPackages = siteData.packages;
      const prevMasterTemples = siteData.masterTemples;
      const prevTransport = siteData.transportOptions;
      const prevSilkSaree = siteData.silkSareeOption;
      const prevContact = siteData.contact;
      const prevSiteTexts = siteData.siteTexts;

      siteData = fresh;
      roomAddons = Array.isArray(siteData.residency.roomAddons)
        ? siteData.residency.roomAddons
        : DEFAULT_SITE_DATA.residency.roomAddons;
      lastLiveFullSig = nextFullSig;

      const nextHeroSig = JSON.stringify({
        h: siteData.siteTexts?.heroImages || [],
        ht: siteData.siteTexts?.heroToursImages || [],
        s: siteData.siteTexts?.heroSlideSeconds || 3,
      });
      if (nextHeroSig !== lastLiveHeroSig) {
        lastLiveHeroSig = nextHeroSig;
        initHeroSlideshow();
      }
      if (JSON.stringify(prevSiteTexts) !== JSON.stringify(siteData.siteTexts) ||
          prevRes?.eyebrow !== siteData.residency?.eyebrow ||
          prevRes?.subtitle !== siteData.residency?.subtitle) {
        applySiteTexts();
        if (activeCategory === "residency") {
          const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
          if (heroEyebrow) heroEyebrow.textContent = siteData.residency.eyebrow ?? "";
          if (heroTitle) heroTitle.innerHTML = `<span>${escapeHtml(st.heroTitle ?? "Your Peaceful Stay in the Heart of Kanchipuram")}</span>`;
          if (heroSubtitle) heroSubtitle.innerHTML = `<span>${escapeHtml(siteData.residency.subtitle ?? "")}</span>`;
          if (heroCtaText) heroCtaText.textContent = st.heroCtaText ?? "Explore Rooms & Villa";
        } else {
          const st = { ...(DEFAULT_SITE_DATA.siteTexts || {}), ...(siteData.siteTexts || {}) };
          if (heroEyebrow) heroEyebrow.textContent = st.toursHeroEyebrow ?? "KANCHI TOURS & TRAVELS  /  TEMPLE TOURS";
          if (heroTitle) heroTitle.innerHTML = `<span>${escapeHtml(st.toursHeroTitle ?? "Explore the Spiritual Heritage of Kanchipuram")}</span>`;
          if (heroSubtitle) heroSubtitle.innerHTML = `<span>${escapeHtml(st.toursHeroSubtitle ?? "A sacred city. A thousand stories. Discover timeless temples with thoughtfully planned tours and a welcoming stay.")}</span>`;
          if (heroCtaText) heroCtaText.textContent = st.toursHeroCtaText ?? "Explore Packages";
        }
      }
      if (JSON.stringify(prevRes) !== JSON.stringify(siteData.residency)) {
        renderResidencyForm();
        if (JSON.stringify(prevRes?.roomMediaByRoom) !== JSON.stringify(siteData.residency?.roomMediaByRoom) ||
            JSON.stringify(prevRes?.roomMedia) !== JSON.stringify(siteData.residency?.roomMedia)) {
          updateRoomMedia();
        }
        if (JSON.stringify(prevRes?.facilities) !== JSON.stringify(siteData.residency?.facilities)) {
          renderFacilities();
        }
      }
      if (JSON.stringify(prevPackages) !== JSON.stringify(siteData.packages) ||
          JSON.stringify(prevMasterTemples) !== JSON.stringify(siteData.masterTemples) ||
          JSON.stringify(prevTransport) !== JSON.stringify(siteData.transportOptions) ||
          JSON.stringify(prevSilkSaree) !== JSON.stringify(siteData.silkSareeOption)) {
        renderPackages();
      }
      if (JSON.stringify(prevContact) !== JSON.stringify(siteData.contact)) {
        renderFooterContact();
      }
    } catch {}
  }, 5000);
});
