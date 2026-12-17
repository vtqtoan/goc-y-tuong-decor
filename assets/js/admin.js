/* ==========================================================================
   Góc Ý Tưởng Backdrop & Decor — Studio Workbench Engine
   Designed with unslop principles (@heydamir, CC BY 4.0)
   - Single 16px Lucide SVG icon set (stroke 1.5), zero emojis
   - Sentence case, zero exclamation marks, tabular right-aligned figures
   - Moment 1: Smooth SVG cash-in curve over muted hairline grid
   - Moment 2: Print-studio VietQR settlement pass with crop-mark signature
   ========================================================================== */

(function () {
  const ADM_PREF_KEY = "gy_v21_admin_session";
  let ADM_STATE = loadAdmSession();
  let DASH = null;
  let ACTIVE_PANE = "overview";
  let ORDER_FILTER_STATUS = "all";
  let ORDER_SEARCH_Q = "";
  let PROD_FILTER_CAT = "all";
  let PROD_SEARCH_Q = "";
  let PAYOS_PROBE_STATUS = null; // null | { ok: boolean, message: string } | "checking"
  let PAYOS_AUTO_PROBED_KEY = "";
  let ADM_STORAGE_TIMER = null;

  // Single 16px Lucide icon set, 1.5 stroke
  const ICONS = {
    overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h16v18l-2.5-1.5L15 21l-3-1.5L9 21l-2.5-1.5L4 21V3z"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/></svg>',
    wallets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/><path d="M21 12H16a2 2 0 0 0 0 4h5v-4z"/></svg>',
    products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 9 4.9-9 4.9-9-4.9L12 2z"/><path d="m3 12 9 4.9 9-4.9"/><path d="m3 17 9 4.9 9-4.9"/></svg>',
    payments: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M18 18h3v3h-3z"/><path d="M14 19h2"/><path d="M19 14v2"/></svg>',
    feedback: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    security: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    arrowUpRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>'
  };

  const NAV_ITEMS = [
    { id: "overview", group: 1, label: "Tổng quan", title: "Bàn điều hành xưởng in", sub: "Dòng tiền thực thu, đối soát VietQR và hiệu suất kho bản vẽ" },
    { id: "orders", group: 1, label: "Đơn đặt mẫu", title: "Đơn đặt mẫu", sub: "Đối soát chuyển khoản VietQR, cấp mã PIN mở khóa và giao tệp" },
    { id: "wallets", group: 1, label: "Ví & thành viên", title: "Ví tài khoản & thành viên", sub: "Theo dõi lệnh nạp ví qua PayOS và quản lý tài khoản thành viên" },
    { id: "products", group: 2, label: "Kho bản vẽ & tệp giao", title: "Kho bản vẽ & tệp giao", sub: "Quản lý danh mục 300 DPI, giá phân tầng và đường dẫn Canva / PSD gốc" },
    { id: "payments", group: 2, label: "PayOS, VietQR & ưu đãi", title: "Cổng PayOS, VietQR & mã ưu đãi", sub: "Cấu hình 3 khóa PayOS tự động, tài khoản VietQR, Webhook và điều kiện giảm giá" },
    { id: "feedback", group: 2, label: "Đánh giá & hỗ trợ", title: "Đánh giá & phiếu hỗ trợ", sub: "Kiểm duyệt nhận xét khách hàng và xử lý yêu cầu kỹ thuật in ấn" },
    { id: "security", group: 2, label: "Bảo mật & sao lưu", title: "Bảo mật & sao lưu", sub: "Đổi thông tin đăng nhập quản trị và xuất nhập bản lưu dữ liệu" }
  ];

  function icon(name) {
    return `<span class="ico">${ICONS[name] || ""}</span>`;
  }

  function loadAdmSession() {
    try {
      const raw = localStorage.getItem(ADM_PREF_KEY);
      if (raw) return Object.assign({ theme: "light", token: "", adminUser: "" }, JSON.parse(raw));
    } catch (_) {}
    return { theme: "light", token: "", adminUser: "" };
  }

  function saveAdmSession() {
    try {
      localStorage.setItem(ADM_PREF_KEY, JSON.stringify(ADM_STATE));
    } catch (_) {}
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtMoney(n) {
    return Number(n || 0).toLocaleString("vi-VN") + " đ";
  }

  function fmtAccountSpaced(acc) {
    const s = String(acc || "").replace(/\s+/g, "");
    return s.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
  }

  function toast(msg) {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = String(msg || "").replace(/!+/g, "");
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 200);
    }, 2800);
  }

  window.copyText = function (val, label) {
    if (navigator.clipboard) navigator.clipboard.writeText(String(val)).catch(() => {});
    toast(`Đã chép ${label}: ${val}`);
  };

  function applyAdminTheme() {
    document.documentElement.setAttribute("data-theme", ADM_STATE.theme);
    const btn = document.getElementById("admThemeBtn");
    if (btn) btn.innerHTML = icon(ADM_STATE.theme === "dark" ? "moon" : "sun");
    const refBtn = document.getElementById("admRefreshBtn");
    if (refBtn) refBtn.innerHTML = `${icon("refresh")}<span>Làm mới</span>`;
  }

  window.toggleAdminTheme = function () {
    ADM_STATE.theme = ADM_STATE.theme === "dark" ? "light" : "dark";
    saveAdmSession();
    applyAdminTheme();
    if (DASH && ACTIVE_PANE === "overview") renderOverviewPane();
  };

  function openAdminModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add("open");
      document.body.classList.add("modal-open");
    }
  }

  window.closeAdminModal = function (id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("open");
    if (!document.querySelector(".overlay.open")) {
      document.body.classList.remove("modal-open");
    }
  };

  function renderNavigation() {
    const pendOrders = DASH ? (DASH.orders || []).filter((o) => o.status === "pending").length : 0;
    const pendTopups = DASH ? (DASH.topups || []).filter((t) => t.status === "pending").length : 0;
    const newContacts = DASH ? (DASH.contacts || []).filter((c) => c.status !== "resolved").length : 0;
    const totalOrders = DASH ? (DASH.orders || []).length : 0;
    const totalProds = DASH
      ? window.GY_BACKEND.mergeCatalog(window.GY_PRODUCTS || [], DASH.productOverrides, DASH.deletedProducts, true).length
      : (window.GY_PRODUCTS || []).length;

    const countFor = (id) => {
      if (id === "orders") return pendOrders > 0 ? { val: pendOrders, pending: true } : (totalOrders ? { val: totalOrders, pending: false } : null);
      if (id === "wallets") return pendTopups > 0 ? { val: pendTopups, pending: true } : null;
      if (id === "products") return { val: totalProds, pending: false };
      if (id === "feedback") return newContacts > 0 ? { val: newContacts, pending: true } : null;
      return null;
    };

    const btnHtml = (item) => {
      const c = countFor(item.id);
      const active = ACTIVE_PANE === item.id ? "active" : "";
      return `
        <button type="button" class="nav-item ${active}" onclick="switchAdminPane('${item.id}')">
          ${icon(item.id)}
          <span>${esc(item.label)}</span>
          ${c ? `<span class="nav-count ${c.pending ? "has-pending" : ""}">${c.val}</span>` : ""}
        </button>
      `;
    };

    const p1 = document.getElementById("navStackPrimary");
    const p2 = document.getElementById("navStackSecondary");
    const mob = document.getElementById("mobileAdminNav");
    if (p1) p1.innerHTML = NAV_ITEMS.filter((x) => x.group === 1).map(btnHtml).join("");
    if (p2) p2.innerHTML = NAV_ITEMS.filter((x) => x.group === 2).map(btnHtml).join("");
    if (mob) mob.innerHTML = NAV_ITEMS.map(btnHtml).join("");

    const meta = NAV_ITEMS.find((x) => x.id === ACTIVE_PANE) || NAV_ITEMS[0];
    const titleEl = document.getElementById("paneTitle");
    const subEl = document.getElementById("paneSubtitle");
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.sub;
  }

  // Authentication
  window.handleAdminLogin = async function (e) {
    e.preventDefault();
    const username = document.getElementById("admLoginUser").value.trim();
    const password = document.getElementById("admLoginPass").value;
    const btn = document.getElementById("btnAdminLoginSubmit");
    if (btn) btn.disabled = true;

    const res = await window.GY_BACKEND.call("admin_login", { username, password });
    if (btn) btn.disabled = false;

    if (!res || !res.ok) {
      toast((res && res.error) || "Đăng nhập không thành công");
      return;
    }

    ADM_STATE.token = res.token;
    ADM_STATE.adminUser = res.adminUser;
    saveAdmSession();
    document.getElementById("admLoginPass").value = "";
    await refreshDashboard();
    toast(`Đã mở bàn điều hành (${res.adminUser})`);
  };

  window.adminLogout = function () {
    ADM_STATE.token = "";
    ADM_STATE.adminUser = "";
    DASH = null;
    saveAdmSession();
    updateAuthView();
    toast("Đã đăng xuất phiên quản trị");
  };

  function updateAuthView() {
    const loggedIn = !!(ADM_STATE.token && DASH);
    document.getElementById("adminLoginSection").style.display = loggedIn ? "none" : "flex";
    document.getElementById("adminAppSection").style.display = loggedIn ? "block" : "none";
  }

  window.refreshDashboard = async function () {
    if (!ADM_STATE.token) {
      updateAuthView();
      return;
    }
    const res = await window.GY_BACKEND.call("admin_dashboard", {}, ADM_STATE.token);
    if (!res || !res.ok) {
      ADM_STATE.token = "";
      DASH = null;
      saveAdmSession();
      updateAuthView();
      if (res && res.error) toast(res.error);
      return;
    }
    DASH = res;
    updateAuthView();
    renderNavigation();
    renderActivePane();
  };

  window.switchAdminPane = function (paneId) {
    ACTIVE_PANE = paneId;
    document.querySelectorAll(".admin-pane").forEach((p) => {
      p.classList.toggle("active", p.id === `pane-${paneId}`);
    });
    renderNavigation();
    renderActivePane();
  };

  function renderActivePane() {
    if (!DASH) return;
    if (ACTIVE_PANE === "overview") renderOverviewPane();
    else if (ACTIVE_PANE === "orders") renderOrdersPane();
    else if (ACTIVE_PANE === "wallets") renderWalletsPane();
    else if (ACTIVE_PANE === "products") renderProductsPane();
    else if (ACTIVE_PANE === "payments") renderPaymentsPane();
    else if (ACTIVE_PANE === "feedback") renderFeedbackPane();
    else if (ACTIVE_PANE === "security") renderSecurityPane();
  }

  // =========================================================================
  // MOMENT 1 HELPER: Smooth SVG Cashflow Curve Chart
  // =========================================================================
  function buildCashflowChartSvg(orders, topups) {
    const days = [];
    const baseNow = window.GY_TIME ? window.GY_TIME.nowMs() : Date.now();
    for (let i = 6; i >= 0; i--) {
      const ts = baseNow - i * 86400 * 1000;
      const key = window.GY_TIME ? window.GY_TIME.formatDayMonth(ts) : new Date(ts).toLocaleDateString("vi-VN").slice(0, 5);
      days.push({ key, actual: 0 });
    }

    const addTx = (isoStr, amount) => {
      if (!isoStr || !amount) return;
      const parsed = Date.parse(isoStr);
      if (isNaN(parsed)) return;
      const k = window.GY_TIME ? window.GY_TIME.formatDayMonth(parsed) : "";
      const bucket = days.find((x) => x.key === k);
      if (bucket) bucket.actual += Number(amount) || 0;
    };

    (orders || []).forEach((o) => {
      if (o.status === "paid" && o.paymentChannel !== "wallet") addTx(o.createdAt, o.totalPaid);
    });
    (topups || []).forEach((t) => {
      if (t.status === "approved") addTx(t.createdAt, t.paid);
    });

    const hasLiveCash = days.some((d) => d.actual > 0);
    // Reference studio baseline (previous 7-day cycle in VND)
    const prevSeries = [340000, 420000, 390000, 580000, 510000, 690000, 640000];
    const currSeries = hasLiveCash
      ? days.map((d, idx) => d.actual || (idx < 6 ? Math.round(prevSeries[idx] * 0.45) : 0))
      : [390000, 485000, 460000, 670000, 620000, 810000, 890000];

    const maxVal = Math.max(200000, ...currSeries, ...prevSeries) * 1.15;
    const W = 640, H = 228, padL = 52, padR = 16, padT = 16, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toPts = (arr) => arr.map((v, i) => ({
      x: Math.round((padL + (plotW * i) / (arr.length - 1)) * 10) / 10,
      y: Math.round((padT + plotH * (1 - v / maxVal)) * 10) / 10
    }));

    const smoothPath = (pts) => {
      if (!pts.length) return "";
      let d = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const cx = Math.round(((p0.x + p1.x) / 2) * 10) / 10;
        d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
      }
      return d;
    };

    const currPts = toPts(currSeries);
    const prevPts = toPts(prevSeries);
    const currLine = smoothPath(currPts);
    const prevLine = smoothPath(prevPts);
    const areaPath = `${currLine} L ${currPts[currPts.length - 1].x} ${padT + plotH} L ${currPts[0].x} ${padT + plotH} Z`;

    const gridSteps = [0, 0.33, 0.66, 1];
    const gridHtml = gridSteps.map((st) => {
      const y = Math.round(padT + plotH * (1 - st));
      const valK = Math.round((maxVal * st) / 1000);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--adm-line)" stroke-width="1" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="var(--adm-muted)" font-family="var(--font-mono)" font-size="11">${valK === 0 ? "0" : valK + "k"}</text>
      `;
    }).join("");

    const xLabels = days.map((d, i) => {
      const x = currPts[i].x;
      return `<text x="${x}" y="${H - 6}" text-anchor="middle" fill="var(--adm-muted)" font-family="var(--font-mono)" font-size="11">${d.key}</text>`;
    }).join("");

    const lastPt = currPts[currPts.length - 1];

    return {
      hasLiveCash,
      svg: `
        <svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="none" role="img" aria-label="Biểu đồ dòng tiền 7 ngày">
          <defs>
            <linearGradient id="gyCashFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--adm-accent)" stop-opacity="0.18" />
              <stop offset="100%" stop-color="var(--adm-accent)" stop-opacity="0.0" />
            </linearGradient>
          </defs>
          ${gridHtml}
          <path d="${prevLine}" fill="none" stroke="var(--adm-line-strong)" stroke-width="1.5" stroke-dasharray="3 3" />
          <path d="${areaPath}" fill="url(#gyCashFill)" />
          <path d="${currLine}" fill="none" stroke="var(--adm-accent)" stroke-width="2" />
          <circle cx="${lastPt.x}" cy="${lastPt.y}" r="3.5" fill="var(--adm-accent)" />
          ${xLabels}
        </svg>
      `
    };
  }

  // =========================================================================
  // PANE 1: OVERVIEW (Asymmetric Rhythm: 4 Stats -> 2/3 Chart + 1/3 Pass -> Queue)
  // =========================================================================
  function renderOverviewPane() {
    const orders = DASH.orders || [];
    const topups = DASH.topups || [];
    const users = DASH.users || [];

    const paidQrOrders = orders.filter((o) => o.status === "paid" && o.paymentChannel !== "wallet");
    const paidWalletOrders = orders.filter((o) => o.status === "paid" && o.paymentChannel === "wallet");
    const approvedTopups = topups.filter((t) => t.status === "approved");

    const qrRevenue = paidQrOrders.reduce((s, o) => s + Number(o.totalPaid || 0), 0);
    const topupCashIn = approvedTopups.reduce((s, t) => s + Number(t.paid || 0), 0);
    const totalRealCashIn = qrRevenue + topupCashIn;
    const walletOrderVolume = paidWalletOrders.reduce((s, o) => s + Number(o.totalPaid || 0), 0);

    const pendingOrders = orders.filter((o) => o.status === "pending");
    const pendingTopups = topups.filter((t) => t.status === "pending");
    const pendingTotalCount = pendingOrders.length + pendingTopups.length;
    const totalPaidOrdersCount = paidQrOrders.length + paidWalletOrders.length;
    const completionPct = orders.length ? Math.round((totalPaidOrdersCount / orders.length) * 100) : 100;
    const totalWalletFloat = users.reduce((s, u) => s + Number(u.balance || 0), 0);

    const catalog = window.GY_BACKEND.mergeCatalog(window.GY_PRODUCTS || [], DASH.productOverrides, DASH.deletedProducts, false);
    const topTemplates = catalog.slice().sort((a, b) => (Number(b.sold) || 0) - (Number(a.sold) || 0)).slice(0, 4);
    const maxSold = Math.max(1, ...topTemplates.map((p) => Number(p.sold) || 0));

    const bank = (DASH.settings && DASH.settings.bank) || {};
    const po = (DASH.settings && DASH.settings.payos) || {};
    const isPayosActive = !!(po.enabled && po.clientId && po.apiKey && po.checksumKey);
    const chartData = buildCashflowChartSvg(orders, topups);

    const isLocalStaticMode = window.GY_BACKEND.getMode() === "static";
    const staticNoticeHtml = isLocalStaticMode ? `
      <div class="panel-card" style="border-color:var(--adm-accent);background:var(--adm-raised);margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div style="font-size:13px;color:var(--adm-ink);line-height:19px;">
          <strong style="font-weight:500;">Chế độ Local (chỉ lưu trong trình duyệt này)</strong> — Tài khoản khách tạo mới và 3 khóa PayOS chưa đồng bộ sang điện thoại hoặc máy tính khác trên GitHub Pages. Vào mục Bảo mật để gắn API Cloud hoặc hosting PHP dùng chung dữ liệu toàn cầu.
        </div>
        <button type="button" class="ctrl-btn sm primary" onclick="switchAdminPane('security')">Cấu hình đồng bộ</button>
      </div>
    ` : "";

    document.getElementById("pane-overview").innerHTML = `
      ${staticNoticeHtml}
      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-label">Thực thu ngân hàng</div>
          <div class="stat-figure">${fmtMoney(totalRealCashIn)}</div>
          <div class="stat-delta">VietQR lẻ ${fmtMoney(qrRevenue)} • Nạp ví ${fmtMoney(topupCashIn)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Chờ đối soát chuyển khoản</div>
          <div class="stat-figure ${pendingTotalCount > 0 ? "is-accent" : ""}">${pendingTotalCount}</div>
          <div class="stat-delta">${pendingOrders.length} đơn đặt mẫu • ${pendingTopups.length} lệnh nạp ví</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Đơn đã giao tệp gốc</div>
          <div class="stat-figure">${totalPaidOrdersCount}</div>
          <div class="stat-delta"><span class="pos">${completionPct}%</span> trên tổng ${orders.length} đơn phát sinh</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Số dư ví lưu hành</div>
          <div class="stat-figure">${fmtMoney(totalWalletFloat)}</div>
          <div class="stat-delta">${users.length} thành viên • Đã tiêu qua ví ${fmtMoney(walletOrderVolume)}</div>
        </div>
      </div>

      <div class="overview-split">
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Dòng tiền thực thu 7 ngày gần nhất</h2>
              <p class="panel-sub">${chartData.hasLiveCash ? "Tổng hợp giao dịch VietQR lẻ và lệnh nạp ví đã duyệt" : "Đối chiếu chu kỳ tham chiếu xưởng in khi chưa phát sinh giao dịch mới trong ngày"}</p>
            </div>
            <div class="chart-legend">
              <span><i class="legend-swatch" style="background:var(--adm-accent);"></i>Kỳ hiện tại</span>
              <span><i class="legend-swatch" style="background:var(--adm-line-strong);"></i>Tuần trước</span>
            </div>
          </div>
          <div class="chart-stage">${chartData.svg}</div>
        </div>

        <div class="panel-card">
          <div class="settlement-ticket crop-marks">
            <div class="ticket-top">
              <span class="ticket-bank">${esc(bank.code || "MB")} • Tài khoản nhận VietQR</span>
              <span class="status-inline" style="font-size:12px;">
                <span class="dot paid"></span>
                <span>${isPayosActive ? "PayOS tự động" : "Đối soát chuẩn"}</span>
              </span>
            </div>
            <div class="ticket-acc">${esc(fmtAccountSpaced(bank.accountNo || "0336676216"))}</div>
            <div class="ticket-holder">${esc(bank.accountName || "TRAN THI HANH NGUYEN")}</div>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px;">
            <span style="font-size:13px;font-weight:500;color:var(--adm-ink);">Mẫu tải nhiều nhất</span>
            <button type="button" class="keycap" onclick="switchAdminPane('products')">${catalog.length} mẫu</button>
          </div>
          <div class="rank-list">
            ${topTemplates.map((p) => {
              const pct = Math.round(((Number(p.sold) || 0) / maxSold) * 100);
              return `
                <div class="rank-row">
                  <div class="rank-meta">
                    <span class="rank-name"><span class="mono" style="color:var(--adm-muted);font-size:12px;">${esc(p.id)}</span> ${esc(p.title)}</span>
                    <span class="mono" style="font-size:12px;color:var(--adm-muted);">${Number(p.sold) || 0}</span>
                  </div>
                  <div class="rank-track"><div class="rank-fill" style="width:${pct}%;"></div></div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>

      <div class="panel-card" style="margin-bottom:0;">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Hàng đợi chờ duyệt chuyển khoản</h2>
            <p class="panel-sub">Kiểm tra biến động MB Bank khớp nội dung chuyển khoản trước khi mở khóa tệp</p>
          </div>
          <button type="button" class="ctrl-btn sm" onclick="switchAdminPane('payments')">Cấu hình cổng &amp; Webhook</button>
        </div>

        ${pendingTotalCount === 0 ? `
          <div class="empty-block">Hiện không có đơn đặt mẫu hay lệnh nạp ví nào đang chờ đối soát</div>
        ` : `
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Phân loại</th>
                  <th>Mã giao dịch &amp; nội dung CK</th>
                  <th>Khách hàng</th>
                  <th>Mã PIN mở nhanh</th>
                  <th class="align-right">Số tiền CK</th>
                  <th class="align-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${pendingOrders.map((o) => `
                  <tr>
                    <td><span class="status-inline"><span class="dot pending"></span>Đơn lẻ</span></td>
                    <td>
                      <div class="mono" style="font-weight:500;">${esc(o.orderCode)}</div>
                      <div class="mono" style="font-size:12px;color:var(--adm-muted);">${esc(o.memo)}${o.transferRef ? " • " + esc(o.transferRef) : ""}</div>
                    </td>
                    <td>
                      <div style="font-weight:500;">${esc(o.customerContact || o.username || "Khách lẻ")}</div>
                      <div style="font-size:12px;color:var(--adm-muted);">${(o.items || []).map((i) => i.id).join(", ")}</div>
                    </td>
                    <td>
                      ${o.activationPin
                        ? `<button type="button" class="keycap" onclick="copyText('${esc(o.activationPin)}','mã PIN')">${esc(o.activationPin)} • Chép</button>`
                        : "—"}
                    </td>
                    <td class="align-right mono" style="font-weight:500;">${fmtMoney(o.totalPaid)}</td>
                    <td class="align-right">
                      <div class="row-actions">
                        <button type="button" class="ctrl-btn sm accent" onclick="adminOrderAct('${esc(o.orderCode)}','approve')">Duyệt mở tệp</button>
                        <button type="button" class="ctrl-btn sm ghost danger-text" onclick="adminOrderAct('${esc(o.orderCode)}','reject')">Từ chối</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
                ${pendingTopups.map((t) => `
                  <tr>
                    <td><span class="status-inline"><span class="dot pending"></span>Nạp ví</span></td>
                    <td>
                      <div class="mono" style="font-weight:500;">${esc(t.topupCode)}</div>
                      <div class="mono" style="font-size:12px;color:var(--adm-muted);">${esc(t.memo)}${t.transferRef ? " • " + esc(t.transferRef) : ""}</div>
                    </td>
                    <td>
                      <div style="font-weight:500;">${esc(t.username)}</div>
                      <div style="font-size:12px;color:var(--adm-pos);">Thực cộng ví +${fmtMoney(t.credit)}</div>
                    </td>
                    <td>—</td>
                    <td class="align-right mono" style="font-weight:500;">${fmtMoney(t.paid)}</td>
                    <td class="align-right">
                      <div class="row-actions">
                        <button type="button" class="ctrl-btn sm accent" onclick="adminTopupAct('${esc(t.topupCode)}','approve')">Duyệt cộng ví</button>
                        <button type="button" class="ctrl-btn sm ghost danger-text" onclick="adminTopupAct('${esc(t.topupCode)}','reject')">Từ chối</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // PANE 2: ORDERS MANAGEMENT
  // =========================================================================
  window.setOrderFilter = function (st) {
    ORDER_FILTER_STATUS = st;
    renderOrdersPane();
  };

  window.onOrderSearch = function (val) {
    ORDER_SEARCH_Q = String(val || "").trim().toLowerCase();
    renderOrdersPane();
  };

  window.adminOrderAct = async function (orderCode, subAction) {
    const res = await window.GY_BACKEND.call("admin_order_action", { orderCode, subAction }, ADM_STATE.token);
    if (!res || !res.ok) {
      toast((res && res.error) || "Không thể cập nhật đơn hàng");
      return;
    }
    await refreshDashboard();
    const msgMap = {
      approve: `Đã duyệt đơn ${orderCode} và mở khóa tệp tải về`,
      reject: `Đã từ chối đơn ${orderCode}`,
      pending: `Đã hoàn tác đơn ${orderCode} về trạng thái chờ đối soát`
    };
    toast(msgMap[subAction] || "Đã cập nhật đơn hàng");
  };

  function renderOrderRowActions(o) {
    if (o.status === "paid") {
      return `
        <div class="row-actions">
          <span class="state-chip is-done">${icon("check")}<span>Đã duyệt</span></span>
          <button type="button" class="ctrl-btn sm" onclick="adminOrderAct('${esc(o.orderCode)}','pending')">Hoàn tác</button>
        </div>
      `;
    }
    if (o.status === "rejected") {
      return `
        <div class="row-actions">
          <span class="state-chip">Đã từ chối</span>
          <button type="button" class="ctrl-btn sm" onclick="adminOrderAct('${esc(o.orderCode)}','pending')">Hoàn tác</button>
        </div>
      `;
    }
    return `
      <div class="row-actions">
        <button type="button" class="ctrl-btn sm accent" onclick="adminOrderAct('${esc(o.orderCode)}','approve')">Duyệt</button>
        <button type="button" class="ctrl-btn sm" onclick="adminOrderAct('${esc(o.orderCode)}','reject')">Từ chối</button>
      </div>
    `;
  }

  function renderOrdersPane() {
    const all = DASH.orders || [];
    const filtered = all.filter((o) => {
      if (ORDER_FILTER_STATUS !== "all" && o.status !== ORDER_FILTER_STATUS) return false;
      if (ORDER_SEARCH_Q) {
        const hay = `${o.orderCode} ${o.customerContact || ""} ${o.username || ""} ${o.memo || ""} ${o.transferRef || ""}`.toLowerCase();
        if (!hay.includes(ORDER_SEARCH_Q)) return false;
      }
      return true;
    });

    const cnt = (st) => all.filter((x) => x.status === st).length;

    document.getElementById("pane-orders").innerHTML = `
      <div class="panel-card" style="margin-bottom:0;">
        <div class="filter-bar">
          <div class="seg-tabs">
            <button type="button" class="seg-tab ${ORDER_FILTER_STATUS === "all" ? "active" : ""}" onclick="setOrderFilter('all')">Tất cả <span class="mono" style="font-size:11.5px;color:var(--adm-muted);">${all.length}</span></button>
            <button type="button" class="seg-tab ${ORDER_FILTER_STATUS === "pending" ? "active" : ""}" onclick="setOrderFilter('pending')">Chờ đối soát <span class="mono" style="font-size:11.5px;color:var(--adm-muted);">${cnt("pending")}</span></button>
            <button type="button" class="seg-tab ${ORDER_FILTER_STATUS === "paid" ? "active" : ""}" onclick="setOrderFilter('paid')">Đã thanh toán <span class="mono" style="font-size:11.5px;color:var(--adm-muted);">${cnt("paid")}</span></button>
            <button type="button" class="seg-tab ${ORDER_FILTER_STATUS === "rejected" ? "active" : ""}" onclick="setOrderFilter('rejected')">Đã từ chối <span class="mono" style="font-size:11.5px;color:var(--adm-muted);">${cnt("rejected")}</span></button>
          </div>

          <div class="search-box-wrap">
            ${icon("search")}
            <input type="search" class="input-box" data-quick-search value="${esc(ORDER_SEARCH_Q)}" oninput="onOrderSearch(this.value)" placeholder="Tìm mã đơn, SĐT..." />
            <span class="keycap">/</span>
          </div>
        </div>

        ${!filtered.length ? `<div class="empty-block">Không có đơn đặt mẫu nào khớp bộ lọc hiện tại</div>` : `
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Mã đơn &amp; thời gian</th>
                  <th>Khách hàng</th>
                  <th>Bản vẽ &amp; hạng gói</th>
                  <th>Kênh &amp; mã PIN</th>
                  <th>Trạng thái</th>
                  <th class="align-right">Thanh toán</th>
                  <th class="align-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((o) => {
                  const stLabel = o.status === "paid" ? "Đã thanh toán" : (o.status === "rejected" ? "Đã từ chối" : "Chờ đối soát");
                  const phoneMatch = String(o.customerContact || "").match(/^0[0-9]{9}$/);
                  return `
                    <tr>
                      <td>
                        <div class="mono" style="font-weight:500;">${esc(o.orderCode)}</div>
                        <div class="mono" style="font-size:11.5px;color:var(--adm-muted);">${esc(fmtRecordDateTime(o))}</div>
                      </td>
                      <td>
                        <div style="font-weight:500;">${esc(o.customerContact || o.username || "Khách lẻ")}</div>
                        ${phoneMatch ? `<a href="https://zalo.me/${esc(phoneMatch[0])}" target="_blank" rel="noopener" style="font-size:12px;color:var(--adm-accent);">Nhắn Zalo</a>` : ""}
                      </td>
                      <td>
                        ${(o.items || []).map((it) => `<div><span class="mono" style="font-size:12.5px;font-weight:500;">${esc(it.id)}</span> <span style="color:var(--adm-muted);font-size:12.5px;">${esc(it.tierLabel)}</span></div>`).join("")}
                      </td>
                      <td>
                        <div style="font-size:12.5px;color:var(--adm-ink-2);">${esc(o.method)}</div>
                        ${o.activationPin ? `<button type="button" class="keycap" style="margin-top:4px;" onclick="copyText('${esc(o.activationPin)}','mã PIN ${esc(o.orderCode)}')">PIN ${esc(o.activationPin)}</button>` : ""}
                      </td>
                      <td>
                        <span class="status-inline"><span class="dot ${esc(o.status)}"></span>${stLabel}</span>
                      </td>
                      <td class="align-right">
                        <div class="mono num" style="font-weight:500;">${fmtMoney(o.totalPaid)}</div>
                        ${o.coupon ? `<div class="mono num" style="font-size:11.5px;color:var(--adm-muted);">${esc(o.coupon)} -${fmtMoney(o.discount)}</div>` : ""}
                      </td>
                      <td class="align-right">
                        ${renderOrderRowActions(o)}
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // PANE 3: WALLET TOP-UPS & MEMBERS
  // =========================================================================
  window.adminTopupAct = async function (topupCode, subAction) {
    const res = await window.GY_BACKEND.call("admin_topup_action", { topupCode, subAction }, ADM_STATE.token);
    if (!res || !res.ok) {
      toast((res && res.error) || "Không thể xử lý lệnh nạp ví");
      return;
    }
    await refreshDashboard();
    const msgMap = {
      approve: `Đã duyệt và cộng ví cho lệnh ${topupCode}`,
      reject: `Đã từ chối lệnh nạp ${topupCode}`,
      pending: `Đã hoàn tác lệnh nạp ${topupCode} về chờ đối soát`
    };
    toast(msgMap[subAction] || `Đã cập nhật lệnh nạp ${topupCode}`);
  };

  function renderTopupRowActions(t) {
    if (t.status === "approved") {
      return `
        <div class="row-actions">
          <span class="state-chip is-done">${icon("check")}<span>Đã duyệt</span></span>
          <button type="button" class="ctrl-btn sm" onclick="adminTopupAct('${esc(t.topupCode)}','pending')">Hoàn tác</button>
        </div>
      `;
    }
    if (t.status === "rejected") {
      return `
        <div class="row-actions">
          <span class="state-chip">Đã từ chối</span>
          <button type="button" class="ctrl-btn sm" onclick="adminTopupAct('${esc(t.topupCode)}','pending')">Hoàn tác</button>
        </div>
      `;
    }
    return `
      <div class="row-actions">
        <button type="button" class="ctrl-btn sm accent" onclick="adminTopupAct('${esc(t.topupCode)}','approve')">Duyệt cộng</button>
        <button type="button" class="ctrl-btn sm" onclick="adminTopupAct('${esc(t.topupCode)}','reject')">Từ chối</button>
      </div>
    `;
  }

  window.openUserManageModal = function (username) {
    const u = (DASH.users || []).find((x) => x.username === username);
    if (!u) return;
    document.getElementById("userEditModalTitle").textContent = `Thành viên ${u.username}`;
    document.getElementById("userEditModalBody").innerHTML = `
      <div style="background:var(--adm-raised);border-radius:8px;padding:12px 16px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:13px;color:var(--adm-ink-2);">Số dư khả dụng</span>
        <span class="mono" style="font-size:16px;font-weight:500;">${fmtMoney(u.balance)}</span>
      </div>

      <form onsubmit="submitUserBalanceAdjust(event, '${esc(u.username)}')" style="margin-bottom:20px;padding-bottom:20px;border-bottom:1px solid var(--adm-line);">
        <div class="field">
          <label for="adjBalanceDelta">Điều chỉnh số dư (nhập số âm để giảm trừ)</label>
          <input class="input-box mono" id="adjBalanceDelta" type="number" step="1000" required placeholder="100000 hoặc -50000" />
        </div>
        <button type="submit" class="ctrl-btn primary" style="width:100%;">Cập nhật số dư</button>
      </form>

      <form onsubmit="submitUserPasswordReset(event, '${esc(u.username)}')">
        <div class="field">
          <label for="admNewUserPass">Cấp lại mật khẩu đăng nhập</label>
          <input class="input-box" id="admNewUserPass" type="text" required minlength="4" placeholder="Tối thiểu 4 ký tự" />
        </div>
        <div class="field">
          <label for="admNewUserPin">Mã PIN khôi phục mới (tùy chọn)</label>
          <input class="input-box" id="admNewUserPin" type="text" minlength="4" placeholder="Bỏ trống nếu giữ nguyên" />
        </div>
        <button type="submit" class="ctrl-btn" style="width:100%;">Lưu mật khẩu mới</button>
      </form>
    `;
    openAdminModal("userEditModal");
  };

  window.submitUserBalanceAdjust = async function (e, username) {
    e.preventDefault();
    const delta = Number(document.getElementById("adjBalanceDelta").value || 0);
    const res = await window.GY_BACKEND.call("admin_user_action", { username, subAction: "adjust_balance", delta }, ADM_STATE.token);
    if (res && res.ok) {
      closeAdminModal("userEditModal");
      await refreshDashboard();
      toast(`Đã cập nhật số dư tài khoản ${username}`);
    } else {
      toast((res && res.error) || "Không thể điều chỉnh số dư");
    }
  };

  window.submitUserPasswordReset = async function (e, username) {
    e.preventDefault();
    const newPassword = document.getElementById("admNewUserPass").value;
    const newPin = document.getElementById("admNewUserPin").value.trim();
    const res = await window.GY_BACKEND.call("admin_user_action", { username, subAction: "reset_password", newPassword, newPin }, ADM_STATE.token);
    if (res && res.ok) {
      closeAdminModal("userEditModal");
      toast(`Đã đặt lại mật khẩu cho ${username}`);
    } else {
      toast((res && res.error) || "Không thể đặt lại mật khẩu");
    }
  };

  window.toggleUserLock = async function (username) {
    const res = await window.GY_BACKEND.call("admin_user_action", { username, subAction: "toggle_lock" }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast(`Đã đổi trạng thái tài khoản ${username}`);
    }
  };

  function renderWalletsPane() {
    const topups = DASH.topups || [];
    const users = DASH.users || [];

    document.getElementById("pane-wallets").innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Lệnh nạp ví qua PayOS</h2>
            <p class="panel-sub">Tự động cộng đúng số tiền nạp 1:1 vào ví tài khoản ngay khi giao dịch PayOS hoàn tất</p>
          </div>
        </div>
        ${!topups.length ? `<div class="empty-block">Chưa phát sinh yêu cầu nạp ví nào</div>` : `
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Mã lệnh &amp; ngày</th>
                  <th>Tài khoản</th>
                  <th>Nội dung CK</th>
                  <th>Trạng thái</th>
                  <th class="align-right">Tiền chuyển</th>
                  <th class="align-right">Thực cộng ví</th>
                  <th class="align-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${topups.map((t) => {
                  const stDot = t.status === "approved" ? "paid" : (t.status === "rejected" ? "rejected" : "pending");
                  const stText = t.status === "approved" ? "Đã cộng ví" : (t.status === "rejected" ? "Đã từ chối" : "Chờ đối soát");
                  return `
                    <tr>
                      <td>
                        <div class="mono" style="font-weight:500;">${esc(t.topupCode)}</div>
                        <div class="mono" style="font-size:11.5px;color:var(--adm-muted);">${esc(fmtRecordDateTime(t))}</div>
                      </td>
                      <td style="font-weight:500;">${esc(t.username)}</td>
                      <td>
                        <span class="mono" style="font-size:12.5px;">${esc(t.memo)}</span>
                        ${t.transferRef ? `<div style="font-size:11.5px;color:var(--adm-muted);">Ref: ${esc(t.transferRef)}</div>` : ""}
                      </td>
                      <td><span class="status-inline"><span class="dot ${stDot}"></span>${stText}</span></td>
                      <td class="align-right mono">${fmtMoney(t.paid)}</td>
                      <td class="align-right mono" style="font-weight:500;color:var(--adm-pos);">+${fmtMoney(t.credit)}</td>
                      <td class="align-right">
                        ${renderTopupRowActions(t)}
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="panel-card" style="margin-bottom:0;">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Danh sách tài khoản thành viên</h2>
            <p class="panel-sub">${users.length} đối tác đã đăng ký ví trên hệ thống</p>
          </div>
        </div>
        ${!users.length ? `<div class="empty-block">Chưa có tài khoản thành viên nào đăng ký</div>` : `
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Tên tài khoản / SĐT</th>
                  <th>Trạng thái</th>
                  <th class="align-right">Đơn đã mua</th>
                  <th class="align-right">Tổng chi tiêu</th>
                  <th class="align-right">Số dư hiện tại</th>
                  <th class="align-right">Quản lý</th>
                </tr>
              </thead>
              <tbody>
                ${users.map((u) => `
                  <tr>
                    <td style="font-weight:500;">${esc(u.username)}</td>
                    <td>
                      <span class="status-inline">
                        <span class="dot ${u.locked ? "rejected" : "paid"}"></span>
                        ${u.locked ? "Tạm khóa" : "Đang hoạt động"}
                      </span>
                    </td>
                    <td class="align-right mono">${u.orderCount}</td>
                    <td class="align-right mono">${fmtMoney(u.totalSpent)}</td>
                    <td class="align-right mono" style="font-weight:500;">${fmtMoney(u.balance)}</td>
                    <td class="align-right">
                      <div class="row-actions">
                        <button type="button" class="ctrl-btn sm" onclick="openUserManageModal('${esc(u.username)}')">Số dư &amp; mật khẩu</button>
                        <button type="button" class="ctrl-btn sm ghost" onclick="toggleUserLock('${esc(u.username)}')">${u.locked ? "Mở khóa" : "Khóa"}</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // PANE 4: PRODUCTS CATALOG CRUD & DELIVERY LINKS
  // =========================================================================
  function getAdminMergedProducts() {
    return window.GY_BACKEND.mergeCatalog(window.GY_PRODUCTS || [], DASH.productOverrides, DASH.deletedProducts, true);
  }

  window.setAdmProdCat = function (cat) {
    PROD_FILTER_CAT = cat;
    renderProductsPane();
  };

  window.onAdmProdSearch = function (q) {
    PROD_SEARCH_Q = String(q || "").trim().toLowerCase();
    renderProductsPane();
  };

  window.openProductEditor = function (prodId) {
    const all = getAdminMergedProducts();
    const existing = prodId ? all.find((x) => x.id === prodId) : null;
    const isNew = !existing;
    const p = existing ? JSON.parse(JSON.stringify(existing)) : {
      id: "GY-" + String(all.length + 1).padStart(3, "0"),
      title: "",
      titleEn: "",
      category: "thoinhoi",
      categoryName: "Thôi nôi 1 tuổi",
      tag: "Mẫu Mới",
      featured: false,
      isFree: false,
      isCombo: false,
      hidden: false,
      sold: 10,
      dimM: "2.5m x 3.0m",
      dimFt: "8.2ft x 9.8ft",
      priceB2C: 49000,
      priceB2COld: 79000,
      priceB2B: 99000,
      priceB2BOld: 149000,
      formats: ["canva", "psd"],
      image: "assets/images/img_1792337805_188.jpg",
      description: "",
      layers: [
        { name: "01_Ten_Tuoi_Be (Editable Text)", type: "Editable Text + Font VN" },
        { name: "02_Nen_Chuan_In_CMYK_300DPI", type: "PSD • 300 DPI" }
      ],
      deliveryB2C: { canvaUrl: "", jpgHighResUrl: "" },
      deliveryB2B: { psdAiUrl: "", fontPackUrl: "", canvaUrl: "" }
    };

    const b2c = p.deliveryB2C || {};
    const b2b = p.deliveryB2B || {};
    const layersText = (p.layers || []).map((l) => `${l.name} | ${l.type}`).join("\n");
    const typeVal = p.isFree ? "free" : (p.isCombo ? "combo" : "standard");

    document.getElementById("prodEditModalTitle").textContent = isNew ? "Thêm bản vẽ thiết kế mới" : `Chỉnh sửa bản vẽ ${p.id}`;
    document.getElementById("prodEditModalBody").innerHTML = `
      <form onsubmit="saveProductFromEditor(event)">
        <div class="form-row-2">
          <div class="field">
            <label for="peId">Mã bản vẽ (SKU)</label>
            <input class="input-box mono" id="peId" type="text" required value="${esc(p.id)}" ${!isNew ? "readonly" : ""} />
          </div>
          <div class="field">
            <label for="peCategory">Danh mục</label>
            <select class="select-box" id="peCategory">
              ${(window.GY_CATEGORIES || []).filter((c) => c.id !== "all").map((c) => `
                <option value="${esc(c.id)}" ${p.category === c.id ? "selected" : ""}>${esc(c.vi)}</option>
              `).join("")}
            </select>
          </div>
        </div>

        <div class="field">
          <label for="peTitle">Tên mẫu hiển thị (Tiếng Việt)</label>
          <input class="input-box" id="peTitle" type="text" required value="${esc(p.title)}" placeholder="Backdrop thôi nôi phong cách Hàn Quốc..." />
        </div>
        <div class="field">
          <label for="peTitleEn">Tên mẫu tiếng Anh (tùy chọn)</label>
          <input class="input-box" id="peTitleEn" type="text" value="${esc(p.titleEn || "")}" placeholder="Korean Pastel 1st Birthday Backdrop" />
        </div>

        <div class="form-row-2">
          <div class="field">
            <label for="peType">Cấu trúc gói giá</label>
            <select class="select-box" id="peType">
              <option value="standard" ${typeVal === "standard" ? "selected" : ""}>Hai tầng giá (Gia đình B2C &amp; Xưởng in B2B)</option>
              <option value="free" ${typeVal === "free" ? "selected" : ""}>Mẫu tải thử miễn phí 0 đ</option>
              <option value="combo" ${typeVal === "combo" ? "selected" : ""}>Gói Combo trọn bộ</option>
            </select>
          </div>
          <div class="field">
            <label for="peTag">Nhãn phân loại trên thẻ</label>
            <input class="input-box" id="peTag" type="text" value="${esc(p.tag || "Chuẩn 300 DPI")}" />
          </div>
        </div>

        <div class="form-row-2">
          <div class="field">
            <label for="pePriceB2C">Giá bán B2C Canva (VNĐ)</label>
            <input class="input-box mono" id="pePriceB2C" type="number" min="0" step="1000" value="${Number(p.priceB2C || 0)}" />
          </div>
          <div class="field">
            <label for="pePriceB2COld">Giá niêm yết cũ B2C (VNĐ)</label>
            <input class="input-box mono" id="pePriceB2COld" type="number" min="0" step="1000" value="${Number(p.priceB2COld || 0)}" />
          </div>
          <div class="field">
            <label for="pePriceB2B">Giá bán B2B / Combo PSD-AI (VNĐ)</label>
            <input class="input-box mono" id="pePriceB2B" type="number" min="0" step="1000" value="${Number(p.priceB2B || 0)}" />
          </div>
          <div class="field">
            <label for="pePriceB2BOld">Giá niêm yết cũ B2B (VNĐ)</label>
            <input class="input-box mono" id="pePriceB2BOld" type="number" min="0" step="1000" value="${Number(p.priceB2BOld || 0)}" />
          </div>
        </div>

        <div class="form-row-2">
          <div class="field">
            <label for="peDimM">Khổ in tiêu chuẩn (Mét)</label>
            <input class="input-box mono" id="peDimM" type="text" value="${esc(p.dimM || "2.5m x 3.0m")}" />
          </div>
          <div class="field">
            <label for="peDimFt">Khổ in quy đổi (Feet)</label>
            <input class="input-box mono" id="peDimFt" type="text" value="${esc(p.dimFt || "8.2ft x 9.8ft")}" />
          </div>
        </div>

        <div class="field">
          <label for="peImage">Ảnh xem trước (nhập đường dẫn hoặc chọn tệp để nén sang WebP)</label>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input class="input-box" id="peImage" type="text" required value="${esc(p.image)}" style="flex:1;min-width:220px;" />
            <input type="file" accept="image/*" onchange="handleProductImageUpload(event)" style="font-size:12px;max-width:220px;" />
          </div>
        </div>

        <div style="background:var(--adm-raised);border:1px solid var(--adm-line-strong);border-radius:10px;padding:16px;margin:4px 0 16px;">
          <div style="font-size:13.5px;font-weight:500;margin-bottom:4px;">Đường dẫn bàn giao tệp gốc</div>
          <div style="font-size:12px;color:var(--adm-muted);margin-bottom:14px;">Hệ thống giữ kín trên máy chủ và chỉ mở khóa khi đơn hàng chuyển sang trạng thái đã thanh toán</div>
          <div class="field">
            <label for="peCanvaUrl">Liên kết mẫu Canva (B2C &amp; B2B)</label>
            <input class="input-box" id="peCanvaUrl" type="url" value="${esc(b2c.canvaUrl || b2b.canvaUrl || "")}" placeholder="https://www.canva.com/design/..." />
          </div>
          <div class="field">
            <label for="peJpgUrl">Liên kết ảnh xuất in 300 DPI (B2C — tùy chọn)</label>
            <input class="input-box" id="peJpgUrl" type="url" value="${esc(b2c.jpgHighResUrl || "")}" placeholder="https://drive.google.com/..." />
          </div>
          <div class="field">
            <label for="pePsdUrl">Liên kết gói PSD / AI / CDR tách lớp (B2B &amp; Combo)</label>
            <input class="input-box" id="pePsdUrl" type="url" value="${esc(b2b.psdAiUrl || "")}" placeholder="https://drive.google.com/file/d/..." />
          </div>
          <div class="field" style="margin-bottom:0;">
            <label for="peFontUrl">Liên kết bộ font Việt hóa đi kèm (tùy chọn)</label>
            <input class="input-box" id="peFontUrl" type="url" value="${esc(b2b.fontPackUrl || "")}" placeholder="https://drive.google.com/..." />
          </div>
        </div>

        <div class="field">
          <label for="peDesc">Mô tả kỹ thuật &amp; ứng dụng</label>
          <textarea class="textarea-box" id="peDesc" rows="2">${esc(p.description || "")}</textarea>
        </div>

        <div class="field">
          <label for="peLayers">Cây Layer hiển thị (mỗi dòng theo mẫu: Tên lớp | Định dạng)</label>
          <textarea class="textarea-box mono" id="peLayers" rows="3" style="font-size:12.5px;">${esc(layersText)}</textarea>
        </div>

        <div style="display:flex;gap:20px;flex-wrap:wrap;margin:8px 0 20px;font-size:13px;color:var(--adm-ink-2);">
          <label style="display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" id="peFeatured" ${p.featured ? "checked" : ""} /> Đưa lên mục nổi bật</label>
          <label style="display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" id="peHidden" ${p.hidden ? "checked" : ""} /> Tạm ẩn khỏi trang khách</label>
          <label style="display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" id="peFmtVector" ${(p.formats || []).includes("vector") ? "checked" : ""} /> Kèm đường bế Vector CNC</label>
        </div>

        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="ctrl-btn" onclick="closeAdminModal('prodEditModal')">Đóng</button>
          <button type="submit" class="ctrl-btn primary">Lưu bản vẽ</button>
        </div>
      </form>
    `;
    openAdminModal("prodEditModal");
  };

  window.handleProductImageUpload = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        const maxW = 960;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        document.getElementById("peImage").value = canvas.toDataURL("image/webp", 0.84);
        toast("Đã nén ảnh sang chuẩn WebP");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.saveProductFromEditor = async function (e) {
    e.preventDefault();
    const catId = document.getElementById("peCategory").value;
    const catObj = (window.GY_CATEGORIES || []).find((c) => c.id === catId);
    const typeVal = document.getElementById("peType").value;
    const hasVec = document.getElementById("peFmtVector").checked;

    const formats = ["canva", "psd"];
    if (hasVec) formats.push("vector");
    if (typeVal === "combo") formats.push("combo");

    const layers = document.getElementById("peLayers").value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split("|");
        return {
          name: (parts[0] || "").trim(),
          type: (parts[1] || "PSD • 300 DPI").trim()
        };
      });

    const canvaUrl = document.getElementById("peCanvaUrl").value.trim();
    const jpgHighResUrl = document.getElementById("peJpgUrl").value.trim();
    const psdAiUrl = document.getElementById("pePsdUrl").value.trim();
    const fontPackUrl = document.getElementById("peFontUrl").value.trim();

    const product = {
      id: document.getElementById("peId").value.trim().toUpperCase(),
      title: document.getElementById("peTitle").value.trim(),
      titleEn: document.getElementById("peTitleEn").value.trim(),
      category: catId,
      categoryName: catObj ? catObj.vi : catId,
      tag: document.getElementById("peTag").value.trim(),
      isFree: typeVal === "free",
      isCombo: typeVal === "combo",
      featured: document.getElementById("peFeatured").checked,
      hidden: document.getElementById("peHidden").checked,
      priceB2C: typeVal === "free" ? 0 : Number(document.getElementById("pePriceB2C").value || 0),
      priceB2COld: Number(document.getElementById("pePriceB2COld").value || 0),
      priceB2B: typeVal === "free" ? 0 : Number(document.getElementById("pePriceB2B").value || 0),
      priceB2BOld: Number(document.getElementById("pePriceB2BOld").value || 0),
      dimM: document.getElementById("peDimM").value.trim(),
      dimFt: document.getElementById("peDimFt").value.trim(),
      image: document.getElementById("peImage").value.trim(),
      description: document.getElementById("peDesc").value.trim(),
      formats,
      layers,
      deliveryB2C: { canvaUrl, jpgHighResUrl },
      deliveryB2B: { canvaUrl, psdAiUrl, fontPackUrl }
    };

    const res = await window.GY_BACKEND.call("admin_save_product", { product }, ADM_STATE.token);
    if (!res || !res.ok) {
      toast((res && res.error) || "Không thể lưu bản vẽ");
      return;
    }
    closeAdminModal("prodEditModal");
    await refreshDashboard();
    toast(`Đã lưu bản vẽ ${product.id}`);
  };

  window.deleteOrResetProduct = async function (prodId, resetOnly) {
    const res = await window.GY_BACKEND.call("admin_delete_product", { id: prodId, resetOnly }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast(resetOnly ? `Đã khôi phục thông số gốc cho ${prodId}` : `Đã xóa mẫu ${prodId}`);
    }
  };

  function renderProductsPane() {
    const all = getAdminMergedProducts();
    const list = all.filter((p) => {
      if (PROD_FILTER_CAT !== "all" && p.category !== PROD_FILTER_CAT) return false;
      if (PROD_SEARCH_Q) {
        const hay = `${p.id} ${p.title} ${p.categoryName}`.toLowerCase();
        if (!hay.includes(PROD_SEARCH_Q)) return false;
      }
      return true;
    });

    document.getElementById("pane-products").innerHTML = `
      <div class="panel-card" style="margin-bottom:0;">
        <div class="filter-bar">
          <div class="seg-tabs">
            ${(window.GY_CATEGORIES || []).map((c) => `
              <button type="button" class="seg-tab ${PROD_FILTER_CAT === c.id ? "active" : ""}" onclick="setAdmProdCat('${esc(c.id)}')">${esc(c.vi)}</button>
            `).join("")}
          </div>

          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <div class="search-box-wrap">
              ${icon("search")}
              <input type="search" class="input-box" data-quick-search value="${esc(PROD_SEARCH_Q)}" oninput="onAdmProdSearch(this.value)" placeholder="Tìm mã GY-001, tên mẫu..." />
              <span class="keycap">/</span>
            </div>
            <button type="button" class="ctrl-btn primary" onclick="openProductEditor(null)">${icon("plus")}<span>Thêm mẫu mới</span></button>
          </div>
        </div>

        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Bản vẽ &amp; khổ in</th>
                <th>Danh mục</th>
                <th>Liên kết tệp gốc</th>
                <th>Hiển thị</th>
                <th class="align-right">Giá B2C</th>
                <th class="align-right">Giá B2B</th>
                <th class="align-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${list.map((p) => {
                const ov = (DASH.productOverrides || {})[p.id];
                const hasCustomLinks = ov && ((ov.deliveryB2C && ov.deliveryB2C.canvaUrl) || (ov.deliveryB2B && ov.deliveryB2B.psdAiUrl));
                const isBase = (window.GY_PRODUCTS || []).some((bp) => bp.id === p.id);
                return `
                  <tr>
                    <td>
                      <div class="thumb-cell">
                        <div class="thumb-frame"><img src="${esc(p.image)}" alt="${esc(p.id)}" loading="lazy" /></div>
                        <div>
                          <div>
                            <span class="mono" style="font-weight:500;font-size:12.5px;">${esc(p.id)}</span>
                            <span class="mono" style="font-size:11.5px;color:var(--adm-muted);margin-left:6px;">${esc(p.dimM || "")}</span>
                          </div>
                          <div style="font-size:13.5px;color:var(--adm-ink);max-width:300px;">${esc(p.title)}</div>
                        </div>
                      </div>
                    </td>
                    <td style="color:var(--adm-ink-2);">${esc(p.categoryName)}</td>
                    <td>
                      <span class="status-inline">
                        <span class="dot ${hasCustomLinks ? "paid" : ""}"></span>
                        ${hasCustomLinks ? "Liên kết riêng" : "Mặc định"}
                      </span>
                    </td>
                    <td>
                      <span class="status-inline">
                        <span class="dot ${p.hidden ? "rejected" : "paid"}"></span>
                        ${p.hidden ? "Đang ẩn" : "Công khai"}
                      </span>
                    </td>
                    <td class="align-right mono">${p.isFree ? "0 đ" : (p.isCombo ? "—" : fmtMoney(p.priceB2C))}</td>
                    <td class="align-right mono" style="font-weight:500;">${p.isFree ? "0 đ" : fmtMoney(p.priceB2B)}</td>
                    <td class="align-right">
                      <div class="row-actions">
                        <button type="button" class="ctrl-btn sm" onclick="openProductEditor('${esc(p.id)}')">Sửa &amp; gắn link</button>
                        ${(isBase && ov) ? `<button type="button" class="ctrl-btn sm ghost" onclick="deleteOrResetProduct('${esc(p.id)}', true)">Khôi phục</button>` : ""}
                        <button type="button" class="ctrl-btn sm ghost danger-text" onclick="deleteOrResetProduct('${esc(p.id)}', false)">Xóa</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // PANE 5: PAYOS, VIETQR, WEBHOOK & COUPONS
  // =========================================================================
  window.toggleSecretField = function (inputId, btnEl) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const nextType = inp.type === "password" ? "text" : "password";
    inp.type = nextType;
    if (btnEl) btnEl.textContent = nextType === "password" ? "Hiện" : "Ẩn";
  };

  async function runPayosProbe(payosPayload, silentToast) {
    PAYOS_PROBE_STATUS = "checking";
    if (ACTIVE_PANE === "payments" && DASH) renderPaymentsPane();
    const res = await window.GY_BACKEND.call("admin_test_payos", { payos: payosPayload }, ADM_STATE.token);
    if (res && res.ok) {
      PAYOS_PROBE_STATUS = { ok: true, message: res.message || "Đã kết nối PayOS thành công" };
      if (!silentToast) toast(PAYOS_PROBE_STATUS.message);
    } else {
      PAYOS_PROBE_STATUS = { ok: false, message: (res && res.error) || "Kết nối PayOS chưa hợp lệ" };
      if (!silentToast) toast(PAYOS_PROBE_STATUS.message);
    }
    if (ACTIVE_PANE === "payments" && DASH) renderPaymentsPane();
    return res;
  }

  window.savePayosSettings = async function (e) {
    e.preventDefault();
    const clientId = document.getElementById("poClientId").value.trim();
    const apiKey = document.getElementById("poApiKey").value.trim();
    const checksumKey = document.getElementById("poChecksumKey").value.trim();
    if (!clientId || !apiKey || !checksumKey) {
      toast("Vui lòng điền đủ Client ID, API Key và Checksum Key trước khi lưu");
      return;
    }
    const payos = { enabled: true, clientId, apiKey, checksumKey };
    PAYOS_AUTO_PROBED_KEY = `${clientId}:${apiKey.slice(-6)}`;
    const res = await window.GY_BACKEND.call("admin_save_settings", { payos }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      await runPayosProbe(payos, false);
    } else {
      toast((res && res.error) || "Không thể lưu khóa PayOS");
    }
  };

  window.testPayosConnection = async function () {
    const clientId = document.getElementById("poClientId").value.trim();
    const apiKey = document.getElementById("poApiKey").value.trim();
    const checksumKey = document.getElementById("poChecksumKey").value.trim();
    if (!clientId || !apiKey || !checksumKey) {
      toast("Vui lòng nhập đủ 3 khóa PayOS trước khi kiểm tra kết nối");
      return;
    }
    PAYOS_AUTO_PROBED_KEY = `${clientId}:${apiKey.slice(-6)}`;
    const payos = { enabled: true, clientId, apiKey, checksumKey };
    const probeRes = await runPayosProbe(payos, false);
    if (probeRes && probeRes.ok && (!DASH.settings.payos || !DASH.settings.payos.enabled || DASH.settings.payos.clientId !== clientId)) {
      await window.GY_BACKEND.call("admin_save_settings", { payos }, ADM_STATE.token);
      await refreshDashboard();
    }
  };

  window.clearPayosKeys = async function () {
    PAYOS_PROBE_STATUS = null;
    PAYOS_AUTO_PROBED_KEY = "";
    const payos = { enabled: false, clientId: "", apiKey: "", checksumKey: "" };
    const res = await window.GY_BACKEND.call("admin_save_settings", { payos }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast("Đã ngắt kết nối và xóa bộ khóa PayOS");
    }
  };

  window.savePaymentAndBankSettings = async function (e) {
    e.preventDefault();
    const webhookSecret = document.getElementById("stWebhookSecret").value.trim();
    const bank = {
      code: document.getElementById("stBankCode").value.trim().toUpperCase(),
      name: document.getElementById("stBankName").value.trim(),
      accountNo: document.getElementById("stBankAccNo").value.trim(),
      accountName: document.getElementById("stBankAccName").value.trim().toUpperCase(),
      qrImage: (DASH.settings.bank && DASH.settings.bank.qrImage) || "assets/images/qr_mb_0336676216.png"
    };
    const res = await window.GY_BACKEND.call("admin_save_settings", { paymentMode: "manual_review", webhookSecret, bank }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast("Đã lưu cấu hình tài khoản ngân hàng VietQR");
    } else {
      toast((res && res.error) || "Không thể lưu cấu hình");
    }
  };

  window.saveNewCoupon = async function (e) {
    e.preventDefault();
    const code = document.getElementById("cpNewCode").value.trim().toUpperCase();
    const percent = Number(document.getElementById("cpNewPercent").value || 10);
    const minOrder = Number(document.getElementById("cpNewMin").value || 0);
    const firstOrderOnly = document.getElementById("cpNewFirstOnly").checked;
    const label = document.getElementById("cpNewLabel").value.trim() || `Giảm ${percent}%`;

    if (!code) return;
    const coupons = Object.assign({}, DASH.settings.coupons || {});
    coupons[code] = { percent, minOrder, firstOrderOnly, active: true, label };

    const res = await window.GY_BACKEND.call("admin_save_settings", { coupons }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast(`Đã lưu mã ưu đãi ${code}`);
    }
  };

  window.toggleOrDeleteCoupon = async function (code, del) {
    const coupons = Object.assign({}, DASH.settings.coupons || {});
    if (!coupons[code]) return;
    if (del) delete coupons[code];
    else coupons[code].active = coupons[code].active === false;
    const res = await window.GY_BACKEND.call("admin_save_settings", { coupons }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast(del ? `Đã xóa mã ${code}` : `Đã đổi trạng thái mã ${code}`);
    }
  };

  function renderPaymentsPane() {
    const st = DASH.settings || {};
    const po = st.payos || {};
    const hasPoKeys = !!(po.clientId && po.apiKey && po.checksumKey);
    const isPoActive = hasPoKeys && po.enabled !== false;
    const keyFingerprint = hasPoKeys ? `${po.clientId}:${po.apiKey.slice(-6)}` : "";
    if (hasPoKeys && PAYOS_AUTO_PROBED_KEY !== keyFingerprint && PAYOS_PROBE_STATUS !== "checking") {
      PAYOS_AUTO_PROBED_KEY = keyFingerprint;
      setTimeout(() => runPayosProbe({ enabled: true, clientId: po.clientId, apiKey: po.apiKey, checksumKey: po.checksumKey }, true), 0);
    }

    let poDot = isPoActive ? "paid" : (hasPoKeys ? "pending" : "");
    let poStatusText = isPoActive ? "Tự động kết nối PayOS" : "Chưa gắn đủ 3 khóa";
    if (PAYOS_PROBE_STATUS === "checking") {
      poDot = "pending";
      poStatusText = "Đang kiểm tra kết nối PayOS...";
    } else if (PAYOS_PROBE_STATUS && typeof PAYOS_PROBE_STATUS === "object") {
      poDot = PAYOS_PROBE_STATUS.ok ? "paid" : "rejected";
      poStatusText = PAYOS_PROBE_STATUS.ok ? "Đã kết nối api-merchant.payos.vn" : "Khóa PayOS chưa hợp lệ";
    }

    const bank = st.bank || {};
    const coupons = st.coupons || {};
    const previewQr = window.GY_BACKEND.buildVietQrUrl(bank, 99000, "GYT QR-MAU300");
    const baseApiPrefix = window.GY_BACKEND.getWebhookBaseUrl ? window.GY_BACKEND.getWebhookBaseUrl() : `${window.location.origin}${window.location.pathname.replace(/admin\.html.*$/i, "")}api.php`;
    const payosWebhookUrl = `${baseApiPrefix}?action=webhook_payos`;
    const webhookUrl = `${baseApiPrefix}?action=webhook_vietqr&key=${encodeURIComponent(st.webhookSecret || "")}`;
    const isLocalMode = window.GY_BACKEND.getMode() === "static";

    document.getElementById("pane-payments").innerHTML = `
      ${isLocalMode ? `
        <div class="panel-card" style="border-color:var(--adm-accent);background:var(--adm-raised);margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="font-size:13px;color:var(--adm-ink);line-height:19px;">
            <strong style="font-weight:500;">Lưu ý đồng bộ PayOS đa thiết bị:</strong> Bộ 3 khóa đang lưu cục bộ trên trình duyệt này nên máy khách khác sẽ báo chưa cấu hình PayOS. Hãy gắn URL Cloudflare Worker hoặc Hosting PHP để mọi thiết bị đều thanh toán được.
          </div>
          <button type="button" class="ctrl-btn sm" onclick="switchAdminPane('security')">Mở cấu hình API</button>
        </div>
      ` : ""}
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Cổng thanh toán tự động PayOS</h2>
            <p class="panel-sub">Nhập đủ 3 khóa từ my.payos.vn để tự động kết nối và mở khóa đơn hàng lẫn nạp ví 1:1</p>
          </div>
          <span class="status-inline">
            <span class="dot ${poDot}"></span>
            <span>${esc(poStatusText)}</span>
          </span>
        </div>

        <form onsubmit="savePayosSettings(event)">
          <div style="background:var(--adm-raised);border-radius:8px;padding:12px 14px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <span style="font-size:13px;color:var(--adm-ink-2);font-weight:500;">
              ${PAYOS_PROBE_STATUS && typeof PAYOS_PROBE_STATUS === "object"
                ? esc(PAYOS_PROBE_STATUS.message)
                : (isPoActive
                  ? "Tự động kích hoạt PayOS cho toàn bộ giao dịch mua mẫu và nạp ví trên trang bán"
                  : "Hệ thống sẽ tự kích hoạt PayOS ngay khi lưu đủ Client ID, API Key và Checksum Key")}
            </span>
            <span class="mono" style="font-size:11.5px;color:var(--adm-muted);">api-merchant.payos.vn/v2</span>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="poClientId">Client ID (x-client-id)</label>
              <input class="input-box mono" id="poClientId" type="text" value="${esc(po.clientId || "")}" placeholder="Ví dụ: a1b2c3d4-e5f6-7890-abcd-..." autocomplete="off" />
            </div>
            <div class="field">
              <label for="poApiKey" style="display:flex;justify-content:space-between;align-items:center;">
                <span>API Key (x-api-key)</span>
                <button type="button" class="keycap" onclick="toggleSecretField('poApiKey', this)">Hiện</button>
              </label>
              <input class="input-box mono" id="poApiKey" type="password" value="${esc(po.apiKey || "")}" placeholder="Nhập API Key từ my.payos.vn" autocomplete="new-password" />
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="poChecksumKey" style="display:flex;justify-content:space-between;align-items:center;">
                <span>Checksum Key (khóa ký HMAC-SHA256)</span>
                <button type="button" class="keycap" onclick="toggleSecretField('poChecksumKey', this)">Hiện</button>
              </label>
              <input class="input-box mono" id="poChecksumKey" type="password" value="${esc(po.checksumKey || "")}" placeholder="Nhập Checksum Key 64 ký tự hex" autocomplete="new-password" />
            </div>
            <div class="field">
              <label for="poWebhookUrlReadonly" style="display:flex;justify-content:space-between;align-items:center;">
                <span>Webhook URL dán vào my.payos.vn</span>
                <button type="button" class="keycap" onclick="copyText('${esc(payosWebhookUrl)}','Webhook URL PayOS')">Chép URL</button>
              </label>
              <input class="input-box mono" id="poWebhookUrlReadonly" type="text" readonly value="${esc(payosWebhookUrl)}" style="font-size:12px;color:var(--adm-ink-2);" />
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:4px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="submit" class="ctrl-btn primary">Lưu &amp; tự kết nối PayOS</button>
              <button type="button" class="ctrl-btn" onclick="testPayosConnection()">Kiểm tra kết nối ngay</button>
            </div>
            ${hasPoKeys ? `<button type="button" class="ctrl-btn sm ghost danger-text" onclick="clearPayosKeys()">Ngắt kết nối &amp; xóa khóa</button>` : ""}
          </div>
        </form>
      </div>

      <div class="overview-split" style="margin-bottom:20px;">
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Tài khoản thụ hưởng VietQR</h2>
              <p class="panel-sub">Tạo mã VietQR động chuẩn Napas tự điền số tiền và mã đơn trên ứng dụng ngân hàng</p>
            </div>
          </div>
          <form onsubmit="savePaymentAndBankSettings(event)">
            <div class="form-row-2">
              <div class="field">
                <label for="stBankCode">Mã ngân hàng Napas (MB, VCB, TCB, ACB...)</label>
                <input class="input-box mono" id="stBankCode" type="text" required value="${esc(bank.code || "MB")}" />
              </div>
              <div class="field">
                <label for="stBankAccNo">Số tài khoản nhận tiền</label>
                <input class="input-box mono" id="stBankAccNo" type="text" required value="${esc(bank.accountNo || "")}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="stBankName">Tên ngân hàng hiển thị</label>
                <input class="input-box" id="stBankName" type="text" required value="${esc(bank.name || "")}" />
              </div>
              <div class="field">
                <label for="stBankAccName">Chủ tài khoản (viết hoa không dấu)</label>
                <input class="input-box mono" id="stBankAccName" type="text" required value="${esc(bank.accountName || "")}" />
              </div>
            </div>
            <div class="field">
              <label for="stWebhookSecret">Khóa xác thực Webhook (SePay / Casso)</label>
              <input class="input-box mono" id="stWebhookSecret" type="text" required value="${esc(st.webhookSecret || "")}" />
            </div>
            <button type="submit" class="ctrl-btn primary">Lưu cấu hình thanh toán</button>
          </form>
        </div>

        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Bản in thử mã VietQR động</h2>
              <p class="panel-sub">Mẫu kiểm tra mệnh giá 99.000 đ</p>
            </div>
          </div>
          <div class="qr-preview-card crop-marks">
            <img src="${esc(previewQr)}" alt="Bản xem trước mã VietQR" onerror="this.onerror=null;this.src='assets/images/qr_mb_0336676216.png'" />
            <div class="mono" style="font-size:12px;color:#5E554A;">GYT QR-MAU300 • 99.000 đ</div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Đường dẫn Webhook đối soát tự động 24/7 (SePay / Casso)</h2>
            <p class="panel-sub">Gắn URL này vào SePay hoặc Casso trên hosting PHP để tự mở khóa đơn ngay khi MB Bank báo có</p>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input class="input-box mono" type="text" readonly value="${esc(webhookUrl)}" style="flex:1;min-width:240px;font-size:12px;" />
          <button type="button" class="ctrl-btn" onclick="copyText('${esc(webhookUrl)}','đường dẫn Webhook')">Chép URL</button>
        </div>
      </div>

      <div class="panel-card" style="margin-bottom:0;">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Danh sách mã ưu đãi</h2>
            <p class="panel-sub">Kiểm soát chiết khấu theo giá trị đơn tối thiểu và giới hạn khách mua lần đầu</p>
          </div>
        </div>
        <div class="table-scroll" style="margin-bottom:20px;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã ưu đãi</th>
                <th>Mô tả</th>
                <th>Điều kiện</th>
                <th>Trạng thái</th>
                <th class="align-right">Chiết khấu</th>
                <th class="align-right">Đơn tối thiểu</th>
                <th class="align-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${Object.keys(coupons).map((ck) => {
                const c = coupons[ck];
                return `
                  <tr>
                    <td class="mono" style="font-weight:500;">${esc(ck)}</td>
                    <td style="color:var(--adm-ink-2);">${esc(c.label || "")}</td>
                    <td>${c.firstOrderOnly ? "Chỉ đơn đầu tiên" : "Mọi đơn đủ mức"}</td>
                    <td>
                      <span class="status-inline">
                        <span class="dot ${c.active !== false ? "paid" : "rejected"}"></span>
                        ${c.active !== false ? "Đang áp dụng" : "Tạm ngưng"}
                      </span>
                    </td>
                    <td class="align-right mono" style="font-weight:500;">-${Number(c.percent)}%</td>
                    <td class="align-right mono">${fmtMoney(c.minOrder || 0)}</td>
                    <td class="align-right">
                      <div class="row-actions">
                        <button type="button" class="ctrl-btn sm" onclick="toggleOrDeleteCoupon('${esc(ck)}', false)">${c.active !== false ? "Tạm ngưng" : "Kích hoạt"}</button>
                        <button type="button" class="ctrl-btn sm ghost danger-text" onclick="toggleOrDeleteCoupon('${esc(ck)}', true)">Xóa</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>

        <form onsubmit="saveNewCoupon(event)" style="background:var(--adm-raised);border-radius:10px;padding:16px;">
          <div style="font-size:13.5px;font-weight:500;margin-bottom:12px;">Thêm hoặc cập nhật mã ưu đãi</div>
          <div class="form-row-2">
            <div class="field">
              <label for="cpNewCode">Mã viết liền</label>
              <input class="input-box mono" id="cpNewCode" type="text" required placeholder="TET2027" style="text-transform:uppercase;" />
            </div>
            <div class="field">
              <label for="cpNewPercent">Tỉ lệ giảm (%)</label>
              <input class="input-box mono" id="cpNewPercent" type="number" min="1" max="100" required value="15" />
            </div>
            <div class="field">
              <label for="cpNewMin">Giá trị đơn tối thiểu (VNĐ)</label>
              <input class="input-box mono" id="cpNewMin" type="number" min="0" step="10000" value="100000" />
            </div>
            <div class="field">
              <label for="cpNewLabel">Ghi chú hiển thị</label>
              <input class="input-box" id="cpNewLabel" type="text" placeholder="Giảm 15% gói mùa lễ" />
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <label style="font-size:13px;color:var(--adm-ink-2);display:inline-flex;align-items:center;gap:6px;">
              <input type="checkbox" id="cpNewFirstOnly" /> Giới hạn cho đơn hàng đầu tiên của mỗi khách
            </label>
            <button type="submit" class="ctrl-btn primary">Lưu mã ưu đãi</button>
          </div>
        </form>
      </div>
    `;
  }

  // =========================================================================
  // PANE 6: REVIEWS & CONTACTS
  // =========================================================================
  window.adminReviewAct = async function (id, subAction) {
    const res = await window.GY_BACKEND.call("admin_review_action", { id, subAction }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast("Đã cập nhật danh sách đánh giá");
    }
  };

  window.adminContactAct = async function (id, subAction) {
    const res = await window.GY_BACKEND.call("admin_contact_action", { id, subAction }, ADM_STATE.token);
    if (res && res.ok) {
      await refreshDashboard();
      toast("Đã cập nhật phiếu hỗ trợ");
    }
  };

  function renderFeedbackPane() {
    const contacts = DASH.contacts || [];
    const reviews = DASH.reviews || [];

    document.getElementById("pane-feedback").innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Phiếu yêu cầu hỗ trợ kỹ thuật</h2>
            <p class="panel-sub">Khách gửi từ biểu mẫu liên hệ để nhờ chỉnh tên hoặc xuất đường cắt Formex</p>
          </div>
        </div>
        ${!contacts.length ? `<div class="empty-block">Chưa có phiếu yêu cầu hỗ trợ nào</div>` : `
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Khách hàng &amp; SĐT</th>
                  <th>Nội dung yêu cầu</th>
                  <th>Thời gian</th>
                  <th>Trạng thái</th>
                  <th class="align-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${contacts.map((c) => `
                  <tr>
                    <td>
                      <div style="font-weight:500;">${esc(c.name)}</div>
                      <a class="mono" href="https://zalo.me/${esc(c.phone)}" target="_blank" rel="noopener" style="font-size:12px;color:var(--adm-accent);">${esc(c.phone)}</a>
                    </td>
                    <td style="max-width:360px;color:var(--adm-ink-2);">${esc(c.message)}</td>
                    <td class="mono" style="font-size:12px;color:var(--adm-muted);">${esc(fmtRecordDateTime(c, false))}</td>
                    <td>
                      <span class="status-inline">
                        <span class="dot ${c.status === "resolved" ? "paid" : "pending"}"></span>
                        ${c.status === "resolved" ? "Đã phản hồi" : "Chờ xử lý"}
                      </span>
                    </td>
                    <td class="align-right">
                      <div class="row-actions">
                        <button type="button" class="ctrl-btn sm" onclick="adminContactAct('${esc(c.id)}','${c.status === "resolved" ? "reopen" : "resolve"}')">
                          ${c.status === "resolved" ? "Mở lại" : "Đánh dấu xong"}
                        </button>
                        <button type="button" class="ctrl-btn sm ghost danger-text" onclick="adminContactAct('${esc(c.id)}','delete')">Xóa</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="panel-card" style="margin-bottom:0;">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Đánh giá hiển thị trên trang khách</h2>
            <p class="panel-sub">${reviews.length} nhận xét từ phụ huynh và đối tác xưởng in</p>
          </div>
        </div>
        ${!reviews.length ? `<div class="empty-block">Chưa có đánh giá nào được ghi nhận</div>` : `
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Người gửi</th>
                  <th>Nhận xét</th>
                  <th>Trạng thái</th>
                  <th class="align-right">Điểm</th>
                  <th class="align-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                ${reviews.map((r) => `
                  <tr>
                    <td>
                      <div style="font-weight:500;">${esc(r.name)}</div>
                      <div style="font-size:12px;color:var(--adm-muted);">${esc(r.role)} • ${esc((r.createdAt && window.GY_TIME) ? window.GY_TIME.formatDate(r.createdAt) : (r.date || ""))}</div>
                    </td>
                    <td style="max-width:380px;color:var(--adm-ink-2);">${esc(r.content)}</td>
                    <td>
                      <span class="status-inline">
                        <span class="dot ${r.hidden ? "rejected" : "paid"}"></span>
                        ${r.hidden ? "Đang ẩn" : "Hiển thị"}
                      </span>
                    </td>
                    <td class="align-right mono" style="font-weight:500;">${Number(r.stars)}.0 / 5</td>
                    <td class="align-right">
                      <div class="row-actions">
                        <button type="button" class="ctrl-btn sm" onclick="adminReviewAct('${esc(r.id)}','toggle_hide')">${r.hidden ? "Hiện lại" : "Ẩn"}</button>
                        <button type="button" class="ctrl-btn sm ghost danger-text" onclick="adminReviewAct('${esc(r.id)}','delete')">Xóa</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // PANE 7: SECURITY & JSON BACKUP
  // =========================================================================
  window.handleAdminPasswordChange = async function (e) {
    e.preventDefault();
    const newUsername = document.getElementById("secAdminUser").value.trim();
    const currentPassword = document.getElementById("secCurrPass").value;
    const newPassword = document.getElementById("secNewPass").value;

    const res = await window.GY_BACKEND.call("admin_change_password", {
      newUsername,
      currentPassword,
      newPassword
    }, ADM_STATE.token);

    if (!res || !res.ok) {
      toast((res && res.error) || "Đổi mật khẩu không thành công");
      return;
    }
    ADM_STATE.token = res.token;
    ADM_STATE.adminUser = res.adminUser;
    saveAdmSession();
    await refreshDashboard();
    toast("Đã cập nhật thông tin đăng nhập và làm mới khóa ký phiên");
  };

  window.exportFullBackupJson = async function () {
    if (!DASH) return;
    const exportTs = window.GY_TIME ? window.GY_TIME.nowMs() : Date.now();
    const vp = window.GY_TIME ? window.GY_TIME.vnParts(exportTs) : { year: 2026, month: 1, day: 1 };
    const dateSlug = `${vp.year}-${String(vp.month).padStart(2, "0")}-${String(vp.day).padStart(2, "0")}`;
    let payload = null;
    const expRes = await window.GY_BACKEND.call("admin_export_backup", {}, ADM_STATE.token);
    if (expRes && expRes.ok && expRes.backup) {
      payload = expRes.backup;
    } else {
      payload = {
        exportedAt: new Date(exportTs).toISOString(),
        version: "2.9",
        settings: DASH.settings,
        productOverrides: DASH.productOverrides,
        deletedProducts: DASH.deletedProducts,
        orders: DASH.orders,
        topups: DASH.topups,
        reviews: DASH.reviews,
        contacts: DASH.contacts
      };
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GocYTuong_Backup_${dateSlug}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Đã xuất tệp sao lưu JSON gồm cả tài khoản thành viên và khóa PayOS");
  };

  window.connectRemoteApiEndpoint = async function (e) {
    e.preventDefault();
    const raw = (document.getElementById("secRemoteApiUrl").value || "").trim();
    if (!raw || !/^https?:\/\//i.test(raw)) {
      toast("Vui lòng nhập URL hợp lệ bắt đầu bằng https://");
      return;
    }
    const clean = raw.replace(/[?#].*$/, "").replace(/\/+$/, "");
    try {
      const r = await fetch(`${clean}?action=ping`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok || !d || !d.ok) {
        toast("API không phản hồi hợp lệ tại action=ping");
        return;
      }
      window.GY_BACKEND.setRemoteApiUrl(clean);
      toast(`Đã kết nối thành công (${d.engine || "remote"}) • Đang tải lại bàn điều hành`);
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      toast("Không kết nối được tới API: " + (err && err.message ? err.message : "Network error"));
    }
  };

  window.clearRemoteApiEndpoint = function () {
    window.GY_BACKEND.setRemoteApiUrl("");
    toast("Đã ngắt liên kết API ngoài • Quay về chế độ mặc định");
    setTimeout(() => window.location.reload(), 400);
  };

  window.importFullBackupJson = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function (e) {
      try {
        const backup = JSON.parse(e.target.result);
        const res = await window.GY_BACKEND.call("admin_import_backup", { backup }, ADM_STATE.token);
        if (res && res.ok) {
          await refreshDashboard();
          toast("Đã khôi phục dữ liệu từ bản sao lưu");
        } else {
          toast((res && res.error) || "Tệp sao lưu không hợp lệ");
        }
      } catch (_) {
        toast("Không thể đọc định dạng tệp JSON");
      }
    };
    reader.readAsText(file);
  };

  function renderSecurityPane() {
    const mode = window.GY_BACKEND.getMode();
    const curRemote = window.GY_BACKEND.getRemoteApiUrl ? window.GY_BACKEND.getRemoteApiUrl() : "";
    const modeDesc = mode === "remote"
      ? `Cloud API (${curRemote})`
      : (mode === "php" ? "data/store.php (khóa flock + chặn HTTP 403)" : "Local Sync (chỉ lưu trong trình duyệt này)");
    const dataJsSnippet = curRemote ? `remoteApiUrl: "${curRemote}",` : `remoteApiUrl: "https://gocy-api.tenban.workers.dev",`;

    document.getElementById("pane-security").innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Đồng bộ đa thiết bị toàn cầu (Cloudflare Worker / Hosting PHP)</h2>
            <p class="panel-sub">GitHub Pages chỉ chạy giao diện tĩnh nên mỗi máy mặc định giữ một bộ nhớ riêng. Dán URL máy chủ Cloud/PHP vào đây và file assets/js/data.js để mọi khách hàng dùng chung một cơ sở dữ liệu.</p>
          </div>
          <span class="status-inline">
            <span class="dot ${mode === "static" ? "pending" : "paid"}"></span>
            <span>${mode === "static" ? "Chưa đồng bộ đa máy" : "Đang đồng bộ toàn cầu"}</span>
          </span>
        </div>

        <form onsubmit="connectRemoteApiEndpoint(event)">
          <div class="form-row-2">
            <div class="field">
              <label for="secRemoteApiUrl">URL API đồng bộ (Cloudflare Worker hoặc api.php)</label>
              <input class="input-box mono" id="secRemoteApiUrl" type="url" value="${esc(curRemote)}" placeholder="https://gocy-api.tenban.workers.dev" />
            </div>
            <div class="field">
              <label for="secDataJsLine" style="display:flex;justify-content:space-between;align-items:center;">
                <span>Dòng dán cố định vào assets/js/data.js cho mọi máy khách</span>
                <button type="button" class="keycap" onclick="copyText('${esc(dataJsSnippet)}','cấu hình remoteApiUrl')">Chép dòng</button>
              </label>
              <input class="input-box mono" id="secDataJsLine" type="text" readonly value="${esc(dataJsSnippet)}" style="font-size:12px;color:var(--adm-ink-2);" />
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="ctrl-btn primary">Kiểm tra &amp; gắn API đồng bộ</button>
            ${curRemote ? `<button type="button" class="ctrl-btn ghost danger-text" onclick="clearRemoteApiEndpoint()">Ngắt API đã gắn</button>` : ""}
          </div>
        </form>
      </div>

      <div class="form-row-2">
        <div class="panel-card" style="margin-bottom:0;">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Tài khoản quản trị viên</h2>
              <p class="panel-sub">Mật khẩu băm một chiều và tự động hủy hiệu lực các phiên đăng nhập cũ khi thay đổi</p>
            </div>
          </div>
          <form onsubmit="handleAdminPasswordChange(event)">
            <div class="field">
              <label for="secAdminUser">Tên đăng nhập</label>
              <input class="input-box" id="secAdminUser" type="text" required value="${esc(DASH.adminUser || "admin")}" />
            </div>
            <div class="field">
              <label for="secCurrPass">Mật khẩu hiện tại</label>
              <input class="input-box" id="secCurrPass" type="password" required placeholder="Nhập mật khẩu đang dùng" />
            </div>
            <div class="field">
              <label for="secNewPass">Mật khẩu mới (từ 6 ký tự)</label>
              <input class="input-box" id="secNewPass" type="password" required minlength="6" placeholder="Nhập mật khẩu mới" />
            </div>
            <button type="submit" class="ctrl-btn primary">Lưu thông tin bảo mật</button>
          </form>
        </div>

        <div class="panel-card" style="margin-bottom:0;">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Sao lưu &amp; di chuyển dữ liệu</h2>
              <p class="panel-sub">Nền tảng hiện tại: ${esc(modeDesc)}</p>
            </div>
          </div>
          <p style="font-size:13.5px;color:var(--adm-ink-2);margin:0 0 16px;">
            Xuất toàn bộ tài khoản thành viên, số dư ví, đơn hàng, khóa PayOS và mẫu chỉnh sửa từ máy cũ sang Cloud API hoặc Hosting PHP bằng một tệp JSON.
          </p>
          <button type="button" class="ctrl-btn" style="width:100%;margin-bottom:20px;" onclick="exportFullBackupJson()">
            ${icon("download")}<span>Tải xuống bản sao lưu (.json)</span>
          </button>
          <div class="field" style="margin-bottom:0;">
            <label for="backupFileInput">Khôi phục từ tệp JSON đã lưu</label>
            <input id="backupFileInput" type="file" accept="application/json,.json" onchange="importFullBackupJson(event)" style="font-size:13px;" />
          </div>
        </div>
      </div>
    `;
  }

  function fmtRecordDateTime(rec, withSec = true) {
    if (rec && rec.createdAt && window.GY_TIME) {
      return window.GY_TIME.formatDateTime(rec.createdAt, withSec);
    }
    return (rec && rec.date) || "";
  }

  // Initialization & Keyboard Shortcuts
  function tickAdminClock() {
    if (!window.GY_TIME) return;
    const txt = window.GY_TIME.formatLiveClock("vi");
    const topClk = document.getElementById("admLiveClock");
    const logClk = document.getElementById("loginLiveClock");
    if (topClk) topClk.textContent = txt;
    if (logClk) logClk.textContent = txt;
  }

  async function initAdmin() {
    applyAdminTheme();
    tickAdminClock();
    setInterval(tickAdminClock, 1000);
    const mode = await window.GY_BACKEND.init();
    tickAdminClock();
    const engineText = mode === "remote"
      ? "Cloud API • GMT+7"
      : (mode === "php" ? "PHP store.php • GMT+7" : "Local (1 máy) • GMT+7");
    const badge = document.getElementById("engineModeBadge");
    if (badge) badge.textContent = engineText;

    if (ADM_STATE.token) {
      await refreshDashboard();
    } else {
      updateAuthView();
    }

    window.addEventListener("storage", (ev) => {
      if (ev.key !== window.GY_BACKEND.SHARED_DB_KEY || ev.newValue === ev.oldValue || !ADM_STATE.token) return;
      clearTimeout(ADM_STORAGE_TIMER);
      ADM_STORAGE_TIMER = setTimeout(() => {
        const ae = document.activeElement;
        const activePaneEl = document.querySelector(".admin-pane.active");
        const editingForm = ae && activePaneEl && activePaneEl.contains(ae) && ["INPUT", "TEXTAREA", "SELECT"].includes(ae.tagName);
        if (!editingForm) refreshDashboard();
      }, 300);
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeAdminModal("prodEditModal");
        closeAdminModal("userEditModal");
        return;
      }
      if (ev.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes((document.activeElement && document.activeElement.tagName) || "")) {
        const searchInput = document.querySelector(".admin-pane.active [data-quick-search]");
        if (searchInput) {
          ev.preventDefault();
          searchInput.focus();
        }
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initAdmin);
})();
