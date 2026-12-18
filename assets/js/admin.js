/* Restaurant Nouran — staff area */
(function () {
  "use strict";
  var ROOT = document.getElementById("adminRoot");
  if (!ROOT) return;
  var $ = function (s, r) { return (r || ROOT).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || ROOT).querySelectorAll(s)); };

  /* ---------- Staff area lives inside index.html: #admin/... opens it, any other address shows the website ---------- */
  var siteTitle = document.title, siteScroll = 0;
  function isAdminHash() { return /^#admin(\/|$)/.test(location.hash); }
  function openAdmin() {
    if (!document.documentElement.classList.contains("admin-mode")) siteScroll = window.scrollY;
    document.getElementById("siteCss").disabled = true; document.getElementById("adminCss").disabled = false;
    document.documentElement.classList.add("admin-mode"); ROOT.hidden = false;
    document.title = "Staff area — Restaurant Nouran"; window.scrollTo(0, 0);
  }
  function closeAdmin() {
    if (!document.documentElement.classList.contains("admin-mode")) return;
    ROOT.hidden = true; document.documentElement.classList.remove("admin-mode");
    document.getElementById("adminCss").disabled = true; document.getElementById("siteCss").disabled = false;
    document.title = siteTitle;
  }
  function showLogin() { $("#app").hidden = true; $("#login").hidden = false; $("#pw").value = ""; $("#loginErr").hidden = true; setTimeout(function () { $("#pw").focus(); }, 50); }
  function toSite() {
    closeAdmin();
    try { history.pushState(null, "", location.pathname + location.search); } catch (e) { location.hash = "top"; }
    window.scrollTo(0, 0);
  }
  ROOT.addEventListener("click", function (e) { if (e.target.closest("[data-to-site]")) { e.preventDefault(); toSite(); } });
  var esc = NR.esc, money = NR.money;
  var STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"];
  var REVENUE = ["Confirmed", "Completed"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var COLORS = { Pending: "#C7892B", Confirmed: "#2D5B8A", Completed: "#2F6B45", Cancelled: "#9E3324" };
  var amount = function (r) { return r.billed != null && r.billed !== "" ? Number(r.billed) : Number(r.total || 0); };
  var counts = function (r) { return REVENUE.indexOf(r.status) >= 0; };
  var fmtDate = function (d) { return d ? d.split("-").reverse().join("/") : ""; };

  /* ---------- Login / logout ---------- */
  var signedIn = false;
  function fail(err) {
    if (err && err.auth) { signedIn = false; showLogin(); return; }
    flash((err && err.message) || "Something went wrong. Please try again.", "error");
  }
  function enter() {
    signedIn = true; if (!isAdminHash()) { try { history.replaceState(null, "", "#admin/overview"); } catch (e) { location.hash = "admin/overview"; } } openAdmin(); $("#login").hidden = true; $("#app").hidden = false; snapshot = dataKey();
    var m = $("#modeNote");
    if (NR.mode() === "server") { m.textContent = "● Online: bookings from all devices"; m.className = "mode-note ok"; }
    else { m.textContent = ""; m.className = "mode-note"; m.hidden = true; }
    route();
  }
  function leave() { signedIn = false; NR.logout().then(function () { showLogin(); toSite(); }); }
  $("#loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = e.target.querySelector("button"); btn.disabled = true;
    NR.ready().then(function () { return NR.login($("#pw").value); }).then(function () { btn.disabled = false; enter(); }, function (err) {
      btn.disabled = false; var er = $("#loginErr"); er.textContent = (err && err.message) || "Incorrect password."; er.hidden = false; $("#pw").select();
    });
  });
  $$("[data-logout]").forEach(function (b) { b.addEventListener("click", leave); });

  /* ---------- Navigation ---------- */
  var TITLES = { overview: "Dashboard", reservations: "Reservations", menu: "Menu & prices", customers: "Customers", settings: "Settings" };
  function route() {
    var page = (location.hash.split("/")[1] || "overview"); if (!TITLES[page]) page = "overview";
    $$(".panel").forEach(function (p) { p.hidden = p.id !== "p-" + page; });
    $$("[data-nav]").forEach(function (a) { if (a.dataset.nav === page) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    $("#pageTitle").textContent = TITLES[page];
    $("#side").classList.remove("open");
    ({ overview: drawOverview, reservations: drawReservations, menu: drawMenu, customers: drawCustomers, settings: function () {} })[page]();
    badge();
  }
  function onAddress() {
    if (!isAdminHash()) return closeAdmin();
    openAdmin();
    if (signedIn) enter(); else showLogin();
  }
  window.addEventListener("hashchange", onAddress);
  window.addEventListener("popstate", onAddress);

  /* ---------- Live refresh: new bookings appear without reloading ---------- */
  var snapshot = "";
  function dataKey() { return JSON.stringify(NR.reservations()) + "|" + JSON.stringify(NR.menu()); }
  function busy() { var a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest(".detail, #addForm, #dishForm, #pwForm"); }
  var pulling = false;
  function refresh() {
    if (!signedIn || pulling || ROOT.hidden) return;
    if (NR.mode() === "server") { pulling = true; NR.pullAll().then(function () { pulling = false; redraw(); }, function (e) { pulling = false; if (e && e.auth) fail(e); }); }
    else redraw();
  }
  function redraw() {
    var k = dataKey(); if (k === snapshot) return;
    var prev = snapshot ? JSON.parse(snapshot.slice(0, snapshot.lastIndexOf("|")) || "[]").length : 0;
    snapshot = k;
    if (busy()) return;
    var open = $$("tr.detail:not([hidden])").map(function (r) { return r.id; });
    route();
    open.forEach(function (id) { var r = document.getElementById(id); if (r) { r.hidden = false; var b = $('[data-detail="' + id.slice(2) + '"]'); if (b) { b.textContent = "Close"; b.setAttribute("aria-expanded", "true"); } } });
    var now = NR.reservations().length; if (now > prev) flash((now - prev) + " new booking request" + (now - prev > 1 ? "s" : "") + " received.");
  }
  window.addEventListener("storage", refresh);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  setInterval(refresh, 4000);
  $("#sideToggle").addEventListener("click", function () { var o = $("#side").classList.toggle("open"); this.setAttribute("aria-expanded", String(o)); });
  function flash(msg, type) {
    var f = $("#flash"); f.textContent = msg; f.className = "alert" + (type ? " alert-" + type : " alert-ok"); f.hidden = false;
    clearTimeout(flash.t); flash.t = setTimeout(function () { f.hidden = true; }, 3500);
  }
  function badge() {
    var n = NR.reservations().filter(function (r) { return r.status === "Pending" && r.date >= NR.isoDate(new Date()); }).length;
    var b = $("#pendingBadge"); b.hidden = !n; b.textContent = n;
  }

  /* ---------- Dashboard ---------- */
  var charts = {};
  function drawOverview() {
    var all = NR.reservations(), today = NR.isoDate(new Date()), now = new Date();
    var curY = String(now.getFullYear()), curM = today.slice(0, 7);
    var byMonth = {}, byYear = {}, nYear = {};
    all.filter(counts).forEach(function (r) {
      var y = r.date.slice(0, 4), m = +r.date.slice(5, 7);
      byMonth[y] = byMonth[y] || {}; byMonth[y][m] = (byMonth[y][m] || 0) + amount(r);
      byYear[y] = (byYear[y] || 0) + amount(r); nYear[y] = (nYear[y] || 0) + 1;
    });
    var years = Object.keys(byYear); if (years.indexOf(curY) < 0) years.push(curY); years.sort().reverse();
    var sel = $("#yearSel"), keep = sel.value || curY;
    sel.innerHTML = years.map(function (y) { return "<option" + (y === keep ? " selected" : "") + ">" + y + "</option>"; }).join("");
    var year = sel.value, prev = String(+year - 1);

    var month = all.filter(function (r) { return counts(r) && r.date.slice(0, 7) === curM; });
    var mTotal = month.reduce(function (s, r) { return s + amount(r); }, 0);
    var yTotal = byYear[year] || 0, pTotal = byYear[prev] || 0, n = nYear[year] || 0;
    $("#kMonthLabel").textContent = "Revenue · " + now.toLocaleDateString("en-GB", { month: "long" });
    $("#kMonth").textContent = money(mTotal, true);
    $("#kMonthSub").textContent = month.length + " bookings · " + month.reduce(function (s, r) { return s + Number(r.guests); }, 0) + " guests";
    $("#kYearLabel").textContent = "Revenue · " + year;
    $("#kYear").textContent = money(yTotal, true);
    $("#kYearSub").innerHTML = pTotal ? '<b class="' + (yTotal >= pTotal ? "up" : "down") + '">' + (yTotal >= pTotal ? "+" : "") + ((yTotal / pTotal - 1) * 100).toFixed(1) + " %</b> vs " + prev : "—";
    $("#kAvg").textContent = money(n ? yTotal / n : 0, true); $("#kAvgSub").textContent = "in " + year;
    $("#kPending").textContent = all.filter(function (r) { return r.status === "Pending" && r.date >= today; }).length;

    var serie = [], serieP = [];
    for (var m = 1; m <= 12; m++) { serie.push(Math.round(((byMonth[year] || {})[m] || 0) * 1000) / 1000); serieP.push(Math.round(((byMonth[prev] || {})[m] || 0) * 1000) / 1000); }
    $("#thY").textContent = year; $("#thP").textContent = prev;
    $("#monthRows").innerHTML = MONTHS.map(function (l, i) { return "<tr><td>" + l + '</td><td class="num">' + money(serie[i], true) + '</td><td class="num">' + money(serieP[i], true) + "</td></tr>"; }).join("");
    var ys = Object.keys(byYear).sort();
    $("#yearRows").innerHTML = ys.slice().reverse().map(function (y) { return "<tr><td>" + y + '</td><td class="num">' + nYear[y] + '</td><td class="num">' + money(byYear[y], true) + "</td></tr>"; }).join("") || '<tr><td colspan="3" class="muted">No revenue yet.</td></tr>';

    var top = {};
    all.filter(function (r) { return counts(r) && r.date.slice(0, 4) === year; }).forEach(function (r) {
      (r.order || []).forEach(function (o) { top[o.name] = top[o.name] || { q: 0, t: 0 }; top[o.name].q += o.qty; top[o.name].t += o.qty * o.price; });
    });
    $("#topYear").textContent = year;
    $("#topRows").innerHTML = Object.keys(top).sort(function (a, b) { return top[b].q - top[a].q; }).slice(0, 6)
      .map(function (k) { return "<tr><td>" + esc(k) + '</td><td class="num">' + top[k].q + '</td><td class="num">' + money(top[k].t, true) + "</td></tr>"; }).join("") || '<tr><td colspan="3" class="muted">No pre-orders this year.</td></tr>';

    var st = {}; STATUSES.forEach(function (s) { st[s] = 0; });
    all.filter(function (r) { return r.date.slice(0, 4) === year; }).forEach(function (r) { st[r.status]++; });
    var tot = STATUSES.reduce(function (s, k) { return s + st[k]; }, 0) || 1;
    $("#statusMix").innerHTML = '<p class="muted small">Bookings by status in ' + year + '</p><div class="status-bar">' +
      STATUSES.map(function (s) { return '<span style="width:' + (st[s] / tot * 100) + "%;background:" + COLORS[s] + '"></span>'; }).join("") +
      '</div><div class="status-legend">' + STATUSES.map(function (s) { return '<span><i style="background:' + COLORS[s] + '"></i>' + s + " <b>" + st[s] + "</b></span>"; }).join("") + "</div>";

    var up = all.filter(function (r) { return r.date >= today && (r.status === "Pending" || r.status === "Confirmed"); })
      .sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }).slice(0, 8);
    $("#upRows").innerHTML = up.map(function (r) {
      return "<tr><td>" + fmtDate(r.date) + "</td><td>" + esc(r.time) + "</td><td>" + esc(r.name) + '</td><td><a href="tel:' + esc(r.phone.replace(/[^\d+]/g, "")) + '">' + esc(r.phone) +
        '</a></td><td class="num">' + esc(r.guests) + '</td><td class="num">' + money(amount(r), true) + '</td><td><span class="badge b-' + r.status + '">' + r.status + "</span></td></tr>";
    }).join("") || '<tr><td colspan="7" class="muted">No upcoming reservations.</td></tr>';

    if (!window.Chart) return;
    Chart.defaults.font.family = "Outfit, sans-serif"; Chart.defaults.color = "#6E6258";
    var tip = { callbacks: { label: function (c) { return " " + c.dataset.label + ": " + money(c.parsed.y, true); } } };
    var yAxis = { beginAtZero: true, grid: { color: "#EFE8DC" }, border: { display: false }, ticks: { maxTicksLimit: 6, callback: function (v) { return money(v, true); } } };
    if (charts.m) charts.m.destroy(); if (charts.y) charts.y.destroy();
    charts.m = new Chart($("#chartMonth"), { type: "bar",
      data: { labels: MONTHS, datasets: [{ label: year, data: serie, backgroundColor: "#EE7D3F", borderRadius: 6, maxBarThickness: 34 }, { label: prev, data: serieP, backgroundColor: "#D8D0C1", borderRadius: 6, maxBarThickness: 34 }] },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { position: "top", align: "end", labels: { boxWidth: 12, boxHeight: 12, useBorderRadius: true, borderRadius: 3 } }, tooltip: tip },
        scales: { x: { grid: { display: false } }, y: yAxis } } });
    charts.y = new Chart($("#chartYear"), { type: "bar",
      data: { labels: ys, datasets: [{ label: "Revenue", data: ys.map(function (y) { return byYear[y]; }), backgroundColor: ys.map(function (y) { return y === year ? "#EE7D3F" : "#0E1912"; }), borderRadius: 6, maxBarThickness: 48 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip }, scales: { x: { grid: { display: false } }, y: yAxis } } });
  }
  $("#yearSel").addEventListener("change", drawOverview);
  document.addEventListener("click", function (e) { if (e.target.closest("[data-filter-pending]")) { $("#fStatus").value = "Pending"; $("#fFrom").value = ""; $("#fSort").value = "upcoming"; } });

  /* ---------- Reservations ---------- */
  var page = 1, PER = 25;
  function isNew(r) { return r.status === "Pending" && !r.demo && Date.now() - new Date(r.created).getTime() < 48 * 3600e3; }
  function filtered() {
    var q = $("#fQ").value.trim().toLowerCase(), s = $("#fStatus").value, f = $("#fFrom").value, t = $("#fTo").value;
    if ($("#fSort").value === "upcoming" && !f) f = NR.isoDate(new Date());
    return NR.reservations().filter(function (r) {
      return (!q || (r.name + " " + r.phone + " " + r.id).toLowerCase().indexOf(q) >= 0) && (!s || r.status === s) && (!f || r.date >= f) && (!t || r.date <= t);
    }).sort({
      created: function (a, b) { return String(b.created).localeCompare(String(a.created)); },
      upcoming: function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); },
      date: function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); }
    }[$("#fSort").value] || function () { return 0; });
  }
  function drawReservations() {
    var list = filtered(), pages = Math.max(1, Math.ceil(list.length / PER)); page = Math.min(page, pages);
    var rev = list.filter(counts).reduce(function (s, r) { return s + amount(r); }, 0);
    $("#resSummary").innerHTML = "<strong>" + list.length + "</strong> reservations · <strong>" + list.reduce(function (s, r) { return s + Number(r.guests); }, 0) +
      "</strong> guests · revenue (confirmed + completed): <strong>" + money(rev, true) + "</strong>";
    $("#resRows").innerHTML = list.slice((page - 1) * PER, page * PER).map(function (r) {
      var dishes = (r.order || []).reduce(function (s, o) { return s + o.qty; }, 0);
      return '<tr class="res-main"><td class="mono">' + esc(r.id) + "</td><td>" + fmtDate(r.date) + "</td><td>" + esc(r.time) + "</td><td>" + esc(r.name) + (isNew(r) ? ' <span class="badge b-new">New</span>' : "") +
        '</td><td><a href="tel:' + esc(String(r.phone).replace(/[^\d+]/g, "")) + '">' + esc(r.phone) + '</a></td><td class="num">' + esc(r.guests) + "</td><td>" +
        (dishes ? dishes + " dish(es)" : '<span class="muted">—</span>') + '</td><td class="num">' + money(amount(r), true) + "</td><td>" +
        '<label class="sr" for="st-' + r.id + '">Status</label><select id="st-' + r.id + '" class="status-select s-' + r.status + '" data-status="' + r.id + '">' +
        STATUSES.map(function (s) { return "<option" + (s === r.status ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></td>" +
        '<td><button type="button" class="btn btn-ghost btn-xs" data-detail="' + r.id + '" aria-expanded="false">Details</button></td></tr>' +
        '<tr class="detail" id="d-' + r.id + '" hidden><td colspan="10"><div class="detail-in"><div><h3>Pre-ordered dishes</h3>' +
        ((r.order || []).length ? '<ul class="lines">' + r.order.map(function (o) { return "<li><span>" + o.qty + " × " + esc(o.name) + "</span><span>" + money(o.qty * o.price) + "</span></li>"; }).join("") + "</ul>"
          : '<p class="muted">No dishes chosen in advance.</p>') +
        '<p class="meta">Requested on ' + new Date(r.created).toLocaleString("en-GB") + (r.notes ? "<br>Request: " + esc(r.notes) : "") + "</p></div>" +
        '<form class="form" data-update="' + r.id + '"><label>Billed amount (TND)<input name="billed" inputmode="decimal" value="' + (r.billed != null ? r.billed : "") + '" placeholder="' + Number(r.total || 0) + '"></label>' +
        '<label>Notes<textarea name="notes" rows="2">' + esc(r.notes) + '</textarea></label><div><button class="btn btn-sm">Save</button></div></form>' +
        '<div class="delete-form"><button type="button" class="link danger" data-delete="' + r.id + '">Delete</button></div></div></td></tr>';
    }).join("") || '<tr><td colspan="10" class="muted">No reservation matches.</td></tr>';
    $("#pager").innerHTML = pages > 1 ? (page > 1 ? '<a href="#admin/reservations" data-page="' + (page - 1) + '">← Previous</a>' : "") + "<span>Page " + page + " / " + pages + "</span>" +
      (page < pages ? '<a href="#admin/reservations" data-page="' + (page + 1) + '">Next →</a>' : "") : "";
  }
  ["#fQ", "#fStatus", "#fFrom", "#fTo", "#fSort"].forEach(function (s) { $(s).addEventListener("input", function () { page = 1; drawReservations(); }); });
  $("#fReset").addEventListener("click", function () { $("#filters").reset(); page = 1; drawReservations(); });
  /* after each change: remember the new state so it is not announced as "new" */
  function saved(msg) { return function () { snapshot = dataKey(); if (msg) flash(msg); route(); }; }
  $("#resRows").addEventListener("change", function (e) {
    var s = e.target.closest("[data-status]"); if (!s) return;
    NR.resUpdate(s.dataset.status, { status: s.value }).then(saved("Status updated."), fail);
  });
  $("#resRows").addEventListener("click", function (e) {
    var d = e.target.closest("[data-detail]");
    if (d) { var row = $("#d-" + d.dataset.detail), o = row.hidden; row.hidden = !o; d.setAttribute("aria-expanded", String(o)); d.textContent = o ? "Close" : "Details"; }
    var x = e.target.closest("[data-delete]");
    if (x && confirm("Delete reservation " + x.dataset.delete + " permanently?")) { NR.resDelete(x.dataset.delete).then(saved("Reservation deleted."), fail); }
  });
  $("#resRows").addEventListener("submit", function (e) {
    var f = e.target.closest("[data-update]"); if (!f) return; e.preventDefault();
    var v = f.billed.value.replace(",", ".").trim();
    if (v !== "" && (isNaN(v) || +v < 0)) return flash("Invalid amount.", "error");
    NR.resUpdate(f.dataset.update, { billed: v === "" ? null : Math.round(+v * 1000) / 1000, notes: f.notes.value.trim() }).then(saved("Reservation saved."), fail);
  });
  $("#pager").addEventListener("click", function (e) { var a = e.target.closest("[data-page]"); if (a) { e.preventDefault(); page = +a.dataset.page; drawReservations(); } });
  $("#addForm").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, b = f.billed.value.replace(",", ".").trim();
    NR.resAdd({ id: "", name: f.name.value.trim(), phone: f.phone.value.trim(), date: f.date.value, time: f.time.value, guests: +f.guests.value,
      notes: f.notes.value.trim(), order: [], total: 0, billed: b && !isNaN(b) ? +b : null, status: "Confirmed", created: new Date().toISOString() })
      .then(function () { f.reset(); $("#addCard").open = false; saved("Reservation added.")(); }, fail);
  });
  $("#exportCsv").addEventListener("click", function () {
    var q = function (v) { v = String(v == null ? "" : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [["Reference", "Date", "Time", "Customer", "Phone", "Guests", "Dishes", "Total (TND)", "Status", "Notes", "Requested on"].join(";")];
    filtered().forEach(function (r) {
      lines.push([r.id, r.date, r.time, r.name, r.phone, r.guests, (r.order || []).map(function (o) { return o.qty + " x " + o.name; }).join(", "),
        amount(r).toFixed(3).replace(".", ","), r.status, r.notes, r.created].map(q).join(";"));
    });
    download("\uFEFF" + lines.join("\r\n"), "nouran-reservations-" + NR.isoDate(new Date()) + ".csv", "text/csv;charset=utf-8");
  });
  function download(text, name, type) { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); }

  /* ---------- Menu ---------- */
  function drawMenu() {
    var m = NR.menu(), cats = []; m.forEach(function (d) { if (cats.indexOf(d.cat) < 0) cats.push(d.cat); });
    $("#catList").innerHTML = cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("");
    $("#menuCats").innerHTML = cats.map(function (c) {
      return '<section class="card"><h2 class="cat-title">' + esc(c) + '</h2><ul class="item-list">' + m.filter(function (d) { return d.cat === c; }).map(function (d) {
        return '<li class="' + (d.on === false ? "off" : "") + '"><div class="item-main"><strong>' + esc(d.name) + "</strong>" + (d.on === false ? ' <span class="badge b-Cancelled">Hidden</span>' : "") +
          (d.desc ? '<span class="muted small">' + esc(d.desc) + "</span>" : "") + '</div><span class="item-price">' + money(d.price) + '</span><div class="item-actions">' +
          '<button type="button" class="btn btn-ghost btn-xs" data-edit="' + d.id + '">Edit</button><button type="button" class="btn btn-ghost btn-xs" data-toggle="' + d.id + '">' + (d.on === false ? "Show" : "Hide") +
          '</button><button type="button" class="link danger" data-del="' + d.id + '">Delete</button></div></li>';
      }).join("") + "</ul></section>";
    }).join("");
  }
  function resetDishForm() { var f = $("#dishForm"); f.reset(); f.id.value = ""; $("#dishFormTitle").textContent = "Add a dish"; $("#dishSubmit").textContent = "Add to the menu"; $("#dishCancel").hidden = true; }
  $("#dishCancel").addEventListener("click", resetDishForm);
  $("#dishForm").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, price = f.price.value.replace(",", ".").trim();
    if (isNaN(price) || +price < 0) return flash("Invalid price.", "error");
    var m = NR.menu(), d = { id: f.id.value || "m" + Date.now().toString(36), name: f.name.value.trim(), desc: f.desc.value.trim(), price: Math.round(+price * 1000) / 1000, cat: f.cat.value.trim(), on: f.on.checked };
    var i = m.findIndex(function (x) { return x.id === d.id; }); if (i >= 0) m[i] = d; else m.push(d);
    NR.saveMenu(m).then(function () { resetDishForm(); saved(i >= 0 ? "“" + d.name + "” updated." : "“" + d.name + "” added to the menu.")(); }, fail);
  });
  $("#menuCats").addEventListener("click", function (e) {
    var m = NR.menu(), b;
    if ((b = e.target.closest("[data-edit]"))) {
      var d = m.find(function (x) { return x.id === b.dataset.edit; }), f = $("#dishForm");
      f.id.value = d.id; f.name.value = d.name; f.desc.value = d.desc || ""; f.price.value = d.price; f.cat.value = d.cat; f.on.checked = d.on !== false;
      $("#dishFormTitle").textContent = "Edit “" + d.name + "”"; $("#dishSubmit").textContent = "Save"; $("#dishCancel").hidden = false;
      $("#dishFormCard").scrollIntoView({ behavior: "smooth" }); f.name.focus();
    } else if ((b = e.target.closest("[data-toggle]"))) {
      m.forEach(function (x) { if (x.id === b.dataset.toggle) x.on = x.on === false; }); NR.saveMenu(m).then(saved(), fail);
    } else if ((b = e.target.closest("[data-del]")) && confirm("Delete this dish? Past reservations keep its name and price.")) {
      NR.saveMenu(m.filter(function (x) { return x.id !== b.dataset.del; })).then(saved("Dish deleted."), fail);
    }
  });
  $("#resetMenu").addEventListener("click", function () { if (confirm("Replace the current menu with the sample menu?")) { NR.saveMenu(NR.DEFAULT_MENU.slice()).then(saved("Sample menu restored."), fail); } });

  /* ---------- Customers ---------- */
  function drawCustomers() {
    var q = $("#cQ").value.trim().toLowerCase(), map = {};
    NR.reservations().forEach(function (r) {
      var k = String(r.phone).replace(/\D/g, ""); var c = map[k] || (map[k] = { name: r.name, phone: r.phone, n: 0, g: 0, t: 0, last: "" });
      if (r.status !== "Cancelled") { c.n++; c.g += Number(r.guests); }
      if (counts(r)) c.t += amount(r);
      if (r.date > c.last) { c.last = r.date; c.name = r.name; }
    });
    var list = Object.keys(map).map(function (k) { return map[k]; }).filter(function (c) { return !q || (c.name + " " + c.phone).toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return b.t - a.t; });
    $("#custRows").innerHTML = list.slice(0, 300).map(function (c) {
      return "<tr><td>" + esc(c.name) + '</td><td><a href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, "")) + '">' + esc(c.phone) + '</a></td><td class="num">' + c.n + '</td><td class="num">' + c.g +
        '</td><td class="num">' + money(c.t, true) + "</td><td>" + fmtDate(c.last) + "</td></tr>";
    }).join("") || '<tr><td colspan="6" class="muted">Customers appear after their first reservation.</td></tr>';
  }
  $("#cQ").addEventListener("input", drawCustomers);

  /* ---------- Settings ---------- */
  $("#pwForm").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target;
    if (f.new.value !== f.conf.value) return flash("The two new passwords do not match.", "error");
    NR.changePassword(f.cur.value, f.new.value).then(function () { f.reset(); flash("Password updated."); }, fail);
  });
  $("#backup").addEventListener("click", function () {
    download(JSON.stringify({ app: "nouran", saved: new Date().toISOString(), menu: NR.menu(), reservations: NR.reservations() }, null, 2), "nouran-backup-" + NR.isoDate(new Date()) + ".json", "application/json");
  });
  $("#restore").addEventListener("change", function (e) {
    var file = e.target.files[0]; if (!file) return;
    file.text().then(function (t) {
      var d = JSON.parse(t); if (d.app !== "nouran" || !Array.isArray(d.reservations)) throw new Error();
      if (!confirm("Replace the current data with this backup (" + d.reservations.length + " reservations)?")) return;
      return NR.resReplace(d.reservations).then(function () { return Array.isArray(d.menu) ? NR.saveMenu(d.menu) : null; }).then(saved("Backup restored."), fail);
    }).catch(function () { flash("This file is not a valid Nouran backup.", "error"); });
    e.target.value = "";
  });
  $("#wipe").addEventListener("click", function () { if (confirm("Delete ALL reservations? Download a backup first if needed.")) { NR.resReplace([]).then(saved("All reservations deleted."), fail); } });

  NR.ready().then(NR.isSignedIn).then(function (ok) {
    if (ok) signedIn = true;
    if (isAdminHash()) { if (ok) enter(); else onAddress(); }
  });
})();
