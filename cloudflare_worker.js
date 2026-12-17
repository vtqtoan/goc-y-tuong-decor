/**
 * Goc Y Tuong Backdrop & Decor — Cloudflare Worker Cloud Backend (Free 24/7)
 * ============================================================================
 * Cho phép trang tĩnh GitHub Pages (index.html & admin.html) đồng bộ toàn bộ
 * tài khoản, số dư ví, đơn hàng, sản phẩm và khóa PayOS bảo mật trên nhiều máy.
 *
 * Cách triển khai 3 phút trên Cloudflare (miễn phí 100.000 lượt/ngày):
 * 1. Vào https://dash.cloudflare.com -> Workers & Pages -> KV -> Create namespace: `GY_KV`
 * 2. Vào Workers & Pages -> Create -> Create Worker -> đặt tên `gocy-api` -> Deploy
 * 3. Vào Settings -> Variables & Secrets / Bindings -> Add KV Namespace Binding:
 *    Variable name = `GY_KV` -> chọn namespace `GY_KV`
 * 4. Bấm Edit Code -> dán toàn bộ file này vào -> Deploy
 * 5. Copy URL Worker (VD: https://gocy-api.tenban.workers.dev)
 *    dán vào `remoteApiUrl` trong `assets/js/data.js` (hoặc trang Admin -> Bảo mật & Sao lưu).
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-GY-Token",
  "Cache-Control": "no-store"
};

function jsonResp(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS }
  });
}

function nowVnDateTime(ts = Date.now(), withSec = true) {
  const shifted = new Date(Number(ts) + 7 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  const d = `${p(shifted.getUTCDate())}/${p(shifted.getUTCMonth() + 1)}/${shifted.getUTCFullYear()}`;
  const t = withSec
    ? `${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}:${p(shifted.getUTCSeconds())}`
    : `${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}`;
  return `${d} • ${t}`;
}

function randHex(len) {
  const bytes = new Uint8Array(Math.ceil(len / 2));
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").slice(0, len).toUpperCase();
}

async function sha256Salted(text) {
  const raw = "GYT_V21_SALT::" + String(text || "");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return "sha256$" + Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacSha256Hex(message, secretKey) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(secretKey || "")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(String(message || "")));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function b64EncodeUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64DecodeUtf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function issueToken(sub, role, secret) {
  const exp = Math.floor(Date.now() / 1000) + 86400 * 7;
  const payload = b64EncodeUtf8(JSON.stringify({ sub, role, exp }));
  const sig = await hmacSha256Hex(payload, secret);
  return `${payload}.${sig}`;
}

async function verifyToken(token, secret) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const idx = token.indexOf(".");
  const pStr = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = await hmacSha256Hex(pStr, secret);
  if (sig !== expected) return null;
  try {
    const claims = JSON.parse(b64DecodeUtf8(pStr));
    if (!claims || !claims.exp || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch (_) {
    return null;
  }
}

function isPayosReady(settings) {
  const p = settings && settings.payos;
  return !!(p && p.clientId && p.apiKey && p.checksumKey && p.enabled !== false);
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
  return !!(expMs && Date.now() >= expMs);
}

async function createSeedStore() {
  const now = Date.now();
  return {
    meta: { version: "2.9", secret: randHex(32), createdAt: new Date(now).toISOString() },
    admin: { username: "admin", passHash: await sha256Salted("Admin@2026") },
    settings: {
      paymentMode: "manual_review",
      webhookSecret: "gyt_wh_" + randHex(10).toLowerCase(),
      payos: { enabled: false, clientId: "", apiKey: "", checksumKey: "" },
      bank: {
        code: "MB",
        name: "MB Bank (Ngân hàng Quân Đội)",
        accountNo: "0336676216",
        accountName: "TRAN THI HANH NGUYEN",
        qrImage: "assets/images/qr_mb_0336676216.png"
      },
      coupons: {
        THANHVIENMOI: { percent: 10, minOrder: 0, firstOrderOnly: true, active: true, label: "Giảm 10% đơn đầu tiên" },
        B2B15: { percent: 15, minOrder: 200000, firstOrderOnly: false, active: true, label: "Giảm 15% đơn B2B/Combo từ 200.000đ" }
      },
      topupTiers: [
        { amount: 50000, bonusPercent: 0, label: "Nạp 50.000 đ" },
        { amount: 100000, bonusPercent: 0, label: "Nạp 100.000 đ" },
        { amount: 200000, bonusPercent: 0, label: "Nạp 200.000 đ" },
        { amount: 500000, bonusPercent: 0, label: "Nạp 500.000 đ" }
      ]
    },
    productOverrides: {},
    deletedProducts: [],
    orders: [],
    topups: [],
    users: {},
    reviews: [],
    contacts: []
  };
}

async function loadStore(env) {
  let store = await env.GY_KV.get("gy_store_v1", "json");
  if (!store || !store.meta || !store.settings) {
    store = await createSeedStore();
    await env.GY_KV.put("gy_store_v1", JSON.stringify(store));
  }
  return store;
}

async function saveStore(env, store) {
  await env.GY_KV.put("gy_store_v1", JSON.stringify(store));
}

function resolveClientIndexUrl(inputOriginUrl, refererHeader) {
  let raw = String(inputOriginUrl || refererHeader || "").trim();
  if (!raw || !/^https?:/i.test(raw)) return "https://gocytuong.vn/index.html";
  try {
    const u = new URL(raw);
    let p = u.pathname || "/";
    if (!p.endsWith("/") && !/\.[a-z0-9]+$/i.test(p)) p += "/";
    u.pathname = p;
    u.search = "";
    u.hash = "";
    return new URL("index.html", u.href).href;
  } catch (_) {
    return "https://gocytuong.vn/index.html";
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
      const c = Object.assign({}, it);
      delete c.delivery;
      return c;
    });
  }
  return copy;
}

async function payosCreateLink(payosCfg, orderInt, amount, description, returnUrl, cancelUrl) {
  const amt = Math.round(Number(amount) || 0);
  const oid = Math.round(Number(orderInt) || 0);
  const descClean = String(description || ("GYT " + oid)).replace(/[^A-Za-z0-9 ]/g, "").slice(0, 25);
  const signStr = `amount=${amt}&cancelUrl=${cancelUrl}&description=${descClean}&orderCode=${oid}&returnUrl=${returnUrl}`;
  const signature = await hmacSha256Hex(signStr, payosCfg.checksumKey.trim());
  const expUnix = Math.floor(Date.now() / 1000) + 900;

  const poResp = await fetch("https://api-merchant.payos.vn/v2/payment-requests", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-client-id": payosCfg.clientId.trim(),
      "x-api-key": payosCfg.apiKey.trim()
    },
    body: JSON.stringify({ orderCode: oid, amount: amt, description: descClean, cancelUrl, returnUrl, expiredAt: expUnix, signature })
  });
  const poJson = await poResp.json();
  if (!poJson || poJson.code !== "00" || !poJson.data) {
    return { ok: false, error: (poJson && poJson.desc) ? `${poJson.desc} (code ${poJson.code || "?"})` : "PayOS từ chối tạo mã thanh toán" };
  }
  const d = poJson.data;
  const qrCodeRaw = d.qrCode || "";
  const qrImageUrl = qrCodeRaw
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(qrCodeRaw)}`
    : "";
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
}

async function payosFetchStatus(payosCfg, orderInt) {
  if (!orderInt || !isPayosReady({ payos: payosCfg })) return null;
  try {
    const resp = await fetch(`https://api-merchant.payos.vn/v2/payment-requests/${encodeURIComponent(orderInt)}`, {
      method: "GET",
      headers: { "x-client-id": payosCfg.clientId.trim(), "x-api-key": payosCfg.apiKey.trim() }
    });
    const d = await resp.json();
    if (d && d.code === "00" && d.data && d.data.status) return String(d.data.status).toUpperCase();
  } catch (_) {}
  return null;
}

async function payosCancelLink(payosCfg, orderInt, reason) {
  if (!orderInt || !isPayosReady({ payos: payosCfg })) return null;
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

async function syncPendingTopups(env, store, username) {
  const poReady = isPayosReady(store.settings);
  let changed = false;
  for (const tp of (store.topups || [])) {
    if (tp.status === "pending" && tp.username === username) {
      let remoteSt = null;
      if (poReady && tp.payosOrderInt) remoteSt = await payosFetchStatus(store.settings.payos, tp.payosOrderInt);
      if (remoteSt === "PAID") {
        tp.status = "approved";
        tp.approvedAt = new Date().toISOString();
        tp.approvedBy = "payos_api_poll";
        if (store.users[username]) store.users[username].balance = (Number(store.users[username].balance) || 0) + (Number(tp.credit) || 0);
        changed = true;
      } else if (remoteSt === "CANCELLED" || remoteSt === "EXPIRED" || isPayosTimedOut(tp)) {
        tp.status = "rejected";
        tp.rejectReason = remoteSt === "CANCELLED" ? "Đã hủy trên PayOS" : "Hết hạn thanh toán 15 phút";
        changed = true;
      }
    }
  }
  if (changed) await saveStore(env, store);
  return changed;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    const action = url.searchParams.get("action") || "ping";
    if (action === "ping") {
      return jsonResp({ ok: true, engine: "cloudflare-kv", version: "2.9", timezone: "Asia/Ho_Chi_Minh", serverTimeMs: Date.now() });
    }

    if (!env.GY_KV) {
      return jsonResp({ ok: false, error: "Chưa gắn KV Namespace Binding `GY_KV` cho Worker." }, 500);
    }

    let input = {};
    if (request.method !== "GET" && request.method !== "HEAD") {
      try { input = await request.json(); } catch (_) { input = {}; }
    }
    const token = request.headers.get("X-GY-Token") || "";
    const store = await loadStore(env);
    const secret = store.meta.secret;
    const referer = request.headers.get("Referer") || "";

    switch (action) {
      case "public_config": {
        const safeOverrides = {};
        Object.keys(store.productOverrides || {}).forEach((pid) => {
          const copy = JSON.parse(JSON.stringify(store.productOverrides[pid]));
          if (!copy.isFree) { delete copy.deliveryB2C; delete copy.deliveryB2B; }
          safeOverrides[pid] = copy;
        });
        const pubSettings = JSON.parse(JSON.stringify(store.settings));
        pubSettings.payosEnabled = isPayosReady(store.settings);
        delete pubSettings.webhookSecret;
        delete pubSettings.payos;
        return jsonResp({ ok: true, settings: pubSettings, productOverrides: safeOverrides, deletedProducts: store.deletedProducts || [], reviews: (store.reviews || []).filter((r) => !r.hidden), serverTimeMs: Date.now() });
      }

      case "auth_register": {
        const username = String(input.username || "").trim().toLowerCase();
        const pass = String(input.password || "");
        const pin = String(input.recoveryPin || "").trim();
        if (!/^[a-z0-9_@.\-]{3,40}$/.test(username)) return jsonResp({ ok: false, error: "Tên tài khoản / SĐT cần từ 3–40 ký tự." }, 400);
        if (pass.length < 4) return jsonResp({ ok: false, error: "Mật khẩu cần tối thiểu 4 ký tự." }, 400);
        if (pin.length < 4) return jsonResp({ ok: false, error: "Mã PIN khôi phục cần tối thiểu 4 ký tự." }, 400);
        if (store.users[username]) return jsonResp({ ok: false, error: "Tài khoản này đã tồn tại, vui lòng Đăng nhập." }, 409);

        store.users[username] = {
          username,
          passHash: await sha256Salted(pass),
          recoveryHash: await sha256Salted(pin),
          balance: 0,
          locked: false,
          created_at: new Date().toISOString()
        };
        await saveStore(env, store);
        const tk = await issueToken(username, "user", secret);
        return jsonResp({ ok: true, token: tk, user: { username, balance: 0, orders: [], topups: [] } });
      }

      case "auth_login": {
        const username = String(input.username || "").trim().toLowerCase();
        const pass = String(input.password || "");
        const u = store.users[username];
        if (!u) return jsonResp({ ok: false, error: "Không tìm thấy tài khoản này." }, 404);
        if (u.locked) return jsonResp({ ok: false, error: "Tài khoản đang tạm khóa." }, 403);
        if ((await sha256Salted(pass)) !== u.passHash) return jsonResp({ ok: false, error: "Mật khẩu chưa chính xác." }, 401);
        await syncPendingTopups(env, store, username);
        const orders = store.orders.filter((o) => o.username === username).map((o) => formatOrderForClient(o, store.productOverrides));
        const topups = store.topups.filter((t) => t.username === username);
        const tk = await issueToken(username, "user", secret);
        return jsonResp({ ok: true, token: tk, user: { username, balance: Number(store.users[username].balance) || 0, orders, topups } });
      }

      case "auth_reset_password": {
        const username = String(input.username || "").trim().toLowerCase();
        const pin = String(input.recoveryPin || "").trim();
        const newPass = String(input.newPassword || "");
        const u = store.users[username];
        if (!u) return jsonResp({ ok: false, error: "Không tìm thấy tài khoản." }, 404);
        if (newPass.length < 4) return jsonResp({ ok: false, error: "Mật khẩu mới cần tối thiểu 4 ký tự." }, 400);
        if ((await sha256Salted(pin)) !== u.recoveryHash) return jsonResp({ ok: false, error: "Mã PIN khôi phục không đúng." }, 403);
        u.passHash = await sha256Salted(newPass);
        await saveStore(env, store);
        return jsonResp({ ok: true, message: "Đặt lại mật khẩu thành công." });
      }

      case "user_me": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "user" || !store.users[claims.sub]) return jsonResp({ ok: false, error: "Phiên đăng nhập hết hạn." }, 401);
        const username = claims.sub;
        await syncPendingTopups(env, store, username);
        const u = store.users[username];
        if (u.locked) return jsonResp({ ok: false, error: "Tài khoản đang bị khóa." }, 403);
        const orders = store.orders.filter((o) => o.username === username).map((o) => formatOrderForClient(o, store.productOverrides));
        const topups = store.topups.filter((t) => t.username === username);
        return jsonResp({ ok: true, user: { username, balance: Number(u.balance) || 0, orders, topups } });
      }

      case "create_order": {
        const items = Array.isArray(input.items) ? input.items : [];
        if (!items.length) return jsonResp({ ok: false, error: "Giỏ hàng trống." }, 400);
        const claims = token ? await verifyToken(token, secret) : null;
        let username = null;
        if (claims && claims.role === "user" && store.users[claims.sub]) username = claims.sub;

        const method = input.method === "wallet" ? "wallet" : "payos";
        let customerContact = String(input.customerContact || "").trim();
        if (method === "wallet" && !username) return jsonResp({ ok: false, error: "Vui lòng đăng nhập để thanh toán Ví." }, 401);
        if (method !== "wallet" && customerContact.length < 5) return jsonResp({ ok: false, error: "Vui lòng nhập SĐT Zalo hoặc Email." }, 400);
        if (!customerContact && username) customerContact = username;

        const subtotal = items.reduce((s, it) => s + Math.max(0, Math.round(Number(it.price) || 0)), 0);
        const reqCp = String(input.coupon || "").trim().toUpperCase();
        let discount = 0, appliedCoupon = "";
        const cpCfg = (store.settings.coupons || {})[reqCp];
        if (cpCfg && cpCfg.active !== false && subtotal >= Number(cpCfg.minOrder || 0)) {
          const priorPaid = username && store.orders.some((o) => o.username === username && o.status === "paid" && Number(o.totalPaid) > 0);
          if (!(cpCfg.firstOrderOnly && priorPaid)) {
            appliedCoupon = reqCp;
            discount = Math.round(subtotal * Number(cpCfg.percent) / 100);
          }
        }
        const finalTotal = Math.max(0, subtotal - discount);

        let status = "pending";
        let methodLabel = "PayOS";
        if (finalTotal === 0) {
          status = "paid";
          methodLabel = "Tải thử miễn phí 0 đ";
        } else if (method === "wallet") {
          const u = store.users[username];
          if (u.locked) return jsonResp({ ok: false, error: "Tài khoản đang bị khóa." }, 403);
          if (Number(u.balance) < finalTotal) return jsonResp({ ok: false, error: "Số dư ví không đủ." }, 400);
          u.balance -= finalTotal;
          status = "paid";
          methodLabel = "Ví tài khoản";
        }

        const orderCode = (input.orderCode && /^QR-[A-Z0-9]{5,10}$/.test(input.orderCode)) ? input.orderCode : ("QR-" + randHex(6));
        let payosOrderInt = null, payosData = null;
        if (status === "pending" && method !== "wallet") {
          if (!isPayosReady(store.settings)) return jsonResp({ ok: false, error: "Cổng PayOS chưa được gắn đủ 3 khóa trong trang Admin." }, 400);
          payosOrderInt = Number(String(Date.now()).slice(-5) + String(Math.floor(1000 + Math.random() * 9000)));
          const baseIdx = resolveClientIndexUrl(input.clientOriginUrl, referer);
          const poRes = await payosCreateLink(store.settings.payos, payosOrderInt, finalTotal, "GYT " + payosOrderInt, `${baseIdx}?payos=return&order=${encodeURIComponent(orderCode)}`, `${baseIdx}?payos=cancel&order=${encodeURIComponent(orderCode)}`);
          if (!poRes.ok || !poRes.data) return jsonResp({ ok: false, error: "PayOS lỗi: " + poRes.error }, 400);
          payosData = poRes.data;
        }

        const order = {
          orderCode, payosOrderInt, payos: payosData,
          date: nowVnDateTime(), createdAt: new Date().toISOString(),
          status, method: methodLabel, paymentChannel: method,
          username, customerName: username || customerContact, customerContact,
          transferRef: String(input.transferRef || "").trim(),
          memo: payosData ? payosData.description : ("GYT " + orderCode),
          coupon: appliedCoupon, subtotal, discount, totalPaid: finalTotal,
          activationPin: randHex(6), items
        };
        store.orders.unshift(order);
        await saveStore(env, store);
        return jsonResp({ ok: true, order: formatOrderForClient(order, store.productOverrides), balance: username ? store.users[username].balance : null });
      }

      case "check_order": {
        const code = String(input.orderCode || "").trim().toUpperCase();
        const pin = String(input.activationPin || "").trim().toUpperCase();
        const o = store.orders.find((x) => String(x.orderCode).toUpperCase() === code);
        if (!o) return jsonResp({ ok: false, error: "Không tìm thấy đơn hàng." }, 404);
        if (pin && o.status === "pending" && o.activationPin && o.activationPin.toUpperCase() === pin) {
          o.status = "paid"; o.approvedAt = new Date().toISOString(); o.approvedBy = "activation_pin";
          await saveStore(env, store);
        } else if (o.status === "pending") {
          let remoteSt = null;
          if (o.payosOrderInt && isPayosReady(store.settings)) remoteSt = await payosFetchStatus(store.settings.payos, o.payosOrderInt);
          if (remoteSt === "PAID") {
            o.status = "paid"; o.approvedAt = new Date().toISOString(); o.approvedBy = "payos_api_poll";
            await saveStore(env, store);
          } else if (remoteSt === "CANCELLED" || remoteSt === "EXPIRED" || isPayosTimedOut(o)) {
            o.status = "rejected"; o.rejectReason = remoteSt === "CANCELLED" ? "Đã hủy trên PayOS" : "Hết hạn thanh toán 15 phút";
            await saveStore(env, store);
          }
        }
        return jsonResp({ ok: true, order: formatOrderForClient(o, store.productOverrides) });
      }

      case "cancel_order": {
        const code = String(input.orderCode || "").trim().toUpperCase();
        const o = store.orders.find((x) => String(x.orderCode).toUpperCase() === code);
        if (!o) return jsonResp({ ok: false, error: "Không tìm thấy đơn hàng." }, 404);
        if (o.status === "pending") {
          if (o.payosOrderInt && isPayosReady(store.settings)) {
            const st = await payosFetchStatus(store.settings.payos, o.payosOrderInt);
            if (st === "PAID") {
              o.status = "paid"; o.approvedAt = new Date().toISOString(); o.approvedBy = "payos_api_poll";
              await saveStore(env, store);
              return jsonResp({ ok: true, order: formatOrderForClient(o, store.productOverrides) });
            }
            await payosCancelLink(store.settings.payos, o.payosOrderInt, "Khách hàng hủy thanh toán");
          }
          o.status = "rejected"; o.rejectReason = "Khách hàng đã hủy thanh toán";
          await saveStore(env, store);
        }
        return jsonResp({ ok: true, order: formatOrderForClient(o, store.productOverrides) });
      }

      case "lookup_orders": {
        const q = String(input.query || "").trim().toLowerCase();
        if (q.length < 4) return jsonResp({ ok: false, error: "Nhập tối thiểu 4 ký tự." }, 400);
        const matches = store.orders.filter((o) => String(o.orderCode).toLowerCase() === q || (o.customerContact && String(o.customerContact).toLowerCase() === q)).map((o) => formatOrderForClient(o, store.productOverrides));
        return jsonResp({ ok: true, orders: matches });
      }

      case "create_topup": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "user" || !store.users[claims.sub]) return jsonResp({ ok: false, error: "Vui lòng đăng nhập." }, 401);
        const username = claims.sub;
        const paid = Number(input.amount || input.paid || 0);
        if (paid < 10000) return jsonResp({ ok: false, error: "Mức nạp tối thiểu 10.000 đ." }, 400);
        if (!isPayosReady(store.settings)) return jsonResp({ ok: false, error: "Cổng PayOS chưa được gắn đủ 3 khóa trong Admin." }, 400);
        const topupCode = (input.topupCode && /^TP-[A-Z0-9]{5,10}$/.test(input.topupCode)) ? input.topupCode : ("TP-" + randHex(6));
        const payosOrderInt = Number(String(Date.now()).slice(-5) + String(Math.floor(1000 + Math.random() * 9000)));
        const baseIdx = resolveClientIndexUrl(input.clientOriginUrl, referer);
        const poRes = await payosCreateLink(store.settings.payos, payosOrderInt, paid, "NAPVI " + payosOrderInt, `${baseIdx}?payos=topup_return&topup=${encodeURIComponent(topupCode)}`, `${baseIdx}?payos=topup_cancel&topup=${encodeURIComponent(topupCode)}`);
        if (!poRes.ok || !poRes.data) return jsonResp({ ok: false, error: "PayOS lỗi: " + poRes.error }, 400);
        const tp = {
          topupCode, payosOrderInt, payos: poRes.data, username,
          date: nowVnDateTime(), createdAt: new Date().toISOString(),
          paid, bonusPercent: 0, credit: paid,
          memo: poRes.data.description, transferRef: String(input.transferRef || "").trim(), status: "pending"
        };
        store.topups.unshift(tp);
        await saveStore(env, store);
        return jsonResp({ ok: true, topup: tp, balance: store.users[username].balance });
      }

      case "check_topup": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "user" || !store.users[claims.sub]) return jsonResp({ ok: false, error: "Vui lòng đăng nhập lại." }, 401);
        const username = claims.sub;
        await syncPendingTopups(env, store, username);
        const topupCode = String(input.topupCode || "").trim().toUpperCase();
        const tp = store.topups.find((x) => String(x.topupCode).toUpperCase() === topupCode && x.username === username);
        if (!tp) return jsonResp({ ok: false, error: "Không tìm thấy lệnh nạp ví." }, 404);
        return jsonResp({ ok: true, topup: tp, balance: store.users[username].balance });
      }

      case "cancel_topup": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "user" || !store.users[claims.sub]) return jsonResp({ ok: false, error: "Vui lòng đăng nhập lại." }, 401);
        const username = claims.sub;
        const topupCode = String(input.topupCode || "").trim().toUpperCase();
        const tp = store.topups.find((x) => String(x.topupCode).toUpperCase() === topupCode && x.username === username);
        if (!tp) return jsonResp({ ok: false, error: "Không tìm thấy lệnh nạp ví." }, 404);
        if (tp.status === "pending") {
          if (tp.payosOrderInt && isPayosReady(store.settings)) {
            const st = await payosFetchStatus(store.settings.payos, tp.payosOrderInt);
            if (st === "PAID") {
              tp.status = "approved"; tp.approvedAt = new Date().toISOString(); tp.approvedBy = "payos_api_poll";
              store.users[username].balance = (Number(store.users[username].balance) || 0) + (Number(tp.credit) || 0);
              await saveStore(env, store);
              return jsonResp({ ok: true, topup: tp, balance: store.users[username].balance });
            }
            await payosCancelLink(store.settings.payos, tp.payosOrderInt, "Khách hàng hủy thanh toán nạp ví");
          }
          tp.status = "rejected"; tp.rejectReason = "Khách hàng đã hủy thanh toán";
          await saveStore(env, store);
        }
        return jsonResp({ ok: true, topup: tp, balance: store.users[username].balance });
      }

      case "webhook_payos": {
        const poCfg = store.settings.payos || {};
        if (!poCfg.checksumKey) return jsonResp({ ok: false, error: "Chưa cấu hình Checksum Key" }, 400);
        const d = input.data || {};
        const signStr = Object.keys(d).sort().map((k) => `${k}=${d[k] == null ? "" : (typeof d[k] === "object" ? JSON.stringify(d[k]) : d[k])}`).join("&");
        const expected = await hmacSha256Hex(signStr, poCfg.checksumKey.trim());
        if (input.signature && input.signature !== expected) return jsonResp({ ok: false, error: "Chữ ký không khớp" }, 403);
        const orderInt = Number(d.orderCode || 0);
        const amount = Number(d.amount || 0);
        if ((input.code === "00" || input.success === true) && orderInt > 0) {
          for (const o of store.orders) {
            if (o.status === "pending" && Number(o.payosOrderInt) === orderInt && amount >= Number(o.totalPaid)) {
              o.status = "paid"; o.approvedAt = new Date().toISOString(); o.approvedBy = "webhook_payos";
            }
          }
          for (const tp of store.topups) {
            if (tp.status === "pending" && Number(tp.payosOrderInt) === orderInt && amount >= Number(tp.paid)) {
              tp.status = "approved"; tp.approvedAt = new Date().toISOString(); tp.approvedBy = "webhook_payos";
              if (store.users[tp.username]) store.users[tp.username].balance = (Number(store.users[tp.username].balance) || 0) + Number(tp.credit);
            }
          }
          await saveStore(env, store);
        }
        return jsonResp({ ok: true, success: true });
      }

      case "submit_review": {
        store.reviews.unshift({
          id: "rv-" + randHex(6),
          author: String(input.author || "Khách hàng").trim(),
          role: String(input.role || "Khách hàng").trim(),
          stars: Math.min(5, Math.max(1, Number(input.stars) || 5)),
          product: String(input.product || "").trim(),
          text: String(input.text || "").trim(),
          date: nowVnDateTime(Date.now(), false),
          createdAt: new Date().toISOString(),
          hidden: false
        });
        await saveStore(env, store);
        return jsonResp({ ok: true });
      }

      case "submit_contact": {
        store.contacts.unshift({
          id: "ct-" + randHex(6),
          name: String(input.name || "").trim(),
          phone: String(input.phone || "").trim(),
          message: String(input.message || "").trim(),
          date: nowVnDateTime(Date.now(), false),
          createdAt: new Date().toISOString(),
          status: "new"
        });
        await saveStore(env, store);
        return jsonResp({ ok: true });
      }

      case "admin_login": {
        const u = String(input.username || "").trim();
        const p = String(input.password || "");
        if (u !== store.admin.username || (await sha256Salted(p)) !== store.admin.passHash) {
          return jsonResp({ ok: false, error: "Sai tài khoản hoặc mật khẩu Quản trị." }, 401);
        }
        const tk = await issueToken(u, "admin", secret);
        return jsonResp({ ok: true, token: tk, adminUser: u });
      }

      case "admin_dashboard": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        const safeUsers = Object.values(store.users).map((u) => ({ username: u.username, balance: Number(u.balance) || 0, locked: !!u.locked, created_at: u.created_at || "" }));
        return jsonResp({
          ok: true, adminUser: store.admin.username, settings: store.settings,
          productOverrides: store.productOverrides || {}, deletedProducts: store.deletedProducts || [],
          orders: store.orders || [], topups: store.topups || [], users: safeUsers,
          reviews: store.reviews || [], contacts: store.contacts || []
        });
      }

      case "admin_order_action": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        if (input.subAction === "delete") return jsonResp({ ok: false, error: "Không hỗ trợ xóa đơn hàng." }, 400);
        const o = store.orders.find((x) => x.orderCode === input.orderCode);
        if (!o) return jsonResp({ ok: false, error: "Không tìm thấy đơn." }, 404);
        if (input.subAction === "approve") { o.status = "paid"; o.approvedAt = new Date().toISOString(); o.approvedBy = claims.sub; }
        else if (input.subAction === "reject") o.status = "rejected";
        else if (input.subAction === "pending") o.status = "pending";
        await saveStore(env, store);
        return jsonResp({ ok: true, order: o });
      }

      case "admin_topup_action": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        if (input.subAction === "delete") return jsonResp({ ok: false, error: "Không hỗ trợ xóa lệnh nạp." }, 400);
        const tp = store.topups.find((x) => x.topupCode === input.topupCode);
        if (!tp) return jsonResp({ ok: false, error: "Không tìm thấy lệnh nạp." }, 404);
        const prev = tp.status;
        if (input.subAction === "approve" && prev !== "approved") {
          tp.status = "approved";
          if (store.users[tp.username]) store.users[tp.username].balance = (Number(store.users[tp.username].balance) || 0) + Number(tp.credit || 0);
        } else if (input.subAction === "reject") {
          if (prev === "approved" && store.users[tp.username]) store.users[tp.username].balance = Math.max(0, (Number(store.users[tp.username].balance) || 0) - Number(tp.credit || 0));
          tp.status = "rejected";
        } else if (input.subAction === "pending") {
          if (prev === "approved" && store.users[tp.username]) store.users[tp.username].balance = Math.max(0, (Number(store.users[tp.username].balance) || 0) - Number(tp.credit || 0));
          tp.status = "pending";
        }
        await saveStore(env, store);
        return jsonResp({ ok: true, topup: tp });
      }

      case "admin_user_action": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        const u = store.users[input.username];
        if (!u) return jsonResp({ ok: false, error: "Không tìm thấy user." }, 404);
        if (input.subAction === "adjust_balance") u.balance = Math.max(0, (Number(u.balance) || 0) + Number(input.delta || 0));
        else if (input.subAction === "toggle_lock") u.locked = !u.locked;
        else if (input.subAction === "reset_password") {
          if (!input.newPassword || String(input.newPassword).length < 4) return jsonResp({ ok: false, error: "Mật khẩu mới tối thiểu 4 ký tự." }, 400);
          u.passHash = await sha256Salted(input.newPassword);
          if (input.newPin && String(input.newPin).length >= 4) u.recoveryHash = await sha256Salted(input.newPin);
        }
        await saveStore(env, store);
        return jsonResp({ ok: true });
      }

      case "admin_save_product": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        const p = input.product;
        if (!p || !p.id) return jsonResp({ ok: false, error: "Thiếu ID." }, 400);
        store.productOverrides[p.id] = p;
        store.deletedProducts = (store.deletedProducts || []).filter((id) => id !== p.id);
        await saveStore(env, store);
        return jsonResp({ ok: true, product: p });
      }

      case "admin_delete_product": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        const pid = input.id;
        delete store.productOverrides[pid];
        if (!input.resetOnly && !(store.deletedProducts || []).includes(pid)) store.deletedProducts.push(pid);
        else if (input.resetOnly) store.deletedProducts = (store.deletedProducts || []).filter((id) => id !== pid);
        await saveStore(env, store);
        return jsonResp({ ok: true });
      }

      case "admin_save_settings": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        if (input.webhookSecret) store.settings.webhookSecret = input.webhookSecret;
        if (input.payos && typeof input.payos === "object") {
          const prev = store.settings.payos || {};
          const cid = input.payos.clientId != null ? String(input.payos.clientId).trim() : (prev.clientId || "");
          const ak = input.payos.apiKey != null ? String(input.payos.apiKey).trim() : (prev.apiKey || "");
          const ck = input.payos.checksumKey != null ? String(input.payos.checksumKey).trim() : (prev.checksumKey || "");
          store.settings.payos = { enabled: !!(cid && ak && ck), clientId: cid, apiKey: ak, checksumKey: ck };
        }
        if (input.bank) store.settings.bank = input.bank;
        if (input.coupons) store.settings.coupons = input.coupons;
        await saveStore(env, store);
        return jsonResp({ ok: true, settings: store.settings });
      }

      case "admin_change_password": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        if ((await sha256Salted(input.currentPassword || "")) !== store.admin.passHash) return jsonResp({ ok: false, error: "Mật khẩu cũ không đúng." }, 401);
        if (String(input.newPassword || "").length < 6) return jsonResp({ ok: false, error: "Mật khẩu mới tối thiểu 6 ký tự." }, 400);
        if (input.newUsername) store.admin.username = String(input.newUsername).trim();
        store.admin.passHash = await sha256Salted(input.newPassword);
        store.meta.secret = randHex(32);
        await saveStore(env, store);
        return jsonResp({ ok: true, token: await issueToken(store.admin.username, "admin", store.meta.secret), adminUser: store.admin.username });
      }

      case "admin_review_action": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        if (input.subAction === "delete") store.reviews = store.reviews.filter((r) => r.id !== input.id);
        else { const r = store.reviews.find((x) => x.id === input.id); if (r) r.hidden = !r.hidden; }
        await saveStore(env, store);
        return jsonResp({ ok: true });
      }

      case "admin_contact_action": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        if (input.subAction === "delete") store.contacts = store.contacts.filter((c) => c.id !== input.id);
        else { const c = store.contacts.find((x) => x.id === input.id); if (c) c.status = input.subAction === "resolve" ? "resolved" : "new"; }
        await saveStore(env, store);
        return jsonResp({ ok: true });
      }

      case "admin_import_backup": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        const bk = input.backup;
        if (!bk || typeof bk !== "object") return jsonResp({ ok: false, error: "Backup không hợp lệ." }, 400);
        ["settings", "productOverrides", "deletedProducts", "orders", "topups", "reviews", "contacts"].forEach((k) => {
          if (bk[k]) store[k] = bk[k];
        });
        if (bk.users && typeof bk.users === "object") {
          store.users = Object.assign({}, store.users, bk.users);
        }
        await saveStore(env, store);
        return jsonResp({ ok: true });
      }

      case "admin_test_payos": {
        const claims = await verifyToken(token, secret);
        if (!claims || claims.role !== "admin") return jsonResp({ ok: false, error: "Unauthorized" }, 401);
        const po = input.payos || store.settings.payos || {};
        const cid = String(po.clientId || "").trim();
        const ak = String(po.apiKey || "").trim();
        const ck = String(po.checksumKey || "").trim();
        if (!cid || !ak || !ck) return jsonResp({ ok: false, error: "Thiếu 1 trong 3 khóa PayOS." }, 400);
        const probeRes = await fetch("https://api-merchant.payos.vn/v2/payment-requests/1", {
          method: "GET",
          headers: { "x-client-id": cid, "x-api-key": ak }
        });
        const body = await probeRes.json();
        const poCode = body && body.code != null ? String(body.code) : "";
        if (probeRes.status === 401 || probeRes.status === 403 || !["00", "101"].includes(poCode)) {
          return jsonResp({ ok: false, error: `PayOS từ chối xác thực (${poCode || probeRes.status}): ${(body && body.desc) || "Khóa không hợp lệ"}` }, 400);
        }
        const sig = (await hmacSha256Hex("amount=10000&cancelUrl=https://gocytuong.vn&description=GYT&orderCode=1&returnUrl=https://gocytuong.vn", ck)).slice(0, 16);
        return jsonResp({ ok: true, message: `Đã kết nối api-merchant.payos.vn thành công • HMAC (${sig}...)` });
      }

      default:
        return jsonResp({ ok: false, error: "Unknown action: " + action }, 400);
    }
  }
};
