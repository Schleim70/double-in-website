// Eigener Kalender im Seitendesign. Liest die Termine von api/events.php;
// bearbeitet werden sie auf der Seite /admin (siehe ANLEITUNG-KALENDER.md).
(function () {
  "use strict";

  var config = window.DOUBLE_IN_CALENDAR || {};
  var TZ = config.timeZone || "Europe/Berlin";
  var MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var MONTHS_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  var WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  var WEEKDAYS_LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var ICON_PREV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var ICON_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  var roots = document.querySelectorAll("[data-calendar]");
  if (!roots.length) return;

  // ---------- Datums-Helfer (alles als "JJJJ-MM-TT"-Text in der Zeitzone des Lokals) ----------
  var dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function dayKeyOf(date) { return dayFormatter.format(date); }
  function parseKey(key) {
    var p = key.split("-");
    return { y: +p[0], m: +p[1], d: +p[2] };
  }
  function keyFromParts(y, m, d) { return y + "-" + pad(m) + "-" + pad(d); }
  function addDays(key, n) {
    var p = parseKey(key);
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n, 12));
    return keyFromParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  function weekdayIndex(key) { // 0 = Montag … 6 = Sonntag
    var p = parseKey(key);
    return (new Date(Date.UTC(p.y, p.m - 1, p.d, 12)).getUTCDay() + 6) % 7;
  }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function longDate(key) {
    var p = parseKey(key);
    var wd = WEEKDAYS_LONG[new Date(Date.UTC(p.y, p.m - 1, p.d, 12)).getUTCDay()];
    return wd + ", " + p.d + ". " + MONTHS[p.m - 1] + " " + p.y;
  }
  function shortDate(key) {
    var p = parseKey(key);
    return p.d + ". " + MONTHS_SHORT[p.m - 1];
  }

  // ---------- Termine aufbereiten ----------
  // Gespeichert werden Termine so (siehe api/events.php):
  // { id, title, date, endDate, allDay, start, end, description, repeat: "none"|"weekly", until }
  function cleanTime(value) { return /^\d{1,2}:\d{2}$/.test(value || "") ? (value.length === 4 ? "0" + value : value) : ""; }
  function isKey(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || ""); }

  function expandEvent(raw, windowStart, windowEnd) {
    if (!raw || !isKey(raw.date)) return [];
    var allDay = Boolean(raw.allDay) || !cleanTime(raw.start);
    var endDate = isKey(raw.endDate) && raw.endDate >= raw.date ? raw.endDate : raw.date;
    var span = Math.round((Date.parse(endDate + "T12:00:00Z") - Date.parse(raw.date + "T12:00:00Z")) / 86400000);
    var base = {
      title: String(raw.title || "").trim() || "Veranstaltung",
      description: String(raw.description || "").trim(),
      allDay: allDay,
      startTime: allDay ? "" : cleanTime(raw.start),
      endTime: allDay ? "" : cleanTime(raw.end)
    };
    var out = [];
    var repeats = raw.repeat === "weekly";
    var last = repeats ? (isKey(raw.until) ? raw.until : windowEnd) : raw.date;
    if (last > windowEnd) last = windowEnd;
    for (var k = raw.date, guard = 0; k <= last && guard < 600; k = addDays(k, repeats ? 7 : 1000000), guard++) {
      var occEnd = addDays(k, span);
      if (occEnd >= windowStart) out.push(Object.assign({}, base, { startKey: k, endKey: occEnd }));
      if (!repeats) break;
    }
    return out;
  }

  function eventSortKey(ev) { return ev.startKey + (ev.allDay ? "00:00" : ev.startTime); }

  function eventOnDay(ev, key) { return ev.startKey <= key && key <= ev.endKey; }

  function timeLabel(ev, key) {
    if (ev.allDay) return ev.startKey === ev.endKey ? "Ganztägig" : "Ganztägig · " + shortDate(ev.startKey) + " – " + shortDate(ev.endKey);
    if (ev.startKey === ev.endKey) {
      return ev.endTime && ev.endTime !== ev.startTime ? ev.startTime + " – " + ev.endTime + " Uhr" : ev.startTime + " Uhr";
    }
    if (key === ev.startKey) return "ab " + ev.startTime + " Uhr · bis " + shortDate(ev.endKey);
    if (key === ev.endKey) return ev.endTime ? "bis " + ev.endTime + " Uhr" : "Ganztägig";
    return "Ganztägig";
  }

  // ---------- Daten laden (einmal für alle Kalender auf der Seite) ----------
  var eventsPromise = null;
  function loadEvents() {
    if (eventsPromise) return eventsPromise;
    eventsPromise = new Promise(function (resolve, reject) {
      if (/[?&]demo=1(&|$)/.test(window.location.search)) { resolve(demoEvents()); return; }
      var today = dayKeyOf(new Date());
      var from = addDays(today, -62), to = addDays(today, 430);
      fetch(config.eventsUrl || "api/events.php", { cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw new Error("http-" + response.status);
          return response.json();
        })
        .then(function (data) {
          var list = [];
          (data.events || []).forEach(function (raw) { list = list.concat(expandEvent(raw, from, to)); });
          resolve(list.sort(function (a, b) { return eventSortKey(a) < eventSortKey(b) ? -1 : 1; }));
        })
        .catch(reject);
    });
    return eventsPromise;
  }


  // Beispieltermine nur zur Design-Vorschau (Seite mit ?demo=1 öffnen)
  function demoEvents() {
    var t = dayKeyOf(new Date());
    function ev(offset, title, time, extra) {
      var k = addDays(t, offset);
      return Object.assign({ title: title, description: "", allDay: !time, startKey: k, endKey: k, startTime: time || "", endTime: "" }, extra || {});
    }
    return [
      ev(1, "Dart-Abend", "19:30", { endTime: "23:00", description: "Offenes Dart-Turnier, jeder ist willkommen." }),
      ev(3, "Fußball live: Bundesliga", "18:30", { endTime: "21:00" }),
      ev(3, "Cocktail-Abend", "20:00", { endTime: "01:00" }),
      ev(8, "Geschlossene Gesellschaft", null, { description: "Heute ist nur für Gäste mit Reservierung geöffnet." }),
      ev(12, "Live-Musik", "20:30", { endTime: "23:30" }),
      ev(14, "Oktoberfest", null, { endKey: addDays(t, 16), description: "Drei Tage Wiesn-Stimmung mit Brezn und Maß." })
    ].sort(function (a, b) { return eventSortKey(a) < eventSortKey(b) ? -1 : 1; });
  }

  // ---------- Darstellung ----------
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function Calendar(root) {
    this.root = root;
    this.events = [];
    this.today = dayKeyOf(new Date());
    var t = parseKey(this.today);
    this.year = t.y;
    this.month = t.m;
    this.selected = null;
    this.limit = 12;
    this.build();
  }

  Calendar.prototype.build = function () {
    var self = this;
    var root = this.root;
    root.classList.add("di-cal");
    root.textContent = "";

    var main = el("div", "di-cal-main");
    var head = el("div", "di-cal-head");
    this.prevBtn = el("button", "di-cal-nav");
    this.prevBtn.type = "button";
    this.prevBtn.setAttribute("aria-label", "Vorheriger Monat");
    this.prevBtn.innerHTML = ICON_PREV;
    this.nextBtn = el("button", "di-cal-nav");
    this.nextBtn.type = "button";
    this.nextBtn.setAttribute("aria-label", "Nächster Monat");
    this.nextBtn.innerHTML = ICON_NEXT;
    this.title = el("h3", "di-cal-title");
    this.title.setAttribute("aria-live", "polite");
    this.todayBtn = el("button", "di-cal-today", "Heute");
    this.todayBtn.type = "button";
    head.appendChild(this.prevBtn);
    head.appendChild(this.title);
    head.appendChild(this.nextBtn);
    head.appendChild(this.todayBtn);

    var weekdays = el("div", "di-cal-weekdays");
    weekdays.setAttribute("aria-hidden", "true");
    WEEKDAYS.forEach(function (w) { weekdays.appendChild(el("span", "", w)); });

    this.grid = el("div", "di-cal-grid");
    this.status = el("p", "di-cal-status", "Termine werden geladen …");
    this.status.setAttribute("role", "status");

    main.appendChild(head);
    main.appendChild(weekdays);
    main.appendChild(this.grid);
    main.appendChild(this.status);

    var side = el("aside", "di-cal-side");
    side.setAttribute("aria-label", "Termine");
    this.sideTitle = el("h4", "di-cal-side-title");
    this.sideTitle.setAttribute("aria-live", "polite");
    this.allBtn = el("button", "di-cal-all", "Alle kommenden Termine");
    this.allBtn.type = "button";
    this.allBtn.hidden = true;
    this.list = el("div", "di-cal-list");
    side.appendChild(this.sideTitle);
    side.appendChild(this.allBtn);
    side.appendChild(this.list);

    root.appendChild(main);
    root.appendChild(side);

    this.prevBtn.addEventListener("click", function () { self.shiftMonth(-1); });
    this.nextBtn.addEventListener("click", function () { self.shiftMonth(1); });
    this.todayBtn.addEventListener("click", function () {
      var t = parseKey(self.today);
      self.year = t.y; self.month = t.m; self.selected = null;
      self.render();
    });
    this.allBtn.addEventListener("click", function () { self.selected = null; self.render(); });
    this.grid.addEventListener("click", function (event) {
      var cell = event.target.closest("[data-day]");
      if (!cell) return;
      var key = cell.getAttribute("data-day");
      self.selected = self.selected === key ? null : key;
      var p = parseKey(key);
      if (p.y !== self.year || p.m !== self.month) { self.year = p.y; self.month = p.m; }
      self.render();
      var again = self.grid.querySelector('[data-day="' + key + '"]');
      if (again) again.focus({ preventScroll: true });
    });

    this.render();
  };

  Calendar.prototype.shiftMonth = function (delta) {
    var m = this.month + delta, y = this.year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    this.year = y; this.month = m;
    this.render();
  };

  Calendar.prototype.setEvents = function (events) {
    this.events = events;
    this.status.hidden = true;
    this.render();
  };

  Calendar.prototype.setError = function (message) {
    this.status.hidden = false;
    this.status.classList.add("is-error");
    this.status.textContent = message;
    this.list.textContent = "";
    this.sideTitle.textContent = "Termine";
  };

  Calendar.prototype.render = function () {
    this.title.textContent = MONTHS[this.month - 1] + " " + this.year;
    this.renderGrid();
    this.renderList();
  };

  Calendar.prototype.eventsOn = function (key) {
    return this.events.filter(function (ev) { return eventOnDay(ev, key); });
  };

  Calendar.prototype.renderGrid = function () {
    var self = this;
    var first = keyFromParts(this.year, this.month, 1);
    var offset = weekdayIndex(first);
    var total = daysInMonth(this.year, this.month);
    var cells = Math.ceil((offset + total) / 7) * 7;
    var frag = document.createDocumentFragment();

    for (var i = 0; i < cells; i++) {
      var key = addDays(first, i - offset);
      var inMonth = i >= offset && i < offset + total;
      var dayEvents = this.eventsOn(key);
      var cell = el("button", "di-cal-day");
      cell.type = "button";
      cell.setAttribute("data-day", key);
      if (!inMonth) cell.classList.add("is-outside");
      if (key === this.today) cell.classList.add("is-today");
      if (key === this.selected) cell.classList.add("is-selected");
      if (dayEvents.length) cell.classList.add("has-events");
      if (key === this.selected) cell.setAttribute("aria-pressed", "true");
      else cell.setAttribute("aria-pressed", "false");

      var p = parseKey(key);
      cell.setAttribute("aria-label", longDate(key) + (dayEvents.length ? ", " + dayEvents.length + (dayEvents.length === 1 ? " Termin" : " Termine") : ", keine Termine"));
      cell.appendChild(el("span", "di-cal-num", String(p.d)));

      if (dayEvents.length) {
        var chips = el("span", "di-cal-chips");
        dayEvents.slice(0, 2).forEach(function (ev) { chips.appendChild(el("span", "di-cal-chip", ev.title)); });
        if (dayEvents.length > 2) chips.appendChild(el("span", "di-cal-more", "+" + (dayEvents.length - 2) + " weitere"));
        cell.appendChild(chips);
        var dots = el("span", "di-cal-dots");
        for (var d = 0; d < Math.min(3, dayEvents.length); d++) dots.appendChild(el("i"));
        cell.appendChild(dots);
      }
      frag.appendChild(cell);
    }
    this.grid.textContent = "";
    this.grid.appendChild(frag);
    this.grid.style.setProperty("--rows", String(cells / 7));
  };

  Calendar.prototype.renderList = function () {
    var self = this;
    this.list.textContent = "";
    var items = [];

    if (this.selected) {
      this.sideTitle.textContent = longDate(this.selected);
      this.allBtn.hidden = false;
      this.eventsOn(this.selected).forEach(function (ev) { items.push({ ev: ev, key: self.selected }); });
      if (!items.length) {
        this.list.appendChild(el("p", "di-cal-empty", "An diesem Tag ist nichts geplant."));
        return;
      }
    } else {
      this.sideTitle.textContent = "Nächste Termine";
      this.allBtn.hidden = true;
      var today = this.today;
      this.events.forEach(function (ev) {
        if (ev.endKey < today) return;
        items.push({ ev: ev, key: ev.startKey < today ? today : ev.startKey });
      });
      if (!items.length) {
        if (this.status.hidden) this.list.appendChild(el("p", "di-cal-empty", "Aktuell sind keine Termine eingetragen."));
        return;
      }
    }

    // Ohne ausgewählten Tag nur die nächsten Termine zeigen (wöchentliche Wiederholungen ergeben sonst endlose Listen)
    var hiddenCount = 0;
    if (!this.selected && items.length > this.limit) {
      hiddenCount = items.length - this.limit;
      items = items.slice(0, this.limit);
    }

    var lastKey = null;
    items.forEach(function (item) {
      if (!self.selected && item.key !== lastKey) {
        var dateEl = el("h5", "di-cal-date", item.key === self.today ? "Heute" : longDate(item.key));
        self.list.appendChild(dateEl);
        lastKey = item.key;
      }
      var card = el("div", "di-cal-event");
      card.appendChild(el("p", "di-cal-event-time", timeLabel(item.ev, item.key)));
      card.appendChild(el("h6", "di-cal-event-title", item.ev.title));
      if (item.ev.description) card.appendChild(el("p", "di-cal-event-text", item.ev.description));
      self.list.appendChild(card);
    });

    if (hiddenCount) {
      var more = el("button", "di-cal-all di-cal-showmore", "Mehr anzeigen (" + hiddenCount + " weitere)");
      more.type = "button";
      more.addEventListener("click", function () { self.limit += 12; self.renderList(); });
      this.list.appendChild(more);
    }
  };

  // ---------- Start ----------
  var calendars = Array.prototype.map.call(roots, function (root) { return new Calendar(root); });

  loadEvents().then(function (events) {
    calendars.forEach(function (c) { c.setEvents(events); });
  }).catch(function (error) {
    var message = "Die Termine konnten gerade nicht geladen werden. Bitte versuche es später noch einmal.";
    calendars.forEach(function (c) { c.setError(message); });
  });
})();
