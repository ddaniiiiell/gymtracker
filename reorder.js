"use strict";

// Pointer capture keeps a drag attached to its grip as the dialog scrolls.
function bindExerciseOrdering(container, move) {
  const scrollBox = container.closest("dialog");
  let drag = null;

  function targetAtPointer() {
    const others = drag.rows.filter((row) => row !== drag.row);
    const next = others.findIndex((row) => {
      const box = row.getBoundingClientRect();
      return drag.y < box.top + box.height / 2;
    });
    return {
      index: next < 0 ? others.length : next,
      before: others[next],
      last: others.at(-1),
    };
  }
  function clearIndicator() {
    drag.mark?.classList.remove("drop-before", "drop-after");
    drag.mark = null;
  }
  function paint() {
    const bounds = scrollBox.getBoundingClientRect();
    const headBottom = container
      .querySelector(".modal-head")
      .getBoundingClientRect().bottom;
    const top = Math.max(bounds.top, headBottom);
    const edge = 52;
    const delta =
      drag.y < top + edge
        ? -Math.min(14, (top + edge - drag.y) / 3)
        : drag.y > bounds.bottom - edge
          ? Math.min(14, (drag.y - bounds.bottom + edge) / 3)
          : 0;
    if (delta) scrollBox.scrollTop += delta;
    const { index, before, last } = targetAtPointer();
    clearIndicator();
    if (index !== drag.from) {
      drag.mark = before || last;
      drag.mark?.classList.add(before ? "drop-before" : "drop-after");
    }
    drag.ghost.style.left = drag.row.getBoundingClientRect().left + "px";
    drag.ghost.style.top = drag.y - 18 + "px";
    drag.frame = requestAnimationFrame(paint);
  }
  function finish(commit) {
    if (!drag) return;
    const { from, row, ghost, handle, pointerId, frame } = drag;
    const target = commit && ghost ? targetAtPointer().index : from;
    cancelAnimationFrame(frame);
    clearIndicator();
    row.classList.remove("is-dragging");
    ghost?.remove();
    drag = null;
    if (handle.hasPointerCapture(pointerId))
      handle.releasePointerCapture(pointerId);
    if (target !== from) move(from, target);
  }
  container.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest(".order-grip");
    if (!handle || !event.isPrimary || event.button !== 0 || drag) return;
    const row = handle.closest("[data-order-index]");
    const rows = [...row.parentElement.children];
    if (rows.length < 2) return;
    handle.setPointerCapture(event.pointerId);
    drag = {
      from: Number(row.dataset.orderIndex),
      row,
      rows,
      handle,
      pointerId: event.pointerId,
      start: event.clientY,
      y: event.clientY,
    };
  });
  container.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.y = event.clientY;
    if (!drag.ghost && Math.abs(drag.y - drag.start) >= 4) {
      drag.row.classList.add("is-dragging");
      drag.ghost = document.createElement("div");
      drag.ghost.className = "order-ghost";
      drag.ghost.textContent =
        drag.row.querySelector("[data-move-name]").textContent;
      drag.ghost.setAttribute("aria-hidden", "true");
      drag.ghost.style.width = drag.row.clientWidth + "px";
      scrollBox.append(drag.ghost);
      paint();
    }
  });
  container.addEventListener("pointerup", (event) => {
    if (drag?.pointerId === event.pointerId) {
      drag.y = event.clientY;
      finish(true);
    }
  });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    container.addEventListener(type, (event) => {
      if (drag?.pointerId === event.pointerId) finish(false);
    });
  }
  scrollBox.addEventListener("close", () => finish(false));
  scrollBox.addEventListener("cancel", (event) => {
    if (drag) {
      event.preventDefault();
      finish(false);
    }
  });
  function step(row, direction) {
    const index = Number(row.dataset.orderIndex),
      target = index + direction;
    if (target >= 0 && target < row.parentElement.children.length)
      move(index, target);
  }
  container.addEventListener("click", (event) => {
    const button = event.target.closest("[data-step]");
    if (button)
      step(button.closest("[data-order-index]"), Number(button.dataset.step));
  });
  container.addEventListener("keydown", (event) => {
    if (
      !event.target.matches(".order-grip") ||
      !["ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    step(
      event.target.closest("[data-order-index]"),
      event.key === "ArrowUp" ? -1 : 1,
    );
  });
}
