const STORAGE_KEY = "srinivasa_site_data_v2";

// When hosted on the OCI VM (Nginx/Spring Boot), relative /api calls work directly.
// You can also set a full HTTPS API URL here later (e.g. "https://api.yourdomain.com").
const API_BASE_URL = "";

const DEFAULT_SITE_DATA = {
  residency: {
    eyebrow: "SRINIVASA RESIDENCY  /  COMFORTABLE STAY",
    title: "Your Peaceful Stay in Kanchipuram",
    subtitle:
      "Thoughtfully appointed villa and private rooms steps away from Kanchipuram’s sacred temples.",
    villaTitle: "Entire Villa Stay",
    villaSpecs: [
      "1 Spacious Hall",
      "1 Fully Equipped Kitchen",
      "1 Bedroom with Attached Bathroom",
      "1 Additional Bathroom",
    ],
    totalRooms: 3,
    offlineBookedRooms: 0,
    onlineBookedRooms: 0,
    availableRooms: 3,
    roomMedia: [
      { url: "assets/room-bedroom.jpg", type: "image", caption: "Srinivasa Residency — AC Guest Bedroom" },
      { url: "assets/room-lounge.jpg", type: "image", caption: "Bright Sitting Lounge & Dining Nook" },
      { url: "assets/34efc.png", type: "image", caption: "Steps from Kamakshi Amman Temple" },
    ],
    roomOptions: [
      {
        id: "room-1",
        name: "Room 1",
        capacity: "2–3 Guests",
        acAvailable: true,
        nonAcAvailable: true,
        acPrice: "₹ 1,800",
        nonAcPrice: "₹ 1,300",
        availability: "Available",
        description: "Comfortable private room with attached bathroom, AC/Non-AC & Wi-Fi.",
        photos: ["assets/34efc.png", "assets/acea1.png", "assets/ac226.png"],
      },
      {
        id: "room-2",
        name: "Room 2",
        capacity: "2–3 Guests",
        acAvailable: true,
        nonAcAvailable: true,
        acPrice: "₹ 1,800",
        nonAcPrice: "₹ 1,300",
        availability: "Available",
        description: "Comfortable private room with attached bathroom, AC/Non-AC & Wi-Fi.",
        photos: ["assets/34efc.png", "assets/acea1.png", "assets/ac226.png"],
      },
      {
        id: "room-3",
        name: "Room 3",
        capacity: "2–3 Guests",
        acAvailable: true,
        nonAcAvailable: true,
        acPrice: "₹ 1,800",
        nonAcPrice: "₹ 1,300",
        availability: "Available",
        description: "Comfortable private room with attached bathroom, AC/Non-AC & Wi-Fi.",
        photos: ["assets/34efc.png", "assets/acea1.png", "assets/ac226.png"],
      },
    ],
    masterBenefits: [
      { id: "ben-1", label: "Queen Bed & Fresh Linen", roomIds: ["room-1", "room-2", "room-3"] },
      { id: "ben-2", label: "Attached Bathroom (24/7 Hot Water)", roomIds: ["room-1", "room-2", "room-3"] },
      { id: "ben-3", label: "Free Wi-Fi & Parking", roomIds: ["room-1", "room-2", "room-3"] },
    ],
    masterComplimentary: [
      { id: "comp-1", label: "Welcome Drinks", roomIds: ["room-1", "room-2", "room-3"] },
      { id: "comp-2", label: "Complimentary Snacks", roomIds: ["room-1", "room-2", "room-3"] },
    ],
    roomAddons: [
      { id: "addon-food", label: "Homestyle Food / Breakfast", pricingType: "variable", price: 0, roomIds: ["room-1", "room-2", "room-3"] },
      { id: "addon-bed", label: "Extra Bed", pricingType: "fixed", price: 400, roomIds: ["room-1", "room-2", "room-3"] },
      { id: "addon-early", label: "Early Check-in / Late Check-out", pricingType: "fixed", price: 500, roomIds: ["room-1", "room-2", "room-3"] },
    ],
    complimentaryItems: [
      { id: "drinks", label: "Welcome Drinks", included: true },
      { id: "snacks", label: "Complimentary Snacks", included: true },
      { id: "food", label: "Homestyle Food / Breakfast", included: true },
    ],
    facilities: [
      { name: "Comfortable Rooms", icon: "assets/0b69a.svg" },
      { name: "Complimentary Snacks", icon: "assets/b5c7b.svg" },
      { name: "Drinks", icon: "assets/cf67b.svg" },
      { name: "Transportation", icon: "assets/6c8f4.svg" },
      { name: "Travel Assistance", icon: "assets/339e4.svg" },
    ],
  },
  darshan: {
    eyebrow: "A MOMENT OF DIVINE CONNECTION",
    headingLine1: "A special darshan.",
    headingLine2: "A sacred memory.",
    templeName: "Kamakshi Amman Temple",
    description:
      "Begin your spiritual journey at the heart of Kanchipuram. Let us help arrange your Special Darshan, with personal assistance and a peaceful stay close to the sacred city.",
    inclusions: ["Darshan assistance", "Local coordination"],
    price: "₹ 500 / person",
    noteLine1: "Darshan is subject to temple timings and availability.",
    noteLine2: "Please confirm the current price before booking.",
  },
  packages: [],
  customTemples: [
    { name: "Kamakshi Amman Temple", defaultSelected: true },
    { name: "Ekambareswarar Temple", defaultSelected: true },
    { name: "Kailasanathar Temple", defaultSelected: false },
    { name: "Varadharaja Perumal Temple", defaultSelected: false },
    { name: "Ulagalantha Perumal Temple", defaultSelected: false },
    { name: "Kumarakottam Murugan Temple", defaultSelected: false },
    { name: "Kachapeshwarar Temple", defaultSelected: false },
    { name: "Vaikunta Perumal Temple", defaultSelected: false },
    { name: "Chitragupta Swamy Temple", defaultSelected: false },
    { name: "Ashtabujakaram Perumal Temple", defaultSelected: false },
    { name: "Pandava Thoothar Perumal Temple", defaultSelected: false },
    { name: "Yathothkari Perumal Temple", defaultSelected: false },
    { name: "Deepa Prakasar Perumal Temple", defaultSelected: false },
    { name: "Pavalavannar Perumal Temple", defaultSelected: false },
    { name: "Muktheeswarar Temple", defaultSelected: false },
    { name: "Vazhakarutheeswarar Temple", defaultSelected: false },
    { name: "Vijayaraghava Perumal Temple (Thiruputkuzhi)", defaultSelected: false },
    { name: "Kanchi Sankara Mutt", defaultSelected: false },
  ],
  siteTexts: {
    tab1Eyebrow: "01 / VILLA & PRIVATE ROOMS",
    tab1Title: "Srinivasa Residency",
    tab2Eyebrow: "02 / TEMPLE PACKAGES & CUSTOM TRIPS",
    tab2Title: "Kanchi Tours & Travels",
    heroTitle: "Your Peaceful Stay in the Heart of Kanchipuram",
    heroLocation: "KANCHIPURAM, TAMIL NADU",
    heroCtaText: "Explore Rooms & Villa",
    showHeroCta: true,
    heroSlideSeconds: 3,
    roomSlideSeconds: 5,
    heroImages: [{ url: "assets/residency-banner.mp4", type: "video" }],
    heroToursImages: ["assets/acea1.png"],
    resSecEyebrow: "SRINIVASA RESIDENCY",
    resSecTitle: "Book your peaceful stay.",
    resSecSubtitle: "All 3 rooms offer identical comfort, complimentary care, and transparent pricing.",
    toursHeroEyebrow: "KANCHI TOURS & TRAVELS  /  TEMPLE TOURS",
    toursHeroTitle: "Explore the Spiritual Heritage of Kanchipuram",
    toursHeroSubtitle: "A sacred city. A thousand stories. Discover timeless temples with thoughtfully planned tours and a welcoming stay.",
    toursHeroCtaText: "Explore Packages",
    showToursHeroCta: true,
    toursSecEyebrow: "KANCHI TOURS & TRAVELS",
    toursSecTitle: "Plan your tailored temple tour.",
    toursSecSubtitle: "Select the temples you wish to visit and choose your preferred transport on the left.",
    heroScrollText: "Discover the city of a thousand temples  ↓",
    facilitiesTitle: "Every detail, taken care of.",
    footerTagline: "A welcoming stay. A meaningful journey.",
    footerDesc: "Discover the spiritual heart of Kanchipuram with Srinivasa Residency & Kanchi Tours. Comfortable stays and thoughtful local care.",
  },
  contact: {
    phone: "+91 98400 12345",
    whatsapp: "+91 98400 12345",
    email: "bookings@srinivasaresidency.com",
    addressLine1: "No. 24, Gandhi Road, Near Kamakshi Amman Temple",
    addressLine2: "Kanchipuram, Tamil Nadu 631502",
    mapLocation: "Kamakshi Amman Temple, Kanchipuram, Tamil Nadu 631502",
    mapLink: "",
  },
  paymentSettings: {
    enabled: true,
    upiEnabled: true,
    upiId: "srinivasaresidency@upi",
    payeeName: "Srinivasa Residency & Kanchi Tours",
    qrImageUrl: "",
    cardEnabled: true,
    netbankingEnabled: true,
    payAtPropertyEnabled: true,
    advancePercent: 100,
    razorpayKeyId: "",
    paymentNote: "Select your preferred payment method below to complete your booking.",
  },
};

function getSiteData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SITE_DATA);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SITE_DATA),
      ...parsed,
      residency: {
        ...structuredClone(DEFAULT_SITE_DATA.residency),
        ...(parsed.residency || {}),
      },
      darshan: {
        ...structuredClone(DEFAULT_SITE_DATA.darshan),
        ...(parsed.darshan || {}),
      },
      siteTexts: {
        ...structuredClone(DEFAULT_SITE_DATA.siteTexts),
        ...(parsed.siteTexts || {}),
      },
      contact: {
        ...structuredClone(DEFAULT_SITE_DATA.contact),
        ...(parsed.contact || {}),
      },
      paymentSettings: {
        ...structuredClone(DEFAULT_SITE_DATA.paymentSettings),
        ...(parsed.paymentSettings || {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SITE_DATA);
  }
}

function saveSiteData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

function resetSiteData() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
  return structuredClone(DEFAULT_SITE_DATA);
}

async function fetchSiteDataStrict({ retries = 4, retryDelayMs = 1200, timeoutMs = 8000 } = {}) {
  let lastError = "Server unavailable";
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(`${API_BASE_URL}/api/site-data?_=${Date.now()}`, {
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        },
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) {
        lastError = `Server returned ${res.status}`;
        if (attempt < retries && (res.status === 502 || res.status === 503 || res.status === 504)) {
          await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }
        return { ok: false, status: res.status, error: lastError };
      }
      const remote = await res.json();
      if (!remote || typeof remote !== "object" || !remote.residency) {
        return { ok: false, status: res.status, error: "Invalid site data response" };
      }
      return { ok: true, status: res.status, data: remote };
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastError = err?.name === "AbortError" ? "Connection timed out" : (err?.message || "Network error");
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, retryDelayMs));
        continue;
      }
    }
  }
  return { ok: false, status: 0, error: lastError };
}

async function fetchSiteDataFromApi() {
  const result = await fetchSiteDataStrict({ retries: 2, retryDelayMs: 1200 });
  if (result.ok) {
    saveSiteData(result.data);
    return result.data;
  }
  return getSiteData();
}

async function submitBookingToApi(payload) {
  try {
    const res = await fetch(`${API_BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data,
        error: data?.error || `Server returned ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err?.message || "Network error" };
  }
}
