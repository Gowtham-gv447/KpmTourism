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

  let activeCategory = "residency";
  let selectedRoomIndex = 0;
  let selectedAcMode = "ac";
  const selectedComplimentary = new Set(
    siteData.residency.complimentaryItems.filter((c) => c.included).map((c) => c.label)
  );

  // Elements
  const tabButtons = document.querySelectorAll(".category-tab");
  const panelResidency = document.getElementById("panel-residency");
  const panelTours = document.getElementById("panel-tours");

  const heroEyebrow = document.getElementById("heroEyebrow");
  const heroTitle = document.getElementById("heroTitle");
  const heroSubtitle = document.getElementById("heroSubtitle");
  const heroCtaBtn = document.getElementById("heroCtaBtn");
  const heroCtaText = document.getElementById("heroCtaText");

  const villaTitleEl = document.getElementById("villaTitle");
  const villaSpecsListEl = document.getElementById("villaSpecsList");
  const roomOptionsListEl = document.getElementById("roomOptionsList");
  const complimentaryListEl = document.getElementById("complimentaryList");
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

  // Render Residency Section
  function renderResidency() {
    villaTitleEl.textContent = siteData.residency.villaTitle;
    villaSpecsListEl.innerHTML = siteData.residency.villaSpecs
      .map((spec) => `<li>✓  ${escapeHtml(spec)}</li>`)
      .join("");

    renderRoomOptions();
    renderComplimentary();
    updateRoomSummary();
  }

  function renderRoomOptions() {
    const rooms = siteData.residency.roomOptions;
    if (selectedRoomIndex >= rooms.length) selectedRoomIndex = 0;

    roomOptionsListEl.innerHTML = rooms
      .map(
        (room, idx) => `
      <button type="button" class="room-option-btn ${idx === selectedRoomIndex ? "selected" : ""}" data-room-idx="${idx}">
        <div>
          <div class="room-option-name">${escapeHtml(room.name)}</div>
          <div class="room-option-desc">${escapeHtml(room.description)}</div>
        </div>
        <span class="room-option-cap">${escapeHtml(room.capacity)}</span>
      </button>
    `
      )
      .join("");

    roomOptionsListEl.querySelectorAll(".room-option-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedRoomIndex = Number(btn.dataset.roomIdx);
        renderRoomOptions();
        updateRoomSummary();
      });
    });
  }

  function renderComplimentary() {
    complimentaryListEl.innerHTML = siteData.residency.complimentaryItems
      .map((item) => {
        const isSel = selectedComplimentary.has(item.label);
        return `
          <button type="button" class="complimentary-pill ${isSel ? "selected" : ""}" data-comp="${escapeHtml(item.label)}" aria-pressed="${isSel}">
            <span>${isSel ? "✓" : "+"}</span>
            <span>${escapeHtml(item.label)}</span>
          </button>
        `;
      })
      .join("");

    complimentaryListEl.querySelectorAll(".complimentary-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const label = pill.dataset.comp;
        if (selectedComplimentary.has(label)) {
          selectedComplimentary.delete(label);
        } else {
          selectedComplimentary.add(label);
        }
        renderComplimentary();
      });
    });
  }

  function updateRoomSummary() {
    const room = siteData.residency.roomOptions[selectedRoomIndex];
    if (!room) return;
    const price = selectedAcMode === "ac" ? room.acPrice : room.nonAcPrice;
    const modeLabel = selectedAcMode === "ac" ? "AC" : "Non-AC";
    selectedRoomPriceEl.textContent = price;
    selectedRoomMetaEl.textContent = `${room.name} · ${modeLabel} · per night`;
  }

  document.querySelectorAll("[data-ac]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedAcMode = btn.dataset.ac;
      document.querySelectorAll("[data-ac]").forEach((b) => {
        const isAct = b.dataset.ac === selectedAcMode;
        b.classList.toggle("active", isAct);
        b.setAttribute("aria-pressed", String(isAct));
      });
      updateRoomSummary();
    });
  });

  bookResidencyBtn?.addEventListener("click", () => {
    const room = siteData.residency.roomOptions[selectedRoomIndex];
    const modeLabel = selectedAcMode === "ac" ? "AC" : "Non-AC";
    const comps = Array.from(selectedComplimentary).join(", ");
    const compText = comps ? ` | Complimentary: ${comps}` : "";
    openModal(`${room ? room.name : "Residency Stay"} (${modeLabel})${compText}`);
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
