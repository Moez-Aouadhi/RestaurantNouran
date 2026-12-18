/* Restaurant Nouran — public site */
NR.ready().then(function () {
  "use strict";
  var I = NR.INFO, menu = NR.menu().filter(function (m) { return m.on !== false; });
  var byId = {}; menu.forEach(function (m) { byId[m.id] = m; });
  var cart = {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  $("#year").textContent = new Date().getFullYear();

  /* Header + mobile nav */
  var header = $("#header"), nav = $("#nav"), burger = $("#burger");
  function onScroll() { header.classList.toggle("solid", window.scrollY > 40); }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  function setMenu(open) {
    nav.classList.toggle("open", open); header.classList.toggle("menu-open", open);
    burger.setAttribute("aria-expanded", String(open)); burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  burger.addEventListener("click", function () { setMenu(!nav.classList.contains("open")); });
  $$("a", nav).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); burger.focus(); } });

  /* Menu: tabs + panels */
  var cats = []; menu.forEach(function (m) { if (cats.indexOf(m.cat) < 0) cats.push(m.cat); });
  var tabsBox = $("#tabs"), panels = $("#menuPanels");
  cats.forEach(function (c, i) {
    var t = el("button", "tab", c); t.type = "button"; t.setAttribute("role", "tab"); t.id = "tab-" + i;
    t.setAttribute("aria-controls", "panel-" + i); t.setAttribute("aria-selected", String(i === 0)); t.tabIndex = i === 0 ? 0 : -1;
    tabsBox.appendChild(t);
    var p = el("div", "menu-panel"); p.id = "panel-" + i; p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", t.id); p.hidden = i !== 0;
    var ul = el("ul", "menu-list");
    menu.filter(function (m) { return m.cat === c; }).forEach(function (m) {
      var li = el("li", "dish"), body = el("div", "dish-body"), line = el("div", "dish-line");
      line.appendChild(el("h3", null, m.name)); var d = el("span", "dots"); d.setAttribute("aria-hidden", "true"); line.appendChild(d);
      line.appendChild(el("span", "price", NR.money(m.price)));
      body.appendChild(line); if (m.desc) body.appendChild(el("p", null, m.desc));
      var add = el("button", "add", "+"); add.type = "button"; add.dataset.add = m.id; add.setAttribute("aria-label", "Add " + m.name + " to my booking");
      li.appendChild(body); li.appendChild(add); ul.appendChild(li);
    });
    p.appendChild(ul); panels.appendChild(p);
  });
  var tabs = $$(".tab");
  function selectTab(t) {
    tabs.forEach(function (x) { var on = x === t; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute("aria-controls")).hidden = !on; });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { var n = tabs[(i + d + tabs.length) % tabs.length]; selectTab(n); n.focus(); }
    });
  });

  /* Dish picker in the booking form */
  var picker = $("#picker");
  cats.forEach(function (c) {
    picker.appendChild(el("p", "picker-cat", c));
    menu.filter(function (m) { return m.cat === c; }).forEach(function (m) {
      var row = el("div", "pick"); row.dataset.id = m.id;
      var name = el("div", "pick-name"); name.appendChild(el("strong", null, m.name)); name.appendChild(el("span", null, NR.money(m.price)));
      var q = el("div", "qty");
      var minus = el("button", null, "−"); minus.type = "button"; minus.setAttribute("aria-label", "Remove one " + m.name);
      var out = el("output", null, "0"); out.setAttribute("aria-live", "polite");
      var plus = el("button", null, "+"); plus.type = "button"; plus.setAttribute("aria-label", "Add one " + m.name);
      minus.addEventListener("click", function () { change(m.id, -1); });
      plus.addEventListener("click", function () { change(m.id, 1); });
      q.appendChild(minus); q.appendChild(out); q.appendChild(plus);
      row.appendChild(name); row.appendChild(q); picker.appendChild(row);
    });
  });
  function change(id, d) { var q = Math.max(0, Math.min(50, (cart[id] || 0) + d)); if (q) cart[id] = q; else delete cart[id]; render(); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-add]"); if (!b) return;
    change(b.dataset.add, 1); b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse");
  });

  /* Summary */
  var fDate = $("#fDate"), fPersons = $("#fPersons"), selectedTime = "";
  fDate.min = NR.isoDate(new Date());
  var max = new Date(); max.setDate(max.getDate() + I.maxDaysAhead); fDate.max = NR.isoDate(max);
  fPersons.max = I.maxGuests;
  function render() {
    $$(".pick").forEach(function (r) { var q = cart[r.dataset.id] || 0; r.querySelector("output").textContent = q; r.classList.toggle("has", q > 0); });
    var list = $("#sItems"); list.textContent = ""; var total = 0, count = 0;
    Object.keys(cart).forEach(function (id) {
      var m = byId[id], q = cart[id]; total += q * m.price; count += q;
      var li = el("li"); li.appendChild(el("span", null, q + " × " + m.name)); li.appendChild(el("span", null, NR.money(q * m.price))); list.appendChild(li);
    });
    if (!count) list.appendChild(el("li", "sum-empty", "No dishes selected yet."));
    $("#sTotal").textContent = NR.money(total);
    $("#sPersons").textContent = fPersons.value;
    $("#sDate").textContent = fDate.value ? new Date(fDate.value + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "—";
    $("#sTime").textContent = selectedTime || "—";
    var fc = $("#fabCount"); fc.hidden = !count; fc.textContent = count;
  }

  /* Guests */
  $$("[data-step]").forEach(function (b) {
    b.addEventListener("click", function () { fPersons.value = Math.max(1, Math.min(I.maxGuests, (+fPersons.value || 1) + (+b.dataset.step))); fPersons.dispatchEvent(new Event("change")); });
  });
  fPersons.addEventListener("change", function () { fPersons.value = Math.max(1, Math.min(I.maxGuests, Math.round(+fPersons.value) || 1)); paintSlots(); render(); });

  /* Time slots with remaining seats */
  var slotsBox = $("#slots"), slotData = [];
  function loadSlots() {
    selectedTime = ""; slotData = []; slotsBox.textContent = "";
    if (!fDate.value) { slotsBox.appendChild(el("p", "slots-hint", "Choose a date first.")); return; }
    if (fDate.value < fDate.min || fDate.value > fDate.max) { slotsBox.appendChild(el("p", "slots-hint", "Online booking is open for the next " + I.maxDaysAhead + " days.")); return; }
    var booked = NR.bookedCovers(fDate.value), now = new Date(), isToday = fDate.value === NR.isoDate(now);
    var limit = new Date(now.getTime() + 30 * 60000); var lim = ("0" + limit.getHours()).slice(-2) + ":" + ("0" + limit.getMinutes()).slice(-2);
    I.slots.forEach(function (t) { if (isToday && t <= lim) return; slotData.push({ time: t, left: Math.max(0, I.capacityPerSlot - (booked[t] || 0)) }); });
    if (!slotData.length) slotsBox.appendChild(el("p", "slots-hint", "No more time slots today — please choose another date or call us."));
    paintSlots();
  }
  function paintSlots() {
    if (!slotData.length) return;
    slotsBox.textContent = ""; var p = +fPersons.value;
    slotData.forEach(function (s) {
      var b = el("button", "slot"); b.type = "button"; b.setAttribute("role", "radio");
      var full = s.left < p; b.disabled = full; b.setAttribute("aria-checked", String(s.time === selectedTime && !full));
      b.appendChild(document.createTextNode(s.time));
      b.appendChild(el("small", null, s.left === 0 ? "full" : full ? s.left + " left" : "available"));
      b.addEventListener("click", function () { selectedTime = s.time; paintSlots(); render(); });
      slotsBox.appendChild(b);
    });
    if (selectedTime && !slotData.some(function (s) { return s.time === selectedTime && s.left >= p; })) { selectedTime = ""; render(); }
  }
  fDate.addEventListener("change", function () { loadSlots(); render(); NR.pullPublic().then(loadSlots, function () {}); });

  /* Submit */
  var form = $("#bookingForm"), err = $("#formError");
  function showError(msg, field) {
    err.textContent = msg; err.hidden = false;
    $$("[aria-invalid]", form).forEach(function (x) { x.removeAttribute("aria-invalid"); });
    if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); } else err.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault(); err.hidden = true;
    if (form.website.value) return;
    if (!fDate.value) return showError("Please choose a date.", fDate);
    if (!selectedTime) return showError("Please choose an arrival time.");
    var name = form.name.value.trim(), phone = form.phone.value.trim();
    if (name.length < 2) return showError("Please enter your name.", form.name);
    if (!/^[+\d][\d\s().-]{6,30}$/.test(phone)) return showError("Please enter a valid phone number.", form.phone);
    var guests = +fPersons.value, booked = NR.bookedCovers(fDate.value)[selectedTime] || 0;
    if (booked + guests > I.capacityPerSlot) { loadSlots(); return showError("This time slot just filled up — please pick another time."); }
    var order = Object.keys(cart).map(function (id) { var m = byId[id]; return { id: id, name: m.name, price: m.price, qty: cart[id] }; });
    var total = order.reduce(function (s, x) { return s + x.price * x.qty; }, 0);
    var r = { id: "", name: name, phone: phone, date: fDate.value, time: selectedTime, guests: guests,
      notes: form.notes.value.trim(), order: order, total: total, billed: null, status: "Pending", created: new Date().toISOString() };
    var btn = $("#submitBtn"), label = btn.textContent;
    btn.disabled = true; btn.textContent = "Sending…";
    NR.book(r).then(function (r) {
      btn.disabled = false; btn.textContent = label;
      done(r);
    }, function (err) {
      btn.disabled = false; btn.textContent = label;
      NR.pullPublic().then(loadSlots, function () {});
      showError((err && err.message) || "Your booking could not be sent. Please try again or call us.");
    });
  });
  function done(r) {
    var guests = r.guests, total = r.total;
    $("#cRef").textContent = r.id;
    $("#cText").textContent = "Table for " + guests + " guest" + (guests > 1 ? "s" : "") + " on " +
      new Date(r.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + " at " + r.time +
      (total ? ". Pre-ordered dishes: " + NR.money(total) + "." : ".");
    $("#bookingGrid").hidden = true; var c = $("#confirm"); c.hidden = false; c.focus(); c.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  $("#newBooking").addEventListener("click", function () { window.location.hash = "book"; window.location.reload(); });

  /* Floating button hides over the booking section */
  var fab = $("#fab");
  if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { fab.classList.toggle("hide", en[0].isIntersecting); }, { threshold: 0.05 }).observe($("#book"));

  /* Reveal on scroll, active nav link, hero parallax */
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && "IntersectionObserver" in window) {
    document.documentElement.classList.add("js");
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }); }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    $$(".reveal").forEach(function (n) { io.observe(n); });
    var links = $$('.nav a[href^="#"]:not(.btn)');
    var spy = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) links.forEach(function (l) { l.classList.toggle("active", l.getAttribute("href") === "#" + x.target.id); }); });
    }, { rootMargin: "-45% 0px -50% 0px" });
    links.forEach(function (l) { var t = document.querySelector(l.getAttribute("href")); if (t) spy.observe(t); });
    var cards = $(".hero-cards");
    if (cards && window.matchMedia("(pointer: fine)").matches) {
      $(".hero").addEventListener("mousemove", function (e) {
        cards.style.transform = "translate(" + (e.clientX / innerWidth - .5) * 16 + "px," + (e.clientY / innerHeight - .5) * 16 + "px)";
      });
    }
  }

  /* Gallery lightbox */
  var items = $$(".g-item"), lb = $("#lightbox"), lbImg = $("#lbImg"), cur = 0, last = null;
  function show(i) { cur = (i + items.length) % items.length; lbImg.src = items[cur].dataset.full; lbImg.alt = items[cur].querySelector("img").alt; }
  function closeLb() { lb.hidden = true; document.body.style.overflow = ""; if (last) last.focus(); }
  items.forEach(function (b, i) { b.addEventListener("click", function () { last = b; show(i); lb.hidden = false; document.body.style.overflow = "hidden"; $("#lbClose").focus(); }); });
  $("#lbClose").addEventListener("click", closeLb);
  $("#lbPrev").addEventListener("click", function () { show(cur - 1); });
  $("#lbNext").addEventListener("click", function () { show(cur + 1); });
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLb(); if (e.key === "ArrowLeft") show(cur - 1); if (e.key === "ArrowRight") show(cur + 1);
  });

  render();
});
