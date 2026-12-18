/* ==========================================================
   Restaurant Nouran — shared data layer (browser storage)
   ----------------------------------------------------------
   This front-end version stores reservations and the menu in
   the visitor's browser (localStorage). It is a showcase /
   prototype: for real customers, connect a server + database
   (a PHP + MySQL version is available).
   ========================================================== */
window.NR = (function () {
  "use strict";

  var INFO = {
    name: "Restaurant Nouran",
    nameAr: "مطعم نوران",
    address: "Aïn Boumarchine, Aïn Draham 8130, Jendouba, Tunisia",
    phone: "+216 50 408 230",
    tel: "+21650408230",
    instagram: "https://www.instagram.com/restaurantnouran/",
    facebook: "https://www.facebook.com/profile.php?id=100063707102269",
    currency: "TND",
    slots: ["12:00","12:30","13:00","13:30","14:00","14:30","15:00","15:30","18:30","19:00","19:30","20:00","20:30","21:00","21:30","22:00","22:30"],
    capacityPerSlot: 40,
    maxGuests: 30,
    maxDaysAhead: 60
  };

  /* Sample menu — prices are placeholders, edit them in the admin "Menu" page */
  var DEFAULT_MENU = [
    { id: "g1", cat: "From the grill", name: "Lamb chops", desc: "Grilled over the embers, served with salad, fries and tabouna bread", price: 35, on: true },
    { id: "g2", cat: "From the grill", name: "Half grilled chicken", desc: "Marinated with garlic, lemon and mountain herbs", price: 18, on: true },
    { id: "g3", cat: "From the grill", name: "Whole grilled chicken", desc: "To share, with salad and fries", price: 32, on: true },
    { id: "g4", cat: "From the grill", name: "Homemade merguez", desc: "Spiced lamb sausages, wood-fire grilled", price: 16, on: true },
    { id: "g5", cat: "From the grill", name: "Mixed grill platter", desc: "Lamb, chicken, merguez and liver — the chef's platter", price: 42, on: true },
    { id: "g6", cat: "From the grill", name: "Grilled lamb liver", desc: "Skewers with cumin and salt", price: 20, on: true },
    { id: "s1", cat: "Starters & salads", name: "Slata mechouia", desc: "Fire-roasted peppers and tomatoes, garlic, olive oil, tuna and egg", price: 8, on: true },
    { id: "s2", cat: "Starters & salads", name: "Tunisian salad", desc: "Tomato, cucumber, onion, pepper, olives and olive oil", price: 6, on: true },
    { id: "s3", cat: "Starters & salads", name: "Brik with egg", desc: "Crispy malsouka pastry, runny egg, tuna and parsley", price: 5, on: true },
    { id: "s4", cat: "Starters & salads", name: "Chorba", desc: "Lamb soup with cracked wheat, served hot", price: 7, on: true },
    { id: "p1", cat: "Home cooking", name: "Ojja merguez", desc: "Eggs poached in a spicy tomato sauce with grilled merguez", price: 14, on: true },
    { id: "p2", cat: "Home cooking", name: "Lamb couscous", desc: "Hand-rolled semolina, lamb and garden vegetables", price: 28, on: true },
    { id: "a1", cat: "Sides", name: "Tabouna bread", desc: "Baked in the traditional clay oven", price: 2, on: true },
    { id: "a2", cat: "Sides", name: "Homemade fries", desc: "", price: 4, on: true },
    { id: "d1", cat: "Drinks & tea", name: "Mint tea", desc: "Brewed on the embers", price: 3, on: true },
    { id: "d2", cat: "Drinks & tea", name: "Pine-nut tea", desc: "", price: 6, on: true },
    { id: "d3", cat: "Drinks & tea", name: "Coffee", desc: "", price: 3, on: true },
    { id: "d4", cat: "Drinks & tea", name: "Fresh lemonade", desc: "", price: 5, on: true },
    { id: "d5", cat: "Drinks & tea", name: "Soft drink", desc: "", price: 3, on: true },
    { id: "d6", cat: "Drinks & tea", name: "Mineral water 1.5 L", desc: "", price: 2, on: true }
  ];

  var K = { menu: "nouran.menu.v2", res: "nouran.reservations.v2", pass: "nouran.adminHash", session: "nouran.session" };

  function read(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function write(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }

  /* ---------- Two modes ----------
     server: api.php is reachable → every booking, from any device, is stored on the server.
     local:  no PHP (file opened from disk, static host) → demo mode, stored in this browser only. */
  var mode = "local", cache = { menu: null, reservations: [], booked: {} }, tokenKey = "nouran.token";
  var API = "api.php";
  function api(action, data) {
    var opt = { method: data ? "POST" : "GET", headers: { "Content-Type": "application/json" }, cache: "no-store" };
    var t = getToken(); if (t) opt.headers["X-Nouran-Token"] = t;
    if (data) opt.body = JSON.stringify(data);
    return fetch(API + "?a=" + action + "&_=" + Date.now(), opt).then(function (r) {
      return r.json().catch(function () { throw new Error("The server did not answer correctly."); }).then(function (j) {
        if (r.status === 401) { setToken(null); var e = new Error(j.error || "Session expired"); e.auth = true; throw e; }
        if (!j.ok) throw new Error(j.error || "Server error");
        return j;
      });
    });
  }
  function getToken() { try { return sessionStorage.getItem(tokenKey); } catch (e) { return cache.token || null; } }
  function setToken(t) { cache.token = t; try { t ? sessionStorage.setItem(tokenKey, t) : sessionStorage.removeItem(tokenKey); } catch (e) {} }

  var readyP = null;
  function ready() {
    if (readyP) return readyP;
    if (location.protocol === "file:" || !window.fetch) return (readyP = Promise.resolve(mode));
    var timeout = new Promise(function (res) { setTimeout(function () { res(null); }, 6000); });
    readyP = Promise.race([api("public").catch(function () { return null; }), timeout]).then(function (j) {
      if (j && j.ok) { mode = "server"; cache.menu = j.menu; cache.booked = j.booked || {}; }
      return mode;
    });
    return readyP;
  }
  function pullPublic() { return mode === "server" ? api("public").then(function (j) { cache.menu = j.menu; cache.booked = j.booked || {}; }) : Promise.resolve(); }

  function menu() { return (mode === "server" ? cache.menu : read(K.menu, null)) || DEFAULT_MENU.slice(); }
  function reservations() { return mode === "server" ? cache.reservations : read(K.res, []); }

  /* Public booking */
  function book(r) {
    if (mode === "server") return api("book", { name: r.name, phone: r.phone, date: r.date, time: r.time, guests: r.guests, notes: r.notes, website: r.website || "",
      order: r.order.map(function (o) { return { id: o.id, qty: o.qty }; }), menuFallback: cache.menu ? null : DEFAULT_MENU })
      .then(function (j) { r.id = j.id; r.total = j.total; return pullPublic().then(function () { return r; }); });
    var all = read(K.res, []); r.id = ref(); all.unshift(r); write(K.res, all); return Promise.resolve(r);
  }

  /* Staff */
  function login(pw) {
    if (mode === "server") return api("login", { password: pw }).then(function (j) { setToken(j.token); return pullAll(); });
    return sha256(pw).then(function (h) { if (h !== (read(K.pass, null) || DEFAULT_HASH)) throw new Error("Incorrect password."); setToken("local:" + h); });
  }
  function isSignedIn() {
    var t = getToken(); if (!t) return Promise.resolve(false);
    if (mode === "server") return pullAll().then(function () { return true; }, function () { return false; });
    return Promise.resolve(t === "local:" + (read(K.pass, null) || DEFAULT_HASH));
  }
  function logout() { var p = mode === "server" ? api("logout", {}).catch(function () {}) : Promise.resolve(); return p.then(function () { setToken(null); }); }
  function pullAll() { return mode === "server" ? api("all").then(apply) : Promise.resolve(); }
  function apply(j) { cache.menu = j.menu; cache.reservations = j.reservations || []; return j; }
  function op(data, localFn) {
    if (mode === "server") return api("op", data).then(apply);
    localFn(); return Promise.resolve();
  }
  function resUpdate(id, patch) { return op({ op: "update", id: id, patch: patch }, function () { var a = read(K.res, []); a.forEach(function (r) { if (r.id === id) Object.assign(r, patch); }); write(K.res, a); }); }
  function resDelete(id) { return op({ op: "delete", id: id }, function () { write(K.res, read(K.res, []).filter(function (r) { return r.id !== id; })); }); }
  function resAdd(r) { return op({ op: "add", res: r }, function () { var a = read(K.res, []); r.id = ref(); a.unshift(r); write(K.res, a); }); }
  function resReplace(list) { return op({ op: "replace", reservations: list }, function () { write(K.res, list); }); }
  function resAppend(list) { return op({ op: "append", reservations: list }, function () { write(K.res, read(K.res, []).concat(list)); }); }
  function saveMenu(m) { return op({ op: "menu", menu: m }, function () { write(K.menu, m); }); }
  function changePassword(cur, nw) {
    if (mode === "server") return api("op", { op: "password", cur: cur, new: nw });
    return sha256(cur).then(function (h) {
      if (h !== (read(K.pass, null) || DEFAULT_HASH)) throw new Error("Current password is incorrect.");
      return sha256(nw).then(function (nh) { write(K.pass, nh); setToken("local:" + nh); });
    });
  }

  function money(n, short) {
    n = Number(n || 0);
    var dec = short || n % 1 === 0 ? 0 : 3;
    return n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace(/,/g, " ") + " " + INFO.currency;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ref() { var a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "NR-"; for (var i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
  function isoDate(d) { var z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }

  function bookedCovers(date) {
    if (mode === "server" && !cache.reservations.length) return Object.assign({}, cache.booked[date] || {});
    var out = {};
    reservations().forEach(function (r) { if (r.date === date && r.status !== "Cancelled") out[r.time] = (out[r.time] || 0) + Number(r.guests); });
    return out;
  }

  /* SHA-256 of the admin password (default: Nour2026!) */
  var DEFAULT_HASH = "ada7359fa3ce12fb6dc572179082cb5ad4794e293ad638cf773e4a8b01534f1a";
  /* Pure-JS fallback: crypto.subtle is missing on http:// hosting and some file:// setups */
  function sha256js(bytes) {
    var K2 = [], H = [], i, j, isPrime = function (n) { for (var f = 2; f * f <= n; f++) if (n % f === 0) return false; return true; };
    for (var c = 2, n = 0; n < 64; c++) if (isPrime(c)) { if (n < 8) H[n] = (Math.pow(c, 1 / 2) * 4294967296) | 0; K2[n++] = (Math.pow(c, 1 / 3) * 4294967296) | 0; }
    var l = bytes.length, words = [];
    for (i = 0; i < l; i++) words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    words[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
    var total = (((l + 8) >> 6) + 1) * 16; while (words.length < total) words.push(0);
    words[total - 1] = l * 8; for (i = 0; i < total; i++) words[i] |= 0;
    var r = function (x, k) { return (x >>> k) | (x << (32 - k)); };
    for (i = 0; i < total; i += 16) {
      var w = words.slice(i, i + 16), a = H.slice(0);
      for (j = 0; j < 64; j++) {
        if (j >= 16) { var w15 = w[j - 15], w2 = w[j - 2]; w[j] = (w[j - 16] + (r(w15, 7) ^ r(w15, 18) ^ (w15 >>> 3)) + w[j - 7] + (r(w2, 17) ^ r(w2, 19) ^ (w2 >>> 10))) | 0; }
        var t1 = (a[7] + (r(a[4], 6) ^ r(a[4], 11) ^ r(a[4], 25)) + ((a[4] & a[5]) ^ (~a[4] & a[6])) + K2[j] + w[j]) | 0;
        var t2 = ((r(a[0], 2) ^ r(a[0], 13) ^ r(a[0], 22)) + ((a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]))) | 0;
        a = [(t1 + t2) | 0].concat(a.slice(0, 7)); a[4] = (a[4] + t1) | 0;
      }
      for (j = 0; j < 8; j++) H[j] = (H[j] + a[j]) | 0;
    }
    return H.map(function (h) { return ("00000000" + (h >>> 0).toString(16)).slice(-8); }).join("");
  }
  function sha256(text) {
    var data = new TextEncoder().encode(text);
    try {
      if (window.crypto && crypto.subtle) return crypto.subtle.digest("SHA-256", data).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
      }).catch(function () { return sha256js(data); });
    } catch (e) {}
    return Promise.resolve(sha256js(data));
  }

  return {
    INFO: INFO, DEFAULT_MENU: DEFAULT_MENU, K: K, read: read, write: write,
    menu: menu, saveMenu: saveMenu, reservations: reservations,
    ready: ready, mode: function () { return mode; }, book: book, pullPublic: pullPublic,
    login: login, logout: logout, isSignedIn: isSignedIn, pullAll: pullAll, changePassword: changePassword,
    resUpdate: resUpdate, resDelete: resDelete, resAdd: resAdd, resReplace: resReplace, resAppend: resAppend,
    money: money, esc: esc, ref: ref, isoDate: isoDate, bookedCovers: bookedCovers, sha256: sha256, sha256js: sha256js, DEFAULT_HASH: DEFAULT_HASH
  };
})();
