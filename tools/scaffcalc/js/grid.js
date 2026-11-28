// ------------------------------------------------------
// SCAFFCALC — GRID + SIDE VIEW ENGINE
// ------------------------------------------------------

// MAIN CANVAS
const canvas = document.getElementById("scaffCanvas");
const ctx = canvas.getContext("2d");

canvas.width = 1500;
canvas.height = 1500;
canvas.style.background = "#f5f5f5";

// SCALE
let meterSizePx = 30;

// STATE
let bays = [];
let selectedBay = null;
let isDrawing = false;
let startX = 0;
let startY = 0;
let previewW = 0;
let previewH = 0;
let currentView = "top";
let needsRedraw = true;

// ------------------------------------------------------
// OFFSCREEN LAYERS
// ------------------------------------------------------
let bgCanvas = document.createElement("canvas");
let bgCtx = bgCanvas.getContext("2d");

let gridCanvas = document.createElement("canvas");
let gridCtx = gridCanvas.getContext("2d");

let baysCanvas = document.createElement("canvas");
let baysCtx = baysCanvas.getContext("2d");

let sideCanvas = document.createElement("canvas");
let sideCtx = sideCanvas.getContext("2d");

let outriggersCanvas = document.createElement("canvas");
let outriggersCtx = outriggersCanvas.getContext("2d");

bgCanvas.width = gridCanvas.width = baysCanvas.width =
sideCanvas.width = outriggersCanvas.width = 1500;

bgCanvas.height = gridCanvas.height = baysCanvas.height =
sideCanvas.height = outriggersCanvas.height = 1500;

// ------------------------------------------------------
// GRID
// ------------------------------------------------------
function buildGrid() {
    gridCtx.clearRect(0, 0, 1500, 1500);
    gridCtx.strokeStyle = "#e0e0e0";
    gridCtx.lineWidth = 1;

    for (let x = 0; x <= 1500; x += meterSizePx) {
        gridCtx.beginPath();
        gridCtx.moveTo(x, 0);
        gridCtx.lineTo(x, 1500);
        gridCtx.stroke();
    }

    for (let y = 0; y <= 1500; y += meterSizePx) {
        gridCtx.beginPath();
        gridCtx.moveTo(0, y);
        gridCtx.lineTo(1500, y);
        gridCtx.stroke();
    }
}

// ------------------------------------------------------
// BACKGROUND IMAGE
// ------------------------------------------------------
let bgImage = null;
let bgOpacity = 0.5;

function setBackground(img) {
    bgCtx.clearRect(0, 0, 1500, 1500);
    bgCtx.globalAlpha = bgOpacity;
    bgCtx.drawImage(img, 0, 0, 1500, 1500);
    bgCtx.globalAlpha = 1;
    bgImage = img;
    needsRedraw = true;
}

function clearBackground() {
    bgImage = null;
    bgCtx.globalAlpha = 1;
    bgCtx.clearRect(0, 0, 1500, 1500);
    needsRedraw = true;
}

// ------------------------------------------------------
// SNAP
// ------------------------------------------------------
function snap(v) {
    return Math.round(v / meterSizePx) * meterSizePx;
}

function eventToCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width ? canvas.width / rect.width : 1;
    const scaleY = rect.height ? canvas.height / rect.height : 1;

    return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
    };
}

// ------------------------------------------------------
// REBUILD BAYS (TOP VIEW)
// ------------------------------------------------------
function rebuildBays() {
    baysCtx.clearRect(0, 0, 1500, 1500);

    baysCtx.fillStyle = "rgba(30,115,255,0.35)";
    baysCtx.strokeStyle = "#1E73FF";
    baysCtx.lineWidth = 2;

    bays.forEach(b => {
        baysCtx.fillRect(b.x, b.y, b.w, b.h);
        baysCtx.strokeRect(b.x, b.y, b.w, b.h);
    });
}

// Side elevation is anchored to the bays on the plan so it stays
// on the part of the canvas the user is looking at.
function elevationFrame() {
    const px = meterSizePx;
    const heightPx = (project.totalHeightM || 0) * px;
    // Guardrails can sit above the top lift. Keep that headroom on the canvas.
    const headroom = 2 * px;
    const minBase = Math.min(1490, heightPx + headroom);

    if (!project.bays.length) {
        return { originX: 0, baseY: Math.max(minBase, 1500), px };
    }

    let originX = Infinity;
    let baseY = -Infinity;

    project.bays.forEach(bay => {
        originX = Math.min(originX, bay.x, bay.x + bay.w);
        baseY = Math.max(baseY, bay.y, bay.y + bay.h);
    });

    // A bay near the top of the grid would otherwise push the standards
    // off the canvas. Drop the base until the full height fits.
    if (baseY < minBase) baseY = minBase;
    if (baseY > 1490) baseY = 1490;

    return { originX, baseY, px };
}

// ------------------------------------------------------
// REBUILD SIDE VIEW
// ------------------------------------------------------
function rebuildSideView() {
    sideCtx.clearRect(0, 0, 1500, 1500);

    const frame = elevationFrame();
    const px = frame.px;
    const baseY = frame.baseY;
    let x = frame.originX;

    project.bays.forEach(b => {
        const w = b.widthM * px;
        const h = project.totalHeightM * px;

        // Standards
        sideCtx.strokeStyle = "#1E73FF";
        sideCtx.lineWidth = 2;

        sideCtx.beginPath();
        sideCtx.moveTo(x, baseY);
        sideCtx.lineTo(x, baseY - h);
        sideCtx.stroke();

        sideCtx.beginPath();
        sideCtx.moveTo(x + w, baseY);
        sideCtx.lineTo(x + w, baseY - h);
        sideCtx.stroke();

        // Platforms
        if (!Array.isArray(b.platforms)) b.platforms = [];
        b.platforms.sort((a, level) => a - level);

        for (const level of b.platforms) {
            const y = baseY - (level * px);

            // Deck
            sideCtx.strokeStyle = "#1E73FF";
            sideCtx.beginPath();
            sideCtx.moveTo(x, y);
            sideCtx.lineTo(x + w, y);
            sideCtx.stroke();

            // Guardrails
            sideCtx.strokeStyle = "#E53935";
            sideCtx.lineWidth = 2;

            const g1 = y - (1 * px);
            const g2 = y - (1.5 * px);

            sideCtx.beginPath();
            sideCtx.moveTo(x, g1);
            sideCtx.lineTo(x + w, g1);
            sideCtx.stroke();

            sideCtx.beginPath();
            sideCtx.moveTo(x, g2);
            sideCtx.lineTo(x + w, g2);
            sideCtx.stroke();

            // Toe board
            sideCtx.strokeStyle = "#6E6E6E";
            sideCtx.lineWidth = 3;

            const tb = y - (0.15 * px);

            sideCtx.beginPath();
            sideCtx.moveTo(x, tb);
            sideCtx.lineTo(x + w, tb);
            sideCtx.stroke();
        }

        x += w;
    });
}

// ------------------------------------------------------
// OUTRIGGERS
// ------------------------------------------------------
function rebuildOutriggers() {
    outriggersCtx.clearRect(0, 0, 1500, 1500);

    if (!project.outriggers.required) return;

    const px = meterSizePx;
    const lengthPx = project.outriggers.lengthM * px;
    const frame = currentView === "side" ? elevationFrame() : null;
    let x = frame ? frame.originX : 0;
    const baseY = frame ? frame.baseY : 1500;

    project.bays.forEach(b => {
        const w = b.widthM * px;

        outriggersCtx.strokeStyle = "#FF9800";
        outriggersCtx.lineWidth = 3;

        // Left
        outriggersCtx.beginPath();
        outriggersCtx.moveTo(x, baseY);
        outriggersCtx.lineTo(x - lengthPx, baseY);
        outriggersCtx.stroke();

        // Right
        outriggersCtx.beginPath();
        outriggersCtx.moveTo(x + w, baseY);
        outriggersCtx.lineTo(x + w + lengthPx, baseY);
        outriggersCtx.stroke();

        x += w;
    });
}

// ------------------------------------------------------
// RENDER LOOP
// ------------------------------------------------------
function render() {
    ctx.clearRect(0, 0, 1500, 1500);

    if (bgImage) ctx.drawImage(bgCanvas, 0, 0);

    ctx.drawImage(gridCanvas, 0, 0);

    if (currentView === "top") {
        ctx.drawImage(baysCanvas, 0, 0);
        ctx.drawImage(outriggersCanvas, 0, 0);

        if (isDrawing) {
            ctx.fillStyle = "rgba(229,57,53,0.25)";
            ctx.strokeStyle = "#E53935";
            ctx.lineWidth = 2;

            ctx.fillRect(startX, startY, previewW, previewH);
            ctx.strokeRect(startX, startY, previewW, previewH);
        }
    }

    if (currentView === "side") {
        ctx.drawImage(sideCanvas, 0, 0);
        ctx.drawImage(outriggersCanvas, 0, 0);
    }
}

function animationLoop() {
    if (needsRedraw) {
        render();
        needsRedraw = false;
    }
    requestAnimationFrame(animationLoop);
}

// ------------------------------------------------------
// BAY SELECTION
// ------------------------------------------------------
function getBayAt(x, y) {
    for (let i = bays.length - 1; i >= 0; i--) {
        const b = bays[i];
        const x1 = Math.min(b.x, b.x + b.w);
        const x2 = Math.max(b.x, b.x + b.w);
        const y1 = Math.min(b.y, b.y + b.h);
        const y2 = Math.max(b.y, b.y + b.h);
        if (x >= x1 && x <= x2 && y >= y1 && y <= y2) return b;
    }
    return null;
}

// ------------------------------------------------------
// MOUSE EVENTS (TOP VIEW)
// ------------------------------------------------------
let activePointer = null;

canvas.addEventListener("pointerdown", e => {
    if (currentView !== "top") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (activePointer !== null) return;
    e.preventDefault();

    activePointer = e.pointerId;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);

    const point = eventToCanvas(e);
    const mx = snap(point.x);
    const my = snap(point.y);

    // Hit-test the real pointer position. Snapping first made a shared
    // grid line count as the existing bay, so the next bay could not start there.
    const hit = getBayAt(point.x, point.y);
    if (hit) {
        selectedBay = hit;
        needsRedraw = true;
        return;
    }

    selectedBay = null;
    isDrawing = true;

    startX = mx;
    startY = my;
}, { passive: false });

canvas.addEventListener("pointermove", e => {
    if (e.pointerId !== activePointer) return;
    if (!isDrawing || currentView !== "top") return;

    const point = eventToCanvas(e);
    const mx = snap(point.x);
    const my = snap(point.y);

    previewW = mx - startX;
    previewH = my - startY;

    needsRedraw = true;
});

function endPointer(e) {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    if (!isDrawing || currentView !== "top") return;
    isDrawing = false;

    const point = eventToCanvas(e);
    const mx = snap(point.x);
    const my = snap(point.y);

    const w = mx - startX;
    const h = my - startY;

    if (w !== 0 && h !== 0) {
        const bay = {
            x: startX,
            y: startY,
            w: w,
            h: h,
            widthM: Math.abs(w / meterSizePx),
            heightM: Math.abs(h / meterSizePx),
            platforms: plannedPlatformLevels()
        };

        bays.push(bay);
        project.bays = bays;

        rebuildBays();
        rebuildSideView();
        rebuildOutriggers();
        updateSummary();
    }

    needsRedraw = true;
}

canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

// ------------------------------------------------------
// SIDE VIEW CLICK — ADD/REMOVE PLATFORMS
// ------------------------------------------------------
canvas.addEventListener("click", e => {
    if (currentView !== "side") return;

    const point = eventToCanvas(e);
    const mx = point.x;
    const my = point.y;

    const frame = elevationFrame();
    const px = frame.px;

    let x = frame.originX;
    let clickedBay = null;

    for (const b of project.bays) {
        const w = b.widthM * px;
        if (mx >= x && mx <= x + w) {
            clickedBay = b;
            break;
        }
        x += w;
    }

    if (!clickedBay) return;

    const heightFromBottom = frame.baseY - my;
    const levelM = Math.round(heightFromBottom / px);

    const snappedLevel = Math.round(levelM / project.liftHeightM) * project.liftHeightM;

    if (snappedLevel <= 0) return;
    if (project.totalHeightM > 0 && snappedLevel > project.totalHeightM + 1e-6) return;

    if (!Array.isArray(clickedBay.platforms)) clickedBay.platforms = [];

    const idx = clickedBay.platforms.findIndex(level => Math.abs(level - snappedLevel) < 1e-6);
    if (idx === -1) {
        clickedBay.platforms.push(snappedLevel);
    } else {
        clickedBay.platforms.splice(idx, 1);
    }

    rebuildSideView();
    rebuildOutriggers();
    updateSummary();
    needsRedraw = true;
});

// ------------------------------------------------------
// DELETE BAY
// ------------------------------------------------------
document.addEventListener("keydown", e => {
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    if ((e.key === "Delete" || e.key === "Backspace") && selectedBay) {
        e.preventDefault();
        bays = bays.filter(b => b !== selectedBay);
        project.bays = bays;

        selectedBay = null;

        rebuildBays();
        rebuildSideView();
        rebuildOutriggers();
        updateSummary();

        needsRedraw = true;
    }
});

// ------------------------------------------------------
// VIEW / PROJECT HELPERS
// ------------------------------------------------------
function setCurrentView(view) {
    currentView = view === "side" ? "side" : "top";
    needsRedraw = true;
}

function setMeterSizePx(px) {
    const next = Number(px);
    if (!Number.isFinite(next) || next <= 0 || next === meterSizePx) return;
    meterSizePx = next;
    buildGrid();
    needsRedraw = true;
}

function replaceBays(next) {
    bays = Array.isArray(next) ? next : [];
    project.bays = bays;
    selectedBay = null;
    redrawAll();
}

function redrawAll() {
    rebuildBays();
    rebuildSideView();
    rebuildOutriggers();
    needsRedraw = true;
}

function viewBounds(mode) {
    const pad = meterSizePx;

    if (!project.bays.length) {
        return clampBounds(0, 0, meterSizePx * 16, meterSizePx * 12);
    }

    if (mode === "side") {
        const frame = elevationFrame();
        let widthPx = 0;
        let topM = project.totalHeightM || 0;

        project.bays.forEach(bay => {
            widthPx += (Number(bay.widthM) || 0) * meterSizePx;
            (bay.platforms || []).forEach(level => {
                topM = Math.max(topM, level + 1.5);
            });
        });

        const extra = project.outriggers.required
            ? project.outriggers.lengthM * meterSizePx
            : 0;
        const y = frame.baseY - (topM * meterSizePx) - pad;
        const x = frame.originX - extra - pad;
        const w = widthPx + extra * 2 + pad * 2;
        const h = (topM * meterSizePx) + pad * 2;

        return clampBounds(x, y, Math.max(w, meterSizePx * 4), h);
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    project.bays.forEach(bay => {
        const x1 = Math.min(bay.x, bay.x + bay.w);
        const y1 = Math.min(bay.y, bay.y + bay.h);
        const x2 = Math.max(bay.x, bay.x + bay.w);
        const y2 = Math.max(bay.y, bay.y + bay.h);
        minX = Math.min(minX, x1);
        minY = Math.min(minY, y1);
        maxX = Math.max(maxX, x2);
        maxY = Math.max(maxY, y2);
    });

    if (project.outriggers.required) {
        const extra = project.outriggers.lengthM * meterSizePx;
        minX -= extra;
        maxX += extra;
    }

    return clampBounds(minX - pad, minY - pad, (maxX - minX) + pad * 2, (maxY - minY) + pad * 2);
}

function clampBounds(x, y, w, h) {
    const x1 = Math.max(0, Math.min(1499, x));
    const y1 = Math.max(0, Math.min(1499, y));
    const x2 = Math.max(x1 + 1, Math.min(1500, x + w));
    const y2 = Math.max(y1 + 1, Math.min(1500, y + h));

    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

function compositeView(mode) {
    const full = document.createElement("canvas");
    full.width = 1500;
    full.height = 1500;

    const g = full.getContext("2d");
    g.fillStyle = "#f5f5f5";
    g.fillRect(0, 0, 1500, 1500);
    if (bgImage) g.drawImage(bgCanvas, 0, 0);
    g.drawImage(gridCanvas, 0, 0);

    if (mode === "side") g.drawImage(sideCanvas, 0, 0);
    else g.drawImage(baysCanvas, 0, 0);

    g.drawImage(outriggersCanvas, 0, 0);
    return full;
}

function captureView(mode) {
    const full = compositeView(mode);
    const bounds = viewBounds(mode);
    const shot = document.createElement("canvas");
    shot.width = Math.max(1, Math.ceil(bounds.w));
    shot.height = Math.max(1, Math.ceil(bounds.h));

    shot.getContext("2d").drawImage(
        full,
        bounds.x, bounds.y, bounds.w, bounds.h,
        0, 0, shot.width, shot.height
    );

    return shot.toDataURL("image/png");
}

// ------------------------------------------------------
// INIT
// ------------------------------------------------------
buildGrid();
if (typeof restoreDraft !== "function" || !restoreDraft()) {
    rebuildBays();
    rebuildSideView();
    rebuildOutriggers();
    updateSummary();
}
needsRedraw = true;
animationLoop();
