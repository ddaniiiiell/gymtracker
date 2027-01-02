"use strict";
const J = Journal;
const main = document.querySelector("#main");
const dialog = document.querySelector("#modal");
const modal = document.querySelector("#modal-content");
let presets = [],
  activePreset = null,
  orderingSession = false;
let workouts = [],
  weights = [],
  draft = null,
  toastTimer,
  backupError = "",
  focusedBeforeModal;
let editor = "",
  draftKey = "",
  originalRecord = null;
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const number = (n) =>
  Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 });
const fmtDate = (s, options) =>
  J.asDate(s).toLocaleDateString(
    "en-US",
    options || { month: "short", day: "numeric" },
  );
const paths = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  up: '<path d="M6 18 18 6M6 6h12v12"/>',
  dumbbell:
    '<path d="m8 8 8 8m-5-12 2 2-7 7-2-2zm7 7 2 2-7 7-2-2zM4 6l2-2m12 16 2-2"/>',
  reps: '<path d="M3 8h15l-3-3m6 11H6l3 3"/>',
  flame:
    '<path d="M13 2c1 5-5 6-3 11 1-1 3-2 4-5 4 4 6 7 4 10-2 4-8 5-11 2-5-5-1-10 2-13-1 4 2 4 2 1 1-2 2-4 2-6Z"/>',
  scale:
    '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M7 9c3-3 7-3 10 0m-5 2 2-3"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',
  pulse: '<path d="M2 13h5l3-8 4 14 3-8h5"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  add: '<path d="M12 4v16M4 12h16"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M3 6h.1M3 12h.1M3 18h.1"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/>',
  layers: '<path d="m3 9 9-5 9 5-9 5zM3 13l9 5 9-5"/>',
};
const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
const act = (name, label, cls = "") =>
  `<button class="${cls}" data-action="${name}">${label}</button>`;
function notice(msg) {
  const n = document.querySelector("#notice");
  clearTimeout(toastTimer);
  n.textContent = msg;
  n.classList.add("show");
  toastTimer = setTimeout(() => n.classList.remove("show"), 4500);
}
function openDialog(html, type, focus) {
  if (!dialog.open) focusedBeforeModal = document.activeElement;
  editor = type;
  modal.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  if (focus) modal.querySelector(focus)?.focus({ preventScroll: true });
}
function returnToWorkout() {
  orderingSession = false;
  renderWorkout();
  modal.querySelector(".reorder-session")?.focus();
}
function closeDialog() {
  dialog.close();
}
dialog.addEventListener("close", () => {
  editor = "";
  orderingSession = false;
  presetDraft = null;
  draft = null;
  draftKey = "";
  originalRecord = null;
  const opener = focusedBeforeModal;
  draw();
  const match =
    opener?.dataset.action &&
    [...document.querySelectorAll("main [data-action]")].find(
      (button) =>
        button.dataset.action === opener.dataset.action &&
        button.dataset.id === opener.dataset.id,
    );
  (opener?.isConnected ? opener : match || main).focus({ preventScroll: true });
});
const closeButton =
  '<button class="icon-button" data-action="close" aria-label="Close">' +
  icon("close") +
  "</button>";
const dateField = (value) =>
  `<label>Date<input required type="date" name="date" min="1900-01-01" max="${J.dateKey()}" value="${esc(value)}"></label>`;
function pageHead(title) {
  const today = J.dateKey();
  return `<div class="page-head"><h1>${title}</h1><span class="dateline">${icon("calendar", 15)} ${fmtDate(today, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span></div>`;
}
function weekCard() {
  const start = J.monday(J.dateKey()),
    today = J.dateKey();
  const days = new Set(workouts.map((w) => w.date));
  const count = [...days].filter((d) => d >= start && d <= today).length;
  return `<section class="week-card card"><div class="card-top"><h2 class="eyebrow">Weekly goal</h2>${icon("calendar")}</div>
    <div class="goal-number">${count}<span> / 3</span></div><div class="goal-caption">training days this week</div>
    <div class="days">${["M", "T", "W", "T", "F", "S", "S"]
      .map((v, i) => {
        const d = J.shift(start, i);
        return `<div class="day ${d === today ? "today" : ""} ${days.has(d) ? "done" : ""}" title="${fmtDate(d)}: ${days.has(d) ? "Trained" : "No workout"}"><b>${v}</b><span>${days.has(d) ? icon("check", 13) : "·"}</span></div>`;
      })
      .join("")}</div></section>`;
}
function stat(label, value, unit, sub, symbol) {
  return `<section class="stat card"><div class="stat-label"><i>${icon(symbol, 16)}</i><h2>${label}</h2></div><div class="metric">${value}<small>${unit}</small></div><div class="stat-sub">${sub}</div></section>`;
}
function activity() {
  const today = J.dateKey(),
    first = J.shift(J.monday(today), -7 * 12),
    counts = new Map();
  workouts.forEach((w) => counts.set(w.date, (counts.get(w.date) || 0) + 1));
  const dots = [],
    months = [];
  let prev;
  for (let i = 0; i < 91; i++) {
    const d = J.shift(first, i),
      count = counts.get(d) || 0;
    if (i % 7 === 0) {
      const month = fmtDate(d, { month: "short" });
      months.push(`<span>${prev !== month ? month : ""}</span>`);
      prev = month;
    }
    dots.push(
      `<i class="${d > today ? "future" : count ? "trained" : d === today ? "current" : ""}" title="${esc(fmtDate(d))} · ${count} sessions"></i>`,
    );
  }
  const trainingDays = [...counts.keys()].filter(
    (d) => d >= first && d <= today,
  ).length;
  return `<section class="activity card"><div class="section-title"><h2>Training activity</h2><span class="micro">13 weeks</span></div>
    <div class="activity-chart" role="img" aria-label="${trainingDays} training days in the last 13 calendar weeks"><div></div><div class="months">${months.join("")}</div>
    <div class="weekdays"><span>Mon</span><span>Wed</span><span>Fri</span><span>Sun</span></div><div class="dots">${dots.join("")}</div></div>
    <div class="activity-key"><span><i></i>Rest</span><span><i></i>Trained</span></div></section>`;
}
function routineRows(moves) {
  return moves
    .map(
      (m, i) =>
        `<div class="routine-row"><span class="move-no">${String(i + 1).padStart(2, "0")}</span><div><strong>${esc(m.name)}</strong><small>${m.count} ${m.count === 1 ? "set" : "sets"}${m.target ? " × " + esc(m.target) + " reps" : ""}${m.sides === 2 ? " / side" : ""}</small></div><span class="load">${m.load ? m.load + " lb" : "BW"}</span></div>`,
    )
    .join("");
}
function overview() {
  const current = weights[0],
    sum = workouts.reduce((s, w) => s + J.total(w), 0),
    pending = activePreset && J.get(J.sessionDraftKey(activePreset.id))?.value;
  const shown = pending || activePreset;
  const sets =
    shown?.moves.reduce(
      (total, m) => total + (pending ? m.sets.length : m.count),
      0,
    ) || 0;
  return (
    pageHead("Training overview") +
    `<div class="lead-grid"><section class="hero">
    <img id="terrain" src="./assets/ridgeline.webp" alt=""><div class="hero-info"><div class="eyebrow"><span class="eyebrow-line"></span> ${pending ? "Workout in progress" : "Workout preset"}</div>
    <h2>${esc(shown?.title || "Create your first preset")}</h2><p>${shown ? exerciseSummary(shown.moves.length, sets) : "Choose the exercises for your next workout."}${!pending && activePreset?.schedule ? " · " + esc(activePreset.schedule) : ""}</p>
    <div class="hero-actions">${workoutButton()} ${act("presets", "Presets", "sub-button")}</div></div></section>${weekCard()}</div>
    <div class="stats">${stat("Weekly streak", J.streak(workouts), "wk", "Consecutive weeks trained", "flame")}
    ${stat("Total reps", number(sum), "", "Across all workouts", "reps")}
    ${stat("Body weight", current ? number(current.lb) : "—", "lb", current ? "Last logged " + fmtDate(current.date) : "Awaiting first weigh-in", "scale")}</div>
    <div class="bottom-grid">${activity()}<section class="card routine-card"><div class="section-title"><h2>Your preset</h2>${activePreset ? act("edit-active", "Edit preset", "sub-button") : ""}</div>${activePreset ? `<p class="preset-caption">${esc(activePreset.title)}</p>${routineRows(activePreset.moves)}` : act("new-preset", "Create preset", "sub-button")}</section></div>`
  );
}
function emptyBox(symbol, title, text, button) {
  return `<div class="empty"><i>${icon(symbol, 26)}</i><h3>${title}</h3><p>${text}</p>${button}</div>`;
}
function training() {
  const rows = workouts
    .map(
      (
        w,
      ) => `<details class="session"><summary><span><strong>${esc(w.title)}</strong><small>${fmtDate(w.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })} · ${w.moves.length} exercises</small></span><span class="rep-count">${number(J.total(w))} reps <b>⌄</b></span></summary>
    <div class="session-body">${w.moves.map((m) => `<p><b>${esc(m.name)}</b><span>${m.sets.map((s) => `${s.reps} × ${s.load ? s.load + " lb" : "BW"}`).join("  /  ")}${m.sides === 2 ? " per side" : ""}</span></p>`).join("")}
    <button class="sub-button" data-action="edit-workout" data-id="${esc(w.id)}">Edit workout</button></div></details>`,
    )
    .join("");
  return (
    pageHead("Training log") +
    `<section class="card page-card"><div class="section-title"><h2>Workouts <small>${workouts.length}</small></h2>${workoutButton()}</div><div class="training-preset">${act("presets", icon("layers", 16) + esc(activePreset?.title || "Choose preset") + " ▾", "preset-choice")}</div>${rows || emptyBox("dumbbell", "Your first session starts here", "Log a set to begin your training history.", "")}</section>`
  );
}
function weightChart() {
  if (!weights.length)
    return emptyBox(
      "scale",
      "Your first weigh-in",
      "Log your weight to start your trend.",
      act("weigh", "Log weight", "sub-button"),
    );
  if (weights.length === 1)
    return `<div class="first-weight"><div class="metric">${number(weights[0].lb)}<small>lb</small></div><p>Log a second weigh-in to see your trend.</p></div>`;
  const data = weights.slice(0, 30).reverse(),
    vals = data.map((w) => w.lb),
    min = Math.min(...vals),
    max = Math.max(...vals);
  const dayIndex = (d) => Date.parse(d + "T12:00:00Z") / 86400000;
  const start = dayIndex(data[0].date),
    end = dayIndex(data.at(-1).date);
  const pts = data.map((w) => [
    20 + (680 * (dayIndex(w.date) - start)) / (end - start),
    max === min ? 65 : 110 - (90 * (w.lb - min)) / (max - min),
  ]);
  const line = pts.map((p) => p.join(",")).join(" ");
  return `<div class="trend-summary"><div class="metric">${number(data.at(-1).lb)}<small>lb</small></div><span>${number(data.length)} weigh-ins shown</span></div>
    <svg class="weight-chart" viewBox="0 0 720 128" role="img" aria-label="Weight trend from ${number(vals[0])} to ${number(vals.at(-1))} pounds"><path d="M20 20h680M20 65h680M20 110h680" stroke="var(--line)" fill="none" stroke-dasharray="3 6"/><polygon points="20,125 ${line} 700,125" fill="currentColor" opacity=".07"/><polyline points="${line}" fill="none" stroke="currentColor" stroke-width="3"/>${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3.5" fill="currentColor"><title>${data[i].date}: ${data[i].lb} lb</title></circle>`).join("")}</svg>
    <div class="chart-range"><span>${fmtDate(data[0].date)}</span><span>${fmtDate(data.at(-1).date)}</span></div>`;
}
function weightPage() {
  return (
    pageHead("Body weight") +
    `<section class="card page-card"><div class="section-title"><h2>Weight trend</h2><span class="micro">Latest 30 entries</span></div>${weightChart()}</section>` +
    (weights.length
      ? `<section class="card page-card weight-list"><div class="section-title"><h2>Weigh-ins</h2></div>${weights.map((w) => `<div class="weight-row"><span>${fmtDate(w.date, { month: "long", day: "numeric", year: "numeric" })}</span><strong>${number(w.lb)} lb</strong><button class="icon-button" aria-label="Edit weight for ${w.date}" data-action="weigh" data-id="${w.date}">${icon("edit", 15)}</button></div>`).join("")}</section>`
      : "")
  );
}
function draw() {
  if (CloudSync.phase !== "journal") return;
  try {
    presets = J.presets();
    const selectedId = J.get("active-preset");
    activePreset =
      presets.find((p) => p.id === selectedId) ||
      presets.find((p) => p.id === J.starter.id) ||
      presets[0] ||
      null;
    workouts = J.list("workout");
    weights = J.list("weight");
    const hash = location.hash.slice(1),
      page = ["training", "weight"].includes(hash) ? hash : "overview";
    document.querySelectorAll(".tabs a").forEach((a) => {
      if (a.dataset.page === page) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    main.innerHTML =
      page === "overview"
        ? overview()
        : page === "training"
          ? training()
          : weightPage();
    document.title = main.querySelector("h1").textContent + " · Setline";
  } catch {
    main.innerHTML =
      "<h1>Browser storage unavailable</h1><p>Allow site storage and reload to open your training journal.</p>";
  }
}

function previousMove(name, date, exclude) {
  for (const w of workouts) {
    if (w.id === exclude || w.date > date) continue;
    const move = w.moves.find(
      (m) => m.name.toLowerCase() === name.toLowerCase(),
    );
    if (move) return move;
  }
}
function startWorkout(id) {
  const stored = id ? J.get("workout." + id) : null;
  if (id && !stored) {
    notice("That workout was already removed.");
    draw();
    return;
  }
  if (!id && !activePreset) {
    openPresetEditor();
    return;
  }
  orderingSession = false;
  draftKey = id ? "draft.edit." + id : J.sessionDraftKey(activePreset.id);
  const saved = J.get(draftKey);
  originalRecord = stored ? JSON.stringify(stored) : null;
  draft =
    saved && saved.base === originalRecord
      ? saved.value
      : stored
        ? structuredClone(stored)
        : J.newSession(activePreset);
  renderWorkout();
}
function saveDraft() {
  if (draft && draftKey)
    J.put(draftKey, { base: originalRecord, value: draft });
}
function renderWorkout() {
  const editing = !!originalRecord;
  if (orderingSession) {
    openDialog(
      `<div class="modal-head"><h2 id="modal-title">Exercise order</h2>${closeButton}</div>
      <p class="form-help">Drag a grip or use the arrows to move an exercise.</p>
      <div class="order-status sr-only" role="status"></div><div class="order-list">${draft.moves.map((m, i) => orderRow(m, i, draft.moves.length, false)).join("")}</div>
      <div class="form-foot end">${act("finish-order", "Done", "primary")}</div>`,
      "session-order",
    );
    return;
  }
  const date = J.workoutDate(draft);
  const moves = draft.moves
    .map((m, i) => {
      const prev = previousMove(m.name, date, draft.id);
      return `<fieldset class="edit-move" data-move="${i}"><legend>${esc(m.name)}</legend>
      <div class="exercise-meta">${m.target ? "Target " + esc(m.target) + " · " : ""}${m.sides === 2 ? "Enter reps per side" : "Enter completed reps"}</div>
      <div class="set-row row-label"><span>Set</span><span>Last time</span><span>Reps</span><span>Load (lb)</span></div>
      ${m.sets
        .map((s, j) => {
          const last = prev?.sides === m.sides ? prev?.sets[j] : null;
          return `<div class="set-row"><span>${j + 1}</span><small>${last ? `${last.reps} × ${last.load ? last.load + " lb" : "BW"}` : "—"}</small>
          <input aria-label="${esc(m.name)} set ${j + 1} reps" type="number" inputmode="numeric" min="1" max="9999" step="1" data-set="${j}" data-field="reps" placeholder="—" value="${esc(s.reps)}">
          <input aria-label="${esc(m.name)} set ${j + 1} load in pounds" type="number" inputmode="decimal" min="0" max="9999" step="any" data-set="${j}" data-field="load" placeholder="0" value="${esc(s.load)}"></div>`;
        })
        .join("")}
      <div class="set-actions"><button type="button" class="text-button" data-action="add-set" data-index="${i}">+ Set</button><button type="button" class="muted-link" data-action="remove-move" data-index="${i}">Remove exercise</button></div>
      </fieldset>`;
    })
    .join("");
  openDialog(
    `<div class="modal-head"><h2 id="modal-title">${editing ? "Edit workout" : "Log workout"}</h2>${closeButton}</div>
    <form id="session-form"><div class="field-pair"><label>Workout name<input required name="title" maxlength="80" value="${esc(draft.title)}"></label>${dateField(date)}</div>
    <p class="form-help">Leave unused reps blank. Use 0 lb for bodyweight sets.</p>${draft.moves.length > 1 ? '<button type="button" class="sub-button reorder-session" data-action="order-session">Reorder exercises</button>' : ""}<div id="moves">${moves}</div>
    <details class="add-move"><summary>+ Add exercise</summary><label>Exercise name<input id="custom-name" maxlength="80"></label>
    <label class="checkbox"><input id="custom-side" type="checkbox"> Count reps per side</label>
    <button type="button" class="sub-button" data-action="add-move">Add to workout</button></details>
    <div id="form-error" class="form-error" role="alert"></div><div class="form-foot"><button type="button" class="muted-link" data-action="${editing ? "delete-workout" : "discard-draft"}">${editing ? "Delete workout" : "Discard draft"}</button>
    <button type="submit" class="primary">Save workout ${icon("check", 16)}</button></div></form>`,
    "session",
  );
}
function weightEditor(date) {
  const w = date ? J.get("weight." + date) : null;
  originalRecord = w ? JSON.stringify(w) : null;
  openDialog(
    `<div class="modal-head"><h2 id="modal-title">${w ? "Edit weigh-in" : "Log body weight"}</h2>${closeButton}</div>
  <form id="weight-form" data-original="${w ? w.date : ""}">
  <label>Body weight (lb)<input name="lb" type="number" inputmode="decimal" min="0.1" max="2000" step="0.1" required placeholder="Pounds" value="${w ? w.lb : ""}"></label>
  ${dateField(w?.date || J.dateKey())}<p class="form-help">One weigh-in per day. Saving updates that day’s entry.</p>
  <div id="form-error" class="form-error" role="alert"></div><div class="form-foot">${w ? act("delete-weight", "Delete weigh-in", "muted-link") : "<span></span>"}<button class="primary" type="submit">Save weight ${icon("check", 16)}</button></div></form>`,
    "weight",
    "input[name=lb]",
  );
  const del = modal.querySelector("[data-action=delete-weight]");
  if (del) del.type = "button";
}
function syncDetails() {
  const store = CloudSync.store;
  if (!store) return "";
  return `<section class="sync-account"><h3>Private sync</h3><p>${esc(CloudSync.email)}</p>
    <p id="panel-status" role="status"></p><div id="sync-conflicts"></div>
    <div class="backup-actions">${act("sync", "Sync now", "sub-button")}${act("sign-out", "Sign out", "muted-link")}</div></section>`;
}
function updateSyncStatus() {
  const message = CloudSync.message;
  document.querySelector("#sync-status").textContent = message;
  if (["opening", "setup"].includes(CloudSync.phase))
    document.querySelector("#account-message").textContent = message;
  const status = modal.querySelector("#panel-status");
  if (!status || !CloudSync.store) return;
  status.textContent = message;
  const target = modal.querySelector("#sync-conflicts");
  const conflicts = CloudSync.store.pending().filter((r) => r.conflict);
  // Preserve expanded comparisons and keyboard focus during background checks.
  const signature = JSON.stringify(conflicts);
  if (signature === target.dataset.signature) return;
  target.dataset.signature = signature;
  const describe = (body) => body === null ? "Deleted" : JSON.stringify(JSON.parse(body), null, 2);
  target.innerHTML = conflicts.map((r) => {
    const value = JSON.parse(r.body ?? r.conflict.body);
    const name = value?.title || value?.value?.title || value?.date || r.key;
    return `<section class="sync-conflict"><h3>${esc(name)}</h3><p>Both devices changed this entry. Choose the version to keep.</p>
      <details><summary>Compare versions</summary><h4>This device</h4><pre>${esc(describe(r.body))}</pre>
      <h4>Cloud</h4><pre>${esc(describe(r.conflict.body))}</pre></details>
      <div class="backup-actions"><button class="sub-button" data-action="keep-local" data-id="${esc(r.key)}">Keep this device</button>
      <button class="sub-button" data-action="keep-cloud" data-id="${esc(r.key)}">Use cloud</button></div></section>`;
  }).join("");
}
function backupPanel() {
  openDialog(
    `<div class="modal-head"><h2 id="modal-title">Manage data</h2>${closeButton}</div>${syncDetails()}<p class="form-help">Export a JSON backup to keep a separate copy of your journal.</p>
    <div class="backup-actions">${act("export", "Export backup", "primary")}<label class="sub-button">Import backup<input type="file" id="import" accept=".json,application/json" class="sr-only"></label></div>
    <p class="form-help">Import adds missing presets, workouts, and weigh-ins. Existing entries are kept.</p><div class="form-error" role="alert">${esc(backupError)}</div>`,
    "backup",
  );
  updateSyncStatus();
}
function exportBackup() {
  const data = {
    format: "setline",
    version: 2,
    presets: J.presets(),
    activePresetId: activePreset?.id || null,
    workouts: J.list("workout"),
    weights: J.list("weight"),
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "setline-" + J.dateKey() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  notice("Backup exported.");
}
async function importBackup(file) {
  if (!file) return;
  try {
    const store = CloudSync.store;
    const data = JSON.parse(await file.text());
    if (store !== CloudSync.store || CloudSync.phase !== "journal") return;
    if (
      data.format !== "setline" ||
      ![1, 2].includes(data.version) ||
      (data.version === 2 &&
        (!Array.isArray(data.presets) || !data.presets.every(J.validPreset))) ||
      !Array.isArray(data.workouts) ||
      !Array.isArray(data.weights) ||
      !data.workouts.every(J.validWorkout) ||
      !data.weights.every(J.validWeight)
    )
      throw Error("Choose a valid Setline backup.");
    let count = data.version === 2 ? importPresets(data) : 0;
    for (const [type, entries] of [
      ["workout", data.workouts],
      ["weight", data.weights],
    ])
      for (const entry of entries) {
        const key = type + "." + (type === "workout" ? entry.id : entry.date);
        if (!J.get(key)) {
          J.put(key, {
            ...entry,
            saved: typeof entry.saved === "string" ? entry.saved : "",
          });
          count++;
        }
      }
    draw();
    closeDialog();
    notice(`Imported ${count} new ${count === 1 ? "entry" : "entries"}.`);
  } catch (e) {
    backupError =
      e instanceof SyntaxError
        ? "Choose a valid Setline JSON backup."
        : e.message;
    backupPanel();
  }
}
function errorText(message) {
  const target = document.querySelector("#form-error");
  if (target) {
    target.textContent = message;
    target.scrollIntoView({ block: "nearest" });
  } else notice(message);
}
function saveWorkout() {
  const session = structuredClone(draft);
  session.title = session.title.trim();
  const now = new Date();
  session.date = J.workoutDate(session, now);
  session.saved = now.toISOString();
  session.moves = session.moves
    .map((m) => ({
      ...m,
      sets: m.sets
        .filter((s) => s.reps !== "" && s.reps != null)
        .map((s) => ({ reps: Number(s.reps), load: Number(s.load) })),
    }))
    .filter((m) => m.sets.length);
  if (!J.validWorkout(session)) {
    errorText(
      "Enter a workout name, a valid date, and reps for at least one set.",
    );
    return;
  }
  const existing = J.get("workout." + session.id);
  if ((existing ? JSON.stringify(existing) : null) !== originalRecord) {
    errorText(
      "This workout changed elsewhere. Close and reopen it to load the latest entry.",
    );
    return;
  }
  J.put("workout." + session.id, session);
  J.remove(draftKey);
  closeDialog();
  notice("Workout saved for " + fmtDate(session.date) + " · " + number(J.total(session)) + " reps");
}
function saveWeight(form) {
  const data = new FormData(form),
    entry = { date: data.get("date"), lb: Number(data.get("lb")) },
    old = form.dataset.original;
  if (!J.validWeight(entry)) {
    errorText("Enter a valid date and a weight in pounds.");
    return;
  }
  if (old && JSON.stringify(J.get("weight." + old)) !== originalRecord) {
    errorText(
      "This weigh-in changed. Close and reopen it to load the latest entry.",
    );
    return;
  }
  if (old && old !== entry.date && J.get("weight." + entry.date)) {
    errorText("That date already has a weigh-in. Edit that entry instead.");
    return;
  }
  J.put("weight." + entry.date, entry);
  if (old && old !== entry.date) J.remove("weight." + old);
  closeDialog();
  notice("Weigh-in saved · " + number(entry.lb) + " lb");
}
document.addEventListener("submit", (e) => {
  if (!["session-form", "weight-form", "preset-form"].includes(e.target.id))
    return;
  e.preventDefault();
  try {
    if (e.target.id === "session-form") saveWorkout();
    else if (e.target.id === "preset-form") savePreset();
    else saveWeight(e.target);
  } catch {
    errorText(
      "Could not save. Check that browser storage is enabled and has space.",
    );
  }
});
modal.addEventListener("input", (e) => {
  if (editor === "preset") {
    updatePresetField(e.target);
    return;
  }
  if (editor !== "session") return;
  const field = e.target;
  if (field.dataset.field) {
    const i = field.closest("[data-move]").dataset.move;
    draft.moves[i].sets[field.dataset.set][field.dataset.field] = field.value;
  } else if (field.name === "date" || field.name === "title")
    draft[field.name] = field.value;
  else return;
  try {
    saveDraft();
  } catch {
    errorText("Draft could not be saved in this browser.");
  }
});
modal.addEventListener("change", (e) => {
  if (e.target.id === "import") importBackup(e.target.files[0]);
  if (
    editor === "session" &&
    e.target.name === "date" &&
    J.validDate(e.target.value)
  )
    renderWorkout();
});
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-action]");
  if (!button) return;
  if (CloudSync.phase !== "journal" &&
      !["sync", "sign-out"].includes(button.dataset.action)) return;
  const action = button.dataset.action,
    id = button.dataset.id,
    i = Number(button.dataset.index);
  try {
    switch (action) {
      case "sync":
        CloudSync.sync();
        break;
      case "sign-out":
        CloudSync.signOut().catch(() => {
          const msg = "Could not sign out. Check your connection and try again.";
          if (dialog.open) modal.querySelector("#panel-status").textContent = msg;
          else document.querySelector("#account-message").textContent = msg;
        });
        break;
      case "keep-local":
      case "keep-cloud":
        CloudSync.store.resolve(id, action === "keep-local");
        draw();
        break;
      case "presets":
        showPresets();
        break;
      case "select-preset":
        choosePreset(id);
        break;
      case "new-preset":
        openPresetEditor();
        break;
      case "edit-preset":
        openPresetEditor(id);
        break;
      case "edit-active":
        openPresetEditor(activePreset?.id);
        break;
      case "duplicate-preset":
        duplicatePreset();
        break;
      case "delete-preset":
        deletePreset();
        break;
      case "add-preset-move":
        addPresetMove();
        break;
      case "toggle-preset-move":
        togglePresetMove(i);
        break;
      case "remove-preset-move":
        removePresetMove(i);
        break;
      case "order-session":
        orderingSession = true;
        renderWorkout();
        break;
      case "finish-order":
        returnToWorkout();
        break;
      case "close":
        if (editor === "session-order") {
          returnToWorkout();
          break;
        }
        if (editor === "preset" && !canLeavePreset()) break;
        closeDialog();
        break;
      case "workout":
        startWorkout();
        break;
      case "edit-workout":
        startWorkout(id);
        break;
      case "weigh":
        weightEditor(id);
        break;
      case "backup":
        backupError = "";
        backupPanel();
        break;
      case "export":
        exportBackup();
        break;
      case "add-set":
        draft.moves[i].sets.push({
          reps: "",
          load: draft.moves[i].sets.at(-1)?.load || 0,
        });
        saveDraft();
        renderWorkout();
        modal
          .querySelectorAll(`[data-move="${i}"] [data-field="reps"]`)
          [draft.moves[i].sets.length - 1].focus();
        break;
      case "remove-move": {
        if (
          draft.moves[i].sets.some((s) => s.reps !== "" && s.reps != null) &&
          !confirm("Remove this exercise and its sets from the draft?")
        )
          break;
        draft.moves.splice(i, 1);
        saveDraft();
        renderWorkout();
        break;
      }
      case "add-move": {
        const field = document.querySelector("#custom-name"),
          name = field.value.trim();
        if (!name) {
          field.focus();
          break;
        }
        draft.moves.push({
          name,
          target: "",
          sides: document.querySelector("#custom-side").checked ? 2 : 1,
          sets: [{ reps: "", load: 0 }],
        });
        saveDraft();
        renderWorkout();
        modal
          .querySelector(
            `[data-move="${draft.moves.length - 1}"] [data-field="reps"]`,
          )
          .focus();
        break;
      }
      case "discard-draft":
        if (confirm("Discard this unfinished workout?")) {
          J.remove(draftKey);
          closeDialog();
        }
        break;
      case "delete-workout":
        if (confirm("Delete this saved workout?")) {
          if (JSON.stringify(J.get("workout." + draft.id)) !== originalRecord) {
            errorText("This workout changed. Reopen it before deleting.");
            break;
          }
          J.remove("workout." + draft.id);
          J.remove(draftKey);
          closeDialog();
          notice("Workout deleted.");
        }
        break;
      case "delete-weight":
        if (confirm("Delete this weigh-in?")) {
          const key =
            "weight." + document.querySelector("#weight-form").dataset.original;
          if (JSON.stringify(J.get(key)) !== originalRecord) {
            errorText("This weigh-in changed. Reopen it before deleting.");
            break;
          }
          J.remove(key);
          closeDialog();
          notice("Weigh-in deleted.");
        }
        break;
    }
  } catch {
    errorText(
      "Could not access browser storage. Keep this tab open and try again.",
    );
  }
});
dialog.addEventListener("cancel", (event) => {
  if (editor === "preset" && !canLeavePreset()) event.preventDefault();
  if (editor === "session-order" && !modal.querySelector(".is-dragging")) {
    event.preventDefault();
    returnToWorkout();
  }
});
bindExerciseOrdering(modal, (from, to) => {
  const editingPreset = editor === "preset";
  if (!editingPreset && editor !== "session-order") return;
  const moves = editingPreset ? presetDraft.moves : draft.moves;
  const [move] = moves.splice(from, 1);
  moves.splice(to, 0, move);
  const scroll = dialog.scrollTop;
  if (editingPreset) renderPresetEditor();
  else {
    saveDraft();
    renderWorkout();
  }
  dialog.scrollTop = scroll;
  const handle = modal.querySelector(`[data-order-index="${to}"] .order-grip`);
  handle.focus({ preventScroll: true });
  handle.scrollIntoView({ block: "nearest" });
  modal.querySelector(".order-status").textContent =
    (move.name || "Exercise") + " moved to position " + (to + 1) + ".";
});
window.addEventListener("hashchange", () => {
  draw();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
function refreshJournal(keys) {
  if (CloudSync.phase !== "journal") return;
  draw();
  if (dialog.open && draftKey && keys.includes(draftKey)) {
    closeDialog();
    notice("This workout changed on another device or tab. Reopen it to see the latest sets.");
  } else if (dialog.open && editor === "library") showPresets();
}
window.addEventListener("storage", (e) => {
  const store = CloudSync.store;
  if (store && e.key?.startsWith(store.entries)) {
    const key = e.key.slice(store.entries.length);
    if (JSON.parse(e.oldValue)?.body !== JSON.parse(e.newValue)?.body) refreshJournal([key]);
    updateSyncStatus();
  } else if (!e.key || e.key.startsWith(J.prefix)) draw();
});
window.addEventListener("sync-data", (e) => refreshJournal(e.detail));
window.addEventListener("sync-status", updateSyncStatus);
window.addEventListener("sync-view", () => {
  const phase = CloudSync.phase;
  const locked = phase !== "journal";
  document.body.classList.toggle("journal-locked", locked);
  if (dialog.open) closeDialog();
  if (locked) {
    main.replaceChildren();
    modal.replaceChildren();
    document.title = "Setline · Private journal";
    presets = []; workouts = []; weights = []; activePreset = null;
  }
  document.querySelector("#account-title").textContent =
    phase === "login" ? "Sign in to your journal" :
    phase === "setup" ? "Sync setup needed" : "Opening your journal…";
  document.querySelector("#sign-in").hidden = phase !== "login";
  document.querySelector("#opening-actions").hidden = phase !== "opening";
  document.querySelector("#account-message").textContent = "";
  document.querySelector("#sign-in").reset();
  draw();
});
document.querySelector("#sign-in").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  const message = document.querySelector("#account-message");
  button.disabled = true;
  message.textContent = "Signing in…";
  try {
    await CloudSync.signIn(form.elements.email.value.trim(), form.elements.password.value);
  } catch (error) {
    message.textContent = error.code === "invalid_credentials" ? "Check your email and password." :
      "Could not sign in. Check your connection and account settings.";
  } finally {
    button.disabled = false;
  }
});
window.addEventListener("pageshow", draw);
CloudSync.start();
