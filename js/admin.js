// Verwaltungsseite für den Kalender (admin/index.html). Spricht mit api/events.php.
(function () {
  "use strict";

  var API = "../api/events.php";
  var WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var WEEKDAYS_PLURAL = ["Sonntage", "Montage", "Dienstage", "Mittwoche", "Donnerstage", "Freitage", "Samstage"];

  var state = { events: [], rev: 0, csrf: "", editingId: null, busy: false };
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Hilfsfunktionen ----------
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function weekdayOf(key) { return new Date(key + "T12:00:00").getDay(); }
  function germanDate(key) {
    var p = key.split("-");
    return WEEKDAYS[weekdayOf(key)].slice(0, 2) + ", " + (+p[2]) + "." + (+p[1]) + "." + p[0];
  }
  function newId() {
    var s = "";
    var chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (var i = 0; i < 12; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }
  function show(node, visible) { node.hidden = !visible; }
  function setMsg(node, text, kind) {
    node.textContent = text || "";
    node.className = "adm-msg" + (kind ? " is-" + kind : "");
    show(node, Boolean(text));
  }

  function api(method, payload, query) {
    var options = { method: method, credentials: "same-origin", headers: {}, cache: "no-store" };
    if (payload) {
      options.headers["Content-Type"] = "application/json";
      if (state.csrf) options.headers["X-CSRF-Token"] = state.csrf;
      options.body = JSON.stringify(payload);
    }
    return fetch(API + (query || ""), options).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var error = new Error(data.error || "Es ist ein Fehler aufgetreten (" + response.status + ").");
          error.status = response.status;
          throw error;
        }
        return data;
      });
    });
  }

  // ---------- Ansichten ----------
  function showLogin(message) {
    show($("loading"), false);
    show($("manager"), false);
    show($("login"), true);
    setMsg($("login-error"), message, "error");
    $("password").value = "";
  }

  function showManager() {
    show($("loading"), false);
    show($("login"), false);
    show($("manager"), true);
    renderList();
  }

  function isPast(ev) {
    var today = todayKey();
    if (ev.repeat === "weekly") return Boolean(ev.until) && ev.until < today;
    return (ev.endDate || ev.date) < today;
  }

  function describeTime(ev) {
    if (ev.allDay) return "ganztägig";
    return ev.start + (ev.end ? " – " + ev.end : "") + " Uhr";
  }

  function renderList() {
    var list = $("event-list");
    list.textContent = "";
    var showPast = $("show-past").checked;
    var items = state.events.filter(function (ev) { return showPast || !isPast(ev); });
    items.sort(function (a, b) {
      var aPast = isPast(a), bPast = isPast(b);
      if (aPast !== bPast) return aPast ? 1 : -1;
      var ka = a.date + (a.start || ""), kb = b.date + (b.start || "");
      if (ka === kb) return 0;
      return (ka < kb ? -1 : 1) * (aPast ? -1 : 1);
    });

    if (!items.length) {
      var empty = document.createElement("p");
      empty.className = "adm-empty";
      empty.textContent = state.events.length ? "Keine kommenden Termine. Haken bei „Vergangene anzeigen“ setzen, um ältere zu sehen." : "Noch keine Termine eingetragen. Mit „+ Neuer Termin“ geht es los.";
      list.appendChild(empty);
      return;
    }

    items.forEach(function (ev) {
      var box = document.createElement("div");
      box.className = "adm-event" + (isPast(ev) ? " is-past" : "");

      var date = document.createElement("p");
      date.className = "adm-event-date";
      var when = germanDate(ev.date) + (ev.endDate && ev.endDate !== ev.date ? " bis " + germanDate(ev.endDate) : "");
      date.textContent = when + " · " + describeTime(ev);

      var title = document.createElement("p");
      title.className = "adm-event-title";
      title.textContent = ev.title;
      box.appendChild(date);
      box.appendChild(title);

      var meta = [];
      if (ev.repeat === "weekly") meta.push("Wiederholt sich jede Woche (" + WEEKDAYS_PLURAL[weekdayOf(ev.date)] + ")" + (ev.until ? " bis " + germanDate(ev.until) : ""));
      if (meta.length) {
        var m = document.createElement("p");
        m.className = "adm-event-meta";
        m.textContent = meta.join(" · ");
        box.appendChild(m);
      }

      var actions = document.createElement("div");
      actions.className = "adm-actions";
      var edit = document.createElement("button");
      edit.type = "button";
      edit.className = "adm-btn";
      edit.textContent = "Bearbeiten";
      edit.addEventListener("click", function () { openForm(ev); });
      var del = document.createElement("button");
      del.type = "button";
      del.className = "adm-btn is-danger";
      del.textContent = "Löschen";
      del.addEventListener("click", function () { removeEvent(ev); });
      actions.appendChild(edit);
      actions.appendChild(del);
      box.appendChild(actions);
      list.appendChild(box);
    });
  }

  // ---------- Formular ----------
  function syncFormVisibility() {
    show($("time-row"), !$("f-allday").checked);
    show($("until-row"), $("f-repeat").value === "weekly");
  }

  function openForm(ev) {
    state.editingId = ev ? ev.id : null;
    $("form-title").textContent = ev ? "Termin bearbeiten" : "Neuer Termin";
    $("f-title").value = ev ? ev.title : "";
    $("f-date").value = ev ? ev.date : todayKey();
    $("f-allday").checked = ev ? ev.allDay : false;
    $("f-start").value = ev ? ev.start : "19:00";
    $("f-end").value = ev ? ev.end : "";
    $("f-enddate").value = ev ? ev.endDate : "";
    $("f-desc").value = ev ? ev.description : "";
    $("f-repeat").value = ev ? ev.repeat : "none";
    $("f-until").value = ev ? ev.until : "";
    setMsg($("form-error"), "");
    setMsg($("status"), "");
    syncFormVisibility();
    show($("event-form"), true);
    show($("list-card"), false);
    $("event-form").scrollIntoView({ behavior: "smooth", block: "start" });
    $("f-title").focus({ preventScroll: true });
  }

  function closeForm() {
    show($("event-form"), false);
    show($("list-card"), true);
    state.editingId = null;
  }

  function readForm() {
    var allDay = $("f-allday").checked;
    return {
      id: state.editingId || newId(),
      title: $("f-title").value.trim(),
      date: $("f-date").value,
      endDate: $("f-enddate").value,
      allDay: allDay,
      start: allDay ? "" : $("f-start").value,
      end: allDay ? "" : $("f-end").value,
      description: $("f-desc").value.trim(),
      repeat: $("f-repeat").value,
      until: $("f-repeat").value === "weekly" ? $("f-until").value : ""
    };
  }

  function validate(ev) {
    if (!ev.title) return "Bitte einen Titel eingeben.";
    if (!ev.date) return "Bitte ein Datum wählen.";
    if (ev.endDate && ev.endDate < ev.date) return "Das letzte Datum darf nicht vor dem Datum liegen.";
    if (!ev.allDay && !ev.start) return "Bitte die Uhrzeit des Beginns eingeben – oder „Ganztägig“ ankreuzen.";
    if (ev.repeat === "weekly" && ev.until && ev.until < ev.date) return "„Wiederholen bis“ darf nicht vor dem Datum liegen.";
    return "";
  }

  // ---------- Speichern ----------
  function saveAll(nextEvents, successText, isUndo) {
    if (state.busy) return Promise.resolve(false);
    state.busy = true;
    var previous = state.events;
    var buttons = document.querySelectorAll(".adm-btn");
    buttons.forEach(function (b) { b.disabled = true; });
    return api("POST", { action: "save", rev: state.rev, events: nextEvents })
      .then(function (data) {
        state.events = data.events;
        state.rev = data.rev;
        showStatus(successText, isUndo ? null : previous);
        return true;
      })
      .catch(function (error) {
        if (error.status === 401) { showLogin("Bitte erneut anmelden."); return false; }
        var target = $("event-form").hidden ? $("status") : $("form-error");
        setMsg(target, error.message, "error");
        return false;
      })
      .then(function (ok) {
        state.busy = false;
        buttons.forEach(function (b) { b.disabled = false; });
        return ok;
      });
  }

  // Meldung nach dem Speichern; mit "Rückgängig machen", solange nichts Neues gespeichert wurde
  function showStatus(text, undoEvents) {
    var node = $("status");
    setMsg(node, text, "ok");
    if (!undoEvents) return;
    node.appendChild(document.createTextNode(" "));
    var undo = document.createElement("button");
    undo.type = "button";
    undo.className = "adm-btn";
    undo.textContent = "↩ Rückgängig machen";
    undo.addEventListener("click", function () {
      saveAll(undoEvents, "Rückgängig gemacht – der alte Stand ist wieder auf der Webseite.", true).then(renderList);
    });
    node.appendChild(undo);
  }

  function removeEvent(ev) {
    if (!window.confirm("Soll der Termin „" + ev.title + "“ wirklich gelöscht werden?")) return;
    saveAll(state.events.filter(function (e) { return e.id !== ev.id; }), "Der Termin wurde gelöscht und ist von der Webseite verschwunden.").then(renderList);
  }

  // ---------- Start ----------
  $("login-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var button = event.target.querySelector("button");
    button.disabled = true;
    setMsg($("login-error"), "");
    api("POST", { action: "login", password: $("password").value })
      .then(function (data) {
        state.csrf = data.csrf; state.events = data.events; state.rev = data.rev;
        showManager();
      })
      .catch(function (error) { showLogin(error.message); })
      .then(function () { button.disabled = false; });
  });

  $("logout-btn").addEventListener("click", function () {
    api("POST", { action: "logout" }).catch(function () {}).then(function () { window.location.reload(); });
  });
  $("new-btn").addEventListener("click", function () { openForm(null); });
  $("cancel-btn").addEventListener("click", closeForm);
  $("show-past").addEventListener("change", renderList);
  $("f-allday").addEventListener("change", syncFormVisibility);
  $("f-repeat").addEventListener("change", syncFormVisibility);

  $("event-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var ev = readForm();
    var problem = validate(ev);
    if (problem) { setMsg($("form-error"), problem, "error"); return; }
    setMsg($("form-error"), "");
    var editing = state.editingId !== null;
    var next = editing
      ? state.events.map(function (e) { return e.id === ev.id ? ev : e; })
      : state.events.concat([ev]);
    saveAll(next, editing ? "Die Änderung wurde gespeichert und ist jetzt auf der Webseite zu sehen." : "Der Termin wurde gespeichert und ist jetzt auf der Webseite zu sehen.").then(function (ok) {
      if (ok) { closeForm(); renderList(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    });
  });

  api("GET", null, "?action=me")
    .then(function (data) {
      state.csrf = data.csrf;
      if (!data.configured) {
        showLogin("Die Verwaltung ist noch nicht eingerichtet: Auf dem Server fehlt das Passwort (siehe ANLEITUNG-KALENDER.md).");
        return;
      }
      if (data.loggedIn) { state.events = data.events; state.rev = data.rev; showManager(); }
      else showLogin("");
    })
    .catch(function () {
      show($("loading"), false);
      showLogin("Die Verbindung zum Server hat nicht geklappt. Läuft diese Seite auf dem Webspace mit PHP?");
    });
})();
