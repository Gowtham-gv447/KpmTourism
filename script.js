document.addEventListener("DOMContentLoaded", async () => {
  // Intro Splash Animation: centered big logo on white -> glides to top-left header logo
  const introSplash = document.getElementById("introSplash");
  const introLogo = document.getElementById("introSplashLogo");
  const introTagline = document.getElementById("introSplashTagline");
  const fogCanvas = document.getElementById("introFogCanvas");
  const headerLogo = document.querySelector(".logo-link .logo-img");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (introSplash && introLogo && headerLogo && !prefersReducedMotion) {
    document.body.classList.add("intro-running");

    // Realistic organic dust/fog cloud burst on <canvas>
    let fogRunning = true;
    const particles = [];
    const ctx = fogCanvas?.getContext("2d");

    function spawnFogBurst() {
      if (!fogCanvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      fogCanvas.width = window.innerWidth * dpr;
      fogCanvas.height = window.innerHeight * dpr;
      ctx.scale(dpr, dpr);

      const isMobile = window.innerWidth <= 768;
      const logoRect = introLogo.getBoundingClientRect();
      const cx = logoRect.left + logoRect.width / 2;
      const cy = logoRect.top + logoRect.height / 2;
      const rx = Math.max(logoRect.width * 0.46, isMobile ? 110 : 220);
      const ry = Math.max(logoRect.height * 0.42, isMobile ? 70 : 130);

      // 85 smoky dust/fog plumes erupting outward from the logo's edges
      for (let i = 0; i < 85; i++) {
        const angle = (Math.PI * 2 * i) / 85 + (Math.random() - 0.5) * 0.25;
        const speed = isMobile ? 2.2 + Math.random() * 4.2 : 3.8 + Math.random() * 7.5;
        const palettes = ["125, 98, 80", "150, 120, 92", "105, 85, 75"];
        const color = palettes[i % palettes.length];
        particles.push({
          x: cx + Math.cos(angle) * rx * (0.65 + Math.random() * 0.4),
          y: cy + Math.sin(angle) * ry * (0.65 + Math.random() * 0.4),
          vx: Math.cos(angle) * speed * (1.15 + Math.random() * 0.5),
          vy: Math.sin(angle) * speed * 0.75 - Math.random() * 0.6,
          radius: isMobile ? 26 + Math.random() * 44 : 48 + Math.random() * 82,
          growth: isMobile ? 0.8 + Math.random() * 1.1 : 1.4 + Math.random() * 1.8,
          alpha: 0.36 + Math.random() * 0.26,
          life: 0,
          maxLife: 48 + Math.random() * 32,
          color,
        });
      }

      function renderFog() {
        if (!fogRunning) return;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        let alive = 0;
        for (const pt of particles) {
          pt.life += 1;
          if (pt.life >= pt.maxLife) continue;
          alive++;
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vx *= 0.945; // air drag like real dust
          pt.vy *= 0.945;
          pt.radius += pt.growth;

          const t = pt.life / pt.maxLife;
          const fade = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
          const a = Math.max(0, pt.alpha * fade);

          const grad = ctx.createRadialGradient(pt.x, pt.y, pt.radius * 0.08, pt.x, pt.y, pt.radius);
          grad.addColorStop(0, `rgba(${pt.color}, ${a})`);
          grad.addColorStop(0.55, `rgba(${pt.color}, ${a * 0.45})`);
          grad.addColorStop(1, `rgba(${pt.color}, 0)`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        if (alive > 0) {
          requestAnimationFrame(renderFog);
        }
      }
      requestAnimationFrame(renderFog);
    }

    // Stage 1: Heavy zoom-out slam -> immediate organic fog burst + tagline split
    requestAnimationFrame(() => {
      introLogo.classList.add("zoomed-in");
      setTimeout(() => {
        spawnFogBurst();
        introTagline?.classList.add("expand");
      }, 260);
    });

    const startAnimation = () => {
      // Clear CSS transition so rAF controls exact position & size smoothly
      introLogo.style.transition = "none";
      const startRect = introLogo.getBoundingClientRect();
      const targetRect = headerLogo.getBoundingClientRect();

      // Switch to explicit top-left coordinates at 0%
      introLogo.style.transform = "none";
      introLogo.style.left = `${startRect.left}px`;
      introLogo.style.top = `${startRect.top}px`;
      introLogo.style.width = `${startRect.width}px`;
      introLogo.style.height = `${startRect.height}px`;

      const duration = 950;
      const startTime = performance.now();

      function tick(now) {
        const raw = Math.min(1, (now - startTime) / duration);
        // Smooth ease-out cubic: 0% -> 100%
        const p = 1 - Math.pow(1 - raw, 3);

        const curLeft = startRect.left + (targetRect.left - startRect.left) * p;
        const curTop = startRect.top + (targetRect.top - startRect.top) * p;
        const curWidth = startRect.width + (targetRect.width - startRect.width) * p;
        const curHeight = startRect.height + (targetRect.height - startRect.height) * p;

        introLogo.style.left = `${curLeft}px`;
        introLogo.style.top = `${curTop}px`;
        introLogo.style.width = `${curWidth}px`;
        introLogo.style.height = `${curHeight}px`;

        // Lock white background & tagline alpha directly to remaining progress (50% moved -> 50% white)
        introSplash.style.backgroundColor = `rgba(255, 255, 255, ${1 - p})`;
        if (introTagline) {
          introTagline.style.opacity = String(1 - p);
        }
        if (fogCanvas) {
          fogCanvas.style.opacity = String(1 - p);
        }

        if (raw < 1) {
          requestAnimationFrame(tick);
        } else {
          fogRunning = false;
          document.body.classList.remove("intro-running");
          introSplash.remove();
        }
      }

      introSplash.style.pointerEvents = "none";
      requestAnimationFrame(tick);
    };

    // No awkward pause: glide to top-left immediately as zoom-out lands (~880ms)
    setTimeout(startAnimation, 880);
  } else if (introSplash) {
    introSplash.remove();
  }

  const siteData = await fetchSiteDataFromApi();

  // Replace bracketed placeholder strings with clean sample content if not yet customized in Admin
  if (!siteData.darshan?.price || siteData.darshan.price.includes("[Price]")) {
    siteData.darshan = { ...DEFAULT_SITE_DATA.darshan, ...(siteData.darshan || {}), price: DEFAULT_SITE_DATA.darshan.price };
  }
  if (Array.isArray(siteData.packages)) {
    siteData.packages = siteData.packages.map((p, idx) => {
      const defPkg = DEFAULT_SITE_DATA.packages[idx];
      if (defPkg && (!p.price || p.price.includes("[Price]"))) {
        return { ...p, price: defPkg.price };
      }
      return p;
    });
  }
  if (!siteData.contact?.phone || siteData.contact.phone.includes("[Phone")) {
    siteData.contact = { ...DEFAULT_SITE_DATA.contact };
  }

  // Ensure room options & add-ons always have rich metadata (benefits, complimentary, availability, photos)
  const defaultRooms = DEFAULT_SITE_DATA.residency.roomOptions;
  if (!Array.isArray(siteData.residency.roomOptions) || siteData.residency.roomOptions.length === 0) {
    siteData.residency.roomOptions = structuredClone(defaultRooms);
  } else {
    siteData.residency.roomOptions = siteData.residency.roomOptions.map((r, idx) => {
      const fallback = defaultRooms[idx] || defaultRooms[0];
      return {
        ...fallback,
        ...r,
        benefits: Array.isArray(r.benefits) && r.benefits.length ? r.benefits : fallback.benefits,
        complimentary: Array.isArray(r.complimentary) && r.complimentary.length ? r.complimentary : fallback.complimentary,
        photos: Array.isArray(r.photos) && r.photos.length ? r.photos : fallback.photos,
        availability: r.availability || fallback.availability || "Available",
      };
    });
    if (siteData.residency.roomOptions.length <= 3) {
      siteData.residency.roomOptions.push(
        structuredClone(defaultRooms[3]),
        structuredClone(defaultRooms[4])
      );
    }
  }
  const roomAddons = Array.isArray(siteData.residency.roomAddons) && siteData.residency.roomAddons.length
    ? siteData.residency.roomAddons
    : DEFAULT_SITE_DATA.residency.roomAddons;

  let activeCategory = "residency";
  let selectedRoomIndex = 0;
  let selectedAcMode = "ac";
  let currentPhotoIndex = 0;
  const selectedAddons = new Set();

  // Elements
  const tabButtons = document.querySelectorAll(".category-tab");
  const panelResidency = document.getElementById("panel-residency");
  const panelTours = document.getElementById("panel-tours");

  const heroEyebrow = document.getElementById("heroEyebrow");
  const heroTitle = document.getElementById("heroTitle");
  const heroSubtitle = document.getElementById("heroSubtitle");
  const heroCtaBtn = document.getElementById("heroCtaBtn");
  const heroCtaText = document.getElementById("heroCtaText");

  const roomAccordionListEl = document.getElementById("roomAccordionList");
  const roomPhotoImgEl = document.getElementById("roomPhotoImg");
  const roomPhotoTitleEl = document.getElementById("roomPhotoTitle");
  const roomPhotoCounterEl = document.getElementById("roomPhotoCounter");
  const roomPhotoPrevBtn = document.getElementById("roomPhotoPrev");
  const roomPhotoNextBtn = document.getElementById("roomPhotoNext");
  const previewAvailabilityEl = document.getElementById("previewAvailability");
  const priceBreakdownListEl = document.getElementById("priceBreakdownList");
  const selectedRoomPriceEl = document.getElementById("selectedRoomPrice");
  const selectedRoomMetaEl = document.getElementById("selectedRoomMeta");
  const bookResidencyBtn = document.getElementById("bookResidencyBtn");

  const darshanDetailsEl = document.getElementById("darshanDetails");
  const packagesGridEl = document.getElementById("packagesGrid");
  const templeChoicesEl = document.getElementById("templeChoices");
  const customPlaceInput = document.getElementById("customPlaceInput");
  const facilitiesGridEl = document.getElementById("facilitiesGrid");
  const footerContactEl = document.getElementById("footerContact");

  // Modal elements
  const modal = document.getElementById("bookingModal");
  const modalCloseBtn = document.getElementById("modalCloseBtn");
  const modalDoneBtn = document.getElementById("modalDoneBtn");
  const bookingForm = document.getElementById("bookingForm");
  const bookingExperience = document.getElementById("bookingExperience");
  const modalSuccess = document.getElementById("modalSuccess");
  const planCustomTripBtn = document.getElementById("planCustomTripBtn");

  function openModal(experienceLabel) {
    bookingExperience.value = experienceLabel;
    bookingForm.hidden = false;
    modalSuccess.hidden = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  function switchCategory(category, scrollTargetId) {
    activeCategory = category;

    tabButtons.forEach((btn) => {
      const isMatch = btn.dataset.category === category;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

    document.querySelectorAll(".nav-link[data-nav-tab]").forEach((link) => {
      link.classList.toggle("active", link.dataset.navTab === category);
    });

    if (category === "residency") {
      panelResidency.hidden = false;
      panelTours.hidden = true;
      heroEyebrow.textContent = siteData.residency.eyebrow;
      heroTitle.innerHTML = `<span>Your Peaceful Stay</span><span>in the Heart of</span><span>Kanchipuram</span>`;
      heroSubtitle.innerHTML = `<span>${escapeHtml(siteData.residency.subtitle)}</span>`;
      heroCtaText.textContent = "Explore Rooms & Villa";
    } else {
      panelResidency.hidden = true;
      panelTours.hidden = false;
      heroEyebrow.textContent = "KANCHI TOURS & TRAVELS  /  TEMPLE TOURS";
      heroTitle.innerHTML = `<span>Explore the Spiritual</span><span>Heritage of</span><span>Kanchipuram</span>`;
      heroSubtitle.innerHTML = `<span>A sacred city. A thousand stories. Discover timeless temples</span><span>with thoughtfully planned tours and a welcoming stay.</span>`;
      heroCtaText.textContent = "Explore Packages";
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

  // Render Residency Section (Left: Expandable Room Accordion, Right: Photo Carousel + Price Breakdown)
  function renderResidency() {
    renderRoomAccordion();
    updateRoomPreview();
  }

  function renderRoomAccordion() {
    const rooms = siteData.residency.roomOptions;
    if (selectedRoomIndex >= rooms.length) selectedRoomIndex = 0;

    roomAccordionListEl.innerHTML = rooms
      .map((room, idx) => {
        const isExpanded = idx === selectedRoomIndex;
        const isRequest = String(room.availability).toLowerCase().includes("request");
        const basePrice = selectedAcMode === "ac" ? room.acPrice : room.nonAcPrice;
        return `
          <div class="room-acc-item ${isExpanded ? "expanded" : ""}" data-room-idx="${idx}">
            <button type="button" class="room-acc-header" aria-expanded="${isExpanded}">
              <div class="room-acc-title-wrap">
                <span class="room-acc-name">${escapeHtml(room.name)}</span>
                <span class="room-acc-sub">${escapeHtml(room.capacity)} · From ${escapeHtml(basePrice)} / night</span>
              </div>
              <div class="room-acc-right">
                <span class="availability-badge ${isRequest ? "request" : ""}">${escapeHtml(room.availability)}</span>
                <span class="room-acc-chevron" aria-hidden="true">▾</span>
              </div>
            </button>
            <div class="room-acc-body" ${isExpanded ? "" : "hidden"}>
              <p class="room-option-desc">${escapeHtml(room.description)}</p>
              <div class="room-meta-grid">
                <div class="room-meta-box">
                  <p class="temples-label">ROOM BENEFITS</p>
                  <ul class="room-meta-list">
                    ${(room.benefits || []).map((b) => `<li>✓  ${escapeHtml(b)}</li>`).join("")}
                  </ul>
                </div>
                <div class="room-meta-box">
                  <p class="temples-label">COMPLIMENTARY</p>
                  <ul class="room-meta-list">
                    ${(room.complimentary || []).map((c) => `<li>✓  ${escapeHtml(c)}</li>`).join("")}
                  </ul>
                </div>
              </div>

              <div class="config-block">
                <p class="temples-label">CLIMATE PREFERENCE</p>
                <div class="ac-toggle-group" role="group" aria-label="AC or Non-AC">
                  <button type="button" class="toggle-pill ${selectedAcMode === "ac" ? "active" : ""}" data-ac="ac" aria-pressed="${selectedAcMode === "ac"}">
                    AC (${escapeHtml(room.acPrice)})
                  </button>
                  <button type="button" class="toggle-pill ${selectedAcMode === "non-ac" ? "active" : ""}" data-ac="non-ac" aria-pressed="${selectedAcMode === "non-ac"}">
                    Non-AC (${escapeHtml(room.nonAcPrice)})
                  </button>
                </div>
              </div>

              <div class="config-block">
                <p class="temples-label">ADD-ONS (OPTIONAL)</p>
                <div class="addons-grid">
                  ${roomAddons
                    .map((addon) => {
                      const checked = selectedAddons.has(addon.id);
                      return `
                        <label class="addon-row ${checked ? "selected" : ""}">
                          <span class="addon-left">
                            <input type="checkbox" data-addon-id="${escapeHtml(addon.id)}" ${checked ? "checked" : ""} />
                            <span>${escapeHtml(addon.label)}</span>
                          </span>
                          <span class="addon-price">+ ${formatRupees(addon.price)}</span>
                        </label>
                      `;
                    })
                    .join("")}
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    // Bind accordion headers
    roomAccordionListEl.querySelectorAll(".room-acc-header").forEach((hdr) => {
      hdr.addEventListener("click", () => {
        const idx = Number(hdr.closest(".room-acc-item").dataset.roomIdx);
        if (selectedRoomIndex !== idx) {
          selectedRoomIndex = idx;
          currentPhotoIndex = 0;
          renderRoomAccordion();
          updateRoomPreview();
        }
      });
    });

    // Bind AC/Non-AC toggles inside expanded room
    roomAccordionListEl.querySelectorAll("[data-ac]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedAcMode = btn.dataset.ac;
        renderRoomAccordion();
        updateRoomPreview();
      });
    });

    // Bind Add-on checkboxes inside expanded room
    roomAccordionListEl.querySelectorAll("[data-addon-id]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.addonId;
        if (cb.checked) selectedAddons.add(id);
        else selectedAddons.delete(id);
        cb.closest(".addon-row")?.classList.toggle("selected", cb.checked);
        updateRoomPreview();
      });
    });
  }

  function updateRoomPreview() {
    const room = siteData.residency.roomOptions[selectedRoomIndex];
    if (!room) return;

    // Top half: Photo carousel for selected room
    const photos = room.photos && room.photos.length ? room.photos : ["assets/34efc.png"];
    if (currentPhotoIndex >= photos.length) currentPhotoIndex = 0;
    if (currentPhotoIndex < 0) currentPhotoIndex = photos.length - 1;

    roomPhotoImgEl.src = photos[currentPhotoIndex];
    roomPhotoImgEl.alt = `${room.name} photo ${currentPhotoIndex + 1}`;
    roomPhotoTitleEl.textContent = room.name;
    roomPhotoCounterEl.textContent = `${currentPhotoIndex + 1} / ${photos.length}`;

    // Availability badge
    const isRequest = String(room.availability).toLowerCase().includes("request");
    previewAvailabilityEl.textContent = room.availability || "Available";
    previewAvailabilityEl.classList.toggle("request", isRequest);

    // Bottom half: Itemized price breakdown & estimated total
    const modeLabel = selectedAcMode === "ac" ? "AC" : "Non-AC";
    const basePriceStr = selectedAcMode === "ac" ? room.acPrice : room.nonAcPrice;
    const baseNum = parsePriceNumber(basePriceStr);

    const lines = [
      `<div class="price-line"><span>${escapeHtml(room.name)} (${modeLabel})</span><span>${escapeHtml(basePriceStr)}</span></div>`,
    ];

    let addonTotal = 0;
    roomAddons.forEach((addon) => {
      if (selectedAddons.has(addon.id)) {
        addonTotal += addon.price;
        lines.push(
          `<div class="price-line muted"><span>+ ${escapeHtml(addon.label)}</span><span>${formatRupees(addon.price)}</span></div>`
        );
      }
    });

    if (room.complimentary && room.complimentary.length) {
      lines.push(
        `<div class="price-line muted"><span>Complimentary (${escapeHtml(room.complimentary.join(", "))})</span><span>Included</span></div>`
      );
    }

    priceBreakdownListEl.innerHTML = lines.join("");
    const grandTotal = baseNum + addonTotal;
    selectedRoomPriceEl.textContent = baseNum > 0 ? formatRupees(grandTotal) : basePriceStr;
    selectedRoomMetaEl.textContent = `${room.name} · ${modeLabel} · per night`;
  }

  roomPhotoPrevBtn?.addEventListener("click", () => {
    const room = siteData.residency.roomOptions[selectedRoomIndex];
    const len = room?.photos?.length || 1;
    currentPhotoIndex = (currentPhotoIndex - 1 + len) % len;
    updateRoomPreview();
  });

  roomPhotoNextBtn?.addEventListener("click", () => {
    const room = siteData.residency.roomOptions[selectedRoomIndex];
    const len = room?.photos?.length || 1;
    currentPhotoIndex = (currentPhotoIndex + 1) % len;
    updateRoomPreview();
  });

  bookResidencyBtn?.addEventListener("click", () => {
    const room = siteData.residency.roomOptions[selectedRoomIndex];
    const modeLabel = selectedAcMode === "ac" ? "AC" : "Non-AC";
    const addonLabels = roomAddons
      .filter((a) => selectedAddons.has(a.id))
      .map((a) => a.label);
    const addonText = addonLabels.length ? ` | Add-ons: ${addonLabels.join(", ")}` : "";
    const totalText = selectedRoomPriceEl.textContent;
    openModal(`${room ? room.name : "Residency Stay"} (${modeLabel})${addonText} — Est. ${totalText}`);
  });

  // Render Special Darshan
  function renderDarshan() {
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

  // Render Packages
  function renderPackages() {
    packagesGridEl.innerHTML = siteData.packages
      .map(
        (pkg) => `
      <article class="package-card">
        <div class="package-image-wrap">
          <img src="${escapeHtml(pkg.image || "assets/acea1.png")}" alt="${escapeHtml(pkg.name)}" class="package-image" />
        </div>
        <div class="package-body">
          <p class="package-tag">${escapeHtml(pkg.tag)}</p>
          <h3 class="package-name">${escapeHtml(pkg.name)}</h3>
          <p class="package-summary">${escapeHtml(pkg.summary)}</p>
          <div class="package-duration">
            <p>${escapeHtml(pkg.duration)}</p>
          </div>
          <div class="package-temples">
            <p class="temples-label">TEMPLES YOU’LL VISIT</p>
            <div class="temples-list">
              ${pkg.temples.map((t) => `<p>${escapeHtml(t)}</p>`).join("")}
            </div>
            ${pkg.inclusions.map((inc) => `<p class="inclusion-item">✓  ${escapeHtml(inc)}</p>`).join("")}
          </div>
          <div class="package-footer">
            <div class="package-price">
              <p class="price-label">Starting from</p>
              <p class="package-price-value">${escapeHtml(pkg.price)}</p>
              <p class="price-unit">${escapeHtml(pkg.unit)}</p>
            </div>
            <button type="button" class="btn ${pkg.buttonStyle === "maroon" ? "btn-maroon" : "btn-gold"} btn-package" data-book="${escapeHtml(pkg.name)} (${escapeHtml(pkg.duration)})">
              <span>Book Now  ↗</span>
            </button>
          </div>
        </div>
      </article>
    `
      )
      .join("");
  }

  // Render Custom Temples
  function renderCustomTemples() {
    templeChoicesEl.innerHTML = siteData.customTemples
      .map(
        (t) => `
      <button type="button" class="temple-choice ${t.defaultSelected ? "selected" : ""}" data-temple="${escapeHtml(t.name)}" aria-pressed="${Boolean(t.defaultSelected)}">
        <span class="temple-checkbox" aria-hidden="true">${t.defaultSelected ? "✓" : ""}</span>
        <span class="temple-label">${escapeHtml(t.name)}</span>
      </button>
    `
      )
      .join("");

    templeChoicesEl.querySelectorAll(".temple-choice").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isSelected = btn.classList.toggle("selected");
        btn.setAttribute("aria-pressed", String(isSelected));
        const box = btn.querySelector(".temple-checkbox");
        if (box) box.textContent = isSelected ? "✓" : "";
      });
    });
  }

  // Render Facilities
  function renderFacilities() {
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

  // Render Footer Contact
  function renderFooterContact() {
    const c = siteData.contact;
    footerContactEl.innerHTML = `
      <h3 class="footer-col-title">Let’s plan your visit</h3>
      <p class="footer-contact-line">Phone   ${escapeHtml(c.phone)}</p>
      <p class="footer-contact-line">WhatsApp   ${escapeHtml(c.whatsapp)}</p>
      <p class="footer-contact-line">Email   ${escapeHtml(c.email)}</p>
      <div class="footer-address">
        <p>Address   ${escapeHtml(c.addressLine1)}</p>
        <p>${escapeHtml(c.addressLine2)}</p>
      </div>
    `;
  }

  function bindDynamicBookButtons() {
    document.querySelectorAll("[data-book]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openModal(btn.getAttribute("data-book") || "General Booking");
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
      openModal(label);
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

  bookingForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(bookingForm);
    await submitBookingToApi({
      experience: formData.get("experience"),
      name: formData.get("name"),
      phone: formData.get("phone"),
      date: formData.get("date"),
      guests: Number(formData.get("guests") || 1),
      notes: formData.get("notes") || "",
    });
    bookingForm.hidden = true;
    modalSuccess.hidden = false;
  });

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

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
});
