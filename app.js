(function () {
  "use strict";

  const STEPS_CM = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  const DEFAULT_INDEX = 2;

  const grid = document.getElementById("grid");
  const main = document.querySelector(".main");
  const gridOuter = document.querySelector(".grid-outer");
  const btnClear = document.getElementById("btn-clear");
  const btnLarger = document.getElementById("btn-larger");
  const btnSmaller = document.getElementById("btn-smaller");
  const btnSwitch = document.getElementById("btn-switch");
  const appStatus = document.getElementById("app-status");
  const HAS_POINTER_EVENTS = "PointerEvent" in window;
  const HAS_RESIZE_OBSERVER = "ResizeObserver" in window;

  let sizeIndex = DEFAULT_INDEX;
  /** 1 = separate squares with --gap, cols×rows to fill the area; 2 = one combined table (1px gaps) */
  let viewStyle = 1;
  let resizeDebounce = null;
  let toastTimer = null;

  let drawCanvas = null;
  let drawCell = null;
  let isDrawing = false;
  let lastX = 0;
  let lastY = 0;
  let activePointerId = null;

  function currentCm() {
    return STEPS_CM[sizeIndex];
  }

  function setGridCellVar() {
    grid.style.setProperty("--cell", currentCm() + "cm");
  }

  function syncViewClass() {
    if (viewStyle === 1) {
      grid.classList.remove("grid--style2");
    } else {
      grid.classList.add("grid--style2");
    }
  }

  function updateSizeButtons() {
    btnLarger.disabled = sizeIndex >= STEPS_CM.length - 1;
    btnSmaller.disabled = sizeIndex <= 0;
  }

  function showStatus(message) {
    if (!appStatus) return;
    if (toastTimer) clearTimeout(toastTimer);
    appStatus.textContent = message;
    appStatus.classList.add("is-visible");
    toastTimer = setTimeout(function () {
      appStatus.classList.remove("is-visible");
      appStatus.textContent = "";
      toastTimer = null;
    }, 2200);
  }

  function makeCell() {
    const cell = document.createElement("div");
    cell.className = "practice-cell";
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "presentation");
    cell.appendChild(canvas);
    return { cell, canvas };
  }

  function getCtxLogicalSize(canvas) {
    const dpr = window.devicePixelRatio || 1;
    return { w: canvas.width / dpr, h: canvas.height / dpr, dpr: dpr };
  }

  function sizeCanvasToDisplay(canvas) {
    const cell = canvas.closest(".practice-cell");
    if (!cell) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cell.clientWidth;
    const h = cell.clientHeight;
    if (w < 1 || h < 1) return;
    const bw = Math.max(1, Math.floor(w * dpr));
    const bh = Math.max(1, Math.floor(h * dpr));
    canvas.width = bw;
    canvas.height = bh;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function eventToLocal(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const { w, h, dpr } = getCtxLogicalSize(canvas);
    if (h === 0 || w === 0) {
      return { x: 0, y: 0, w: 0, h: 0, raw: true };
    }
    return {
      x: ((clientX - rect.left) / rect.width) * w,
      y: ((clientY - rect.top) / rect.height) * h,
      w: w,
      h: h,
    };
  }

  function unbindCanvas(canvas) {
    if (HAS_POINTER_EVENTS) {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", endDraw);
      canvas.removeEventListener("pointercancel", endDraw);
      return;
    }
    canvas.removeEventListener("mousedown", handleMouseDown);
    canvas.removeEventListener("touchstart", handleTouchStart);
  }

  function bindCanvas(canvas) {
    if (HAS_POINTER_EVENTS) {
      canvas.addEventListener("pointerdown", handlePointerDown);
      canvas.addEventListener("pointermove", handlePointerMove);
      canvas.addEventListener("pointerup", endDraw);
      canvas.addEventListener("pointercancel", endDraw);
      return;
    }
    canvas.addEventListener("mousedown", handleMouseDown);
    canvas.addEventListener("touchstart", handleTouchStart, { passive: false });
  }

  function beginStroke(el, cell, pointerId, clientX, clientY, shouldCapture) {
    if (!el || !cell) return;
    isDrawing = true;
    drawCanvas = el;
    drawCell = cell;
    activePointerId = pointerId;
    const p = eventToLocal(el, clientX, clientY);
    lastX = p.w ? Math.max(0, Math.min(p.w, p.x)) : 0;
    lastY = p.h ? Math.max(0, Math.min(p.h, p.y)) : 0;
    if (shouldCapture && pointerId != null) {
      try {
        el.setPointerCapture(pointerId);
      } catch (_) {
        /* ignore */
      }
    }
    if (!p.w) return;
    const oob = p.x < 0 || p.x > p.w || p.y < 0 || p.y > p.h;
    if (oob) {
      cell.classList.add("has-violation", "is-outside");
      return;
    }
    cell.classList.remove("is-outside");
    const dctx = el.getContext("2d");
    lineSettings(dctx);
    dctx.fillStyle = dctx.strokeStyle;
    dctx.save();
    dctx.beginPath();
    dctx.rect(0, 0, p.w, p.h);
    dctx.clip();
    dctx.beginPath();
    dctx.arc(lastX, lastY, 0.5, 0, Math.PI * 2);
    dctx.fill();
    dctx.restore();
  }

  function continueStroke(pointerId, clientX, clientY) {
    if (!isDrawing || !drawCanvas) return;
    if (pointerId !== activePointerId) return;
    const c = drawCanvas;
    const cell = drawCell;
    const p = eventToLocal(c, clientX, clientY);
    if (!p.w) return;
    if (p.x < 0 || p.x > p.w || p.y < 0 || p.y > p.h) {
      if (cell) {
        cell.classList.add("has-violation", "is-outside");
      }
    } else if (cell) {
      cell.classList.remove("is-outside");
    }
    const nx = Math.max(0, Math.min(p.w, p.x));
    const ny = Math.max(0, Math.min(p.h, p.y));
    const mx = lastX;
    const my = lastY;
    const ctx = c.getContext("2d");
    lineSettings(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, p.w, p.h);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    ctx.restore();
    lastX = nx;
    lastY = ny;
  }

  function lineSettings(ctx) {
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1a1a1a";
  }

  function handlePointerDown(e) {
    if (e.button !== 0) return;
    const el = e.target;
    if (el.nodeName !== "CANVAS") return;
    e.preventDefault();
    const cell = el.closest(".practice-cell");
    if (!cell) return;
    beginStroke(el, cell, e.pointerId, e.clientX, e.clientY, true);
  }

  function handlePointerMove(e) {
    if (!isDrawing || !drawCanvas) return;
    if (e.pointerId !== activePointerId) return;
    if (e.buttons === 0) return;
    e.preventDefault();
    continueStroke(e.pointerId, e.clientX, e.clientY);
  }

  function handleMouseDown(e) {
    if (e.button !== 0) return;
    const el = e.target;
    if (!el || el.nodeName !== "CANVAS") return;
    const cell = el.closest(".practice-cell");
    if (!cell) return;
    e.preventDefault();
    beginStroke(el, cell, "mouse", e.clientX, e.clientY, false);
  }

  function handleMouseMove(e) {
    if (!isDrawing || activePointerId !== "mouse") return;
    if (e.buttons === 0) {
      endDraw();
      return;
    }
    e.preventDefault();
    continueStroke("mouse", e.clientX, e.clientY);
  }

  function handleMouseUp() {
    if (activePointerId === "mouse") {
      endDraw();
    }
  }

  function findTouchById(list, id) {
    if (!list || id == null) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  }

  function handleTouchStart(e) {
    const el = e.target;
    if (!el || el.nodeName !== "CANVAS") return;
    if (isDrawing || !e.changedTouches || e.changedTouches.length === 0) return;
    const touch = e.changedTouches[0];
    const cell = el.closest(".practice-cell");
    if (!cell) return;
    e.preventDefault();
    beginStroke(el, cell, touch.identifier, touch.clientX, touch.clientY, false);
  }

  function handleTouchMove(e) {
    if (!isDrawing || activePointerId == null) return;
    const touch = findTouchById(e.touches, activePointerId);
    if (!touch) return;
    e.preventDefault();
    continueStroke(activePointerId, touch.clientX, touch.clientY);
  }

  function handleTouchEnd(e) {
    if (!isDrawing || activePointerId == null) return;
    const ended = findTouchById(e.changedTouches, activePointerId);
    if (!ended) return;
    e.preventDefault();
    endDraw();
  }

  function endDraw(e) {
    if (e && e.pointerId != null && activePointerId != null && e.pointerId !== activePointerId) {
      return;
    }
    if (drawCell) drawCell.classList.remove("is-outside");
    isDrawing = false;
    activePointerId = null;
    if (drawCanvas && e && e.pointerId != null) {
      try {
        drawCanvas.releasePointerCapture(e.pointerId);
      } catch (_) {
        /* ignore */
      }
    }
    drawCanvas = null;
    drawCell = null;
  }

  function clearAllDrawing() {
    grid.querySelectorAll(".practice-cell").forEach(function (cell) {
      cell.classList.remove("is-outside", "has-violation");
    });
    grid.querySelectorAll("canvas").forEach(function (c) {
      c.getContext("2d").clearRect(0, 0, c.width, c.height);
    });
  }

  function getMetrics() {
    setGridCellVar();
    syncViewClass();
    if (!gridOuter || !grid) {
      return { need: 0, style2: false };
    }
    const wAvail = Math.max(0, gridOuter.clientWidth);
    const hAvail = Math.max(0, gridOuter.clientHeight);
    if (hAvail < 2) {
      return { need: 0, wAvail: wAvail, hAvail: hAvail, style2: viewStyle === 2 };
    }

    if (viewStyle === 1) {
      grid.style.setProperty("grid-template-columns", "var(--cell)");
      grid.style.setProperty("grid-template-rows", "var(--cell)");
      const t = makeCell();
      t.cell.style.cssText = "pointer-events:none;visibility:hidden;grid-column:1;grid-row:1";
      grid.appendChild(t.cell);
      sizeCanvasToDisplay(t.canvas);
      const ch = t.cell.getBoundingClientRect().height;
      const cw = t.cell.getBoundingClientRect().width;
      t.cell.remove();
      grid.style.removeProperty("grid-template-columns");
      grid.style.removeProperty("grid-template-rows");
      if (ch <= 0 || cw <= 0) {
        return { need: 0, wAvail: wAvail, hAvail: hAvail, style2: false, cols: 0, rows: 0 };
      }
      const g = Math.max(0, parseFloat(getComputedStyle(grid).rowGap) || 0) || 0;
      const cols = Math.max(1, Math.floor((wAvail + g) / (cw + g)));
      const rows = Math.max(1, Math.floor((hAvail + g) / (ch + g)));
      const need = cols * rows;
      return { rows: rows, cols: cols, need: need, wAvail: wAvail, hAvail: hAvail, style2: false };
    }

    if (!grid.classList.contains("grid--style2")) {
      grid.classList.add("grid--style2");
    }
    grid.style.setProperty("grid-template-columns", "var(--cell)");
    grid.style.setProperty("grid-template-rows", "var(--cell)");
    const t2 = makeCell();
    t2.cell.style.cssText = "pointer-events:none;visibility:hidden;grid-column:1;grid-row:1";
    grid.appendChild(t2.cell);
    sizeCanvasToDisplay(t2.canvas);
    const ch = t2.cell.getBoundingClientRect().height;
    const cw = t2.cell.getBoundingClientRect().width;
    t2.cell.remove();
    grid.style.removeProperty("grid-template-columns");
    grid.style.removeProperty("grid-template-rows");
    if (ch <= 0 || cw <= 0) {
      return { need: 0, style2: true, wAvail: wAvail, hAvail: hAvail };
    }
    const lineGap = 1;
    const cols = Math.max(1, Math.floor((wAvail + lineGap) / (cw + lineGap)));
    const rows = Math.max(1, Math.floor((hAvail + lineGap) / (ch + lineGap)));
    const need = cols * rows;
    return { rows: rows, cols: cols, need: need, wAvail: wAvail, hAvail: hAvail, style2: true };
  }

  function resizeWithPreserve(canvas) {
    const w0 = canvas.width;
    const h0 = canvas.height;
    if (!w0 || !h0) {
      sizeCanvasToDisplay(canvas);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const snapshot = canvas.getContext("2d").getImageData(0, 0, w0, h0);
    const off = document.createElement("canvas");
    off.width = w0;
    off.height = h0;
    off.getContext("2d").putImageData(snapshot, 0, 0);
    sizeCanvasToDisplay(canvas);
    const ctx = canvas.getContext("2d");
    if (canvas.width === w0 && canvas.height === h0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.putImageData(snapshot, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return;
    }
    const { w, h } = getCtxLogicalSize(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(off, 0, 0, w0, h0, 0, 0, w, h);
  }

  function gridLayoutMatch(m) {
    if (!m || m.cols < 1 || m.rows < 1) {
      return false;
    }
    return (
      parseInt(grid.getAttribute("data-cols") || "0", 10) === m.cols &&
      parseInt(grid.getAttribute("data-rows") || "0", 10) === m.rows
    );
  }

  function canPreserveGrid(need, m) {
    if (grid.children.length !== need || need < 1) {
      return false;
    }
    if (m && m.cols > 0 && m.rows > 0) {
      return gridLayoutMatch(m);
    }
    return true;
  }

  function buildGrid(need, m) {
    if (canPreserveGrid(need, m)) {
      grid.querySelectorAll("canvas").forEach(resizeWithPreserve);
      return;
    }
    while (grid.firstChild) {
      const c = grid.querySelector("canvas");
      if (c) unbindCanvas(c);
      grid.removeChild(grid.firstChild);
    }
    grid.removeAttribute("data-cols");
    grid.removeAttribute("data-rows");
    for (var i = 0; i < need; i++) {
      const mk = makeCell();
      grid.appendChild(mk.cell);
      sizeCanvasToDisplay(mk.canvas);
      bindCanvas(mk.canvas);
    }
    if (m && m.cols > 0 && m.rows > 0) {
      grid.setAttribute("data-cols", String(m.cols));
      grid.setAttribute("data-rows", String(m.rows));
    }
  }

  function layoutGrid() {
    setGridCellVar();
    syncViewClass();
    if (viewStyle === 1) {
      grid.style.removeProperty("grid-template-columns");
      grid.style.removeProperty("grid-template-rows");
    }
    const m = getMetrics();
    if (m.need < 1) {
      requestAnimationFrame(function () {
        layoutGrid();
      });
      return;
    }
    if (m.cols > 0 && m.rows > 0) {
      grid.style.setProperty("grid-template-columns", "repeat(" + m.cols + ", var(--cell))");
      grid.style.setProperty("grid-template-rows", "repeat(" + m.rows + ", var(--cell))");
    }
    buildGrid(m.need, m);
  }

  function onResize() {
    if (resizeDebounce) clearTimeout(resizeDebounce);
    resizeDebounce = setTimeout(function () {
      resizeDebounce = null;
      if (!grid) return;
      setGridCellVar();
      syncViewClass();
      if (viewStyle === 1) {
        grid.style.removeProperty("grid-template-columns");
        grid.style.removeProperty("grid-template-rows");
      }
      const m = getMetrics();
      if (m.need < 1) {
        requestAnimationFrame(function () {
          onResize();
        });
        return;
      }
      if (m.cols > 0 && m.rows > 0) {
        grid.style.setProperty("grid-template-columns", "repeat(" + m.cols + ", var(--cell))");
        grid.style.setProperty("grid-template-rows", "repeat(" + m.rows + ", var(--cell))");
      }
      buildGrid(m.need, m);
    }, 120);
  }

  function applySizeFromButtons(delta) {
    if (delta > 0 && sizeIndex < STEPS_CM.length - 1) {
      sizeIndex++;
    } else if (delta < 0 && sizeIndex > 0) {
      sizeIndex--;
    } else {
      return;
    }
    setGridCellVar();
    updateSizeButtons();
    while (grid.firstChild) {
      const c = grid.querySelector("canvas");
      if (c) unbindCanvas(c);
      grid.removeChild(grid.firstChild);
    }
    requestAnimationFrame(function () {
      layoutGrid();
    });
    const s = currentCm();
    if (delta > 0) {
      showStatus("Bigger boxes. Size: " + s + " cm");
    } else {
      showStatus("Smaller boxes. Size: " + s + " cm");
    }
  }

  btnClear.addEventListener("click", function () {
    clearAllDrawing();
    showStatus("Cleared your writing");
  });
  btnLarger.addEventListener("click", function () {
    applySizeFromButtons(1);
  });
  btnSmaller.addEventListener("click", function () {
    applySizeFromButtons(-1);
  });
  if (btnSwitch) {
    btnSwitch.addEventListener("click", function () {
      viewStyle = viewStyle === 1 ? 2 : 1;
      while (grid.firstChild) {
        const c = grid.querySelector("canvas");
        if (c) unbindCanvas(c);
        grid.removeChild(grid.firstChild);
      }
      if (viewStyle === 1) {
        grid.style.removeProperty("grid-template-columns");
        grid.style.removeProperty("grid-template-rows");
      }
      showStatus(viewStyle === 1 ? "Style 1: separate squares" : "Style 2: one table");
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          layoutGrid();
        });
      });
    });
  }

  if (!HAS_POINTER_EVENTS) {
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleTouchEnd, { passive: false });
    window.addEventListener("touchcancel", handleTouchEnd, { passive: false });
  }

  if (main && HAS_RESIZE_OBSERVER) {
    new ResizeObserver(onResize).observe(main);
  }
  window.addEventListener("resize", onResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", onResize);
  }

  setGridCellVar();
  updateSizeButtons();
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      layoutGrid();
    });
  });
})();
