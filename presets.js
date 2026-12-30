"use strict";
let presetDraft = null,
  presetBase = null,
  presetInitial = "",
  expandedMove = null;
function exerciseSummary(moves, sets) {
  return `${moves} ${moves === 1 ? "exercise" : "exercises"} · ${sets} ${sets === 1 ? "set" : "sets"}`;
}
function workoutButton() {
  if (!activePreset) return act("new-preset", "Create preset", "primary");
  const pending = J.get(J.sessionDraftKey(activePreset.id));
  return act(
    "workout",
    (pending ? "Resume workout" : "Start workout") + " " + icon("arrow", 16),
    "primary",
  );
}
function showPresets() {
  const rows = presets
    .map((p) => {
      const selected = p.id === activePreset?.id;
      const pending = !!J.get(J.sessionDraftKey(p.id));
      return `<div class="library-row">
      <button class="library-select" data-action="select-preset" data-id="${esc(p.id)}" aria-pressed="${selected}">
        <span class="library-mark">${selected ? icon("check", 16) : icon("layers", 16)}</span>
        <span><strong>${esc(p.title)}</strong><small>${exerciseSummary(
          p.moves.length,
          p.moves.reduce((n, m) => n + m.count, 0),
        )}${pending ? " · In progress" : ""}</small></span>
      </button>
      <button class="icon-button" data-action="edit-preset" data-id="${esc(p.id)}" aria-label="Edit ${esc(p.title)}">${icon("edit", 16)}</button>
    </div>`;
    })
    .join("");
  openDialog(
    `<div class="modal-head"><h2 id="modal-title">Workout presets</h2>${closeButton}</div>
    ${rows || '<p class="form-help">Save a preset to use it for your next workout.</p>'}
    <div class="form-foot end">${act("new-preset", icon("add", 16) + " New preset", "primary")}</div>`,
    "library",
  );
}
function choosePreset(id) {
  if (!J.get("preset." + id)) {
    draw();
    showPresets();
    return;
  }
  J.put("active-preset", id);
  closeDialog();
}
function blankMove() {
  return { name: "", count: 3, target: "8–12", load: 0, sides: 1 };
}
function openPresetEditor(id) {
  const stored = id ? J.get("preset." + id) : null;
  if (id && !stored) {
    draw();
    showPresets();
    return;
  }
  presetBase = stored ? JSON.stringify(stored) : null;
  presetDraft = stored || {
    id: crypto.randomUUID(),
    title: "",
    moves: [blankMove()],
  };
  presetInitial = JSON.stringify(presetDraft);
  expandedMove = stored ? null : presetDraft.moves[0];
  renderPresetEditor();
}
function orderDescription(move, editable) {
  return editable
    ? `${move.count || "0"} ${Number(move.count) === 1 ? "set" : "sets"}${move.target ? " × " + move.target : ""} · ${Number(move.load) ? move.load + " lb" : "Bodyweight"}${move.sides === 2 ? " · Per side" : ""}`
    : `${move.sets.length} ${move.sets.length === 1 ? "set" : "sets"}${move.sides === 2 ? " · Per side" : ""}`;
}
function orderRow(move, index, count, editable) {
  const name = esc(move.name || "New exercise");
  const description = esc(orderDescription(move, editable));
  const content = `<strong data-move-name>${name}</strong><small data-move-summary>${description}</small>`;
  const expanded = editable && expandedMove === move;
  return `<div class="order-row" data-order-index="${index}">
    <div class="order-header"><button type="button" class="order-grip" aria-label="Reorder ${name}" title="Drag or use the up and down arrow keys"><svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true"><path d="M4 2h3v3H4zm5 0h3v3H9zM4 8h3v3H4zm5 0h3v3H9zM4 14h3v3H4zm5 0h3v3H9z"/></svg></button>
    ${editable ? `<button type="button" class="move-description" data-action="toggle-preset-move" data-index="${index}" aria-label="Edit exercise ${name}" aria-expanded="${expanded}">${content}${icon("edit", 13)}</button>` : `<div class="move-description">${content}</div>`}
    <div class="order-steps">${[-1, 1].map((step) => `<button type="button" class="order-step" data-step="${step}" aria-label="Move ${name} ${step < 0 ? "up" : "down"}" ${index + step < 0 || index + step >= count ? "disabled" : ""}><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${step < 0 ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"}"/></svg></button>`).join("")}</div>
    </div>${expanded ? presetMoveFields(move, index) : ""}</div>`;
}
function presetMoveFields(m, i) {
  return `<div class="preset-fields"><label>Exercise name<input data-field="name" required maxlength="80" placeholder="e.g. Dumbbell row" value="${esc(m.name)}"></label>
    <div class="preset-values"><label>Sets<input type="number" inputmode="numeric" data-field="count" required min="1" max="99" step="1" value="${esc(m.count)}"></label>
    <label>Rep target<input data-field="target" maxlength="32" placeholder="8–12" value="${esc(m.target)}"></label>
    <label>Load (lb)<input type="number" inputmode="decimal" data-field="load" min="0" max="9999" step="any" placeholder="0" value="${esc(m.load)}"></label></div>
    <div class="preset-options"><label class="checkbox"><input type="checkbox" data-field="sides" ${m.sides === 2 ? "checked" : ""}> Reps per side</label>
      <button type="button" class="muted-link" data-action="remove-preset-move" data-index="${i}">Remove exercise</button></div></div>`;
}
function renderPresetEditor() {
  openDialog(
    `<div class="modal-head"><h2 id="modal-title">${presetBase ? "Edit preset" : "New preset"}</h2>${closeButton}</div>
  <form id="preset-form"><div class="field-pair"><label>Preset name<input name="preset-title" required maxlength="80" placeholder="e.g. Upper body" value="${esc(presetDraft.title)}"></label>
  <label>Schedule (optional)<input name="preset-schedule" maxlength="48" placeholder="e.g. Mon / Thu" value="${esc(presetDraft.schedule)}"></label></div>
  <div class="preset-heading"><h3>Exercises</h3><button type="button" class="sub-button" data-action="add-preset-move">${icon("add", 14)} Add exercise</button></div>
  <p class="form-help">Tap an exercise to edit it. Drag a grip or use the arrows to change the order.</p>
  <div class="order-status sr-only" role="status"></div><div class="order-list">${presetDraft.moves.map((m, i) => orderRow(m, i, presetDraft.moves.length, true)).join("")}</div>
  <div id="form-error" role="alert" class="form-error"></div><div class="form-foot">
  <div class="preset-tools">${presetBase ? '<button type="button" class="muted-link" data-action="duplicate-preset">Duplicate</button><button type="button" class="muted-link" data-action="delete-preset">Delete</button>' : ""}</div>
  <button type="submit" class="primary">Save preset ${icon("check", 16)}</button></div></form>`,
    "preset",
  );
}
function updatePresetField(input) {
  if (input.name === "preset-schedule") {
    presetDraft.schedule = input.value;
    return;
  }
  if (input.name === "preset-title") {
    presetDraft.title = input.value;
    return;
  }
  const row = input.closest("[data-order-index]");
  if (!row || !input.dataset.field) return;
  const move = presetDraft.moves[Number(row.dataset.orderIndex)];
  move[input.dataset.field] =
    input.dataset.field === "sides" ? (input.checked ? 2 : 1) : input.value;
  row.querySelector("[data-move-summary]").textContent = orderDescription(
    move,
    true,
  );
  if (input.dataset.field === "name") {
    const name = move.name || "New exercise";
    row.querySelector("[data-move-name]").textContent = name;
    row
      .querySelector(".move-description")
      .setAttribute("aria-label", "Edit exercise " + name);
    row
      .querySelector(".order-grip")
      .setAttribute("aria-label", "Reorder " + name);
    for (const button of row.querySelectorAll("[data-step]"))
      button.setAttribute(
        "aria-label",
        "Move " + name + (button.dataset.step === "-1" ? " up" : " down"),
      );
  }
}
function togglePresetMove(i) {
  const row = modal.querySelector(`[data-order-index="${i}"]`),
    y = row.getBoundingClientRect().top;
  expandedMove =
    expandedMove === presetDraft.moves[i] ? null : presetDraft.moves[i];
  renderPresetEditor();
  const next = modal.querySelector(`[data-order-index="${i}"]`);
  dialog.scrollTop += next.getBoundingClientRect().top - y;
  next.querySelector(".move-description").focus({ preventScroll: true });
}
function addPresetMove() {
  expandedMove = blankMove();
  presetDraft.moves.push(expandedMove);
  renderPresetEditor();
  modal.querySelector('[data-field="name"]').focus();
}
function removePresetMove(i) {
  presetDraft.moves.splice(i, 1);
  expandedMove = null;
  renderPresetEditor();
  modal.querySelector('[data-action="add-preset-move"]').focus();
}
function canLeavePreset() {
  return (
    !presetDraft ||
    JSON.stringify(presetDraft) === presetInitial ||
    confirm("Discard your unsaved preset changes?")
  );
}
function duplicatePreset() {
  presetDraft = structuredClone(presetDraft);
  presetDraft.id = crypto.randomUUID();
  delete presetDraft.saved;
  presetDraft.title = (presetDraft.title.slice(0, 75) + " copy").trim();
  presetBase = null;
  presetInitial = "";
  expandedMove = null;
  renderPresetEditor();
  const name = modal.querySelector('[name="preset-title"]');
  name.focus();
  name.select();
}
function savePreset() {
  const p = structuredClone(presetDraft);
  p.title = p.title.trim();
  p.schedule = (p.schedule || "").trim();
  p.moves = p.moves.map((m) => ({
    ...m,
    name: m.name.trim(),
    target: m.target.trim(),
    count: Number(m.count),
    load: Number(m.load),
  }));
  if (!J.validPreset(p)) {
    const index = p.moves.findIndex(
      (m) => !J.validPreset({ ...p, title: "Preset", moves: [m] }),
    );
    if (index >= 0) {
      expandedMove = presetDraft.moves[index];
      renderPresetEditor();
    }
    errorText(
      "Give the preset a name and add at least one named exercise with 1–99 sets and a valid load.",
    );
    return;
  }
  const current = J.get("preset." + p.id);
  if ((current ? JSON.stringify(current) : null) !== presetBase) {
    errorText(
      "This preset changed in another tab. Reopen it to see the latest version.",
    );
    return;
  }
  p.saved = new Date().toISOString();
  J.put("preset." + p.id, p);
  J.put("active-preset", p.id);
  closeDialog();
  notice("Preset saved · " + p.title);
}
function deletePreset() {
  const id = presetDraft.id,
    pending = J.get(J.sessionDraftKey(id));
  if (
    !confirm(
      `Delete “${presetDraft.title}”${pending ? " and its unfinished workout" : ""}? Logged workouts stay in your history.`,
    )
  )
    return;
  if (JSON.stringify(J.get("preset." + id)) !== presetBase) {
    errorText("This preset changed. Reopen it before deleting.");
    return;
  }
  J.remove("preset." + id);
  J.remove(J.sessionDraftKey(id));
  draw();
  showPresets();
  notice("Preset deleted.");
}
function importPresets(data) {
  const existing = J.presets();
  const fresh =
    existing.length === 0 ||
    (existing.length === 1 &&
      existing[0].id === J.starter.id &&
      !existing[0].saved &&
      !J.get("draft.new"));
  let count = 0;
  for (const p of data.presets) {
    const key = "preset." + p.id,
      local = J.get(key);
    if (
      !local ||
      (local.id === J.starter.id &&
        !local.saved &&
        JSON.stringify(local) !== JSON.stringify(p))
    ) {
      J.put(key, p);
      count++;
    }
  }
  if (fresh) {
    if (!data.presets.some((p) => p.id === J.starter.id))
      J.remove("preset." + J.starter.id);
    if (data.presets.some((p) => p.id === data.activePresetId))
      J.put("active-preset", data.activePresetId);
  }
  return count;
}
