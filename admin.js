const ADMIN_USER = "admin";
const ADMIN_PASS = "srineevasa2026";
const AUTH_SESSION_KEY = "srineevasa_admin_auth";
const AUTH_HEADER_KEY = "srineevasa_admin_basic";

document.addEventListener("DOMContentLoaded", () => {
  const loginView = document.getElementById("loginView");
  const dashboardView = document.getElementById("dashboardView");
  const loginForm = document.getElementById("loginForm");
  const loginError = document.getElementById("loginError");
  const logoutBtn = document.getElementById("logoutBtn");
  const saveAllBtn = document.getElementById("saveAllBtn");
  const toast = document.getElementById("toast");

  let siteData = getSiteData();

  async function showDashboard() {
    loginView.hidden = true;
    dashboardView.hidden = false;
    siteData = await fetchSiteDataFromApi();
    populateForm();
    loadBookings();
  }

  function showLogin() {
    loginView.hidden = false;
    dashboardView.hidden = true;
  }

  if (sessionStorage.getItem(AUTH_SESSION_KEY) === "1") {
    showDashboard();
  }

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const user = document.getElementById("loginUser").value.trim();
    const pass = document.getElementById("loginPass").value;
    let ok = false;
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: user, password: pass }),
      });
      ok = res.ok;
    } catch {
      ok = user === ADMIN_USER && pass === ADMIN_PASS;
    }

    if (ok) {
      sessionStorage.setItem(AUTH_SESSION_KEY, "1");
      sessionStorage.setItem(AUTH_HEADER_KEY, "Basic " + btoa(`${user}:${pass}`));
      loginError.hidden = true;
      showDashboard();
    } else {
      loginError.hidden = false;
    }
  });

  logoutBtn?.addEventListener("click", () => {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(AUTH_HEADER_KEY);
    showLogin();
  });

  // Admin navigation tabs
  document.querySelectorAll(".admin-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.adminTab;
      document.querySelectorAll(".admin-tab").forEach((t) => t.classList.toggle("active", t === tab));
      document.querySelectorAll(".admin-panel").forEach((p) => {
        p.hidden = p.id !== `admin-tab-${target}`;
      });
    });
  });

  function populateForm() {
    // Residency
    document.getElementById("resEyebrow").value = siteData.residency.eyebrow;
    document.getElementById("resVillaTitle").value = siteData.residency.villaTitle;
    document.getElementById("resSubtitle").value = siteData.residency.subtitle;
    document.getElementById("resVillaSpecs").value = siteData.residency.villaSpecs.join("\n");

    renderRoomsEditor();
    renderCompEditor();
    renderFacilitiesEditor();
    renderPackagesEditor();
    renderTemplesEditor();

    // Darshan & Contact
    document.getElementById("darshanTemple").value = siteData.darshan.templeName;
    document.getElementById("darshanPrice").value = siteData.darshan.price;
    document.getElementById("darshanDesc").value = siteData.darshan.description;
    document.getElementById("darshanInclusions").value = siteData.darshan.inclusions.join("\n");

    document.getElementById("contactPhone").value = siteData.contact.phone;
    document.getElementById("contactWhatsapp").value = siteData.contact.whatsapp;
    document.getElementById("contactEmail").value = siteData.contact.email;
    document.getElementById("contactAddr1").value = siteData.contact.addressLine1;
    document.getElementById("contactAddr2").value = siteData.contact.addressLine2;
  }

  function renderRoomsEditor() {
    const container = document.getElementById("roomsEditor");
    container.innerHTML = siteData.residency.roomOptions
      .map(
        (r, i) => `
      <div class="item-box" data-room-idx="${i}">
        <div class="item-box-head">
          <span class="item-box-title">Room Option #${i + 1}</span>
          <button type="button" class="btn btn-danger btn-sm" data-del-room="${i}">Remove</button>
        </div>
        <div class="grid-2">
          <label class="field"><span>Room Name</span><input type="text" data-r-field="name" value="${escapeAttr(r.name)}" /></label>
          <label class="field"><span>Capacity</span><input type="text" data-r-field="capacity" value="${escapeAttr(r.capacity)}" /></label>
          <label class="field"><span>AC Price</span><input type="text" data-r-field="acPrice" value="${escapeAttr(r.acPrice)}" /></label>
          <label class="field"><span>Non-AC Price</span><input type="text" data-r-field="nonAcPrice" value="${escapeAttr(r.nonAcPrice)}" /></label>
        </div>
        <label class="field"><span>Description</span><input type="text" data-r-field="description" value="${escapeAttr(r.description)}" /></label>
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-room]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectRooms();
        siteData.residency.roomOptions.splice(Number(btn.dataset.delRoom), 1);
        renderRoomsEditor();
      });
    });
  }

  function renderCompEditor() {
    const container = document.getElementById("compEditor");
    container.innerHTML = siteData.residency.complimentaryItems
      .map(
        (c, i) => `
      <div class="item-box inline-row" data-comp-idx="${i}">
        <label class="field" style="flex:1; min-width:200px;">
          <span>Benefit Name</span>
          <input type="text" data-c-label value="${escapeAttr(c.label)}" />
        </label>
        <label class="checkbox-inline">
          <input type="checkbox" data-c-inc ${c.included ? "checked" : ""} />
          <span>Included by default</span>
        </label>
        <button type="button" class="btn btn-danger btn-sm" data-del-comp="${i}">Remove</button>
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-comp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectComp();
        siteData.residency.complimentaryItems.splice(Number(btn.dataset.delComp), 1);
        renderCompEditor();
      });
    });
  }

  function renderFacilitiesEditor() {
    const container = document.getElementById("facilitiesEditor");
    container.innerHTML = siteData.residency.facilities
      .map(
        (f, i) => `
      <div class="item-box inline-row" data-fac-idx="${i}">
        <label class="field" style="flex:1; min-width:200px;">
          <span>Facility Name</span>
          <input type="text" data-f-name value="${escapeAttr(f.name)}" />
        </label>
        <label class="field" style="flex:1; min-width:180px;">
          <span>Icon Path</span>
          <input type="text" data-f-icon value="${escapeAttr(f.icon)}" />
        </label>
        <button type="button" class="btn btn-danger btn-sm" data-del-fac="${i}">Remove</button>
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-fac]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectFacilities();
        siteData.residency.facilities.splice(Number(btn.dataset.delFac), 1);
        renderFacilitiesEditor();
      });
    });
  }

  function renderPackagesEditor() {
    const container = document.getElementById("packagesEditor");
    container.innerHTML = siteData.packages
      .map(
        (p, i) => `
      <div class="item-box" data-pkg-idx="${i}">
        <div class="item-box-head">
          <span class="item-box-title">Package #${i + 1}: ${escapeAttr(p.name)}</span>
          <button type="button" class="btn btn-danger btn-sm" data-del-pkg="${i}">Remove</button>
        </div>
        <div class="grid-2">
          <label class="field"><span>Eyebrow Tag</span><input type="text" data-p-field="tag" value="${escapeAttr(p.tag)}" /></label>
          <label class="field"><span>Package Name</span><input type="text" data-p-field="name" value="${escapeAttr(p.name)}" /></label>
          <label class="field"><span>Duration</span><input type="text" data-p-field="duration" value="${escapeAttr(p.duration)}" /></label>
          <label class="field"><span>Starting Price</span><input type="text" data-p-field="price" value="${escapeAttr(p.price)}" /></label>
          <label class="field"><span>Price Unit</span><input type="text" data-p-field="unit" value="${escapeAttr(p.unit)}" /></label>
          <label class="field"><span>Image Path or Upload</span>
            <div class="inline-row">
              <input type="text" data-p-field="image" value="${escapeAttr(p.image)}" style="flex:1;" />
              <input type="file" accept="image/*" data-p-upload="${i}" style="max-width:200px;" />
            </div>
          </label>
        </div>
        <label class="field"><span>Summary</span><input type="text" data-p-field="summary" value="${escapeAttr(p.summary)}" /></label>
        <div class="grid-2">
          <label class="field"><span>Temples Covered (one per line)</span><textarea rows="5" data-p-temples>${escapeAttr(p.temples.join("\n"))}</textarea></label>
          <label class="field"><span>Inclusions &amp; Benefits (one per line)</span><textarea rows="5" data-p-inclusions>${escapeAttr(p.inclusions.join("\n"))}</textarea></label>
        </div>
      </div>
    `
      )
      .join("");

    container.querySelectorAll("[data-del-pkg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectPackages();
        siteData.packages.splice(Number(btn.dataset.delPkg), 1);
        renderPackagesEditor();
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
          toast.textContent = "Image uploaded to Oracle DB!";
          toast.hidden = false;
          setTimeout(() => { toast.hidden = true; }, 2500);
        } catch {
          alert("Image upload requires the Java + Oracle backend to be running.");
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

  // Add item buttons
  document.getElementById("addRoomBtn")?.addEventListener("click", () => {
    collectRooms();
    siteData.residency.roomOptions.push({
      id: `room-${Date.now()}`,
      name: `Room ${siteData.residency.roomOptions.length + 1}`,
      capacity: "2 Guests",
      acPrice: "₹ 2,000",
      nonAcPrice: "₹ 1,500",
      description: "Comfortable private room.",
    });
    renderRoomsEditor();
  });

  document.getElementById("addCompBtn")?.addEventListener("click", () => {
    collectComp();
    siteData.residency.complimentaryItems.push({
      id: `comp-${Date.now()}`,
      label: "New Complimentary Benefit",
      included: true,
    });
    renderCompEditor();
  });

  document.getElementById("addFacilityBtn")?.addEventListener("click", () => {
    collectFacilities();
    siteData.residency.facilities.push({
      name: "New Facility",
      icon: "assets/0b69a.svg",
    });
    renderFacilitiesEditor();
  });

  document.getElementById("addPackageBtn")?.addEventListener("click", () => {
    collectPackages();
    siteData.packages.push({
      id: `pkg-${Date.now()}`,
      tag: `0${siteData.packages.length + 1} / NEW PACKAGE`,
      name: "New Kanchipuram Tour",
      summary: "Curated temple tour package.",
      duration: "1 day",
      image: "assets/acea1.png",
      temples: ["Kamakshi Amman Temple", "Ekambareswarar Temple"],
      inclusions: ["Private transportation", "Complimentary snacks & drinks"],
      price: "₹ [Price]",
      unit: "per person",
      buttonStyle: "gold",
    });
    renderPackagesEditor();
  });

  document.getElementById("addTempleBtn")?.addEventListener("click", () => {
    collectTemples();
    siteData.customTemples.push({ name: "New Temple", defaultSelected: false });
    renderTemplesEditor();
  });

  // Collectors
  function collectRooms() {
    const boxes = document.querySelectorAll("#roomsEditor .item-box");
    siteData.residency.roomOptions = Array.from(boxes).map((box, idx) => ({
      id: siteData.residency.roomOptions[idx]?.id || `room-${idx + 1}`,
      name: box.querySelector('[data-r-field="name"]').value.trim(),
      capacity: box.querySelector('[data-r-field="capacity"]').value.trim(),
      acPrice: box.querySelector('[data-r-field="acPrice"]').value.trim(),
      nonAcPrice: box.querySelector('[data-r-field="nonAcPrice"]').value.trim(),
      description: box.querySelector('[data-r-field="description"]').value.trim(),
    }));
  }

  function collectComp() {
    const boxes = document.querySelectorAll("#compEditor .item-box");
    siteData.residency.complimentaryItems = Array.from(boxes).map((box, idx) => ({
      id: siteData.residency.complimentaryItems[idx]?.id || `comp-${idx + 1}`,
      label: box.querySelector("[data-c-label]").value.trim(),
      included: box.querySelector("[data-c-inc]").checked,
    }));
  }

  function collectFacilities() {
    const boxes = document.querySelectorAll("#facilitiesEditor .item-box");
    siteData.residency.facilities = Array.from(boxes).map((box) => ({
      name: box.querySelector("[data-f-name]").value.trim(),
      icon: box.querySelector("[data-f-icon]").value.trim(),
    }));
  }

  function collectPackages() {
    const boxes = document.querySelectorAll("#packagesEditor .item-box");
    siteData.packages = Array.from(boxes).map((box, idx) => ({
      id: siteData.packages[idx]?.id || `pkg-${idx + 1}`,
      tag: box.querySelector('[data-p-field="tag"]').value.trim(),
      name: box.querySelector('[data-p-field="name"]').value.trim(),
      duration: box.querySelector('[data-p-field="duration"]').value.trim(),
      price: box.querySelector('[data-p-field="price"]').value.trim(),
      unit: box.querySelector('[data-p-field="unit"]').value.trim(),
      image: box.querySelector('[data-p-field="image"]').value.trim(),
      summary: box.querySelector('[data-p-field="summary"]').value.trim(),
      temples: box.querySelector("[data-p-temples]").value.split("\n").map((s) => s.trim()).filter(Boolean),
      inclusions: box.querySelector("[data-p-inclusions]").value.split("\n").map((s) => s.trim()).filter(Boolean),
      buttonStyle: idx % 2 === 0 ? "gold" : "maroon",
    }));
  }

  function collectTemples() {
    const boxes = document.querySelectorAll("#templesEditor .item-box");
    siteData.customTemples = Array.from(boxes).map((box) => ({
      name: box.querySelector("[data-t-name]").value.trim(),
      defaultSelected: box.querySelector("[data-t-def]").checked,
    })).filter((t) => t.name);
  }

  function collectAll() {
    siteData.residency.eyebrow = document.getElementById("resEyebrow").value.trim();
    siteData.residency.villaTitle = document.getElementById("resVillaTitle").value.trim();
    siteData.residency.subtitle = document.getElementById("resSubtitle").value.trim();
    siteData.residency.villaSpecs = document
      .getElementById("resVillaSpecs")
      .value.split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    collectRooms();
    collectComp();
    collectFacilities();
    collectPackages();
    collectTemples();

    siteData.darshan.templeName = document.getElementById("darshanTemple").value.trim();
    siteData.darshan.price = document.getElementById("darshanPrice").value.trim();
    siteData.darshan.description = document.getElementById("darshanDesc").value.trim();
    siteData.darshan.inclusions = document
      .getElementById("darshanInclusions")
      .value.split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    siteData.contact.phone = document.getElementById("contactPhone").value.trim();
    siteData.contact.whatsapp = document.getElementById("contactWhatsapp").value.trim();
    siteData.contact.email = document.getElementById("contactEmail").value.trim();
    siteData.contact.addressLine1 = document.getElementById("contactAddr1").value.trim();
    siteData.contact.addressLine2 = document.getElementById("contactAddr2").value.trim();
  }

  saveAllBtn?.addEventListener("click", async () => {
    collectAll();
    saveSiteData(siteData);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/site-data`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
        },
        body: JSON.stringify(siteData),
      });
      toast.textContent = res.ok
        ? "Saved to Oracle Cloud DB!"
        : "Saved locally (Oracle backend unreachable).";
    } catch {
      toast.textContent = "Saved locally (Oracle backend unreachable).";
    }
    toast.hidden = false;
    setTimeout(() => {
      toast.hidden = true;
    }, 3500);
  });

  async function loadBookings() {
    const container = document.getElementById("bookingsEditor");
    if (!container) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/bookings`, {
        headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
      });
      if (!res.ok) throw new Error("Unavailable");
      const list = await res.json();
      if (!list.length) {
        container.innerHTML = `<p class="helper-text">No customer booking requests yet.</p>`;
        return;
      }
      container.innerHTML = list
        .map(
          (b) => `
        <div class="item-box">
          <div class="item-box-head">
            <span class="item-box-title">${escapeAttr(b.customerName)} · ${escapeAttr(b.phone)}</span>
            <div class="inline-row">
              <select data-b-status="${b.id}">
                <option value="New" ${b.status === "New" ? "selected" : ""}>New</option>
                <option value="Confirmed" ${b.status === "Confirmed" ? "selected" : ""}>Confirmed</option>
                <option value="Completed" ${b.status === "Completed" ? "selected" : ""}>Completed</option>
              </select>
              <button type="button" class="btn btn-danger btn-sm" data-b-del="${b.id}">Delete</button>
            </div>
          </div>
          <p class="helper-text"><strong>Experience:</strong> ${escapeAttr(b.experience)}</p>
          <p class="helper-text"><strong>Date:</strong> ${escapeAttr(b.preferredDate)} · <strong>Guests:</strong> ${b.guestCount} · <strong>Notes:</strong> ${escapeAttr(b.notes || "-")}</p>
        </div>
      `
        )
        .join("");

      container.querySelectorAll("[data-b-status]").forEach((sel) => {
        sel.addEventListener("change", async () => {
          await fetch(`${API_BASE_URL}/api/admin/bookings/${sel.dataset.bStatus}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "",
            },
            body: JSON.stringify({ status: sel.value }),
          });
        });
      });

      container.querySelectorAll("[data-b-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await fetch(`${API_BASE_URL}/api/admin/bookings/${btn.dataset.bDel}`, {
            method: "DELETE",
            headers: { Authorization: sessionStorage.getItem(AUTH_HEADER_KEY) || "" },
          });
          loadBookings();
        });
      });
    } catch {
      container.innerHTML = `<p class="helper-text">Connect to the Java + Oracle Cloud backend to view live customer bookings.</p>`;
    }
  }

  document.getElementById("refreshBookingsBtn")?.addEventListener("click", loadBookings);

  document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
    collectAll();
    const blob = new Blob([JSON.stringify(siteData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "srineevasa-site-data.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("resetDataBtn")?.addEventListener("click", () => {
    if (confirm("Reset all Residency, Packages, and Temple data back to defaults?")) {
      siteData = resetSiteData();
      populateForm();
      toast.textContent = "Reset to default data.";
      toast.hidden = false;
      setTimeout(() => {
        toast.hidden = true;
        toast.textContent = "Changes saved! Refresh the main website to view updates.";
      }, 3000);
    }
  });

  function escapeAttr(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
});
