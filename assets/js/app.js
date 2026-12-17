/* ==========================================================================
   Góc Ý Tưởng Backdrop & Decor v2.1 — Core Storefront Engine
   - Dynamic Napas VietQR with exact amount & transfer memo
   - Order verification workflow (Pending/Webhook/Admin Approval + Activation PIN)
   - Preserves Cart on "Buy Now", enforces First-Order Coupon & Coupon Removal
   - Captures Guest Contact + Cross-Device Order Lookup in Library Modal
   - Server/Shared-Store Authoritative Auth (Zero plaintext passwords in storage)
   ========================================================================== */

(function () {
  const LS_CLIENT_KEY = "gy_v21_client_prefs";

  const defaultPrefs = {
    theme: "light",
    lang: "vi",
    unit: "m",
    priceMode: "b2c",
    activeCategory: "all",
    cart: [],
    userToken: "",
    currentUserProfile: null,
    guestOrderCodes: [],
    guestCachedOrders: [],
    lastGuestContact: ""
  };

  let PREFS = loadPrefs();
  let RUNTIME_SETTINGS = JSON.parse(JSON.stringify(window.GY_CONFIG || {}));
  let PRODUCT_OVERRIDES = {};
  let DELETED_PRODUCTS = [];
  let PUBLIC_REVIEWS = JSON.parse(JSON.stringify(window.GY_DEFAULT_REVIEWS || []));

  let ACTIVE_DETAIL_ID = null;
  let ACTIVE_DETAIL_TIER = "b2c";
  let ACTIVE_DETAIL_TAB = "overview";

  let CHECKOUT_ITEMS = [];
  let CHECKOUT_SOURCE = "cart"; // "cart" | "buy_now"
  let CHECKOUT_METHOD = "payos"; // "payos" | "wallet"
  let APPLIED_COUPON = "";
  let DRAFT_ORDER_CODE = "";
  let ACTIVE_SUBMITTED_ORDER = null;
  let ORDER_POLL_TIMER = null;

  let ACTIVE_REVIEW_FILTER = 0;
  let TOPUP_SELECTED_AMOUNT = 200000;
  let DRAFT_TOPUP_CODE = "";
  let ACTIVE_TOPUP_TX = null;
  let TOPUP_POLL_TIMER = null;
  let COUNTDOWN_TIMER = null;
  let STORAGE_SYNC_TIMER = null;
  let PUBLIC_SYNC_INFLIGHT = false;
  const EXPIRED_SYNCED_CODES = new Set();
  let AUTH_MODE = "login";

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(LS_CLIENT_KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultPrefs));
      const parsed = JSON.parse(raw);
      return Object.assign(JSON.parse(JSON.stringify(defaultPrefs)), parsed);
    } catch (_) {
      return JSON.parse(JSON.stringify(defaultPrefs));
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(LS_CLIENT_KEY, JSON.stringify(PREFS));
    } catch (_) {}
  }

  function getDict() {
    return (window.GY_I18N && window.GY_I18N[PREFS.lang]) || window.GY_I18N.vi;
  }

  function getCatalog() {
    return window.GY_BACKEND.mergeCatalog(window.GY_PRODUCTS || [], PRODUCT_OVERRIDES, DELETED_PRODUCTS, false);
  }

  function getActiveCoupons() {
    return (RUNTIME_SETTINGS && RUNTIME_SETTINGS.coupons) || (window.GY_CONFIG && window.GY_CONFIG.coupons) || {};
  }

  function getActiveBank() {
    return (RUNTIME_SETTINGS && RUNTIME_SETTINGS.bank) || (window.GY_CONFIG && window.GY_CONFIG.bank) || {};
  }

  function getActiveTopupTiers() {
    return (RUNTIME_SETTINGS && RUNTIME_SETTINGS.topupTiers) || (window.GY_CONFIG && window.GY_CONFIG.topupTiers) || [];
  }

  // Safe HTML + Single/Double Quote Escaping (Prevents inline onclick breakage & XSS)
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtMoney(n) {
    if (!n || Number(n) <= 0) return PREFS.lang === "en" ? "Free (0 VND)" : "Miễn phí 0 đ";
    return Number(n).toLocaleString("vi-VN") + " đ";
  }

  function toast(msg) {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 220);
    }, 3100);
  }

  function stopOrderPolling() {
    if (ORDER_POLL_TIMER) {
      clearInterval(ORDER_POLL_TIMER);
      ORDER_POLL_TIMER = null;
    }
  }

  function stopTopupPolling() {
    if (TOPUP_POLL_TIMER) {
      clearInterval(TOPUP_POLL_TIMER);
      TOPUP_POLL_TIMER = null;
    }
  }

  function stopCountdownLoop() {
    if (COUNTDOWN_TIMER) {
      clearInterval(COUNTDOWN_TIMER);
      COUNTDOWN_TIMER = null;
    }
  }

  function getPayosExpiryMs(rec) {
    if (!rec) return 0;
    const po = rec.payos || {};
    if (po.expiredAtUnix) return Number(po.expiredAtUnix) * 1000;
    if (po.expiresAt) return Date.parse(po.expiresAt) || 0;
    if (rec.createdAt) return (Date.parse(rec.createdAt) || 0) + 15 * 60 * 1000;
    return Date.now() + 15 * 60 * 1000;
  }

  function formatCountdownMmSs(remainMs) {
    const totalSec = Math.max(0, Math.floor(remainMs / 1000));
    const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const ss = String(totalSec % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function tickPayosCountdowns() {
    const els = document.querySelectorAll(".payos-countdown[data-exp]");
    if (!els.length) {
      stopCountdownLoop();
      return;
    }
    const now = window.GY_TIME ? window.GY_TIME.nowMs() : Date.now();
    els.forEach((el) => {
      const exp = Number(el.getAttribute("data-exp") || 0);
      const remain = Math.max(0, exp - now);
      const pill = el.closest(".payos-timer-pill");
      if (remain <= 0) {
        el.textContent = "Đã hết hạn (00:00)";
        if (pill) pill.classList.add("is-urgent");
        const kind = el.getAttribute("data-kind") || "";
        const code = el.getAttribute("data-code") || "";
        const syncKey = `${kind}:${code}`;
        if (code && !EXPIRED_SYNCED_CODES.has(syncKey)) {
          EXPIRED_SYNCED_CODES.add(syncKey);
          if (kind === "order") window.refreshPendingOrderNow(code);
          if (kind === "topup") window.refreshPendingTopupNow(code);
        }
      } else {
        el.textContent = `Còn ${formatCountdownMmSs(remain)}`;
        if (pill) pill.classList.toggle("is-urgent", remain < 120000);
      }
    });
  }

  function ensureCountdownLoop() {
    tickPayosCountdowns();
    if (!COUNTDOWN_TIMER && document.querySelectorAll(".payos-countdown[data-exp]").length) {
      COUNTDOWN_TIMER = setInterval(tickPayosCountdowns, 1000);
    }
  }

  function renderPayosQrVisual(po, altText) {
    if (!po) return "";
    const qrPayload = po.qrCodeRaw || po.checkoutUrl || "";
    if (qrPayload && window.GY_QR && typeof window.GY_QR.toDataUrl === "function") {
      try {
        const uri = window.GY_QR.toDataUrl(qrPayload, { size: 212, margin: 2 });
        return `<div class="qr-svg-wrap"><img src="${uri}" width="212" height="212" alt="${esc(altText || "Mã QR PayOS")}" decoding="sync" /></div>`;
      } catch (_) {}
    }
    if (qrPayload && window.GY_QR && typeof window.GY_QR.toSvg === "function") {
      try {
        return `<div class="qr-svg-wrap">${window.GY_QR.toSvg(qrPayload, { size: 212, margin: 2 })}</div>`;
      } catch (_) {}
    }
    if (po.qrImageUrl) {
      return `<img src="${esc(po.qrImageUrl)}" alt="${esc(altText || "Mã QR PayOS")}" onerror="this.style.display='none'" />`;
    }
    return "";
  }

  function syncBodyModalLock() {
    const anyOpen = document.querySelector(".overlay.open, .drawer-overlay.open");
    document.documentElement.classList.toggle("modal-open", !!anyOpen);
    document.body.classList.toggle("modal-open", !!anyOpen);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("open");
    syncBodyModalLock();
  }

  window.closeModal = function (id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("open");
    if (id === "detailModal") {
      const u = new URL(window.location.href);
      u.searchParams.delete("sp");
      history.replaceState({}, "", u.toString());
    }
    if (id === "checkoutModal") {
      stopOrderPolling();
      stopCountdownLoop();
    }
    if (id === "topupModal") {
      stopTopupPolling();
      stopCountdownLoop();
    }
    syncBodyModalLock();
  };

  window.toggleMobileMenu = function (open) {
    document.getElementById("mobileMenuDrawer").classList.toggle("open", open);
    syncBodyModalLock();
  };

  window.toggleCartDrawer = function (open) {
    if (open) renderCartDrawer();
    document.getElementById("cartDrawer").classList.toggle("open", open);
    syncBodyModalLock();
  };

  // Sync Public Config & Logged-in User from Backend
  async function syncPublicState() {
    const res = await window.GY_BACKEND.call("public_config");
    if (res && res.ok) {
      if (res.settings) {
        RUNTIME_SETTINGS = Object.assign({}, window.GY_CONFIG, res.settings);
      }
      PRODUCT_OVERRIDES = res.productOverrides || {};
      DELETED_PRODUCTS = res.deletedProducts || [];
      if (Array.isArray(res.reviews) && res.reviews.length) {
        PUBLIC_REVIEWS = res.reviews;
      } else if (Array.isArray(res.reviews) && window.GY_BACKEND.getMode() === "static") {
        PUBLIC_REVIEWS = res.reviews;
      }
      renderFeatured();
      renderCatalog();
      renderReviews();
      updateDynamicCounts();
    }
    if (PREFS.userToken) {
      await syncUserSession();
    }
  }

  async function syncUserSession() {
    if (!PREFS.userToken) return;
    const res = await window.GY_BACKEND.call("user_me", {}, PREFS.userToken);
    if (res && res.ok && res.user) {
      PREFS.currentUserProfile = res.user;
      savePrefs();
    } else {
      PREFS.userToken = "";
      PREFS.currentUserProfile = null;
      savePrefs();
    }
    updateHeaderCounters();
  }

  function updateDynamicCounts() {
    const count = getCatalog().length;
    const dict = getDict();
    const cta = document.getElementById("ctaExplore");
    if (cta) {
      cta.textContent = (PREFS.lang === "en" ? `Explore ${count} Templates` : `Khám phá kho ${count} mẫu`) + " →";
    }
  }

  // Theme, Language, Unit
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", PREFS.theme);
    const btn = document.getElementById("themeBtn");
    if (btn) btn.textContent = PREFS.theme === "dark" ? "🌙" : "☀️";
  }

  window.toggleTheme = function () {
    PREFS.theme = PREFS.theme === "dark" ? "light" : "dark";
    savePrefs();
    applyTheme();
  };

  function applyI18n() {
    const dict = getDict();
    document.getElementById("langBtn").textContent = PREFS.lang.toUpperCase();
    document.getElementById("mobileLangLabel").textContent = PREFS.lang.toUpperCase();
    document.getElementById("promoText").textContent = dict.promoText;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (dict[k]) el.textContent = dict[k];
    });
    const searchInp = document.getElementById("searchInput");
    if (searchInp && dict.lblSearchPlaceholder) searchInp.placeholder = dict.lblSearchPlaceholder;

    document.getElementById("heroEyebrow").textContent = dict.heroEyebrow;
    document.getElementById("heroTitle").innerHTML = dict.heroTitle;
    document.getElementById("heroDesc").textContent = dict.heroDesc;
    document.getElementById("ctaFree").textContent = dict.ctaFree;
    document.getElementById("featuredTitle").textContent = dict.featuredTitle;
    document.getElementById("featuredSub").textContent = dict.featuredSub;

    updateDynamicCounts();
    updateHeaderCounters();
    renderCategoryPills();
    renderFeatured();
    renderCatalog();
  }

  window.toggleLang = function () {
    PREFS.lang = PREFS.lang === "vi" ? "en" : "vi";
    savePrefs();
    applyI18n();
    toast(PREFS.lang === "en" ? "Switched to English view" : "Đã chuyển sang Tiếng Việt");
  };

  window.toggleUnit = function () {
    PREFS.unit = PREFS.unit === "m" ? "ft" : "m";
    savePrefs();
    const label = PREFS.unit === "m" ? "Mét" : "Feet";
    document.getElementById("unitBtn").textContent = label;
    document.getElementById("mobileUnitLabel").textContent = label;
    renderFeatured();
    renderCatalog();
    if (ACTIVE_DETAIL_ID && document.getElementById("detailModal").classList.contains("open")) {
      renderProductDetailBody();
    }
    toast(`Đã chuyển đơn vị kích thước sang ${label}`);
  };

  window.switchTab = function (tabId, pushUrl = true) {
    document.querySelectorAll(".page-section").forEach((s) => s.classList.remove("active"));
    const target = document.getElementById(`tab-${tabId}`);
    if (target) target.classList.add("active");
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-tab") === tabId);
    });
    if (pushUrl) {
      const u = new URL(window.location.href);
      if (tabId === "home") u.searchParams.delete("tab");
      else u.searchParams.set("tab", tabId);
      history.replaceState({}, "", u.toString());
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.jumpToCategory = function (catId) {
    PREFS.activeCategory = catId;
    savePrefs();
    switchTab("products");
    renderCategoryPills();
    renderCatalog();
  };

  window.setPriceMode = function (mode) {
    PREFS.priceMode = mode;
    savePrefs();
    document.getElementById("segB2C").classList.toggle("active", mode === "b2c");
    document.getElementById("segB2B").classList.toggle("active", mode === "b2b");
    renderFeatured();
    renderCatalog();
  };

  window.copyCoupon = function (code) {
    if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
    toast(`Đã sao chép mã ưu đãi ${code}`);
  };

  window.copyTransferField = function (val, label) {
    if (navigator.clipboard) navigator.clipboard.writeText(String(val)).catch(() => {});
    toast(`Đã sao chép ${label}: ${val}`);
  };

  // Catalog & Product Card Rendering
  function getProdDisplayPrice(p, mode) {
    const en = PREFS.lang === "en";
    if (p.isFree) return { now: 0, old: p.priceB2COld, tierLabel: en ? "Free Trial Sample" : "Miễn phí tải thử" };
    if (p.isCombo) return { now: Number(p.priceB2B) || 0, old: p.priceB2BOld, tierLabel: en ? "Bundle PSD + Canva" : "Gói Combo PSD + Canva" };
    if (mode === "b2b") return { now: Number(p.priceB2B) || 0, old: p.priceB2BOld, tierLabel: "PSD / AI CMYK 300 DPI" };
    return { now: Number(p.priceB2C) || 0, old: p.priceB2COld, tierLabel: "Canva + JPG 300 DPI" };
  }

  function productCardHtml(p) {
    const dict = getDict();
    const mode = PREFS.priceMode;
    const pr = getProdDisplayPrice(p, mode);
    const dim = PREFS.unit === "ft" ? (p.dimFt || p.dimM) : p.dimM;
    const title = PREFS.lang === "en" && p.titleEn ? p.titleEn : p.title;
    const badgeClass = p.isFree ? "badge-teal" : (p.isCombo ? "badge-accent" : "badge-dark");
    const tierForAction = p.isFree ? "free" : (p.isCombo ? "combo" : mode);

    const actionsHtml = p.isFree
      ? `<div class="card-actions single">
           <button type="button" class="btn btn-teal" onclick="downloadFreeSample('${esc(p.id)}')">${esc(dict.btnFreeTry)}</button>
         </div>`
      : `<div class="card-actions">
           <button type="button" class="btn btn-secondary" onclick="addToCart('${esc(p.id)}', '${esc(tierForAction)}')">${esc(dict.btnAddCart)}</button>
           <button type="button" class="btn btn-primary" onclick="buyNow('${esc(p.id)}', '${esc(tierForAction)}')">${esc(dict.btnBuyNow)}</button>
         </div>`;

    return `
      <article class="product-card">
        <div class="product-thumb" onclick="openProductDetail('${esc(p.id)}')">
          <img src="${esc(p.image)}" alt="${esc(title)}" loading="lazy" />
          <div class="card-badges">
            <span class="badge ${badgeClass}">${esc(p.tag || "300 DPI")}</span>
          </div>
          <span class="card-sold">${esc(dict.lblSold)} ${Number(p.sold) || 0}+</span>
        </div>
        <div class="product-body">
          <div class="product-cat">${esc(p.categoryName)} • ${esc(p.id)}</div>
          <h3 class="product-title" onclick="openProductDetail('${esc(p.id)}')">${esc(title)}</h3>
          <div class="product-specs">
            <span>${esc(dim)}</span>
            <span class="spec-dot">•</span>
            <span>${esc(pr.tierLabel)}</span>
          </div>
          <div class="product-footer">
            <div class="price-block">
              <span class="price-now price-num ${p.isFree ? "free" : ""}">${fmtMoney(pr.now)}</span>
              ${pr.old ? `<span class="price-old price-num">${fmtMoney(pr.old)}</span>` : ""}
            </div>
            ${actionsHtml}
          </div>
        </div>
      </article>
    `;
  }

  function renderFeatured() {
    const grid = document.getElementById("featuredGrid");
    if (!grid) return;
    const cat = getCatalog();
    const freePick = cat.find((p) => p.isFree);
    const paidPicks = cat.filter((p) => p.featured && !p.isFree).slice(0, 3);
    const picks = [freePick, ...paidPicks].filter(Boolean);
    grid.innerHTML = picks.map(productCardHtml).join("");
  }

  function renderCategoryPills() {
    const wrap = document.getElementById("categoryPills");
    if (!wrap) return;
    wrap.innerHTML = window.GY_CATEGORIES.map((c) => {
      const label = PREFS.lang === "en" ? c.en : c.vi;
      const active = PREFS.activeCategory === c.id ? "active" : "";
      return `<button type="button" class="cat-pill ${active}" onclick="selectCategory('${esc(c.id)}')">${esc(label)}</button>`;
    }).join("");
  }

  window.selectCategory = function (catId) {
    PREFS.activeCategory = catId;
    savePrefs();
    renderCategoryPills();
    renderCatalog();
  };

  window.resetFilters = function () {
    PREFS.activeCategory = "all";
    document.getElementById("searchInput").value = "";
    document.getElementById("formatFilter").value = "all";
    document.getElementById("priceFilter").value = "all";
    document.getElementById("sortFilter").value = "featured";
    savePrefs();
    renderCategoryPills();
    renderCatalog();
    toast(PREFS.lang === "en" ? "All filters reset" : "Đã đặt lại toàn bộ bộ lọc");
  };

  window.renderCatalog = function () {
    const grid = document.getElementById("catalogGrid");
    if (!grid) return;
    const dict = getDict();
    const allProducts = getCatalog();
    const q = (document.getElementById("searchInput")?.value || "").trim().toLowerCase();
    const fmt = document.getElementById("formatFilter")?.value || "all";
    const pf = document.getElementById("priceFilter")?.value || "all";
    const sf = document.getElementById("sortFilter")?.value || "featured";
    const mode = PREFS.priceMode;

    let list = allProducts.filter((p) => {
      if (PREFS.activeCategory !== "all" && p.category !== PREFS.activeCategory) return false;
      if (q) {
        const hay = `${p.id} ${p.title} ${p.titleEn || ""} ${p.categoryName} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (fmt !== "all" && !(p.formats || []).includes(fmt)) return false;
      const price = getProdDisplayPrice(p, mode).now;
      if (pf === "free" && price !== 0) return false;
      if (pf === "under50" && !(price > 0 && price < 50000)) return false;
      if (pf === "50to100" && !(price >= 50000 && price <= 100000)) return false;
      if (pf === "100to200" && !(price > 100000 && price <= 200000)) return false;
      if (pf === "over200" && !(price > 200000)) return false;
      return true;
    });

    if (sf === "priceAsc") list.sort((a, b) => getProdDisplayPrice(a, mode).now - getProdDisplayPrice(b, mode).now);
    else if (sf === "priceDesc") list.sort((a, b) => getProdDisplayPrice(b, mode).now - getProdDisplayPrice(a, mode).now);
    else if (sf === "soldDesc") list.sort((a, b) => (b.sold || 0) - (a.sold || 0));
    else if (sf === "nameAsc") list.sort((a, b) => a.title.localeCompare(b.title, "vi"));

    document.getElementById("catalogCount").textContent = dict.lblFoundCount.replace("{n}", String(list.length));
    if (!list.length) {
      grid.innerHTML = `<div class="info-panel" style="grid-column:1/-1;text-align:center;">
        <p style="margin:0 0 12px;">${esc(dict.lblEmptyFilter)}</p>
        <button type="button" class="btn btn-primary btn-sm" onclick="resetFilters()">${esc(dict.lblSeeAll.replace("{n}", String(allProducts.length)))}</button>
      </div>`;
      return;
    }
    grid.innerHTML = list.map(productCardHtml).join("");
  };

  // Product Detail Modal
  window.openProductDetail = function (prodId) {
    const p = getCatalog().find((x) => x.id === prodId);
    if (!p) return;
    ACTIVE_DETAIL_ID = prodId;
    ACTIVE_DETAIL_TIER = p.isFree ? "free" : (p.isCombo ? "combo" : PREFS.priceMode);
    ACTIVE_DETAIL_TAB = "overview";
    const u = new URL(window.location.href);
    u.searchParams.set("sp", prodId);
    history.replaceState({}, "", u.toString());
    renderProductDetailBody();
    openModal("detailModal");
  };

  window.setDetailTier = function (tier) {
    ACTIVE_DETAIL_TIER = tier;
    renderProductDetailBody();
  };

  window.setDetailTab = function (tab) {
    ACTIVE_DETAIL_TAB = tab;
    renderProductDetailBody();
  };

  window.copyProductLink = function (prodId) {
    const u = new URL(window.location.href);
    u.searchParams.set("sp", prodId);
    if (navigator.clipboard) navigator.clipboard.writeText(u.toString()).catch(() => {});
    toast(`Đã sao chép đường dẫn riêng mẫu ${prodId} để gửi Zalo!`);
  };

  function renderProductDetailBody() {
    const p = getCatalog().find((x) => x.id === ACTIVE_DETAIL_ID);
    if (!p) return;
    const dict = getDict();
    const title = PREFS.lang === "en" && p.titleEn ? p.titleEn : p.title;
    const dim = PREFS.unit === "ft" ? (p.dimFt || p.dimM) : p.dimM;
    document.getElementById("detailTitle").textContent = `${p.id} — ${title}`;

    const pr = getProdDisplayPrice(p, ACTIVE_DETAIL_TIER === "b2b" ? "b2b" : "b2c");
    const tierPickerHtml = (!p.isFree && !p.isCombo) ? `
      <div class="tier-picker">
        <button type="button" class="tier-opt ${ACTIVE_DETAIL_TIER === "b2c" ? "selected" : ""}" onclick="setDetailTier('b2c')">
          <strong>Gói Gia đình (B2C)</strong>
          <span class="t-price price-num">${fmtMoney(p.priceB2C)}</span>
          <small>Link Canva + JPG 300 DPI • Dễ đổi tên trên ĐT</small>
        </button>
        <button type="button" class="tier-opt ${ACTIVE_DETAIL_TIER === "b2b" ? "selected" : ""}" onclick="setDetailTier('b2b')">
          <strong>Gói Xưởng in (B2B)</strong>
          <span class="t-price price-num">${fmtMoney(p.priceB2B)}</span>
          <small>PSD tách Layer + AI/CDR CMYK 300 DPI + Font</small>
        </button>
      </div>
    ` : `<div style="margin:10px 0;"><span class="price-now price-num ${p.isFree ? "free" : ""}" style="font-size:22px;">${fmtMoney(pr.now)}</span>
         ${pr.old ? `<span class="price-old price-num" style="margin-left:8px;">${fmtMoney(pr.old)}</span>` : ""}</div>`;

    const tabContent = ACTIVE_DETAIL_TAB === "layers" ? `
      <div class="layer-tree">
        <div style="font-weight:700;margin-bottom:8px;color:var(--teal);">Cấu trúc Layer &amp; Thông số kỹ thuật in ấn</div>
        ${(p.layers || []).map((l) => `
          <div class="layer-item">
            <span>📄 ${esc(l.name)}</span>
            <span class="badge badge-accent">${esc(l.type)}</span>
          </div>
        `).join("")}
        <div style="margin-top:10px;font-size:12px;color:var(--muted);">
          Hệ màu in: CMYK chuẩn 300 DPI • Chừa biên căng khung: 3cm bốn cạnh • Bảo hành tải lại theo Mã đơn &amp; Tài khoản.
        </div>
      </div>
    ` : `
      <p style="margin:0 0 12px;font-size:14px;color:var(--ink-2);">${esc(p.description)}</p>
      <div style="font-size:13px;color:var(--muted);display:flex;flex-direction:column;gap:4px;">
        <div><strong>Kích thước chuẩn in:</strong> ${esc(dim)} (${PREFS.unit === "m" ? esc(p.dimFt || "") : esc(p.dimM || "")})</div>
        <div><strong>Thanh toán:</strong> Cổng thanh toán tự động PayOS hoặc trừ Ví tài khoản tức thì</div>
        <div><strong>Hỗ trợ kỹ thuật:</strong> Zalo 0336676216 (08:00 – 22:30)</div>
      </div>
    `;

    const ctaHtml = p.isFree
      ? `<button type="button" class="btn btn-teal btn-block" onclick="downloadFreeSample('${esc(p.id)}')">${esc(dict.btnFreeTry)}</button>`
      : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
           <button type="button" class="btn btn-secondary" onclick="addToCart('${esc(p.id)}','${esc(ACTIVE_DETAIL_TIER)}');closeModal('detailModal')">${esc(dict.btnAddCart)}</button>
           <button type="button" class="btn btn-primary" onclick="closeModal('detailModal');buyNow('${esc(p.id)}','${esc(ACTIVE_DETAIL_TIER)}')">${esc(dict.btnBuyNow)} (${fmtMoney(pr.now)})</button>
         </div>`;

    document.getElementById("detailContent").innerHTML = `
      <div class="detail-grid">
        <div>
          <div class="detail-img-wrap">
            <img src="${esc(p.image)}" alt="${esc(title)}" />
          </div>
          <div style="display:flex;gap:8px;margin-top:10px;">
            <button type="button" class="btn btn-ghost btn-sm" style="flex:1;" onclick="copyProductLink('${esc(p.id)}')">🔗 Sao chép link mẫu</button>
            <a class="btn btn-ghost btn-sm" href="${esc(p.image)}" target="_blank" rel="noopener">🔍 Phóng to</a>
          </div>
        </div>
        <div>
          <span class="badge badge-accent">${esc(p.categoryName)} • ${esc(p.id)}</span>
          ${tierPickerHtml}
          <div class="tabs-bar">
            <button type="button" class="tab-btn ${ACTIVE_DETAIL_TAB === "overview" ? "active" : ""}" onclick="setDetailTab('overview')">Thông tin &amp; Chọn gói</button>
            <button type="button" class="tab-btn ${ACTIVE_DETAIL_TAB === "layers" ? "active" : ""}" onclick="setDetailTab('layers')">Cấu trúc Layer &amp; CMYK</button>
          </div>
          <div style="margin-bottom:16px;">${tabContent}</div>
          ${ctaHtml}
        </div>
      </div>
    `;
  }

  // Spec & License Manifest File Download (Single file per click — zero multi-download browser block)
  window.downloadOrderSpecTxt = function (prodId, tierLabel, orderCode) {
    const p = getCatalog().find((x) => x.id === prodId) || { id: prodId, title: prodId, dimM: "2.5m x 3.0m", dimFt: "8.2ft x 9.8ft", layers: [] };
    const content = [
      "============================================================",
      "GOC Y TUONG BACKDROP & DECOR — PHIEU BAN QUYEN & THONG SO IN",
      "============================================================",
      `Ma don hang: ${orderCode}`,
      `Ma san pham: ${p.id}`,
      `Ten mau: ${p.title}`,
      `Hang goi da mua: ${tierLabel}`,
      `Kich thuoc chuan in: ${p.dimM} (${p.dimFt || ""})`,
      `He mau & Do phan giai: CMYK • 300 DPI • Chua bien cang khung 3cm`,
      "",
      "CAU TRUC LAYER TRONG GOI FILE:",
      ...(p.layers || []).map((l, i) => `  ${i + 1}. ${l.name} [${l.type}]`),
      "",
      "HUONG DAN SU DUNG:",
      "- Goi Gia dinh (B2C): Bam nut 'Mo Link Canva' trong kho Da Mua de sua ten be va xuat PDF Print.",
      "- Goi Xuong in (B2B): Bam nut 'Tai File Goc PSD/AI' de lay tron bo PSD tach lop + Vector CNC + Font.",
      "",
      "Tra cuu & tai lai tren moi thiet bi tai muc 'Da Mua' bang Ma don hoac SDT/Email.",
      "Ho tro ky thuat Zalo: 0336676216 | Email: hotro@gocytuong.vn"
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${p.id}_${orderCode}_ThongSo_In.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  function cacheGuestOrderLocally(order) {
    if (!order || !order.orderCode) return;
    if (!PREFS.guestOrderCodes.includes(order.orderCode)) {
      PREFS.guestOrderCodes.unshift(order.orderCode);
    }
    const idx = PREFS.guestCachedOrders.findIndex((o) => o.orderCode === order.orderCode);
    if (idx >= 0) PREFS.guestCachedOrders[idx] = order;
    else PREFS.guestCachedOrders.unshift(order);
    savePrefs();
  }

  window.downloadFreeSample = async function (prodId) {
    const p = getCatalog().find((x) => x.id === prodId);
    if (!p) return;
    const res = await window.GY_BACKEND.call("create_order", {
      items: [{ id: p.id, title: p.title, tier: "free", tierLabel: "Mẫu thử miễn phí 0 đ", price: 0 }],
      method: "guest_qr",
      customerContact: PREFS.lastGuestContact || "khach_tai_thu"
    }, PREFS.userToken);

    if (res && res.ok && res.order) {
      if (PREFS.userToken) await syncUserSession();
      else cacheGuestOrderLocally(res.order);
      window.downloadOrderSpecTxt(p.id, "Mẫu tải thử miễn phí 0 đ", res.order.orderCode);
      ACTIVE_SUBMITTED_ORDER = res.order;
      closeModal("detailModal");
      renderCheckoutSubmittedView();
      openModal("checkoutModal");
      toast(`Đã mở khóa gói mẫu thử ${p.id} và lưu vào mục Đã Mua!`);
    }
  };

  // Header & Cart
  function updateHeaderCounters() {
    const dict = getDict();
    document.getElementById("cartCount").textContent = String(PREFS.cart.length);
    const u = PREFS.currentUserProfile;
    const bal = u ? (Number(u.balance) || 0) : 0;
    document.getElementById("headerWalletBalance").textContent = `${bal.toLocaleString("vi-VN")} đ`;
    document.getElementById("mobileWalletBalance").textContent = `${bal.toLocaleString("vi-VN")} đ`;
    document.getElementById("accountBtn").textContent = u ? `👤 ${u.username}` : dict.lblAccount;
    document.getElementById("mobileAccountBtn").textContent = u ? `Tài khoản: ${u.username}` : "Đăng nhập / Đăng ký";
  }

  window.addToCart = function (prodId, tier) {
    const p = getCatalog().find((x) => x.id === prodId);
    if (!p) return;
    const pr = getProdDisplayPrice(p, tier === "b2b" ? "b2b" : "b2c");
    const key = `${p.id}_${tier}`;
    if (PREFS.cart.some((i) => i.key === key)) {
      toast("Mẫu và gói này đã có sẵn trong giỏ hàng!");
      return;
    }
    PREFS.cart.push({
      key,
      id: p.id,
      title: p.title,
      image: p.image,
      tier,
      tierLabel: pr.tierLabel,
      price: pr.now
    });
    savePrefs();
    updateHeaderCounters();
    toast(`Đã thêm "${p.id}" (${pr.tierLabel}) vào giỏ hàng!`);
  };

  window.removeFromCart = function (key) {
    PREFS.cart = PREFS.cart.filter((i) => i.key !== key);
    savePrefs();
    updateHeaderCounters();
    renderCartDrawer();
  };

  window.clearCart = function () {
    PREFS.cart = [];
    savePrefs();
    updateHeaderCounters();
    renderCartDrawer();
  };

  function renderCartDrawer() {
    const list = document.getElementById("cartItemsList");
    if (!PREFS.cart.length) {
      list.innerHTML = `<div style="text-align:center;color:var(--muted);padding:32px 12px;">
        Giỏ hàng đang trống.<br/><br/>
        <button type="button" class="btn btn-primary btn-sm" onclick="toggleCartDrawer(false);switchTab('products')">Khám phá kho mẫu</button>
      </div>`;
      document.getElementById("cartSubtotal").textContent = "0 đ";
      return;
    }
    const catalog = getCatalog();
    // Refresh cart item prices from live catalog
    PREFS.cart.forEach((item) => {
      const liveP = catalog.find((x) => x.id === item.id);
      if (liveP) {
        const pr = getProdDisplayPrice(liveP, item.tier === "b2b" ? "b2b" : "b2c");
        item.price = pr.now;
        item.title = liveP.title;
      }
    });
    savePrefs();

    const total = PREFS.cart.reduce((s, i) => s + Number(i.price || 0), 0);
    list.innerHTML = PREFS.cart.map((i) => `
      <div class="cart-item">
        <img src="${esc(i.image)}" alt="${esc(i.title)}" />
        <div class="cart-item-info">
          <div class="cart-item-title">${esc(i.title)}</div>
          <div class="cart-item-sub">${esc(i.tierLabel)}</div>
          <div class="price-num" style="font-weight:800;font-size:13.5px;color:var(--accent);margin-top:2px;">${fmtMoney(i.price)}</div>
        </div>
        <button type="button" class="close-btn" onclick="removeFromCart('${esc(i.key)}')" aria-label="Xóa khỏi giỏ">✕</button>
      </div>
    `).join("");
    document.getElementById("cartSubtotal").textContent = fmtMoney(total);
  }

  // First-order coupon eligibility check
  function hasPriorPaidOrderLocal() {
    const u = PREFS.currentUserProfile;
    if (u && Array.isArray(u.orders) && u.orders.some((o) => o.status === "paid" && Number(o.totalPaid) > 0)) {
      return true;
    }
    if (Array.isArray(PREFS.guestCachedOrders) && PREFS.guestCachedOrders.some((o) => o.status === "paid" && Number(o.totalPaid) > 0)) {
      return true;
    }
    return false;
  }

  function pickDefaultCoupon() {
    const coupons = getActiveCoupons();
    const def = coupons.THANHVIENMOI;
    if (def && def.active !== false) {
      if (def.firstOrderOnly && hasPriorPaidOrderLocal()) return "";
      return "THANHVIENMOI";
    }
    return "";
  }

  function startCheckoutSession(items, source) {
    stopOrderPolling();
    ACTIVE_SUBMITTED_ORDER = null;
    CHECKOUT_ITEMS = items;
    CHECKOUT_SOURCE = source; // "buy_now" preserves cart!
    CHECKOUT_METHOD = "payos";
    APPLIED_COUPON = pickDefaultCoupon();
    DRAFT_ORDER_CODE = "QR-" + window.GY_BACKEND.randHex(6);
    renderCheckoutModal();
    openModal("checkoutModal");
  }

  window.buyNow = function (prodId, tier) {
    const p = getCatalog().find((x) => x.id === prodId);
    if (!p) return;
    const pr = getProdDisplayPrice(p, tier === "b2b" ? "b2b" : "b2c");
    const item = { key: `${p.id}_${tier}`, id: p.id, title: p.title, image: p.image, tier, tierLabel: pr.tierLabel, price: pr.now };
    startCheckoutSession([item], "buy_now");
  };

  window.openCheckoutFromCart = function () {
    if (!PREFS.cart.length) {
      toast("Giỏ hàng đang trống, hãy chọn ít nhất 1 mẫu trước!");
      return;
    }
    renderCartDrawer();
    const items = PREFS.cart.map((x) => Object.assign({}, x));
    toggleCartDrawer(false);
    startCheckoutSession(items, "cart");
  };

  window.setCheckoutMethod = function (m) {
    CHECKOUT_METHOD = m;
    renderCheckoutModal();
  };

  window.removeCheckoutCoupon = function () {
    APPLIED_COUPON = "";
    renderCheckoutModal();
    toast("Đã gỡ mã giảm giá khỏi đơn hàng.");
  };

  window.applyCheckoutCoupon = function () {
    const raw = (document.getElementById("checkoutCouponInput")?.value || "").trim().toUpperCase();
    if (!raw) {
      APPLIED_COUPON = "";
      renderCheckoutModal();
      toast("Đã gỡ mã giảm giá.");
      return;
    }
    const coupons = getActiveCoupons();
    const cfg = coupons[raw];
    const subtotal = CHECKOUT_ITEMS.reduce((s, i) => s + Number(i.price || 0), 0);
    if (!cfg || cfg.active === false) {
      toast("Mã giảm giá không tồn tại hoặc đã hết hạn.");
      return;
    }
    if (cfg.firstOrderOnly && hasPriorPaidOrderLocal()) {
      toast(`Mã ${raw} chỉ áp dụng cho đơn hàng đầu tiên.`);
      return;
    }
    if (subtotal < Number(cfg.minOrder || 0)) {
      toast(`Mã ${raw} áp dụng cho đơn từ ${fmtMoney(cfg.minOrder)}`);
      return;
    }
    APPLIED_COUPON = raw;
    renderCheckoutModal();
    toast(`Áp dụng thành công mã ${raw} (-${cfg.percent}%)`);
  };

  function renderCheckoutModal() {
    if (ACTIVE_SUBMITTED_ORDER) {
      renderCheckoutSubmittedView();
      return;
    }
    const subtotal = CHECKOUT_ITEMS.reduce((s, i) => s + Number(i.price || 0), 0);
    const coupons = getActiveCoupons();
    const cp = APPLIED_COUPON ? coupons[APPLIED_COUPON] : null;
    const validCp = cp && cp.active !== false && subtotal >= Number(cp.minOrder || 0) && !(cp.firstOrderOnly && hasPriorPaidOrderLocal());
    const discount = validCp ? Math.round(subtotal * Number(cp.percent) / 100) : 0;
    const finalTotal = Math.max(0, subtotal - discount);

    const user = PREFS.currentUserProfile;
    const isPayosLive = !!RUNTIME_SETTINGS.payosEnabled;
    const isPayosTab = CHECKOUT_METHOD !== "wallet";

    const methodHtml = isPayosTab ? `
      <div class="field">
        <label for="guestContactInput">SĐT Zalo hoặc Email nhận bảo hành &amp; tra cứu đơn *</label>
        <input id="guestContactInput" type="text" required value="${esc(user ? user.username : PREFS.lastGuestContact)}" placeholder="Ví dụ: 0912345678 hoặc email@gmail.com" />
      </div>
      <div class="info-panel" style="padding:14px;margin-bottom:12px;border-color:${isPayosLive ? "var(--teal)" : "var(--accent)"};">
        <div style="font-weight:700;color:${isPayosLive ? "var(--teal)" : "var(--accent)"};font-size:13.5px;margin-bottom:4px;">
          ${isPayosLive ? "⚡ Cổng thanh toán tự động PayOS 24/7 — Đã kết nối" : "⚠ Cổng thanh toán PayOS chưa gắn đủ 3 khóa"}
        </div>
        <div style="font-size:12.5px;color:var(--ink-2);">
          ${isPayosLive
            ? "Hệ thống tự động tạo mã QR PayOS định danh riêng cho đơn hàng và mở khóa tệp tải về ngay sau 2 giây khi chuyển khoản thành công."
            : "Vui lòng mở Trang Quản Trị (admin.html) → Cổng PayOS để gắn Client ID, API Key và Checksum Key trước khi thanh toán."}
        </div>
      </div>
      <button type="button" class="btn btn-teal btn-block" id="btnSubmitQrOrder" onclick="submitGuestVietQrOrder()">
        Thanh toán qua PayOS (${fmtMoney(finalTotal)}) →
      </button>
    ` : (user ? `
      <div class="info-panel" style="padding:14px;margin-bottom:12px;">
        <div class="summary-line">
          <span>Tài khoản ví:</span><strong>${esc(user.username)}</strong>
        </div>
        <div class="summary-line">
          <span>Số dư khả dụng:</span><strong class="price-num" style="color:var(--teal);">${fmtMoney(user.balance)}</strong>
        </div>
      </div>
      ${Number(user.balance) >= finalTotal
        ? `<button type="button" class="btn btn-primary btn-block" id="btnSubmitWalletOrder" onclick="submitWalletOrder()">✓ Trừ ${fmtMoney(finalTotal)} từ Ví tài khoản &amp; Mở khóa tệp ngay (24/7)</button>`
        : `<div style="font-size:13px;color:var(--danger);margin-bottom:10px;">Số dư ví còn thiếu ${fmtMoney(finalTotal - Number(user.balance))}. Vui lòng nạp thêm vào ví qua PayOS hoặc chuyển sang tab Thanh toán PayOS.</div>
           <button type="button" class="btn btn-teal btn-block" onclick="closeModal('checkoutModal');openTopupModal()">+ Nạp tiền vào Ví ngay</button>`
      }
    ` : `
      <div class="info-panel" style="padding:16px;text-align:center;">
        <p style="margin:0 0 12px;font-size:13.5px;">Đăng nhập tài khoản để thanh toán 1 chạm tức thì 24/7 bằng số dư Ví tài khoản.</p>
        <button type="button" class="btn btn-primary btn-sm" onclick="closeModal('checkoutModal');openAccountModal('login')">Đăng nhập / Đăng ký tài khoản</button>
      </div>
    `);

    document.getElementById("checkoutBody").innerHTML = `
      <div style="margin-bottom:12px;">
        ${CHECKOUT_ITEMS.map((i) => `
          <div class="summary-line" style="font-size:13px;">
            <span style="flex:1;">${esc(i.title)} <small style="color:var(--muted);">(${esc(i.tierLabel)})</small></span>
            <strong class="price-num">${fmtMoney(i.price)}</strong>
          </div>
        `).join("")}
      </div>

      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <input id="checkoutCouponInput" type="text" value="${esc(validCp ? APPLIED_COUPON : "")}" placeholder="Mã ưu đãi: THANHVIENMOI / B2B15" style="flex:1;padding:8px 12px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg);" />
        <button type="button" class="btn btn-secondary btn-sm" onclick="applyCheckoutCoupon()">Áp dụng</button>
        ${validCp ? `<button type="button" class="btn btn-ghost btn-sm" onclick="removeCheckoutCoupon()" title="Gỡ mã giảm giá">✕ Gỡ</button>` : ""}
      </div>

      <div style="background:var(--surface-soft);padding:10px 14px;border-radius:10px;margin-bottom:14px;">
        <div class="summary-line"><span>Tạm tính:</span><span class="price-num">${fmtMoney(subtotal)}</span></div>
        ${discount > 0 ? `<div class="summary-line" style="color:var(--teal);"><span>Mã giảm giá (${esc(APPLIED_COUPON)}):</span><strong class="price-num">-${fmtMoney(discount)}</strong></div>` : ""}
        <div class="summary-line total"><span>Tổng thanh toán:</span><span class="price-num" style="color:var(--accent);">${fmtMoney(finalTotal)}</span></div>
      </div>

      <div class="tabs-bar">
        <button type="button" class="tab-btn ${isPayosTab ? "active" : ""}" onclick="setCheckoutMethod('payos')">Thanh toán PayOS</button>
        <button type="button" class="tab-btn ${!isPayosTab ? "active" : ""}" onclick="setCheckoutMethod('wallet')">Ví tài khoản (Tức thì)</button>
      </div>

      ${methodHtml}
    `;
  }

  // Clean Cart Cleanup (Preserves unrelated cart items when using "Buy Now"!)
  function reconcileCartAfterPurchase() {
    if (CHECKOUT_SOURCE === "cart") {
      PREFS.cart = [];
    } else if (CHECKOUT_SOURCE === "buy_now" && CHECKOUT_ITEMS.length === 1) {
      const boughtKey = CHECKOUT_ITEMS[0].key;
      if (boughtKey) {
        PREFS.cart = PREFS.cart.filter((c) => c.key !== boughtKey);
      }
    }
    savePrefs();
    updateHeaderCounters();
  }

  window.submitGuestVietQrOrder = async function () {
    const contactEl = document.getElementById("guestContactInput");
    const contact = (contactEl ? contactEl.value : "").trim();

    if (contact.length < 5) {
      toast("Vui lòng nhập SĐT Zalo hoặc Email hợp lệ để bảo hành & nhận link tải!");
      if (contactEl) contactEl.focus();
      return;
    }

    PREFS.lastGuestContact = contact;
    savePrefs();

    const btn = document.getElementById("btnSubmitQrOrder");
    if (btn) btn.disabled = true;

    const res = await window.GY_BACKEND.call("create_order", {
      orderCode: DRAFT_ORDER_CODE,
      items: CHECKOUT_ITEMS,
      coupon: APPLIED_COUPON,
      method: "payos",
      customerContact: contact,
      transferRef: "",
      clientOriginUrl: window.location.href
    }, PREFS.userToken);

    if (btn) btn.disabled = false;

    if (!res || !res.ok) {
      toast((res && res.error) || "Không thể kết nối cổng PayOS, vui lòng kiểm tra lại cấu hình.");
      return;
    }

    reconcileCartAfterPurchase();
    ACTIVE_SUBMITTED_ORDER = res.order;
    cacheGuestOrderLocally(res.order);
    if (PREFS.userToken) await syncUserSession();

    renderCheckoutSubmittedView();
    if (res.order.status === "paid") {
      toast(`Thanh toán thành công đơn #${res.order.orderCode}! Chọn tệp bên dưới để tải ngay.`);
    } else {
      startOrderPolling(res.order.orderCode);
      toast(`Đã tạo mã QR PayOS cho đơn #${res.order.orderCode}! Quét QR để mở khóa tệp tự động.`);
    }
  };

  window.submitWalletOrder = async function () {
    const btn = document.getElementById("btnSubmitWalletOrder");
    if (btn) btn.disabled = true;

    const res = await window.GY_BACKEND.call("create_order", {
      items: CHECKOUT_ITEMS,
      coupon: APPLIED_COUPON,
      method: "wallet",
      customerContact: PREFS.currentUserProfile ? PREFS.currentUserProfile.username : ""
    }, PREFS.userToken);

    if (btn) btn.disabled = false;

    if (!res || !res.ok) {
      toast((res && res.error) || "Thanh toán ví không thành công.");
      return;
    }

    reconcileCartAfterPurchase();
    ACTIVE_SUBMITTED_ORDER = res.order;
    await syncUserSession();
    renderCheckoutSubmittedView();
    toast(`Đã trừ ví thành công đơn #${res.order.orderCode}! Tệp gốc đã sẵn sàng tải về.`);
  };

  function startOrderPolling(orderCode) {
    stopOrderPolling();
    ORDER_POLL_TIMER = setInterval(async () => {
      if (!ACTIVE_SUBMITTED_ORDER || ACTIVE_SUBMITTED_ORDER.orderCode !== orderCode) {
        stopOrderPolling();
        return;
      }
      const res = await window.GY_BACKEND.call("check_order", { orderCode });
      if (res && res.ok && res.order) {
        if (res.order.status !== ACTIVE_SUBMITTED_ORDER.status) {
          ACTIVE_SUBMITTED_ORDER = res.order;
          cacheGuestOrderLocally(res.order);
          if (PREFS.userToken) await syncUserSession();
          renderCheckoutSubmittedView();
          if (res.order.status === "paid") {
            stopOrderPolling();
            toast(`🎉 Đơn #${orderCode} đã được xác nhận thanh toán! Mời bạn tải tệp.`);
          } else if (res.order.status === "rejected") {
            stopOrderPolling();
            toast(`Đơn #${orderCode} đã bị từ chối đối soát. Vui lòng liên hệ Zalo hỗ trợ.`);
          }
        }
      }
    }, 3500);
  }

  window.refreshPendingOrderNow = async function (orderCode) {
    const res = await window.GY_BACKEND.call("check_order", { orderCode });
    if (res && res.ok && res.order) {
      ACTIVE_SUBMITTED_ORDER = res.order;
      cacheGuestOrderLocally(res.order);
      renderCheckoutSubmittedView();
      if (res.order.status === "paid") {
        stopOrderPolling();
        toast(`🎉 Đơn #${orderCode} đã thanh toán thành công!`);
      } else {
        toast(`Đơn #${orderCode} vẫn đang ở trạng thái chờ duyệt VietQR.`);
      }
    }
  };

  window.resetCheckoutDraft = function () {
    stopOrderPolling();
    stopCountdownLoop();
    if (ACTIVE_SUBMITTED_ORDER && ACTIVE_SUBMITTED_ORDER.orderCode) {
      EXPIRED_SYNCED_CODES.delete(`order:${ACTIVE_SUBMITTED_ORDER.orderCode}`);
    }
    if ((!CHECKOUT_ITEMS || !CHECKOUT_ITEMS.length) && ACTIVE_SUBMITTED_ORDER && Array.isArray(ACTIVE_SUBMITTED_ORDER.items)) {
      CHECKOUT_ITEMS = ACTIVE_SUBMITTED_ORDER.items.map((x) => Object.assign({}, x));
    }
    ACTIVE_SUBMITTED_ORDER = null;
    DRAFT_ORDER_CODE = "QR-" + window.GY_BACKEND.randHex(6);
    CHECKOUT_METHOD = "payos";
    renderCheckoutModal();
  };

  window.cancelPendingOrder = async function (orderCode) {
    const btn = document.getElementById("btnCancelOrderPay");
    if (btn) btn.disabled = true;
    stopOrderPolling();
    stopCountdownLoop();
    const res = await window.GY_BACKEND.call("cancel_order", { orderCode });
    if (btn) btn.disabled = false;
    if (!res || !res.ok || !res.order) {
      toast((res && res.error) || "Không thể hủy giao dịch lúc này.");
      return;
    }
    ACTIVE_SUBMITTED_ORDER = res.order;
    cacheGuestOrderLocally(res.order);
    if (PREFS.userToken) await syncUserSession();
    renderCheckoutSubmittedView();
    if (res.order.status === "paid") {
      toast(`Đơn #${orderCode} đã được thanh toán thành công!`);
    } else {
      toast(`Đã hủy thanh toán đơn #${orderCode}.`);
    }
  };

  window.verifyOrderByPin = async function (orderCode) {
    const inp = document.getElementById("orderActivationPinInput");
    const pin = (inp ? inp.value : "").trim().toUpperCase();
    if (pin.length < 4) {
      toast("Vui lòng nhập Mã kích hoạt 6 ký tự do Admin / Zalo cung cấp.");
      return;
    }
    const res = await window.GY_BACKEND.call("check_order", { orderCode, activationPin: pin });
    if (res && res.ok && res.order) {
      ACTIVE_SUBMITTED_ORDER = res.order;
      cacheGuestOrderLocally(res.order);
      if (res.order.status === "paid") {
        stopOrderPolling();
        if (PREFS.userToken) await syncUserSession();
        renderCheckoutSubmittedView();
        toast(`🎉 Kích hoạt thành công đơn #${orderCode}!`);
      } else {
        toast("Mã kích hoạt chưa chính xác, vui lòng kiểm tra lại.");
      }
    }
  };

  function renderDeliveryItemsHtml(order) {
    return (order.items || []).map((it) => {
      const d = it.delivery || {};
      return `
        <div class="layer-item" style="flex-direction:column;align-items:stretch;gap:8px;padding:10px 0;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <strong>${esc(it.id)}</strong> — ${esc(it.title)}<br/>
              <small style="color:var(--muted);">${esc(it.tierLabel)}</small>
            </div>
            <span class="badge badge-teal">Đã mở khóa</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${d.canvaUrl ? `<a class="btn btn-primary btn-sm" href="${esc(d.canvaUrl)}" target="_blank" rel="noopener">🎨 Mở Link Canva</a>` : ""}
            ${d.psdAiUrl ? `<a class="btn btn-teal btn-sm" href="${esc(d.psdAiUrl)}" target="_blank" rel="noopener">📦 Tải File Gốc PSD/AI</a>` : ""}
            ${d.jpgHighResUrl ? `<a class="btn btn-secondary btn-sm" href="${esc(d.jpgHighResUrl)}" target="_blank" rel="noopener">🖼 Ảnh In 300 DPI</a>` : ""}
            ${d.fontPackUrl ? `<a class="btn btn-secondary btn-sm" href="${esc(d.fontPackUrl)}" target="_blank" rel="noopener">🔤 Bộ Font VN</a>` : ""}
            <button type="button" class="btn btn-ghost btn-sm" onclick="downloadOrderSpecTxt('${esc(it.id)}','${esc(it.tierLabel)}','${esc(order.orderCode)}')">📄 Phiếu Thông Số (.txt)</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderCheckoutSubmittedView() {
    const o = ACTIVE_SUBMITTED_ORDER;
    if (!o) return;
    const body = document.getElementById("checkoutBody");
    if (!body) return;

    if (o.status === "paid") {
      body.innerHTML = `
        <div style="background:var(--teal-soft);border:1px solid var(--teal);padding:14px;border-radius:12px;margin-bottom:14px;">
          <div style="font-weight:800;color:var(--teal);font-size:15.5px;">✓ Thanh toán hoàn tất — Đơn #${esc(o.orderCode)}</div>
          <div style="font-size:12.5px;color:var(--ink-2);margin-top:4px;">
            Liên hệ bảo hành: <strong>${esc(o.customerContact || o.username || "Đã lưu")}</strong> • Tổng: <strong class="price-num">${fmtMoney(o.totalPaid)}</strong>
          </div>
        </div>
        <div class="layer-tree" style="margin-bottom:14px;">
          <div style="font-weight:700;margin-bottom:6px;">Kho tệp thiết kế của đơn #${esc(o.orderCode)}:</div>
          ${renderDeliveryItemsHtml(o)}
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-secondary" style="flex:1;" onclick="closeModal('checkoutModal');openLibraryModal()">Mở Kho Đã Mua</button>
          <button type="button" class="btn btn-primary" style="flex:1;" onclick="closeModal('checkoutModal')">Hoàn tất</button>
        </div>
      `;
      return;
    }

    if (o.status === "rejected") {
      body.innerHTML = `
        <div style="background:var(--danger-soft);border:1px solid var(--danger);padding:14px;border-radius:12px;margin-bottom:14px;">
          <div style="font-weight:800;color:var(--danger);">✕ ${esc(o.rejectReason || ("Đơn #" + o.orderCode + " chưa hoàn tất thanh toán"))}</div>
          <p style="font-size:13px;margin:6px 0 0;">Giao dịch quá giới hạn 15 phút hoặc đã bị hủy trên PayOS. Bạn có thể tạo lại mã QR mới hoặc liên hệ Zalo 0336676216.</p>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" class="btn btn-teal btn-sm" onclick="resetCheckoutDraft()">Tạo lại mã QR mới</button>
          <a class="btn btn-primary btn-sm" href="https://zalo.me/0336676216" target="_blank" rel="noopener">Nhắn Zalo Hỗ Trợ</a>
        </div>
      `;
      return;
    }

    // Pending verification view (with PayOS Virtual Account QR + 15-min countdown)
    const po = o.payos || null;
    const expMs = getPayosExpiryMs(o);
    const poBoxHtml = po ? `
      <div class="qr-box" style="margin-bottom:12px;">
        ${renderPayosQrVisual(po, "Mã QR PayOS định danh")}
        <div style="font-size:12px;color:#0F766E;font-weight:700;">Quét mã QR PayOS bằng App Ngân hàng — Tự mở khóa tệp sau 2 giây</div>
        <div class="qr-meta-grid">
          <div class="qr-meta-row"><span>Chủ tài khoản</span><strong>${esc(po.accountName || "")}</strong></div>
          <div class="qr-meta-row">
            <span>STK định danh PayOS</span>
            <span class="qr-meta-val">
              <strong>${esc(po.accountNumber || "")}</strong>
              <button type="button" class="copy-chip" onclick="copyTransferField('${esc(po.accountNumber || "")}', 'STK PayOS')">Chép</button>
            </span>
          </div>
          <div class="qr-meta-row">
            <span>Số tiền</span>
            <span class="qr-meta-val">
              <strong class="price-num" style="color:var(--accent);">${fmtMoney(o.totalPaid)}</strong>
              <button type="button" class="copy-chip" onclick="copyTransferField('${o.totalPaid}', 'số tiền')">Chép</button>
            </span>
          </div>
          <div class="qr-meta-row">
            <span>Nội dung CK</span>
            <span class="qr-meta-val">
              <strong>${esc(po.description || o.memo)}</strong>
              <button type="button" class="copy-chip" onclick="copyTransferField('${esc(po.description || o.memo)}', 'nội dung CK')">Chép</button>
            </span>
          </div>
        </div>
        ${po.checkoutUrl ? `<a class="btn btn-teal btn-sm btn-block" href="${esc(po.checkoutUrl)}" target="_blank" rel="noopener">↗ Mở cổng thanh toán PayOS trực tiếp</a>` : ""}
      </div>
    ` : "";

    body.innerHTML = `
      <div style="background:var(--accent-soft);border:1px solid var(--accent);padding:14px;border-radius:12px;margin-bottom:14px;">
        <div class="payos-status-head">
          <strong style="color:var(--accent);font-size:15px;">⏳ Đang chờ thanh toán PayOS — #${esc(o.orderCode)}</strong>
          <button type="button" class="copy-chip" onclick="copyTransferField('${esc(o.orderCode)}', 'Mã đơn')">Chép mã</button>
        </div>
        <div class="payos-timer-pill">
          <span>⏱ Thời hạn thanh toán (15 phút)</span>
          <span class="payos-countdown" data-exp="${expMs}" data-kind="order" data-code="${esc(o.orderCode)}">Còn 15:00</span>
        </div>
        <div style="font-size:12.5px;color:var(--ink-2);margin-top:8px;">
          Số tiền: <strong class="price-num">${fmtMoney(o.totalPaid)}</strong> • Nội dung CK: <strong>${esc(o.memo)}</strong><br/>
          SĐT/Email tra cứu: <strong>${esc(o.customerContact)}</strong>
        </div>
        <div style="font-size:12px;color:var(--muted);margin-top:6px;">
          Hoàn tất chuyển khoản trong 15 phút để hệ thống tự mở khóa tệp Canva &amp; PSD ngay.
        </div>
      </div>

      ${poBoxHtml}

      <div class="info-panel" style="padding:12px 14px;margin-bottom:12px;">
        <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">Có Mã kích hoạt nhanh từ Zalo / Admin?</div>
        <div style="display:flex;gap:8px;">
          <input id="orderActivationPinInput" type="text" placeholder="Nhập mã 6 ký tự (VD: A1B2C3)" style="flex:1;padding:8px 10px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg);font-size:13px;text-transform:uppercase;" />
          <button type="button" class="btn btn-teal btn-sm" onclick="verifyOrderByPin('${esc(o.orderCode)}')">Kích hoạt</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <button type="button" class="btn btn-secondary btn-sm" onclick="refreshPendingOrderNow('${esc(o.orderCode)}')">🔄 Kiểm tra ngay</button>
        <button type="button" class="btn btn-cancel-pay btn-sm" id="btnCancelOrderPay" onclick="cancelPendingOrder('${esc(o.orderCode)}')">✕ Hủy thanh toán</button>
      </div>
      <a class="btn btn-ghost btn-sm btn-block" href="https://zalo.me/0336676216" target="_blank" rel="noopener">💬 Nhắn Zalo hỗ trợ 0336676216</a>
    `;
    ensureCountdownLoop();
  }

  // Account Modal (Hashed Auth + Recovery PIN)
  window.openAccountModal = function (mode) {
    if (mode) AUTH_MODE = mode;
    renderAccountModal();
    openModal("accountModal");
  };

  window.setAuthMode = function (m) {
    AUTH_MODE = m;
    renderAccountModal();
  };

  function renderAccountModal() {
    const body = document.getElementById("accountBody");
    const u = PREFS.currentUserProfile;
    if (u) {
      document.getElementById("accountModalTitle").textContent = `Xin chào, ${u.username}`;
      const pendingTopups = (u.topups || []).filter((t) => t.status === "pending");
      body.innerHTML = `
        <div class="info-panel" style="padding:16px;margin-bottom:14px;">
          <div class="summary-line"><span>Tài khoản / SĐT:</span><strong>${esc(u.username)}</strong></div>
          <div class="summary-line"><span>Số dư Ví:</span><strong class="price-num" style="color:var(--teal);">${fmtMoney(u.balance)}</strong></div>
          <div class="summary-line"><span>Đơn hàng trong tài khoản:</span><strong>${(u.orders || []).length} đơn</strong></div>
          ${pendingTopups.length ? `<div class="summary-line" style="color:var(--accent);font-size:12.5px;"><span>Lệnh nạp ví chờ thanh toán:</span><strong>${pendingTopups.length} lệnh</strong></div>` : ""}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
          <button type="button" class="btn btn-teal" onclick="closeModal('accountModal');openTopupModal()">+ Nạp ví qua PayOS</button>
          <button type="button" class="btn btn-secondary" onclick="closeModal('accountModal');openLibraryModal()">Kho Đã Mua</button>
        </div>
        <button type="button" class="btn btn-ghost btn-block" onclick="logoutUser()">Đăng xuất tài khoản</button>
      `;
      return;
    }

    document.getElementById("accountModalTitle").textContent = "Tài khoản & Ví";
    body.innerHTML = `
      <div class="tabs-bar">
        <button type="button" class="tab-btn ${AUTH_MODE === "login" ? "active" : ""}" onclick="setAuthMode('login')">Đăng nhập</button>
        <button type="button" class="tab-btn ${AUTH_MODE === "register" ? "active" : ""}" onclick="setAuthMode('register')">Đăng ký</button>
        <button type="button" class="tab-btn ${AUTH_MODE === "forgot" ? "active" : ""}" onclick="setAuthMode('forgot')">Quên mật khẩu</button>
      </div>
      ${AUTH_MODE === "forgot" ? `
        <form onsubmit="handleForgotPassword(event)">
          <div class="field">
            <label for="fgUser">Số điện thoại / Tên tài khoản đã đăng ký *</label>
            <input id="fgUser" type="text" required placeholder="Nhập SĐT hoặc tên đăng nhập" />
          </div>
          <div class="field">
            <label for="fgPin">Mã PIN khôi phục (đã tạo lúc đăng ký) *</label>
            <input id="fgPin" type="password" required minlength="4" placeholder="Nhập mã PIN bảo mật của bạn" />
          </div>
          <div class="field">
            <label for="fgNewPass">Mật khẩu mới *</label>
            <input id="fgNewPass" type="password" required minlength="4" placeholder="Tối thiểu 4 ký tự" />
          </div>
          <p style="font-size:12px;color:var(--muted);margin:0 0 12px;">Nếu quên cả Mã PIN khôi phục, vui lòng nhắn Zalo 0336676216 để Quản trị viên xác minh và đặt lại mật khẩu.</p>
          <button type="submit" class="btn btn-primary btn-block">Xác thực PIN &amp; Đổi mật khẩu</button>
        </form>
      ` : `
        <form onsubmit="handleAuthSubmit(event)">
          <div class="field">
            <label for="authUser">Số điện thoại hoặc Tên đăng nhập *</label>
            <input id="authUser" type="text" required placeholder="Ví dụ: 0912345678" />
          </div>
          <div class="field">
            <label for="authPass">Mật khẩu *</label>
            <input id="authPass" type="password" required minlength="4" placeholder="Tối thiểu 4 ký tự" />
          </div>
          ${AUTH_MODE === "register" ? `
            <div class="field">
              <label for="authPin">Mã PIN khôi phục mật khẩu (4–12 ký tự) *</label>
              <input id="authPin" type="text" required minlength="4" maxlength="12" placeholder="Ví dụ: 2468 (dùng khi cần lấy lại mật khẩu)" />
            </div>
          ` : ""}
          <button type="submit" class="btn btn-primary btn-block">${AUTH_MODE === "login" ? "Đăng nhập ngay" : "Tạo tài khoản &amp; Ví"}</button>
        </form>
      `}
    `;
  }

  window.handleAuthSubmit = async function (e) {
    e.preventDefault();
    const username = document.getElementById("authUser").value.trim().toLowerCase();
    const password = document.getElementById("authPass").value;

    if (AUTH_MODE === "register") {
      const recoveryPin = (document.getElementById("authPin")?.value || "").trim();
      const res = await window.GY_BACKEND.call("auth_register", { username, password, recoveryPin });
      if (!res || !res.ok) {
        toast((res && res.error) || "Không thể đăng ký tài khoản.");
        return;
      }
      PREFS.userToken = res.token;
      PREFS.currentUserProfile = res.user;
      savePrefs();
      updateHeaderCounters();
      closeModal("accountModal");
      toast(`Chào mừng ${res.user.username}! Đã tạo tài khoản thành công.`);
    } else {
      const res = await window.GY_BACKEND.call("auth_login", { username, password });
      if (!res || !res.ok) {
        toast((res && res.error) || "Đăng nhập không thành công.");
        return;
      }
      PREFS.userToken = res.token;
      PREFS.currentUserProfile = res.user;
      savePrefs();
      updateHeaderCounters();
      closeModal("accountModal");
      toast(`Đăng nhập thành công (${res.user.username})!`);
    }
  };

  window.handleForgotPassword = async function (e) {
    e.preventDefault();
    const username = document.getElementById("fgUser").value.trim().toLowerCase();
    const recoveryPin = document.getElementById("fgPin").value.trim();
    const newPassword = document.getElementById("fgNewPass").value;

    const res = await window.GY_BACKEND.call("auth_reset_password", { username, recoveryPin, newPassword });
    if (!res || !res.ok) {
      toast((res && res.error) || "Không thể khôi phục mật khẩu.");
      return;
    }
    AUTH_MODE = "login";
    renderAccountModal();
    toast("Đã đặt lại mật khẩu mới thành công! Vui lòng đăng nhập.");
  };

  window.logoutUser = function () {
    PREFS.userToken = "";
    PREFS.currentUserProfile = null;
    savePrefs();
    updateHeaderCounters();
    closeModal("accountModal");
    toast("Đã đăng xuất khỏi tài khoản ví.");
  };

  // Wallet Top-Up Modal (PayOS + 1:1 Standard Wallet)
  window.openWalletAction = function () {
    if (!PREFS.currentUserProfile) {
      openAccountModal("login");
      toast("Vui lòng đăng nhập hoặc đăng ký để nạp tiền vào Ví!");
      return;
    }
    openTopupModal();
  };

  window.openTopupModal = function () {
    stopTopupPolling();
    ACTIVE_TOPUP_TX = null;
    DRAFT_TOPUP_CODE = "TP-" + window.GY_BACKEND.randHex(6);
    renderTopupModal();
    openModal("topupModal");
  };

  window.resetTopupDraft = function () {
    stopTopupPolling();
    stopCountdownLoop();
    if (ACTIVE_TOPUP_TX && ACTIVE_TOPUP_TX.topupCode) {
      EXPIRED_SYNCED_CODES.delete(`topup:${ACTIVE_TOPUP_TX.topupCode}`);
    }
    ACTIVE_TOPUP_TX = null;
    DRAFT_TOPUP_CODE = "TP-" + window.GY_BACKEND.randHex(6);
    renderTopupModal();
  };

  window.selectTopupTier = function (amt) {
    TOPUP_SELECTED_AMOUNT = Number(amt);
    renderTopupModal();
  };

  function startTopupPolling(topupCode) {
    stopTopupPolling();
    TOPUP_POLL_TIMER = setInterval(async () => {
      if (!ACTIVE_TOPUP_TX || ACTIVE_TOPUP_TX.topupCode !== topupCode || !PREFS.userToken) {
        stopTopupPolling();
        return;
      }
      const res = await window.GY_BACKEND.call("check_topup", { topupCode }, PREFS.userToken);
      if (res && res.ok && res.topup) {
        if (res.topup.status !== ACTIVE_TOPUP_TX.status) {
          ACTIVE_TOPUP_TX = res.topup;
          await syncUserSession();
          renderTopupModal();
          if (res.topup.status === "approved") {
            stopTopupPolling();
            toast(`🎉 Nạp ví PayOS thành công +${fmtMoney(res.topup.credit)}!`);
          } else if (res.topup.status === "rejected") {
            stopTopupPolling();
            toast(`Giao dịch nạp ví #${topupCode} đã hết hạn hoặc bị hủy.`);
          }
        }
      }
    }, 3000);
  }

  window.refreshPendingTopupNow = async function (topupCode) {
    if (!PREFS.userToken) return;
    const res = await window.GY_BACKEND.call("check_topup", { topupCode }, PREFS.userToken);
    if (res && res.ok && res.topup) {
      ACTIVE_TOPUP_TX = res.topup;
      await syncUserSession();
      renderTopupModal();
      if (res.topup.status === "approved") {
        stopTopupPolling();
        toast(`🎉 Nạp ví thành công +${fmtMoney(res.topup.credit)}!`);
      } else {
        toast(`Lệnh #${topupCode} đang chờ PayOS xác nhận thanh toán.`);
      }
    }
  };

  window.cancelPendingTopup = async function (topupCode) {
    if (!PREFS.userToken) return;
    const btn = document.getElementById("btnCancelTopupPay");
    if (btn) btn.disabled = true;
    stopTopupPolling();
    stopCountdownLoop();
    const res = await window.GY_BACKEND.call("cancel_topup", { topupCode }, PREFS.userToken);
    if (btn) btn.disabled = false;
    if (!res || !res.ok || !res.topup) {
      toast((res && res.error) || "Không thể hủy lệnh nạp ví.");
      return;
    }
    ACTIVE_TOPUP_TX = res.topup;
    await syncUserSession();
    renderTopupModal();
    if (res.topup.status === "approved") {
      toast(`Lệnh nạp #${topupCode} đã thanh toán thành công!`);
    } else {
      toast(`Đã hủy giao dịch nạp ví #${topupCode}.`);
    }
  };

  function renderTopupModal() {
    const u = PREFS.currentUserProfile;
    if (!u) return;

    if (ACTIVE_TOPUP_TX) {
      const tp = ACTIVE_TOPUP_TX;
      const po = tp.payos || null;
      const expMs = getPayosExpiryMs(tp);
      if (tp.status === "approved") {
        document.getElementById("topupBody").innerHTML = `
          <div style="background:var(--teal-soft);border:1px solid var(--teal);padding:16px;border-radius:12px;margin-bottom:14px;">
            <div style="font-weight:800;color:var(--teal);font-size:15px;">✓ Nạp tiền vào Ví thành công (#${esc(tp.topupCode)})</div>
            <div style="font-size:13px;color:var(--ink-2);margin-top:6px;">
              Đã cộng <strong class="price-num" style="color:var(--teal);">+${fmtMoney(tp.credit)}</strong> vào tài khoản <strong>${esc(u.username)}</strong>.<br/>
              Số dư hiện tại: <strong class="price-num">${fmtMoney(u.balance)}</strong>
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary" style="flex:1;" onclick="resetTopupDraft()">Nạp thêm</button>
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="closeModal('topupModal')">Hoàn tất</button>
          </div>
        `;
        return;
      }

      if (tp.status === "rejected") {
        document.getElementById("topupBody").innerHTML = `
          <div style="background:var(--danger-soft);border:1px solid var(--danger);padding:16px;border-radius:12px;margin-bottom:14px;">
            <div style="font-weight:800;color:var(--danger);font-size:15px;">✕ ${esc(tp.rejectReason || ("Lệnh nạp #" + tp.topupCode + " đã hết hạn hoặc bị hủy"))}</div>
            <div style="font-size:13px;color:var(--ink-2);margin-top:6px;">
              Mỗi mã QR PayOS chỉ có hiệu lực trong 15 phút. Vui lòng tạo lại mã QR mới để nạp ví.
            </div>
          </div>
          <button type="button" class="btn btn-teal btn-block" onclick="resetTopupDraft()">Tạo lại mã QR PayOS mới</button>
        `;
        return;
      }

      document.getElementById("topupBody").innerHTML = `
        <div style="background:var(--accent-soft);border:1px solid var(--accent);padding:14px;border-radius:12px;margin-bottom:14px;">
          <div class="payos-status-head">
            <strong style="color:var(--accent);font-size:15px;">⏳ Đang chờ thanh toán PayOS — #${esc(tp.topupCode)}</strong>
            <button type="button" class="copy-chip" onclick="copyTransferField('${esc(tp.topupCode)}', 'Mã nạp')">Chép mã</button>
          </div>
          <div class="payos-timer-pill">
            <span>⏱ Thời hạn thanh toán (15 phút)</span>
            <span class="payos-countdown" data-exp="${expMs}" data-kind="topup" data-code="${esc(tp.topupCode)}">Còn 15:00</span>
          </div>
          <div style="font-size:12.5px;color:var(--ink-2);margin-top:8px;">
            Số tiền nạp ví: <strong class="price-num">${fmtMoney(tp.paid)}</strong> • Hoàn tất trong 15 phút để tự động cộng số dư.
          </div>
        </div>
        ${po ? `
          <div class="qr-box" style="margin-bottom:12px;">
            ${renderPayosQrVisual(po, "Mã QR PayOS nạp ví")}
            <div style="font-size:12px;color:#0F766E;font-weight:700;">Quét mã QR PayOS bằng App Ngân hàng — Tự cộng ví sau 2 giây</div>
            <div class="qr-meta-grid">
              <div class="qr-meta-row"><span>Chủ tài khoản</span><strong>${esc(po.accountName || "")}</strong></div>
              <div class="qr-meta-row">
                <span>STK định danh PayOS</span>
                <span class="qr-meta-val">
                  <strong>${esc(po.accountNumber || "")}</strong>
                  <button type="button" class="copy-chip" onclick="copyTransferField('${esc(po.accountNumber || "")}', 'STK PayOS')">Chép</button>
                </span>
              </div>
              <div class="qr-meta-row">
                <span>Số tiền</span>
                <span class="qr-meta-val">
                  <strong class="price-num" style="color:var(--accent);">${fmtMoney(tp.paid)}</strong>
                  <button type="button" class="copy-chip" onclick="copyTransferField('${tp.paid}', 'số tiền')">Chép</button>
                </span>
              </div>
              <div class="qr-meta-row">
                <span>Nội dung CK</span>
                <span class="qr-meta-val">
                  <strong>${esc(po.description || tp.memo)}</strong>
                  <button type="button" class="copy-chip" onclick="copyTransferField('${esc(po.description || tp.memo)}', 'nội dung nạp ví')">Chép</button>
                </span>
              </div>
            </div>
            ${po.checkoutUrl ? `<a class="btn btn-teal btn-sm btn-block" href="${esc(po.checkoutUrl)}" target="_blank" rel="noopener">↗ Mở cổng thanh toán PayOS trực tiếp</a>` : ""}
          </div>
        ` : ""}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <button type="button" class="btn btn-secondary btn-sm" onclick="refreshPendingTopupNow('${esc(tp.topupCode)}')">🔄 Kiểm tra ngay</button>
          <button type="button" class="btn btn-cancel-pay btn-sm" id="btnCancelTopupPay" onclick="cancelPendingTopup('${esc(tp.topupCode)}')">✕ Hủy thanh toán</button>
        </div>
        <button type="button" class="btn btn-ghost btn-sm btn-block" onclick="resetTopupDraft()">← Chọn mức nạp khác</button>
      `;
      ensureCountdownLoop();
      return;
    }

    const tiers = getActiveTopupTiers();
    const tier = tiers.find((t) => Number(t.amount) === Number(TOPUP_SELECTED_AMOUNT)) || tiers[1] || tiers[0] || { amount: 100000, label: "Nạp tiêu chuẩn" };
    const totalCredit = Number(tier.amount);
    const isPayosLive = !!RUNTIME_SETTINGS.payosEnabled;
    const recentTopups = (u.topups || []).slice(0, 3);

    document.getElementById("topupBody").innerHTML = `
      <div class="tier-picker">
        ${tiers.map((t) => `
          <button type="button" class="tier-opt ${Number(t.amount) === Number(tier.amount) ? "selected" : ""}" onclick="selectTopupTier(${Number(t.amount)})">
            <strong class="price-num">${fmtMoney(t.amount)}</strong>
            <small style="color:var(--teal);font-weight:700;">${esc(t.label || "Nạp PayOS 1:1")}</small>
          </button>
        `).join("")}
      </div>
      <div style="background:var(--surface-soft);padding:10px 14px;border-radius:10px;margin-bottom:14px;">
        <div class="summary-line"><span>Số tiền thanh toán PayOS:</span><strong class="price-num">${fmtMoney(tier.amount)}</strong></div>
        <div class="summary-line total"><span>Thực cộng vào ví:</span><span class="price-num" style="color:var(--accent);">${fmtMoney(totalCredit)}</span></div>
      </div>
      <div class="info-panel" style="padding:14px;margin-bottom:12px;border-color:${isPayosLive ? "var(--teal)" : "var(--accent)"};">
        <div style="font-weight:700;color:${isPayosLive ? "var(--teal)" : "var(--accent)"};font-size:13.5px;margin-bottom:4px;">
          ${isPayosLive ? "⚡ Nạp ví tự động qua cổng PayOS 24/7" : "⚠ Cổng PayOS chưa gắn đủ 3 khóa trong Admin"}
        </div>
        <div style="font-size:12.5px;color:var(--ink-2);">
          ${isPayosLive
            ? "Hệ thống tạo mã QR PayOS định danh (hiệu lực 15 phút) và tự động cộng đúng số dư vào ví ngay sau khi chuyển khoản thành công."
            : "Vui lòng cấu hình đủ Client ID, API Key và Checksum Key trong Trang Quản Trị trước khi nạp ví."}
        </div>
      </div>
      <button type="button" class="btn btn-teal btn-block" id="btnSubmitTopup" onclick="submitTopupRequest(${Number(tier.amount)})">
        Thanh toán nạp ví qua PayOS (${fmtMoney(tier.amount)}) →
      </button>
      ${recentTopups.length ? `
        <div style="margin-top:14px;font-size:12.5px;">
          <strong>Lịch sử nạp ví gần đây:</strong>
          ${recentTopups.map((tp) => `
            <div class="summary-line" style="font-size:12px;border-bottom:1px dashed var(--border);">
              <span>#${esc(tp.topupCode)} • ${fmtMoney(tp.paid)} → +${fmtMoney(tp.credit)}</span>
              <span class="badge ${tp.status === "approved" ? "badge-teal" : (tp.status === "rejected" ? "badge-dark" : "badge-accent")}">
                ${tp.status === "approved" ? "Đã cộng ví" : (tp.status === "rejected" ? "Từ chối" : "Chờ PayOS")}
              </span>
            </div>
          `).join("")}
        </div>
      ` : ""}
    `;
  }

  window.submitTopupRequest = async function (amount) {
    const btn = document.getElementById("btnSubmitTopup");
    if (btn) btn.disabled = true;

    const res = await window.GY_BACKEND.call("create_topup", {
      topupCode: DRAFT_TOPUP_CODE,
      amount,
      clientOriginUrl: window.location.href
    }, PREFS.userToken);

    if (btn) btn.disabled = false;

    if (!res || !res.ok) {
      toast((res && res.error) || "Không thể tạo mã nạp ví PayOS.");
      return;
    }

    ACTIVE_TOPUP_TX = res.topup;
    await syncUserSession();
    renderTopupModal();
    if (res.topup && res.topup.status === "approved") {
      toast(`Nạp ví thành công! Đã cộng ${fmtMoney(res.topup.credit)} vào ví của bạn.`);
    } else if (res.topup) {
      startTopupPolling(res.topup.topupCode);
      toast(`Đã tạo mã QR PayOS #${res.topup.topupCode}! Quét mã để cộng số dư tự động.`);
    }
  };

  // Library Modal ("Kho Đã Mua" + Cross-Device Order Lookup)
  window.openLibraryModal = async function () {
    if (PREFS.userToken) {
      await syncUserSession();
    } else if (PREFS.guestOrderCodes.length) {
      for (const code of PREFS.guestOrderCodes.slice(0, 10)) {
        const r = await window.GY_BACKEND.call("check_order", { orderCode: code });
        if (r && r.ok && r.order) cacheGuestOrderLocally(r.order);
      }
    }
    renderLibraryBody(null);
    openModal("libraryModal");
  };

  window.handleOrderLookup = async function (e) {
    e.preventDefault();
    const q = (document.getElementById("libraryLookupInput")?.value || "").trim();
    if (q.length < 4) {
      toast("Vui lòng nhập Mã đơn (VD: QR-...) hoặc SĐT / Email đã dùng khi mua!");
      return;
    }
    const res = await window.GY_BACKEND.call("lookup_orders", { query: q });
    if (!res || !res.ok) {
      toast((res && res.error) || "Không thể tra cứu đơn hàng.");
      return;
    }
    if (!res.orders || !res.orders.length) {
      toast("Không tìm thấy đơn hàng nào khớp với thông tin này.");
      return;
    }
    res.orders.forEach(cacheGuestOrderLocally);
    renderLibraryBody(res.orders);
    toast(`Tìm thấy ${res.orders.length} đơn hàng!`);
  };

  window.openPendingOrderFromLibrary = function (orderCode) {
    const all = [
      ...((PREFS.currentUserProfile && PREFS.currentUserProfile.orders) || []),
      ...(PREFS.guestCachedOrders || [])
    ];
    const found = all.find((o) => o.orderCode === orderCode);
    if (!found) return;
    closeModal("libraryModal");
    ACTIVE_SUBMITTED_ORDER = found;
    renderCheckoutSubmittedView();
    openModal("checkoutModal");
    if (found.status === "pending") startOrderPolling(found.orderCode);
  };

  function renderLibraryBody(customList) {
    const u = PREFS.currentUserProfile;
    const rawOrders = customList || (u ? u.orders : PREFS.guestCachedOrders) || [];
    // Deduplicate by orderCode
    const seen = new Set();
    const orders = rawOrders.filter((o) => {
      if (!o || seen.has(o.orderCode)) return false;
      seen.add(o.orderCode);
      return true;
    });

    const lookupBar = `
      <form onsubmit="handleOrderLookup(event)" style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
        <input id="libraryLookupInput" type="text" placeholder="Đổi máy? Nhập SĐT Zalo, Email hoặc Mã đơn (VD: QR-...) để khôi phục file" style="flex:1;min-width:220px;padding:9px 12px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg);font-size:13.5px;" />
        <button type="submit" class="btn btn-secondary btn-sm">🔍 Tra cứu &amp; Khôi phục đơn</button>
      </form>
    `;

    const body = document.getElementById("libraryBody");
    if (!orders.length) {
      body.innerHTML = lookupBar + `<div style="text-align:center;padding:24px 12px;">
        <p style="color:var(--muted);margin:0 0 14px;">Chưa có đơn hàng lưu trên trình duyệt này. Bạn có thể nhập SĐT/Mã đơn ở ô trên để lấy lại file, tải thử 1 mẫu 0đ hoặc đăng nhập tài khoản Ví!</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-teal btn-sm" onclick="closeModal('libraryModal');jumpToCategory('free')">Tải mẫu thử miễn phí 0đ</button>
          ${!u ? `<button type="button" class="btn btn-secondary btn-sm" onclick="closeModal('libraryModal');openAccountModal('login')">Đăng nhập tài khoản</button>` : ""}
        </div>
      </div>`;
      return;
    }

    body.innerHTML = lookupBar + orders.map((o) => {
      const displayOrderDate = (o.createdAt && window.GY_TIME) ? window.GY_TIME.formatDateTime(o.createdAt) : o.date;
      const statusBadge = o.status === "paid"
        ? `<span class="badge badge-teal">✓ Đã thanh toán</span>`
        : (o.status === "rejected"
          ? `<span class="badge badge-dark">✕ Từ chối</span>`
          : `<span class="badge badge-accent">⏳ Chờ duyệt VietQR</span>`);

      return `
        <div class="info-panel" style="padding:14px;margin-bottom:12px;">
          <div class="summary-line" style="font-size:13px;border-bottom:1px solid var(--border);padding-bottom:8px;margin-bottom:8px;flex-wrap:wrap;">
            <div>
              <strong>Đơn #${esc(o.orderCode)}</strong> • <span class="price-num">${fmtMoney(o.totalPaid)}</span>
              <div style="font-size:12px;color:var(--muted);">${esc(displayOrderDate)} • ${esc(o.method)}</div>
            </div>
            ${statusBadge}
          </div>
          ${o.status === "paid"
            ? renderDeliveryItemsHtml(o)
            : `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-top:4px;">
                 <span style="font-size:12.5px;color:var(--muted);">Đang chờ xác nhận chuyển khoản nội dung <strong>${esc(o.memo || ("GYT " + o.orderCode))}</strong></span>
                 <button type="button" class="btn btn-secondary btn-sm" onclick="openPendingOrderFromLibrary('${esc(o.orderCode)}')">Nhập mã kích hoạt / Kiểm tra</button>
               </div>`
          }
        </div>
      `;
    }).join("");
  }

  // Reviews & Contact Forms
  function starsHtml(n) {
    const rounded = Math.round(n);
    let out = "";
    for (let i = 1; i <= 5; i++) {
      out += `<span class="${i <= rounded ? "star-on" : "star-off"}">${i <= rounded ? "★" : "☆"}</span>`;
    }
    return out;
  }

  window.filterReviews = function (stars, btn) {
    ACTIVE_REVIEW_FILTER = stars;
    document.querySelectorAll("#reviewFilterPills .cat-pill").forEach((b) => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    renderReviews();
  };

  function renderReviews() {
    const all = PUBLIC_REVIEWS || [];
    const avg = all.length ? (all.reduce((s, r) => s + Number(r.stars), 0) / all.length) : 5;
    document.getElementById("avgRatingNum").textContent = avg.toFixed(1);
    document.getElementById("avgRatingStars").innerHTML = starsHtml(avg);
    document.getElementById("totalReviewsCount").textContent = `${all.length} đánh giá đã xác thực`;

    const list = all.filter((r) => {
      if (ACTIVE_REVIEW_FILTER === 0) return true;
      if (ACTIVE_REVIEW_FILTER === 3) return Number(r.stars) <= 3;
      return Number(r.stars) === ACTIVE_REVIEW_FILTER;
    });
    const grid = document.getElementById("reviewsGrid");
    if (!list.length) {
      grid.innerHTML = `<div class="info-panel" style="grid-column:1/-1;text-align:center;color:var(--muted);">Chưa có đánh giá nào ở mức sao này.</div>`;
      return;
    }
    grid.innerHTML = list.map((r) => {
      const rvDate = r.date || (typeof r.daysAgo === "number" && window.GY_TIME
        ? window.GY_TIME.formatDate(window.GY_TIME.nowMs() - r.daysAgo * 86400 * 1000)
        : "");
      return `
      <div class="review-card">
        <div class="review-top">
          <div>
            <div class="review-author">${esc(r.name)}</div>
            <div class="review-meta">${esc(r.role)} • ${esc(rvDate)}</div>
          </div>
          <div style="text-align:right;">
            <div class="stars-row">${starsHtml(r.stars)}</div>
            <div class="review-meta">${Number(r.stars).toFixed(1)} ★</div>
          </div>
        </div>
        <p style="margin:0;font-size:14px;color:var(--ink-2);">“${esc(r.content)}”</p>
      </div>
    `;
    }).join("");
  }

  window.handleReviewSubmit = async function (e) {
    e.preventDefault();
    const payload = {
      name: document.getElementById("rvName").value.trim(),
      role: document.getElementById("rvRole").value.trim() || "Khách hàng • TP. Hồ Chí Minh",
      stars: Number(document.getElementById("rvStars").value),
      content: document.getElementById("rvContent").value.trim()
    };
    const res = await window.GY_BACKEND.call("submit_review", payload);
    if (res && res.ok && res.review) {
      PUBLIC_REVIEWS.unshift(res.review);
      document.getElementById("reviewForm").reset();
      renderReviews();
      toast("Cảm ơn bạn đã gửi đánh giá cho Góc Ý Tưởng!");
    } else {
      toast((res && res.error) || "Không thể gửi đánh giá.");
    }
  };

  window.handleContactSubmit = async function (e) {
    e.preventDefault();
    const payload = {
      name: document.getElementById("ctName").value.trim(),
      phone: document.getElementById("ctPhone").value.trim(),
      message: document.getElementById("ctMsg").value.trim()
    };
    const res = await window.GY_BACKEND.call("submit_contact", payload);
    if (res && res.ok) {
      document.getElementById("contactForm").reset();
      toast("Đã tiếp nhận yêu cầu hỗ trợ! Đội ngũ kỹ thuật sẽ phản hồi qua Zalo của bạn sớm nhất.");
    } else {
      toast((res && res.error) || "Không thể gửi yêu cầu hỗ trợ.");
    }
  };

  function tickStoreClock() {
    if (!window.GY_TIME) return;
    const clockEl = document.getElementById("liveStoreClock");
    if (clockEl) {
      clockEl.textContent = "• " + window.GY_TIME.formatLiveClock(PREFS.lang);
    }
    const supEl = document.getElementById("liveSupportBadge");
    if (supEl) {
      const online = window.GY_TIME.isSupportOnline();
      const nextState = online ? "1" : "0";
      if (supEl.dataset.state !== nextState) {
        supEl.dataset.state = nextState;
        supEl.innerHTML = online
          ? `<span style="color:var(--teal);font-weight:700;">(● Đang trực tuyến)</span>`
          : `<span style="color:var(--muted);">(Ngoài giờ trực Zalo — Giao tự động vẫn mở 24/7)</span>`;
      }
    }
    const yrEl = document.getElementById("footerYear");
    if (yrEl) {
      const nextYear = String(window.GY_TIME.vnParts(window.GY_TIME.nowMs()).year);
      if (yrEl.textContent !== nextYear) yrEl.textContent = nextYear;
    }
  }

  // Initialization & Live Cross-Tab Storage Sync
  async function init() {
    applyTheme();
    document.getElementById("unitBtn").textContent = PREFS.unit === "m" ? "Mét" : "Feet";
    document.getElementById("mobileUnitLabel").textContent = PREFS.unit === "m" ? "Mét" : "Feet";
    document.getElementById("segB2C").classList.toggle("active", PREFS.priceMode === "b2c");
    document.getElementById("segB2B").classList.toggle("active", PREFS.priceMode === "b2b");
    updateHeaderCounters();
    applyI18n();
    tickStoreClock();
    setInterval(tickStoreClock, 1000);
    renderReviews();

    await window.GY_BACKEND.init();
    tickStoreClock();
    await syncPublicState();

    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const sp = params.get("sp");
    const payosState = params.get("payos");
    const payosOrder = params.get("order");
    const payosTopup = params.get("topup");

    if (tab && document.getElementById(`tab-${tab}`)) switchTab(tab, false);
    if (sp && getCatalog().some((p) => p.id === sp)) {
      openProductDetail(sp);
    }
    if (payosState && payosOrder) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("payos");
      cleanUrl.searchParams.delete("order");
      history.replaceState({}, "", cleanUrl.toString());
      const checkRes = await window.GY_BACKEND.call("check_order", { orderCode: payosOrder });
      if (checkRes && checkRes.ok && checkRes.order) {
        ACTIVE_SUBMITTED_ORDER = checkRes.order;
        cacheGuestOrderLocally(checkRes.order);
        renderCheckoutSubmittedView();
        openModal("checkoutModal");
        if (checkRes.order.status === "pending") startOrderPolling(checkRes.order.orderCode);
      }
    }
    if (payosState && payosTopup && PREFS.userToken) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("payos");
      cleanUrl.searchParams.delete("topup");
      history.replaceState({}, "", cleanUrl.toString());
      const topRes = await window.GY_BACKEND.call("check_topup", { topupCode: payosTopup }, PREFS.userToken);
      if (topRes && topRes.ok && topRes.topup) {
        ACTIVE_TOPUP_TX = topRes.topup;
        await syncUserSession();
        renderTopupModal();
        openModal("topupModal");
        if (topRes.topup.status === "pending") startTopupPolling(topRes.topup.topupCode);
      }
    }

    // React cleanly when Admin updates data in sibling tab (debounced + no duplicate writes)
    window.addEventListener("storage", (ev) => {
      if (ev.key !== window.GY_BACKEND.SHARED_DB_KEY || ev.newValue === ev.oldValue) return;
      clearTimeout(STORAGE_SYNC_TIMER);
      STORAGE_SYNC_TIMER = setTimeout(async () => {
        if (PUBLIC_SYNC_INFLIGHT) return;
        PUBLIC_SYNC_INFLIGHT = true;
        try {
          await syncPublicState();
          if (ACTIVE_SUBMITTED_ORDER && ACTIVE_SUBMITTED_ORDER.status === "pending" && document.getElementById("checkoutModal").classList.contains("open")) {
            await window.refreshPendingOrderNow(ACTIVE_SUBMITTED_ORDER.orderCode);
          }
        } finally {
          PUBLIC_SYNC_INFLIGHT = false;
        }
      }, 250);
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ["detailModal", "checkoutModal", "accountModal", "topupModal", "libraryModal"].forEach((id) => window.closeModal(id));
        toggleCartDrawer(false);
        toggleMobileMenu(false);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
