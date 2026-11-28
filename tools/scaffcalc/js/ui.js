// ------------------------------------------------------
// SCAFFCALC UI CONTROLLER
// ------------------------------------------------------

function on(id, event, handler) {
    const el = document.getElementById(id);
    if (!el) return null;
    el.addEventListener(event, handler);
    return el;
}

function setStatus(id, message) {
    const el = document.getElementById(id);
    if (el) el.textContent = message || "";
}

function maxPlatformLevels() {
    if (!project.liftHeightM) return 0;
    return Math.max(0, Math.floor(project.totalHeightM / project.liftHeightM));
}

// Levels used when a bay is created or the platform count is overridden.
function plannedPlatformLevels() {
    const lift = project.liftHeightM || 2;
    const maxH = project.totalHeightM || 0;
    const levels = [];

    for (let i = 1; i <= (project.platformLevels || 0); i++) {
        const level = i * lift;
        if (maxH > 0 && level > maxH + 1e-6) break;
        levels.push(level);
    }

    return levels;
}

function reseedPlatforms() {
    const levels = plannedPlatformLevels();
    project.bays.forEach(bay => {
        bay.platforms = levels.slice();
    });
}

function clipPlatformsToHeight() {
    const maxH = project.totalHeightM || 0;
    project.bays.forEach(bay => {
        if (!Array.isArray(bay.platforms)) bay.platforms = [];
        bay.platforms = bay.platforms.filter(level => level > 0 && level <= maxH + 1e-6);
    });
}

// Handle view switching (top / side)
on("viewMode", "change", e => {
    setCurrentView(e.target.value);
    if (currentView === "side") rebuildSideView();
    rebuildOutriggers();
    needsRedraw = true;
});

// Handle manual height input
on("heightInput", "input", e => {
    const height = parseFloat(e.target.value);
    project.totalHeightM = Number.isFinite(height) && height > 0 ? height : 0;

    const maxLevels = maxPlatformLevels();
    if (project.platformLevels > maxLevels) {
        project.platformLevels = maxLevels;
        const input = document.getElementById("platformInput");
        if (input) input.value = String(maxLevels);
        reseedPlatforms();
    } else {
        clipPlatformsToHeight();
    }

    rebuildSideView();
    rebuildOutriggers();
    updateSummary();
    needsRedraw = true;
});

// Platform count is a manual override for every bay.
on("platformInput", "input", e => {
    const n = parseInt(e.target.value, 10);
    project.platformLevels = Number.isFinite(n) && n > 0 ? n : 0;

    const maxLevels = maxPlatformLevels();
    if (project.platformLevels > maxLevels) {
        project.platformLevels = maxLevels;
        e.target.value = String(maxLevels);
    }

    reseedPlatforms();
    rebuildSideView();
    rebuildOutriggers();
    updateSummary();
    needsRedraw = true;
});

on("saveBtn", "click", saveProjectFile);
on("loadBtn", "click", () => {
    const input = document.getElementById("loadFile");
    if (input) input.click();
});
on("loadFile", "change", e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (file) loadProjectFile(file);
});

// ------------------------------------------------------
// UPDATE SUMMARY PANEL
// ------------------------------------------------------
function updateSummary() {

    // Width = sum of bay widths
    project.totalWidthM = project.bays.reduce((sum, bay) => sum + (Number(bay.widthM) || 0), 0);

    // Run Kwikstage calculations
    const results = calculateMaterials({
        grid: project.bays,
        totalWidthM: project.totalWidthM,
        totalHeightM: project.totalHeightM,
        liftHeightM: project.liftHeightM,
        platformLevels: project.platformLevels
    });

    // Update UI fields
    document.getElementById("totalWidth").textContent = project.totalWidthM.toFixed(1);
    document.getElementById("totalHeight").textContent = project.totalHeightM.toFixed(1);
    document.getElementById("bayCount").textContent = results.bayCount;
    document.getElementById("liftCount").textContent = results.lifts;
    document.getElementById("platformCount").textContent = project.platformLevels;

    document.getElementById("stdCount").textContent = results.standards;
    document.getElementById("ledgerCount").textContent = results.ledgers;
    document.getElementById("transomCount").textContent = results.transoms;
    document.getElementById("braceCount").textContent = results.braces;
    document.getElementById("deckCount").textContent = results.platforms;
    document.getElementById("guardrailCount").textContent = results.guardrails;
    document.getElementById("toeboardCount").textContent = results.toeboards;
    document.getElementById("ladderCount").textContent =
        results.ladders == null ? "Not estimated" : results.ladders;

    document.getElementById("totalWeight").textContent = results.totalTons;
    document.getElementById("manHours").textContent = results.manHours;

    // ------------------------------------------------------
    // STABILITY CHECK (3:1 height to summed bay width)
    // ------------------------------------------------------
    const baseWidth = project.totalWidthM;
    const height = project.totalHeightM;
    const warning = document.getElementById("stabilityWarning");
    let unstable = false;
    let stabilityWarning = "";

    if (baseWidth <= 0) {
        stabilityWarning = "Draw bays to check the 3:1 height-to-base ratio.";
    } else if (height > baseWidth * 3) {
        unstable = true;
        const requiredBase = (height / 3).toFixed(1);
        stabilityWarning =
            "Height " + height.toFixed(1) + " m is over 3:1 of the " +
            baseWidth.toFixed(1) + " m base (sum of bay widths). Increase the base to at least " +
            requiredBase + " m or add ties or outriggers.";
    } else {
        stabilityWarning =
            "Height " + height.toFixed(1) + " m is within 3:1 of the " +
            baseWidth.toFixed(1) + " m base (sum of bay widths).";
    }

    warning.textContent = stabilityWarning;
    warning.style.color = unstable ? "#E53935" : "#1b5e20";

    // OUTRIGGER CALCULATION
    if (baseWidth > 0 && height > baseWidth * 3) {
        project.outriggers.required = true;
        project.outriggers.lengthM = (height / 3) - baseWidth;
    } else {
        project.outriggers.required = false;
        project.outriggers.lengthM = 0;
    }

    document.getElementById("outriggerStatus").textContent =
        project.outriggers.required ? "Required" : "Not Required";

    document.getElementById("outriggerLength").textContent =
        project.outriggers.lengthM.toFixed(2);

    if (typeof rebuildOutriggers === "function") rebuildOutriggers();
}

// ------------------------------------------------------
// PROJECT FILE
// ------------------------------------------------------
function backgroundDataUrl() {
    if (typeof bgImage === "undefined" || !bgImage) return null;

    try {
        const copy = document.createElement("canvas");
        copy.width = bgImage.naturalWidth || bgImage.width;
        copy.height = bgImage.naturalHeight || bgImage.height;
        if (!copy.width || !copy.height) return null;
        copy.getContext("2d").drawImage(bgImage, 0, 0);
        return copy.toDataURL("image/png");
    } catch (err) {
        return null;
    }
}

function saveProjectFile() {
    const name = (document.getElementById("projectName").value || "").trim();
    const data = snapshotProject({
        name: name,
        view: currentView,
        meterSizePx: meterSizePx,
        bgOpacity: bgOpacity,
        backgroundDataUrl: backgroundDataUrl()
    });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = (name || "scaffcalc").replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "") || "scaffcalc";

    link.href = url;
    link.download = safeName + ".scaffcalc.json";
    link.click();
    URL.revokeObjectURL(url);
    setStatus("projectStatus", "Project saved.");
}

function applyLoadedProject(data) {
    const snap = restoreProject(data);

    if (typeof setMeterSizePx === "function") setMeterSizePx(snap.meterSizePx);

    replaceBays(project.bays);

    const nameInput = document.getElementById("projectName");
    if (nameInput) nameInput.value = snap.name || "";

    const heightInput = document.getElementById("heightInput");
    if (heightInput) heightInput.value = String(project.totalHeightM);

    const platformInput = document.getElementById("platformInput");
    if (platformInput) platformInput.value = String(project.platformLevels);

    const slider = document.getElementById("opacitySlider");
    bgOpacity = snap.bgOpacity;
    if (slider) slider.value = String(Math.round(bgOpacity * 100));

    const viewSel = document.getElementById("viewMode");
    if (viewSel) viewSel.value = snap.view;
    setCurrentView(snap.view);

    if (snap.backgroundDataUrl) {
        const img = new Image();
        img.onload = () => {
            setBackground(img);
            needsRedraw = true;
        };
        img.onerror = () => setStatus("projectStatus", "Project loaded. Background image could not be read.");
        img.src = snap.backgroundDataUrl;
    } else if (typeof clearBackground === "function") {
        clearBackground();
    }

    updateSummary();
    redrawAll();
}

function loadProjectFile(file) {
    const reader = new FileReader();

    reader.onload = () => {
        try {
            const data = JSON.parse(String(reader.result));
            applyLoadedProject(data);
            setStatus("projectStatus", "Project loaded.");
        } catch (err) {
            const message = err instanceof SyntaxError
                ? "Could not read that file. It is not a Scaffcalc project."
                : (err.message || "Could not load that project.");
            setStatus("projectStatus", message);
        }
    };

    reader.onerror = () => setStatus("projectStatus", "Could not read that file.");
    reader.readAsText(file);
}

// ------------------------------------------------------
// PDF EXPORT
// ------------------------------------------------------
on("pdfBtn", "click", exportPDF);

function exportPDF() {
    const lib = window.jspdf;
    if (!lib || typeof lib.jsPDF !== "function") {
        setStatus("pdfStatus", "PDF library did not load. Refresh and try again.");
        return;
    }

    updateSummary();
    rebuildSideView();
    rebuildOutriggers();
    rebuildBays();
    needsRedraw = true;

    const { jsPDF } = lib;
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 12;
    const contentW = pageW - margin * 2;
    const name = (document.getElementById("projectName").value || "Untitled").trim() || "Untitled";

    function need(y, height) {
        if (y + height > pageH - 16) {
            doc.addPage();
            return 16;
        }
        return y;
    }

    let y = 16;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(17, 17, 17);
    doc.text("Scaffcalc report", margin, y);
    y += 7;
    doc.setFontSize(11);
    doc.setTextColor(198, 40, 40);
    doc.text("Estimate, verify on site", margin, y);
    doc.setTextColor(17, 17, 17);
    y += 7;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("Project: " + name, margin, y);
    y += 6;

    const facts = [
        "Total width: " + project.totalWidthM.toFixed(1) + " m",
        "Total height: " + project.totalHeightM.toFixed(1) + " m",
        "Bays: " + project.bays.length,
        "Lifts: " + document.getElementById("liftCount").textContent,
        "Platform levels: " + project.platformLevels,
        "Outriggers: " + document.getElementById("outriggerStatus").textContent +
            " (" + document.getElementById("outriggerLength").textContent + " m)"
    ];

    doc.setFontSize(10);
    facts.forEach(line => {
        y = need(y, 5);
        doc.text(line, margin, y);
        y += 5;
    });
    y += 3;

    function addFigure(title, dataUrl) {
        y = need(y, 20);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(17, 17, 17);
        doc.text(title, margin, y);
        y += 3;

        const props = doc.getImageProperties(dataUrl);
        const maxH = 100;
        let w = contentW;
        let h = props.height * (w / props.width);
        if (h > maxH) {
            h = maxH;
            w = props.width * (h / props.height);
        }

        y = need(y, h + 4);
        doc.addImage(dataUrl, "PNG", margin, y, w, h);
        y += h + 7;
    }

    addFigure("Top view", captureView("top"));
    addFigure("Side view", captureView("side"));

    y = need(y, 28);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(17, 17, 17);
    doc.text("Bill of materials", margin, y);
    y += 5;
    doc.setFontSize(10);
    doc.setTextColor(198, 40, 40);
    doc.text("Estimate, verify on site", margin, y);
    doc.setTextColor(17, 17, 17);
    y += 6;
    doc.setFont("helvetica", "normal");

    const bom = [
        ["Standards", document.getElementById("stdCount").textContent],
        ["Ledgers", document.getElementById("ledgerCount").textContent],
        ["Transoms", document.getElementById("transomCount").textContent],
        ["Braces", document.getElementById("braceCount").textContent],
        ["Platforms", document.getElementById("deckCount").textContent],
        ["Guardrails", document.getElementById("guardrailCount").textContent],
        ["Toeboards", document.getElementById("toeboardCount").textContent],
        ["Ladders", document.getElementById("ladderCount").textContent],
        ["Total weight", document.getElementById("totalWeight").textContent + " tons"],
        ["Man-hours", document.getElementById("manHours").textContent]
    ];

    bom.forEach(row => {
        y = need(y, 5);
        doc.text(row[0], margin, y);
        doc.text(String(row[1]), margin + 55, y);
        y += 5;
    });

    y += 2;
    y = need(y, 12);
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    const ladderNote = doc.splitTextToSize(
        "Ladders are not estimated. The library lists a ladder weight, but the drawing does not place a ladder.",
        contentW
    );
    ladderNote.forEach(line => {
        y = need(y, 4);
        doc.text(line, margin, y);
        y += 4;
    });

    y += 4;
    y = need(y, 20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(17, 17, 17);
    doc.text("Stability check", margin, y);
    y += 5;
    doc.setFontSize(10);
    doc.setTextColor(198, 40, 40);
    doc.text("Estimate, verify on site", margin, y);
    doc.setTextColor(17, 17, 17);
    y += 6;
    doc.setFont("helvetica", "normal");

    const wrapped = doc.splitTextToSize(
        document.getElementById("stabilityWarning").textContent,
        contentW
    );
    wrapped.forEach(line => {
        y = need(y, 5);
        doc.text(line, margin, y);
        y += 5;
    });

    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(198, 40, 40);
        doc.text("Estimate, verify on site", margin, pageH - 8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(110, 110, 110);
        doc.text("TDR Group - Scaffcalc", pageW - margin, pageH - 8, { align: "right" });
    }

    const safeName = name.replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "") || "scaffcalc";
    doc.save(safeName + "_scaffcalc.pdf");
    setStatus("pdfStatus", "PDF downloaded.");
}
