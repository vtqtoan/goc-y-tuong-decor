/* ==========================================================================
   Góc Ý Tưởng Backdrop & Decor v2.1 — Unified Dual-Mode Backend Adapter
   - Mode 1 ("php"): Kết nối trực tiếp api.php (ByetHost / cPanel / XAMPP / VPS)
   - Mode 2 ("static"): Fallback đồng bộ qua localStorage khi chạy Netlify / python http.server
   Đảm bảo index.html và admin.html hoạt động 100% khớp nghiệp vụ ở cả 2 môi trường.
   ========================================================================== */

(function () {
  const SHARED_DB_KEY = "gy_v22_shared_db";
  const LEGACY_DB_KEY = "gy_v21_shared_db";
  const REMOTE_API_KEY = "gy_v28_remote_api";
  const VN_TZ_OFFSET_MS = 7 * 3600 * 1000; // Asia/Ho_Chi_Minh (UTC+7, no DST)
  let ENGINE_MODE = "probing"; // "remote" | "php" | "static"
  let ACTIVE_API_ENDPOINT = "";
  let INIT_PROMISE = null;
  let CLOCK_OFFSET_MS = 0;
  let CLOCK_SYNCED = false;

  function normalizeRemoteApiUrl(raw) {
    const s = String(raw || "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
    if (!s || !/^https?:\/\//i.test(s)) return "";
    return s;
  }

  function getConfiguredRemoteApiUrl() {
    try {
      if (typeof window !== "undefined" && window.location && window.location.search) {
        const sp = new URLSearchParams(window.location.search);
        if (sp.has("api")) {
          const fromQuery = normalizeRemoteApiUrl(sp.get("api"));
          if (fromQuery) localStorage.setItem(REMOTE_API_KEY, fromQuery);
          else localStorage.removeItem(REMOTE_API_KEY);
        }
      }
      const saved = normalizeRemoteApiUrl(localStorage.getItem(REMOTE_API_KEY));
      if (saved) return saved;
    } catch (_) {}
    const cfgUrl = typeof window !== "undefined" && window.GY_CONFIG ? normalizeRemoteApiUrl(window.GY_CONFIG.remoteApiUrl) : "";
    return cfgUrl;
  }

  function setRemoteApiUrl(url) {
    const clean = normalizeRemoteApiUrl(url);
    try {
      if (clean) localStorage.setItem(REMOTE_API_KEY, clean);
      else localStorage.removeItem(REMOTE_API_KEY);
    } catch (_) {}
    return clean;
  }

  function getWebhookBaseUrl() {
    if (ENGINE_MODE === "remote" && ACTIVE_API_ENDPOINT) return ACTIVE_API_ENDPOINT;
    if (typeof window !== "undefined" && window.location) {
      return `${window.location.origin}${window.location.pathname.replace(/\/[^/]*$/, "/")}api.php`;
    }
    return "api.php";
  }

  const WEEKDAYS_VI = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function nowMs() {
    return Date.now() + CLOCK_OFFSET_MS;
  }

  function toEpochMs(input) {
    if (typeof input === "number" && isFinite(input)) return input;
    if (input instanceof Date) return input.getTime();
    if (typeof input === "string" && input.trim()) {
      const parsed = Date.parse(input);
      if (!isNaN(parsed)) return parsed;
    }
    return nowMs();
  }

  function vnParts(msOrIso) {
    const ms = toEpochMs(msOrIso);
    const d = new Date(ms + VN_TZ_OFFSET_MS);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      weekday: d.getUTCDay(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      second: d.getUTCSeconds()
    };
  }

  function formatVnDateTime(msOrIso, withSeconds = true) {
    const p = vnParts(msOrIso);
    const dStr = `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
    const tStr = withSeconds
      ? `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`
      : `${pad2(p.hour)}:${pad2(p.minute)}`;
    return `${dStr} • ${tStr}`;
  }

  function formatVnDate(msOrIso) {
    const p = vnParts(msOrIso);
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
  }

  function formatVnDayMonth(msOrIso) {
    const p = vnParts(msOrIso);
    return `${pad2(p.day)}/${pad2(p.month)}`;
  }

  function formatVnLiveClock(lang = "vi") {
    const p = vnParts(nowMs());
    const wd = lang === "en" ? WEEKDAYS_EN[p.weekday] : WEEKDAYS_VI[p.weekday];
    return `${wd}, ${pad2(p.day)}/${pad2(p.month)}/${p.year} • ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)} GMT+7`;
  }

  function isSupportOnlineNow() {
    const p = vnParts(nowMs());
    const mins = p.hour * 60 + p.minute;
    return mins >= 8 * 60 && mins <= 22 * 60 + 30;
  }

  function updateClockOffsetFromServer(serverMs) {
    if (typeof serverMs === "number" && isFinite(serverMs) && serverMs > 1700000000000) {
      CLOCK_OFFSET_MS = serverMs - Date.now();
      CLOCK_SYNCED = true;
    }
  }

  function updateClockOffsetFromHeader(res) {
    if (!res || !res.headers) return;
    const hdr = res.headers.get("date");
    if (hdr) {
      const parsed = Date.parse(hdr);
      if (!isNaN(parsed)) {
        updateClockOffsetFromServer(parsed);
      }
    }
  }

  function hydrateReviewsDates(reviews) {
    const baseNow = nowMs();
    return (reviews || []).map((r) => {
      const copy = Object.assign({}, r);
      if (!copy.createdAt && typeof copy.daysAgo === "number") {
        const ts = baseNow - copy.daysAgo * 86400 * 1000;
        copy.createdAt = new Date(ts).toISOString();
        copy.date = formatVnDate(ts);
      } else if (copy.createdAt) {
        copy.date = formatVnDate(copy.createdAt);
      }
      return copy;
    });
  }

  function randHex(len) {
    const arr = new Uint8Array(Math.ceil(len / 2));
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("").slice(0, len).toUpperCase();
  }

  async function sha256Salted(text) {
    const raw = "GYT_V21_SALT::" + String(text || "");
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
      return "sha256$" + Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
    }
    // Fallback deterministic DJB2-x2 hash for non-secure file:// contexts
    let h1 = 5381, h2 = 52711;
    for (let i = 0; i < raw.length; i++) {
      const c = raw.charCodeAt(i);
      h1 = (h1 * 33) ^ c;
      h2 = (h2 * 33) ^ (c + i);
    }
    return "djb2$" + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }

  async function hmacSha256Hex(message, secretKey) {
    if (window.crypto && window.crypto.subtle) {
      const enc = new TextEncoder();
      const cryptoKey = await window.crypto.subtle.importKey(
        "raw",
        enc.encode(String(secretKey || "")),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      );
      const sig = await window.crypto.subtle.sign("HMAC", cryptoKey, enc.encode(String(message || "")));
      return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return (await sha256Salted(String(secretKey) + "::" + String(message))).replace(/^[a-z0-9]+\$/, "");
  }

  function isPayosReady(settings) {
    const p = settings && settings.payos;
    const hasKeys = !!(p && p.clientId && p.apiKey && p.checksumKey);
    return hasKeys && (p.enabled !== false);
  }

  function resolveClientIndexUrl(inputOriginUrl) {
    let raw = String(inputOriginUrl || "").trim();
    if (!raw && typeof window !== "undefined" && window.location && /^https?:/i.test(window.location.href)) {
      raw = window.location.href;
    }
    if (!raw || !/^https?:/i.test(raw)) {
      return "https://gocytuong.vn/index.html";
    }
    try {
      const u = new URL(raw);
      let p = u.pathname || "/";
      if (!p.endsWith("/") && !/\.[a-z0-9]+$/i.test(p)) {
        p += "/";
      }
      u.pathname = p;
      u.search = "";
      u.hash = "";
      return new URL("index.html", u.href).href;
    } catch (_) {
      return "https://gocytuong.vn/index.html";
    }
  }

  async function payosCreateLinkLocal(payosCfg, orderInt, amount, description, returnUrl, cancelUrl) {
    const amt = Math.round(Number(amount) || 0);
    const oid = Math.round(Number(orderInt) || 0);
    const descClean = String(description || ("GYT " + oid)).replace(/[^A-Za-z0-9 ]/g, "").slice(0, 25);
    const signStr = `amount=${amt}&cancelUrl=${cancelUrl}&description=${descClean}&orderCode=${oid}&returnUrl=${returnUrl}`;
    const signature = await hmacSha256Hex(signStr, payosCfg.checksumKey.trim());

    const expUnix = Math.floor(nowMs() / 1000) + 900; // Giới hạn thanh toán 15 phút
    try {
      const poResp = await fetch("https://api-merchant.payos.vn/v2/payment-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": payosCfg.clientId.trim(),
          "x-api-key": payosCfg.apiKey.trim()
        },
        body: JSON.stringify({
          orderCode: oid,
          amount: amt,
          description: descClean,
          cancelUrl,
          returnUrl,
          expiredAt: expUnix,
          signature
        })
      });
      const poJson = await poResp.json();
      if (!poJson || poJson.code !== "00" || !poJson.data) {
        return { ok: false, error: (poJson && poJson.desc) ? `${poJson.desc} (code ${poJson.code || "?"})` : "PayOS từ chối tạo mã thanh toán" };
      }
      const d = poJson.data;
      const qrCodeRaw = d.qrCode || "";
      const qrImageUrl = qrCodeRaw
        ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(qrCodeRaw)}`
        : (d.accountNumber
          ? `https://img.vietqr.io/image/${encodeURIComponent(d.bin || "970422")}-${encodeURIComponent(d.accountNumber)}-compact2.png?amount=${amt}&addInfo=${encodeURIComponent(d.description || descClean)}&accountName=${encodeURIComponent(d.accountName || "")}`
          : "");
      return {
        ok: true,
        data: {
          orderInt: oid,
          paymentLinkId: d.paymentLinkId || "",
          checkoutUrl: d.checkoutUrl || "",
          qrCodeRaw,
          qrImageUrl,
          bin: d.bin || "970422",
          accountNumber: d.accountNumber || "",
          accountName: d.accountName || "",
          description: d.description || descClean,
          amount: amt,
          expiredAtUnix: expUnix,
          expiresAt: new Date(expUnix * 1000).toISOString()
        }
      };
    } catch (err) {
      return { ok: false, error: "Không kết nối được tới máy chủ PayOS: " + (err && err.message ? err.message : "Network error") };
    }
  }

  async function payosFetchStatusLocal(payosCfg, orderInt) {
    if (!orderInt || !payosCfg || !payosCfg.clientId || !payosCfg.apiKey) return null;
    try {
      const resp = await fetch(`https://api-merchant.payos.vn/v2/payment-requests/${encodeURIComponent(orderInt)}`, {
        method: "GET",
        headers: {
          "x-client-id": payosCfg.clientId.trim(),
          "x-api-key": payosCfg.apiKey.trim()
        }
      });
      const data = await resp.json();
      if (data && data.code === "00" && data.data && data.data.status) {
        return String(data.data.status).toUpperCase();
      }
    } catch (_) {}
    return null;
  }

  async function payosCancelLinkLocal(payosCfg, orderInt, reason) {
    if (!orderInt || !payosCfg || !payosCfg.clientId || !payosCfg.apiKey) return null;
    try {
      const resp = await fetch(`https://api-merchant.payos.vn/v2/payment-requests/${encodeURIComponent(orderInt)}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": payosCfg.clientId.trim(),
          "x-api-key": payosCfg.apiKey.trim()
        },
        body: JSON.stringify({ cancellationReason: String(reason || "Khách hàng hủy thanh toán") })
      });
      return await resp.json();
    } catch (_) {
      return null;
    }
  }

  function isPayosTimedOut(rec) {
    if (!rec || rec.status !== "pending") return false;
    const po = rec.payos;
    let expMs = po && po.expiredAtUnix
      ? Number(po.expiredAtUnix) * 1000
      : (po && po.expiresAt ? (Date.parse(po.expiresAt) || 0) : 0);
    if (!expMs && (po || rec.paymentChannel === "payos" || rec.method === "PayOS") && rec.createdAt) {
      const cMs = Date.parse(rec.createdAt) || 0;
      if (cMs > 0) expMs = cMs + 15 * 60 * 1000;
    }
    return !!(expMs && nowMs() >= expMs);
  }

  async function payosSyncPendingTopupsLocal(db, username) {
    const poReady = isPayosReady(db.settings);
    let changed = false;
    for (const tp of (db.topups || [])) {
      if (tp.status === "pending" && tp.username === username) {
        let remoteSt = null;
        if (poReady && tp.payosOrderInt) {
          remoteSt = await payosFetchStatusLocal(db.settings.payos, tp.payosOrderInt);
        }
        if (remoteSt === "PAID") {
          tp.status = "approved";
          tp.approvedAt = new Date(nowMs()).toISOString();
          tp.approvedBy = "payos_api_poll";
          if (db.users[username]) {
            db.users[username].balance = (Number(db.users[username].balance) || 0) + (Number(tp.credit) || 0);
          }
          changed = true;
        } else if (remoteSt === "CANCELLED" || remoteSt === "EXPIRED" || isPayosTimedOut(tp)) {
          tp.status = "rejected";
          tp.rejectReason = remoteSt === "CANCELLED" ? "Đã hủy trên PayOS" : "Hết hạn thanh toán 15 phút";
          changed = true;
        }
      }
    }
    if (changed) saveLocalDb(db);
    return changed;
  }

  async function createDefaultLocalDb() {
    const cfg = window.GY_CONFIG || {};
    const baseNow = nowMs();
    const tOrd1 = baseNow - 18 * 60 * 1000;
    const tOrd2 = baseNow - 5 * 3600 * 1000 - 14 * 60 * 1000;
    const tOrd3 = baseNow - 27 * 3600 * 1000 - 32 * 60 * 1000;
    const tTp1 = baseNow - 26 * 60 * 1000;
    const tTp2 = baseNow - 19 * 3600 * 1000 - 10 * 60 * 1000;
    const tCt1 = baseNow - 3 * 3600 * 1000 - 22 * 60 * 1000;

    return {
      meta: {
        version: "2.2",
        secret: randHex(32),
        createdAt: new Date(baseNow).toISOString()
      },
      admin: {
        username: "admin",
        passHash: await sha256Salted("Admin@2026")
      },
      settings: {
        paymentMode: cfg.paymentMode || "manual_review",
        webhookSecret: "gyt_wh_" + randHex(10).toLowerCase(),
        payos: {
          enabled: false,
          clientId: "",
          apiKey: "",
          checksumKey: ""
        },
        bank: JSON.parse(JSON.stringify(cfg.bank || {
          code: "MB",
          name: "MB Bank (Ngân hàng Quân Đội)",
          accountNo: "0336676216",
          accountName: "TRAN THI HANH NGUYEN",
          qrImage: "assets/images/qr_mb_0336676216.png"
        })),
        coupons: JSON.parse(JSON.stringify(cfg.coupons || {
          THANHVIENMOI: { percent: 10, minOrder: 0, firstOrderOnly: true, active: true, label: "Giảm 10% đơn đầu tiên" },
          B2B15: { percent: 15, minOrder: 200000, firstOrderOnly: false, active: true, label: "Giảm 15% đơn B2B/Combo từ 200.000đ" }
        })),
        topupTiers: JSON.parse(JSON.stringify(cfg.topupTiers || [
          { amount: 50000, bonusPercent: 0, label: "Nạp 50.000 đ" },
          { amount: 100000, bonusPercent: 0, label: "Nạp 100.000 đ" },
          { amount: 200000, bonusPercent: 0, label: "Nạp 200.000 đ" },
          { amount: 500000, bonusPercent: 0, label: "Nạp 500.000 đ" }
        ]))
      },
      productOverrides: {},
      deletedProducts: [],
      orders: [
        {
          orderCode: "QR-7D4E19",
          date: formatVnDateTime(tOrd1),
          createdAt: new Date(tOrd1).toISOString(),
          status: "pending",
          method: "PayOS",
          paymentChannel: "payos",
          username: null,
          customerName: "Chị Minh Thư",
          customerContact: "0908412689",
          transferRef: "FT263519082",
          memo: "GYT QR-7D4E19",
          coupon: "THANHVIENMOI",
          subtotal: 99000,
          discount: 9900,
          totalPaid: 89100,
          activationPin: "K8M4P2",
          items: [
            { id: "GY-001", title: "Backdrop Thôi Nôi Phong Cách Hàn Quốc Tone Pastel Hồng Vàng", tier: "b2b", tierLabel: "PSD / AI CMYK 300 DPI", price: 99000 }
          ]
        },
        {
          orderCode: "WL-5A9C04",
          date: formatVnDateTime(tOrd2),
          createdAt: new Date(tOrd2).toISOString(),
          status: "paid",
          method: "Ví tài khoản",
          paymentChannel: "wallet",
          username: "xuongin_quanghuy",
          customerName: "Xưởng In Quang Huy",
          customerContact: "xuongin_quanghuy",
          transferRef: "",
          memo: "GYT WL-5A9C04",
          coupon: "B2B15",
          subtotal: 249000,
          discount: 37350,
          totalPaid: 211650,
          activationPin: "H3N9Q1",
          items: [
            { id: "GY-CB-01", title: "Combo 5 Mẫu Thôi Nôi Pastel Hàn Quốc (Tiết Kiệm 45%)", tier: "combo", tierLabel: "Gói Combo PSD + Canva", price: 249000 }
          ]
        },
        {
          orderCode: "QR-3B8F22",
          date: formatVnDateTime(tOrd3),
          createdAt: new Date(tOrd3).toISOString(),
          status: "paid",
          method: "PayOS",
          paymentChannel: "payos",
          username: null,
          customerName: "Chị Lan Phương",
          customerContact: "0937625140",
          transferRef: "MBVCB.774120",
          memo: "GYT QR-3B8F22",
          coupon: "THANHVIENMOI",
          subtotal: 49000,
          discount: 4900,
          totalPaid: 44100,
          activationPin: "R6T2W9",
          items: [
            { id: "GY-003", title: "Backdrop Khu Vườn Bướm Hồng Pastel Dành Cho Bé Gái", tier: "b2c", tierLabel: "Canva + JPG 300 DPI", price: 49000 }
          ]
        }
      ],
      topups: [
        {
          topupCode: "TP-9C2F18",
          username: "studio_hoanganh",
          date: formatVnDateTime(tTp1),
          createdAt: new Date(tTp1).toISOString(),
          paid: 200000,
          bonusPercent: 0,
          credit: 200000,
          memo: "NAPVI TP-9C2F18",
          transferRef: "VCB.9182734",
          status: "pending"
        },
        {
          topupCode: "TP-4E1A07",
          username: "xuongin_quanghuy",
          date: formatVnDateTime(tTp2),
          createdAt: new Date(tTp2).toISOString(),
          paid: 500000,
          bonusPercent: 0,
          credit: 500000,
          memo: "NAPVI TP-4E1A07",
          transferRef: "MB.6629104",
          status: "approved"
        }
      ],
      users: {
        xuongin_quanghuy: {
          username: "xuongin_quanghuy",
          passHash: await sha256Salted("QuangHuy@2026"),
          recoveryHash: await sha256Salted("2468"),
          balance: 363350,
          locked: false,
          created_at: new Date(baseNow - 5 * 86400 * 1000).toISOString()
        },
        studio_hoanganh: {
          username: "studio_hoanganh",
          passHash: await sha256Salted("HoangAnh@2026"),
          recoveryHash: await sha256Salted("1357"),
          balance: 95000,
          locked: false,
          created_at: new Date(baseNow - 3 * 86400 * 1000).toISOString()
        }
      },
      reviews: hydrateReviewsDates(window.GY_DEFAULT_REVIEWS || []),
      contacts: [
        {
          id: "ct-seed-1",
          name: "Anh Tuấn (Tiệm In Tuấn Phát)",
          phone: "0918452310",
          message: "Nhờ kỹ thuật kiểm tra giúp đường cắt bế Formex của bộ Combo Safari GY-CB-02 trên Corel X7",
          createdAt: new Date(tCt1).toISOString(),
          date: formatVnDateTime(tCt1, false),
          status: "new"
        }
      ]
    };
  }

  async function loadLocalDb() {
    const cfg = window.GY_CONFIG || {};
    try {
      const raw = localStorage.getItem(SHARED_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.admin && parsed.settings) {
          let dbDirty = false;
          if (!parsed.settings.payos) {
            parsed.settings.payos = { enabled: false, clientId: "", apiKey: "", checksumKey: "" };
            dbDirty = true;
          }
          // Auto-enable PayOS if all 3 keys were already entered on Admin
          const po = parsed.settings.payos;
          if (po.clientId && po.apiKey && po.checksumKey && !po.enabled) {
            po.enabled = true;
            dbDirty = true;
          }
          // Migrate old B2B labels & topup tiers to standard wallet only when changed
          if (cfg && cfg.topupTiers) {
            const nextTiersJson = JSON.stringify(cfg.topupTiers);
            if (JSON.stringify(parsed.settings.topupTiers || []) !== nextTiersJson) {
              parsed.settings.topupTiers = JSON.parse(nextTiersJson);
              dbDirty = true;
            }
          }
          Object.values(parsed.users || {}).forEach((u) => {
            if (u && /B2B/i.test(String(u.roleName || ""))) {
              u.roleName = "Ví tài khoản";
              dbDirty = true;
            }
          });
          (parsed.orders || []).forEach((o) => {
            if (o.method === "Ví thành viên B2B") { o.method = "Ví tài khoản"; dbDirty = true; }
            if (o.createdAt) {
              const nd = formatVnDateTime(o.createdAt);
              if (o.date !== nd) { o.date = nd; dbDirty = true; }
            }
          });
          (parsed.topups || []).forEach((t) => {
            if (t.createdAt) {
              const nd = formatVnDateTime(t.createdAt);
              if (t.date !== nd) { t.date = nd; dbDirty = true; }
            }
          });
          (parsed.contacts || []).forEach((c) => {
            if (c.createdAt) {
              const nd = formatVnDateTime(c.createdAt, false);
              if (c.date !== nd) { c.date = nd; dbDirty = true; }
            }
          });
          const beforeRev = JSON.stringify(parsed.reviews || []);
          parsed.reviews = hydrateReviewsDates(parsed.reviews || []);
          if (JSON.stringify(parsed.reviews) !== beforeRev) dbDirty = true;
          if (dbDirty) saveLocalDb(parsed);
          return parsed;
        }
      }
    } catch (_) {}
    const fresh = await createDefaultLocalDb();
    // Preserve custom settings/PayOS keys/productOverrides from v2.1 if present
    try {
      const oldRaw = localStorage.getItem(LEGACY_DB_KEY);
      if (oldRaw) {
        const oldDb = JSON.parse(oldRaw);
        if (oldDb && oldDb.settings) {
          fresh.settings = Object.assign({}, fresh.settings, oldDb.settings);
          if (!fresh.settings.payos) fresh.settings.payos = { enabled: false, clientId: "", apiKey: "", checksumKey: "" };
          const lpo = fresh.settings.payos;
          if (lpo.clientId && lpo.apiKey && lpo.checksumKey) lpo.enabled = true;
        }
        if (oldDb && oldDb.productOverrides) fresh.productOverrides = oldDb.productOverrides;
        if (oldDb && Array.isArray(oldDb.deletedProducts)) fresh.deletedProducts = oldDb.deletedProducts;
      }
    } catch (_) {}
    saveLocalDb(fresh);
    return fresh;
  }

  function saveLocalDb(db) {
    try {
      const nextJson = JSON.stringify(db);
      if (localStorage.getItem(SHARED_DB_KEY) === nextJson) return;
      localStorage.setItem(SHARED_DB_KEY, nextJson);
    } catch (_) {}
  }

  async function issueLocalToken(sub, role, secret) {
    const exp = Math.floor(nowMs() / 1000) + 86400 * 7;
    const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ sub, role, exp }))));
    const sig = await sha256Salted(payload + "." + secret);
    return payload + "." + sig;
  }

  async function verifyLocalToken(token, secret) {
    if (!token || typeof token !== "string" || !token.includes(".")) return null;
    const idx = token.indexOf(".");
    const pStr = token.slice(0, idx);
    const sig = token.slice(idx + 1);
    const expected = await sha256Salted(pStr + "." + secret);
    if (sig !== expected) return null;
    try {
      const claims = JSON.parse(decodeURIComponent(escape(atob(pStr))));
      if (!claims || !claims.exp || claims.exp < Math.floor(nowMs() / 1000)) return null;
      return claims;
    } catch (_) {
      return null;
    }
  }

  function buildItemDelivery(item, overrides) {
    const id = item.id || "";
    const tier = item.tier || "b2c";
    const ov = (overrides && overrides[id]) || {};
    const b2c = ov.deliveryB2C || {};
    const b2b = ov.deliveryB2B || {};
    const defCanva = "https://www.canva.com/templates/?query=" + encodeURIComponent(id + " backdrop party");
    const defDrive = "https://drive.google.com/drive/u/0/search?q=" + encodeURIComponent(id + "_CMYK_300DPI");

    if (tier === "b2b" || tier === "combo") {
      return {
        canvaUrl: b2b.canvaUrl || b2c.canvaUrl || defCanva,
        psdAiUrl: b2b.psdAiUrl || defDrive,
        fontPackUrl: b2b.fontPackUrl || "",
        note: b2b.note || "Gói Xưởng In B2B: PSD tách layer CMYK 300 DPI + Vector AI/CDR + Bộ Font Việt hóa."
      };
    }
    return {
      canvaUrl: b2c.canvaUrl || defCanva,
      jpgHighResUrl: b2c.jpgHighResUrl || "",
      note: b2c.note || "Gói Gia Đình B2C: Mở link Canva đổi tên bé trên điện thoại + Xuất PDF Print 300 DPI."
    };
  }

  function formatOrderForClient(order, overrides) {
    const copy = JSON.parse(JSON.stringify(order));
    delete copy.activationPin;
    if (copy.status === "paid") {
      copy.items = (copy.items || []).map((it) => {
        if (!it.delivery) it.delivery = buildItemDelivery(it, overrides);
        return it;
      });
    } else {
      copy.items = (copy.items || []).map((it) => {
        delete it.delivery;
        return it;
      });
    }
    return copy;
  }

  function hasPriorPaidOrder(db, username, contact) {
    const cNorm = String(contact || "").trim().toLowerCase();
    return (db.orders || []).some((o) => {
      if (o.status !== "paid" || Number(o.totalPaid) <= 0) return false;
      if (username && o.username && o.username.toLowerCase() === username.toLowerCase()) return true;
      if (cNorm && o.customerContact && String(o.customerContact).trim().toLowerCase() === cNorm) return true;
      return false;
    });
  }

  async function handleStaticCall(action, input, token) {
    const db = await loadLocalDb();
    const secret = db.meta.secret;
    const nowVi = () => formatVnDateTime(nowMs());
    const nowIso = () => new Date(nowMs()).toISOString();

    switch (action) {
      case "ping":
        return { ok: true, engine: "static-local-sync", version: "2.1" };

      case "public_config": {
        const safeOverrides = {};
        Object.keys(db.productOverrides || {}).forEach((pid) => {
          const copy = JSON.parse(JSON.stringify(db.productOverrides[pid]));
          if (!copy.isFree) {
            delete copy.deliveryB2C;
            delete copy.deliveryB2B;
          }
          safeOverrides[pid] = copy;
        });
        const pubSettings = JSON.parse(JSON.stringify(db.settings));
        pubSettings.payosEnabled = isPayosReady(db.settings);
        delete pubSettings.webhookSecret;
        delete pubSettings.payos;
        return {
          ok: true,
          settings: pubSettings,
          productOverrides: safeOverrides,
          deletedProducts: db.deletedProducts || [],
          reviews: (db.reviews || []).filter((r) => !r.hidden)
        };
      }

      case "auth_register": {
        const username = String(input.username || "").trim().toLowerCase();
        const pass = String(input.password || "");
        const pin = String(input.recoveryPin || "").trim();
        if (!/^[a-z0-9_@.\-]{3,40}$/.test(username)) {
          return { ok: false, error: "Tên tài khoản / SĐT cần từ 3–40 ký tự (chữ, số, dấu gạch dưới)." };
        }
        if (pass.length < 4) return { ok: false, error: "Mật khẩu cần tối thiểu 4 ký tự." };
        if (pin.length < 4) return { ok: false, error: "Mã PIN khôi phục cần tối thiểu 4 ký tự (dùng khi quên mật khẩu)." };
        if (db.users[username]) return { ok: false, error: "Tài khoản này đã tồn tại, vui lòng chuyển sang Đăng nhập." };

        db.users[username] = {
          username,
          passHash: await sha256Salted(pass),
          recoveryHash: await sha256Salted(pin),
          balance: 0,
          locked: false,
          created_at: nowIso()
        };
        saveLocalDb(db);
        const tk = await issueLocalToken(username, "user", secret);
        return { ok: true, token: tk, user: { username, balance: 0, orders: [], topups: [] } };
      }

      case "auth_login": {
        const username = String(input.username || "").trim().toLowerCase();
        const pass = String(input.password || "");
        const u = db.users[username];
        if (!u) return { ok: false, error: "Không tìm thấy tài khoản này. Hãy đăng ký tài khoản mới!" };
        if (u.locked) return { ok: false, error: "Tài khoản đang tạm khóa. Vui lòng liên hệ Zalo hỗ trợ." };
        if ((await sha256Salted(pass)) !== u.passHash) return { ok: false, error: "Mật khẩu chưa chính xác." };

        await payosSyncPendingTopupsLocal(db, username);
        const uNow = db.users[username];
        const orders = db.orders.filter((o) => o.username === username).map((o) => formatOrderForClient(o, db.productOverrides));
        const topups = db.topups.filter((t) => t.username === username);
        const tk = await issueLocalToken(username, "user", secret);
        return { ok: true, token: tk, user: { username, balance: Number(uNow.balance) || 0, orders, topups } };
      }

      case "auth_reset_password": {
        const username = String(input.username || "").trim().toLowerCase();
        const pin = String(input.recoveryPin || "").trim();
        const newPass = String(input.newPassword || "");
        const u = db.users[username];
        if (!u) return { ok: false, error: "Không tìm thấy tài khoản này." };
        if (newPass.length < 4) return { ok: false, error: "Mật khẩu mới cần tối thiểu 4 ký tự." };
        if ((await sha256Salted(pin)) !== u.recoveryHash) {
          return { ok: false, error: "Mã PIN khôi phục không đúng. Nếu quên mã PIN, hãy nhắn Zalo 0336676216 để Admin cấp lại." };
        }
        u.passHash = await sha256Salted(newPass);
        saveLocalDb(db);
        return { ok: true };
      }

      case "user_me": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "user" || !db.users[claims.sub]) {
          return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
        }
        const u = db.users[claims.sub];
        await payosSyncPendingTopupsLocal(db, u.username);
        const orders = db.orders.filter((o) => o.username === u.username).map((o) => formatOrderForClient(o, db.productOverrides));
        const topups = db.topups.filter((t) => t.username === u.username);
        return { ok: true, user: { username: u.username, balance: Number(u.balance) || 0, orders, topups } };
      }

      case "create_order": {
        const claims = await verifyLocalToken(token, secret);
        const username = (claims && claims.role === "user" && db.users[claims.sub]) ? claims.sub : null;
        const rawItems = Array.isArray(input.items) ? input.items : [];
        if (!rawItems.length) return { ok: false, error: "Danh sách sản phẩm trống." };

        const method = String(input.method || "guest_qr");
        const couponCode = String(input.coupon || "").trim().toUpperCase();
        let customerContact = String(input.customerContact || "").trim();
        const customerName = String(input.customerName || "").trim();
        const transferRef = String(input.transferRef || "").trim();

        const catalog = mergeCatalog(window.GY_PRODUCTS || [], db.productOverrides, db.deletedProducts, true);
        let subtotal = 0;
        const items = rawItems.map((ri) => {
          const p = catalog.find((x) => x.id === ri.id);
          const tier = ri.tier || "b2c";
          let price = Math.max(0, Number(ri.price) || 0);
          let title = ri.title || ri.id;
          if (p) {
            title = p.title;
            if (p.isFree) price = 0;
            else if (p.isCombo) price = Number(p.priceB2B) || 0;
            else if (tier === "b2b") price = Number(p.priceB2B) || 0;
            else price = Number(p.priceB2C) || 0;
          }
          subtotal += price;
          return { id: ri.id, title, tier, tierLabel: ri.tierLabel || tier, price };
        });

        let discount = 0;
        let appliedCoupon = "";
        if (couponCode && db.settings.coupons && db.settings.coupons[couponCode]) {
          const cp = db.settings.coupons[couponCode];
          if (cp.active !== false && subtotal >= Number(cp.minOrder || 0)) {
            if (cp.firstOrderOnly && hasPriorPaidOrder(db, username, customerContact)) {
              return { ok: false, error: `Mã ${couponCode} chỉ áp dụng cho đơn hàng đầu tiên của bạn.` };
            }
            discount = Math.round(subtotal * Number(cp.percent) / 100);
            appliedCoupon = couponCode;
          }
        }

        const finalTotal = Math.max(0, subtotal - discount);
        const suffix = randHex(6);
        let orderCode = "";
        let status = "pending";
        let methodLabel = "VietQR Chuyển khoản";

        if (finalTotal === 0) {
          orderCode = "FREE-" + suffix;
          status = "paid";
          methodLabel = "Tải thử miễn phí 0đ";
        } else if (method === "wallet") {
          if (!username) return { ok: false, error: "Vui lòng đăng nhập tài khoản để thanh toán bằng Ví." };
          const u = db.users[username];
          if (u.locked) return { ok: false, error: "Tài khoản đang tạm khóa." };
          if (Number(u.balance) < finalTotal) return { ok: false, error: "Số dư Ví không đủ để thanh toán đơn hàng này." };
          u.balance = Number(u.balance) - finalTotal;
          orderCode = "WL-" + suffix;
          status = "paid";
          methodLabel = "Ví tài khoản";
          if (!customerContact) customerContact = username;
        } else {
          if (!customerContact && !username) {
            return { ok: false, error: "Vui lòng nhập SĐT Zalo hoặc Email để bảo hành & tra cứu đơn hàng." };
          }
          orderCode = (input.orderCode && /^QR-[A-Z0-9]{5,10}$/.test(input.orderCode)) ? input.orderCode : ("QR-" + suffix);
          const dup = db.orders.find((o) => o.orderCode === orderCode);
          if (dup) {
            return { ok: true, order: formatOrderForClient(dup, db.productOverrides) };
          }
          status = "pending";
          methodLabel = "PayOS";
        }

        let payosOrderInt = null;
        let payosData = null;
        if (status === "pending" && method !== "wallet") {
          if (!isPayosReady(db.settings)) {
            return { ok: false, error: "Cổng PayOS chưa được gắn đủ 3 khóa (Client ID, API Key, Checksum Key) trong trang Admin." };
          }
          payosOrderInt = Number(String(nowMs()).slice(-5) + String(Math.floor(1000 + Math.random() * 9000)));
          const baseIndexUrl = resolveClientIndexUrl(input.clientOriginUrl);
          const retUrl = `${baseIndexUrl}?payos=return&order=${encodeURIComponent(orderCode)}`;
          const canUrl = `${baseIndexUrl}?payos=cancel&order=${encodeURIComponent(orderCode)}`;
          const poRes = await payosCreateLinkLocal(db.settings.payos, payosOrderInt, finalTotal, "GYT " + payosOrderInt, retUrl, canUrl);
          if (!poRes.ok || !poRes.data) {
            return { ok: false, error: "PayOS lỗi: " + (poRes.error || "Không tạo được mã thanh toán") };
          }
          payosData = poRes.data;
        }

        const order = {
          orderCode,
          payosOrderInt,
          payos: payosData,
          date: nowVi(),
          createdAt: nowIso(),
          status,
          method: methodLabel,
          paymentChannel: method,
          username,
          customerName,
          customerContact,
          transferRef,
          memo: payosData ? payosData.description : ("GYT " + orderCode),
          coupon: appliedCoupon,
          subtotal,
          discount,
          totalPaid: finalTotal,
          activationPin: randHex(6),
          items
        };

        db.orders.unshift(order);
        saveLocalDb(db);
        return {
          ok: true,
          order: formatOrderForClient(order, db.productOverrides),
          balance: username ? db.users[username].balance : null
        };
      }

      case "check_order": {
        const code = String(input.orderCode || "").trim().toUpperCase();
        const pin = String(input.activationPin || "").trim().toUpperCase();
        const o = db.orders.find((x) => String(x.orderCode).toUpperCase() === code);
        if (!o) return { ok: false, error: "Không tìm thấy mã đơn hàng này." };
        if (pin && o.status === "pending" && o.activationPin && o.activationPin.toUpperCase() === pin) {
          o.status = "paid";
          o.approvedAt = nowIso();
          o.approvedBy = "activation_pin";
          saveLocalDb(db);
        } else if (o.status === "pending") {
          let remoteSt = null;
          if (o.payosOrderInt && isPayosReady(db.settings)) {
            remoteSt = await payosFetchStatusLocal(db.settings.payos, o.payosOrderInt);
          }
          if (remoteSt === "PAID") {
            o.status = "paid";
            o.approvedAt = nowIso();
            o.approvedBy = "payos_api_poll";
            saveLocalDb(db);
          } else if (remoteSt === "CANCELLED" || remoteSt === "EXPIRED" || isPayosTimedOut(o)) {
            o.status = "rejected";
            o.rejectReason = remoteSt === "CANCELLED" ? "Đã hủy trên PayOS" : "Hết hạn thanh toán 15 phút";
            saveLocalDb(db);
          }
        }
        return { ok: true, order: formatOrderForClient(o, db.productOverrides) };
      }

      case "lookup_orders": {
        const q = String(input.query || "").trim().toLowerCase();
        if (q.length < 4) return { ok: false, error: "Vui lòng nhập tối thiểu 4 ký tự (Mã đơn hoặc SĐT / Email)." };
        const matches = db.orders
          .filter((o) => String(o.orderCode).toLowerCase() === q || (o.customerContact && String(o.customerContact).trim().toLowerCase() === q))
          .map((o) => formatOrderForClient(o, db.productOverrides));
        return { ok: true, orders: matches };
      }

      case "create_topup": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "user" || !db.users[claims.sub]) {
          return { ok: false, error: "Vui lòng đăng nhập tài khoản trước khi nạp ví." };
        }
        const username = claims.sub;
        const paid = Number(input.amount || input.paid || 0);
        if (paid < 10000) return { ok: false, error: "Mức nạp tối thiểu là 10.000 đ." };
        if (!isPayosReady(db.settings)) {
          return { ok: false, error: "Cổng PayOS chưa được gắn đủ 3 khóa trong trang Admin." };
        }

        const topupCode = (input.topupCode && /^TP-[A-Z0-9]{5,10}$/.test(input.topupCode)) ? input.topupCode : ("TP-" + randHex(6));
        const payosOrderInt = Number(String(nowMs()).slice(-5) + String(Math.floor(1000 + Math.random() * 9000)));
        const baseIndexUrl = resolveClientIndexUrl(input.clientOriginUrl);
        const retUrl = `${baseIndexUrl}?payos=topup_return&topup=${encodeURIComponent(topupCode)}`;
        const canUrl = `${baseIndexUrl}?payos=topup_cancel&topup=${encodeURIComponent(topupCode)}`;
        const poRes = await payosCreateLinkLocal(db.settings.payos, payosOrderInt, paid, "NAPVI " + payosOrderInt, retUrl, canUrl);
        if (!poRes.ok || !poRes.data) {
          return { ok: false, error: "PayOS lỗi: " + (poRes.error || "Không tạo được mã nạp ví") };
        }

        const tp = {
          topupCode,
          payosOrderInt,
          payos: poRes.data,
          username,
          date: nowVi(),
          createdAt: nowIso(),
          paid,
          bonusPercent: 0,
          credit: paid,
          memo: poRes.data.description,
          transferRef: String(input.transferRef || "").trim(),
          status: "pending"
        };
        db.topups.unshift(tp);
        saveLocalDb(db);
        return { ok: true, topup: tp, balance: db.users[username].balance };
      }

      case "check_topup": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "user" || !db.users[claims.sub]) {
          return { ok: false, error: "Vui lòng đăng nhập lại." };
        }
        const username = claims.sub;
        await payosSyncPendingTopupsLocal(db, username);
        const topupCode = String(input.topupCode || "").trim().toUpperCase();
        const tp = db.topups.find((x) => String(x.topupCode).toUpperCase() === topupCode && x.username === username);
        if (!tp) return { ok: false, error: "Không tìm thấy lệnh nạp ví." };
        return { ok: true, topup: tp, balance: db.users[username].balance };
      }

      case "cancel_order": {
        const code = String(input.orderCode || "").trim().toUpperCase();
        const o = db.orders.find((x) => String(x.orderCode).toUpperCase() === code);
        if (!o) return { ok: false, error: "Không tìm thấy đơn hàng để hủy." };
        if (o.status !== "pending") {
          return { ok: true, order: formatOrderForClient(o, db.productOverrides) };
        }
        if (o.payosOrderInt && isPayosReady(db.settings)) {
          const remoteSt = await payosFetchStatusLocal(db.settings.payos, o.payosOrderInt);
          if (remoteSt === "PAID") {
            o.status = "paid";
            o.approvedAt = nowIso();
            o.approvedBy = "payos_api_poll";
            saveLocalDb(db);
            return { ok: true, order: formatOrderForClient(o, db.productOverrides) };
          }
          await payosCancelLinkLocal(db.settings.payos, o.payosOrderInt, "Khách hàng hủy thanh toán");
        }
        o.status = "rejected";
        o.rejectReason = "Khách hàng đã hủy thanh toán";
        saveLocalDb(db);
        return { ok: true, order: formatOrderForClient(o, db.productOverrides) };
      }

      case "cancel_topup": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "user" || !db.users[claims.sub]) {
          return { ok: false, error: "Vui lòng đăng nhập lại." };
        }
        const username = claims.sub;
        const topupCode = String(input.topupCode || "").trim().toUpperCase();
        const tp = db.topups.find((x) => String(x.topupCode).toUpperCase() === topupCode && x.username === username);
        if (!tp) return { ok: false, error: "Không tìm thấy lệnh nạp ví." };
        if (tp.status === "pending") {
          if (tp.payosOrderInt && isPayosReady(db.settings)) {
            const remoteSt = await payosFetchStatusLocal(db.settings.payos, tp.payosOrderInt);
            if (remoteSt === "PAID") {
              tp.status = "approved";
              tp.approvedAt = nowIso();
              tp.approvedBy = "payos_api_poll";
              db.users[username].balance = (Number(db.users[username].balance) || 0) + (Number(tp.credit) || 0);
              saveLocalDb(db);
              return { ok: true, topup: tp, balance: db.users[username].balance };
            }
            await payosCancelLinkLocal(db.settings.payos, tp.payosOrderInt, "Khách hàng hủy thanh toán nạp ví");
          }
          tp.status = "rejected";
          tp.rejectReason = "Khách hàng đã hủy thanh toán";
          saveLocalDb(db);
        }
        return { ok: true, topup: tp, balance: db.users[username].balance };
      }

      case "webhook_vietqr": {
        const amount = Number(input.transferAmount || input.amount || 0);
        const contentFlat = String(input.content || input.description || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const matchedOrders = [];
        const matchedTopups = [];
        if (amount > 0 && contentFlat) {
          db.orders.forEach((o) => {
            if (o.status !== "pending") return;
            const cf = String(o.orderCode).toUpperCase().replace(/[^A-Z0-9]/g, "");
            if (cf && contentFlat.includes(cf) && amount >= Number(o.totalPaid)) {
              o.status = "paid";
              o.approvedAt = nowIso();
              o.approvedBy = "webhook_vietqr";
              matchedOrders.push(o.orderCode);
            }
          });
          db.topups.forEach((tp) => {
            if (tp.status !== "pending") return;
            const cf = String(tp.topupCode).toUpperCase().replace(/[^A-Z0-9]/g, "");
            if (cf && contentFlat.includes(cf) && amount >= Number(tp.paid)) {
              tp.status = "approved";
              tp.approvedAt = nowIso();
              tp.approvedBy = "webhook_vietqr";
              if (db.users[tp.username]) {
                db.users[tp.username].balance = (Number(db.users[tp.username].balance) || 0) + Number(tp.credit);
              }
              matchedTopups.push(tp.topupCode);
            }
          });
          saveLocalDb(db);
        }
        return { ok: true, matchedOrders, matchedTopups };
      }

      case "webhook_payos": {
        const payosCfg = (db.settings && db.settings.payos) || {};
        if (!payosCfg.checksumKey) return { ok: false, error: "PayOS Checksum Key chưa được cấu hình" };
        const d = input.data || {};
        const keys = Object.keys(d).sort();
        const signStr = keys.map((k) => `${k}=${d[k] == null ? "" : d[k]}`).join("&");
        const expected = await hmacSha256Hex(signStr, payosCfg.checksumKey.trim());
        if (input.signature && input.signature !== expected) {
          return { ok: false, error: "Chữ ký Webhook PayOS không khớp" };
        }
        const orderInt = Number(d.orderCode || 0);
        const amount = Number(d.amount || 0);
        let matchedOrder = null;
        let matchedTopup = null;
        if (orderInt > 0 && amount > 0) {
          db.orders.forEach((o) => {
            if (o.status === "pending" && Number(o.payosOrderInt) === orderInt && amount >= Number(o.totalPaid)) {
              o.status = "paid";
              o.approvedAt = nowIso();
              o.approvedBy = "webhook_payos";
              matchedOrder = o.orderCode;
            }
          });
          db.topups.forEach((tp) => {
            if (tp.status === "pending" && Number(tp.payosOrderInt) === orderInt && amount >= Number(tp.paid)) {
              tp.status = "approved";
              tp.approvedAt = nowIso();
              tp.approvedBy = "webhook_payos";
              if (db.users[tp.username]) {
                db.users[tp.username].balance = (Number(db.users[tp.username].balance) || 0) + Number(tp.credit);
              }
              matchedTopup = tp.topupCode;
            }
          });
          saveLocalDb(db);
        }
        return { ok: true, error: 0, message: "Ok", matchedOrder, matchedTopup };
      }

      case "submit_review": {
        const name = String(input.name || "").trim();
        const content = String(input.content || "").trim();
        if (!name || !content) return { ok: false, error: "Vui lòng điền tên và nội dung đánh giá." };
        const rv = {
          id: "rv-" + nowMs(),
          name,
          role: String(input.role || "").trim() || "Khách hàng • TP. Hồ Chí Minh",
          stars: Math.max(1, Math.min(5, Number(input.stars) || 5)),
          createdAt: nowIso(),
          date: formatVnDate(nowMs()),
          content,
          hidden: false
        };
        db.reviews.unshift(rv);
        saveLocalDb(db);
        return { ok: true, review: rv };
      }

      case "submit_contact": {
        const name = String(input.name || "").trim();
        const phone = String(input.phone || "").trim();
        const message = String(input.message || "").trim();
        if (!name || !phone || !message) return { ok: false, error: "Vui lòng điền đủ họ tên, SĐT và nội dung." };
        const ct = {
          id: "ct-" + nowMs(),
          name,
          phone,
          message,
          createdAt: nowIso(),
          date: formatVnDateTime(nowMs(), false),
          status: "new"
        };
        db.contacts.unshift(ct);
        saveLocalDb(db);
        return { ok: true, contact: ct };
      }

      // ================= ADMIN ENDPOINTS =================
      case "admin_login": {
        const u = String(input.username || "").trim();
        const p = String(input.password || "");
        if (u.toLowerCase() !== db.admin.username.toLowerCase() || (await sha256Salted(p)) !== db.admin.passHash) {
          return { ok: false, error: "Tài khoản hoặc mật khẩu Quản trị viên không chính xác." };
        }
        const tk = await issueLocalToken(db.admin.username, "admin", secret);
        return { ok: true, token: tk, adminUser: db.admin.username };
      }

      case "admin_dashboard": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Phiên quản trị hết hạn." };
        const safeUsers = Object.values(db.users).map((u) => {
          const paidOrders = db.orders.filter((o) => o.username === u.username && o.status === "paid");
          return {
            username: u.username,
            balance: Number(u.balance) || 0,
            locked: !!u.locked,
            created_at: u.created_at || "",
            orderCount: paidOrders.length,
            totalSpent: paidOrders.reduce((s, o) => s + (Number(o.totalPaid) || 0), 0)
          };
        });
        return {
          ok: true,
          adminUser: db.admin.username,
          settings: db.settings,
          productOverrides: db.productOverrides,
          deletedProducts: db.deletedProducts,
          orders: db.orders,
          topups: db.topups,
          users: safeUsers,
          reviews: db.reviews,
          contacts: db.contacts
        };
      }

      case "admin_order_action": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        const code = input.orderCode;
        const sub = input.subAction;
        if (sub === "delete") {
          return { ok: false, error: "Đơn hàng thuộc sổ đối soát, không cho phép xóa" };
        }
        const o = db.orders.find((x) => x.orderCode === code);
        if (!o) return { ok: false, error: "Không tìm thấy đơn hàng." };
        const isWallet = o.paymentChannel === "wallet" && o.username && db.users[o.username];
        if (sub === "approve") {
          if (o.status !== "paid" && isWallet) {
            if ((Number(db.users[o.username].balance) || 0) < (Number(o.totalPaid) || 0)) {
              return { ok: false, error: "Số dư ví khách không đủ để duyệt lại đơn này" };
            }
            db.users[o.username].balance -= Number(o.totalPaid) || 0;
          }
          o.status = "paid";
          o.approvedAt = nowIso();
          o.approvedBy = claims.sub;
        } else if (sub === "reject") {
          if (o.status === "paid" && isWallet) {
            db.users[o.username].balance += Number(o.totalPaid) || 0;
          }
          o.status = "rejected";
        } else if (sub === "pending") {
          if (o.status === "paid" && isWallet) {
            db.users[o.username].balance += Number(o.totalPaid) || 0;
          }
          o.status = "pending";
          delete o.approvedAt;
          delete o.approvedBy;
        }
        if (input.adminNote) o.adminNote = input.adminNote;
        saveLocalDb(db);
        return { ok: true, order: o };
      }

      case "admin_topup_action": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        const code = input.topupCode;
        const sub = input.subAction;
        if (sub === "delete") {
          return { ok: false, error: "Lệnh nạp ví thuộc sổ đối soát, không cho phép xóa" };
        }
        const tp = db.topups.find((x) => x.topupCode === code);
        if (!tp) return { ok: false, error: "Không tìm thấy lệnh nạp ví." };
        if (sub === "approve" && tp.status !== "approved") {
          tp.status = "approved";
          tp.approvedAt = nowIso();
          if (db.users[tp.username]) db.users[tp.username].balance = (Number(db.users[tp.username].balance) || 0) + Number(tp.credit);
        } else if (sub === "reject" && tp.status !== "rejected") {
          if (tp.status === "approved" && db.users[tp.username]) {
            db.users[tp.username].balance = Math.max(0, (Number(db.users[tp.username].balance) || 0) - Number(tp.credit));
          }
          tp.status = "rejected";
        } else if (sub === "pending" && tp.status !== "pending") {
          if (tp.status === "approved" && db.users[tp.username]) {
            db.users[tp.username].balance = Math.max(0, (Number(db.users[tp.username].balance) || 0) - Number(tp.credit));
          }
          tp.status = "pending";
          delete tp.approvedAt;
        }
        saveLocalDb(db);
        return { ok: true, topup: tp };
      }

      case "admin_user_action": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        const u = db.users[String(input.username || "").toLowerCase()];
        if (!u) return { ok: false, error: "Không tìm thấy người dùng." };
        if (input.subAction === "adjust_balance") {
          u.balance = Math.max(0, (Number(u.balance) || 0) + (Number(input.delta) || 0));
        } else if (input.subAction === "reset_password") {
          if (String(input.newPassword || "").length < 4) return { ok: false, error: "Mật khẩu mới cần tối thiểu 4 ký tự." };
          u.passHash = await sha256Salted(input.newPassword);
          if (input.newPin) u.recoveryHash = await sha256Salted(input.newPin);
        } else if (input.subAction === "toggle_lock") {
          u.locked = !u.locked;
        }
        saveLocalDb(db);
        return { ok: true };
      }

      case "admin_save_product": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        const p = input.product;
        if (!p || !p.id) return { ok: false, error: "Thiếu mã sản phẩm (ID)." };
        db.productOverrides[p.id] = p;
        db.deletedProducts = (db.deletedProducts || []).filter((id) => id !== p.id);
        saveLocalDb(db);
        return { ok: true, product: p };
      }

      case "admin_delete_product": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        const pid = input.id;
        delete db.productOverrides[pid];
        if (!input.resetOnly && !(db.deletedProducts || []).includes(pid)) {
          db.deletedProducts.push(pid);
        } else if (input.resetOnly) {
          db.deletedProducts = (db.deletedProducts || []).filter((id) => id !== pid);
        }
        saveLocalDb(db);
        return { ok: true };
      }

      case "admin_save_settings": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        db.settings.paymentMode = "manual_review";
        if (input.webhookSecret) db.settings.webhookSecret = input.webhookSecret;
        if (input.payos && typeof input.payos === "object") {
          const prev = db.settings.payos || {};
          const newCid = input.payos.clientId != null ? String(input.payos.clientId).trim() : (prev.clientId || "");
          const newAk = input.payos.apiKey != null ? String(input.payos.apiKey).trim() : (prev.apiKey || "");
          const newCk = input.payos.checksumKey != null ? String(input.payos.checksumKey).trim() : (prev.checksumKey || "");
          db.settings.payos = {
            enabled: !!(newCid && newAk && newCk),
            clientId: newCid,
            apiKey: newAk,
            checksumKey: newCk
          };
        }
        if (input.bank) db.settings.bank = input.bank;
        if (input.coupons) db.settings.coupons = input.coupons;
        if (input.topupTiers) db.settings.topupTiers = input.topupTiers;
        saveLocalDb(db);
        return { ok: true, settings: db.settings };
      }

      case "admin_change_password": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        if ((await sha256Salted(input.currentPassword || "")) !== db.admin.passHash) {
          return { ok: false, error: "Mật khẩu Admin hiện tại không đúng." };
        }
        if (String(input.newPassword || "").length < 6) {
          return { ok: false, error: "Mật khẩu Admin mới phải từ 6 ký tự trở lên." };
        }
        if (input.newUsername) db.admin.username = String(input.newUsername).trim();
        db.admin.passHash = await sha256Salted(input.newPassword);
        db.meta.secret = randHex(32);
        saveLocalDb(db);
        const newTk = await issueLocalToken(db.admin.username, "admin", db.meta.secret);
        return { ok: true, token: newTk, adminUser: db.admin.username };
      }

      case "admin_review_action": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        if (input.subAction === "delete") {
          db.reviews = db.reviews.filter((r) => r.id !== input.id);
        } else if (input.subAction === "toggle_hide") {
          const r = db.reviews.find((x) => x.id === input.id);
          if (r) r.hidden = !r.hidden;
        }
        saveLocalDb(db);
        return { ok: true };
      }

      case "admin_contact_action": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        if (input.subAction === "delete") {
          db.contacts = db.contacts.filter((c) => c.id !== input.id);
        } else {
          const c = db.contacts.find((x) => x.id === input.id);
          if (c) c.status = input.subAction === "resolve" ? "resolved" : "new";
        }
        saveLocalDb(db);
        return { ok: true };
      }

      case "admin_export_backup": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        return {
          ok: true,
          backup: {
            exportedAt: nowIso(),
            version: "2.9",
            settings: db.settings,
            productOverrides: db.productOverrides || {},
            deletedProducts: db.deletedProducts || [],
            orders: db.orders || [],
            topups: db.topups || [],
            users: db.users || {},
            reviews: db.reviews || [],
            contacts: db.contacts || []
          }
        };
      }

      case "admin_import_backup": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        const bk = input.backup;
        if (!bk || typeof bk !== "object") return { ok: false, error: "Tệp sao lưu không hợp lệ." };
        ["settings", "productOverrides", "deletedProducts", "orders", "topups", "reviews", "contacts"].forEach((k) => {
          if (bk[k]) db[k] = bk[k];
        });
        if (bk.users && typeof bk.users === "object" && !Array.isArray(bk.users)) {
          db.users = Object.assign({}, db.users || {}, bk.users);
        }
        saveLocalDb(db);
        return { ok: true };
      }

      case "admin_test_payos": {
        const claims = await verifyLocalToken(token, secret);
        if (!claims || claims.role !== "admin") return { ok: false, error: "Unauthorized" };
        const po = input.payos || db.settings.payos || {};
        const cid = String(po.clientId || "").trim();
        const ak = String(po.apiKey || "").trim();
        const ck = String(po.checksumKey || "").trim();
        if (!cid || !ak || !ck) {
          return { ok: false, error: "Vui lòng nhập đủ cả 3 khóa: Client ID, API Key và Checksum Key" };
        }
        try {
          const probeRes = await fetch("https://api-merchant.payos.vn/v2/payment-requests/1", {
            method: "GET",
            headers: {
              "x-client-id": cid,
              "x-api-key": ak
            }
          });
          const body = await probeRes.json();
          const poCode = body && body.code != null ? String(body.code) : "";
          if (probeRes.status === 401 || probeRes.status === 403 || !["00", "101"].includes(poCode)) {
            return {
              ok: false,
              error: `PayOS từ chối xác thực (${poCode || probeRes.status}): ${(body && body.desc) || "Kiểm tra lại Client ID / API Key"}`
            };
          }
          const sampleSig = (await hmacSha256Hex("amount=10000&cancelUrl=https://gocytuong.vn&description=GYT&orderCode=1&returnUrl=https://gocytuong.vn", ck)).slice(0, 16);
          return {
            ok: true,
            message: `Đã kết nối api-merchant.payos.vn thành công • Client ID & API Key hợp lệ • HMAC (${sampleSig}...)`
          };
        } catch (err) {
          return { ok: false, error: "Không gọi được PayOS từ trình duyệt: " + (err && err.message ? err.message : "Network error") };
        }
      }

      default:
        return { ok: false, error: "Unknown action: " + action };
    }
  }

  async function initBackend() {
    if (INIT_PROMISE) return INIT_PROMISE;
    INIT_PROMISE = (async () => {
      const remoteUrl = getConfiguredRemoteApiUrl();
      if (remoteUrl) {
        ACTIVE_API_ENDPOINT = remoteUrl;
        ENGINE_MODE = "remote";
        try {
          const res = await fetch(`${remoteUrl}?action=ping`, { cache: "no-store" });
          updateClockOffsetFromHeader(res);
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (res.ok && ct.includes("application/json")) {
            const d = await res.json();
            if (d && d.ok && d.serverTimeMs) updateClockOffsetFromServer(Number(d.serverTimeMs));
          }
        } catch (_) {}
        return ENGINE_MODE;
      }
      try {
        const res = await fetch("api.php?action=ping", { cache: "no-store" });
        updateClockOffsetFromHeader(res);
        const ct = (res.headers.get("content-type") || "").toLowerCase();
        if (res.ok && ct.includes("application/json")) {
          const d = await res.json();
          if (d && d.ok) {
            if (d.serverTimeMs) updateClockOffsetFromServer(Number(d.serverTimeMs));
            ENGINE_MODE = "php";
            ACTIVE_API_ENDPOINT = "api.php";
            return ENGINE_MODE;
          }
        }
      } catch (_) {}
      if (!CLOCK_SYNCED && typeof window !== "undefined" && window.location && /^https?:/i.test(window.location.href)) {
        try {
          const headRes = await fetch(window.location.href.split("#")[0], { method: "HEAD", cache: "no-store" });
          updateClockOffsetFromHeader(headRes);
        } catch (_) {}
      }
      ENGINE_MODE = "static";
      ACTIVE_API_ENDPOINT = "";
      await loadLocalDb();
      return ENGINE_MODE;
    })();
    return INIT_PROMISE;
  }

  async function callApi(action, payload, token) {
    await initBackend();
    if (ENGINE_MODE === "php" || ENGINE_MODE === "remote") {
      try {
        const headers = { "Content-Type": "application/json" };
        if (token) headers["X-GY-Token"] = token;
        const base = ACTIVE_API_ENDPOINT || "api.php";
        let url = `${base}?action=${encodeURIComponent(action)}`;
        if (action === "webhook_vietqr" && payload && payload._webhookKey) {
          url += `&key=${encodeURIComponent(payload._webhookKey)}`;
        }
        const res = await fetch(url, {
          method: action === "public_config" ? "GET" : "POST",
          headers,
          body: action === "public_config" ? undefined : JSON.stringify(payload || {})
        });
        updateClockOffsetFromHeader(res);
        const data = await res.json();
        if (data && data.serverTimeMs) updateClockOffsetFromServer(Number(data.serverTimeMs));
        return data;
      } catch (err) {
        return { ok: false, error: "Lỗi kết nối máy chủ API đồng bộ: " + (err.message || "Network error") };
      }
    }
    return handleStaticCall(action, payload || {}, token || "");
  }

  function mergeCatalog(baseProducts, overrides, deletedIds, includeHidden) {
    const delSet = new Set(deletedIds || []);
    const ovMap = overrides || {};
    const seen = new Set();
    const out = [];

    // Custom new products first
    Object.keys(ovMap).forEach((pid) => {
      if (delSet.has(pid)) return;
      const existsInBase = (baseProducts || []).some((bp) => bp.id === pid);
      if (!existsInBase) {
        const customProd = Object.assign({
          category: "thoinhoi",
          categoryName: "Mẫu mới",
          tag: "Mẫu Mới",
          sold: 1,
          dimM: "2.5m x 3.0m",
          dimFt: "8.2ft x 9.8ft",
          priceB2C: 49000,
          priceB2B: 99000,
          formats: ["canva", "psd"],
          image: "assets/images/img_1792337805_188.jpg",
          description: "",
          layers: []
        }, ovMap[pid], { _isCustom: true });
        if (includeHidden || !customProd.hidden) out.push(customProd);
        seen.add(pid);
      }
    });

    (baseProducts || []).forEach((bp) => {
      if (delSet.has(bp.id)) return;
      const merged = ovMap[bp.id] ? Object.assign({}, bp, ovMap[bp.id], { _isEdited: true }) : Object.assign({}, bp);
      if (includeHidden || !merged.hidden) out.push(merged);
      seen.add(bp.id);
    });

    return out;
  }

  function buildVietQrUrl(bank, amount, memo) {
    const b = bank || (window.GY_CONFIG && window.GY_CONFIG.bank) || {};
    const code = encodeURIComponent(b.code || "MB");
    const acc = encodeURIComponent(b.accountNo || "0336676216");
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    const info = encodeURIComponent(String(memo || "").trim());
    const name = encodeURIComponent(String(b.accountName || "").trim());
    return `https://img.vietqr.io/image/${code}-${acc}-compact2.png?amount=${amt}&addInfo=${info}&accountName=${name}`;
  }

  window.GY_TIME = {
    nowMs,
    vnParts,
    formatDateTime: formatVnDateTime,
    formatDate: formatVnDate,
    formatDayMonth: formatVnDayMonth,
    formatLiveClock: formatVnLiveClock,
    isSupportOnline: isSupportOnlineNow,
    isClockSynced: () => CLOCK_SYNCED
  };

  window.GY_BACKEND = {
    init: initBackend,
    call: callApi,
    getMode: () => ENGINE_MODE,
    getRemoteApiUrl: getConfiguredRemoteApiUrl,
    setRemoteApiUrl,
    getWebhookBaseUrl,
    mergeCatalog,
    buildVietQrUrl,
    randHex,
    SHARED_DB_KEY
  };
})();
