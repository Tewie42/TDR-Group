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

    const guide = Brand.stabilityGuide;

    if (baseWidth <= 0) {
        stabilityWarning = "Draw bays to see the 3:1 height-to-base guide. " + guide;
    } else if (height > baseWidth * 3) {
        unstable = true;
        const requiredBase = (height / 3).toFixed(1);
        stabilityWarning =
            "Height " + height.toFixed(1) + " m is over 3:1 of the " +
            baseWidth.toFixed(1) + " m base (sum of bay widths). Increase the base to at least " +
            requiredBase + " m or add ties or outriggers. " + guide;
    } else {
        stabilityWarning =
            "Height " + height.toFixed(1) + " m is within 3:1 of the " +
            baseWidth.toFixed(1) + " m base (sum of bay widths). " + guide;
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
    saveDraft();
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

function fieldValue(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
}

const DRAFT_KEY = "tdr-scaffold-estimator-draft";

function projectMeta() {
    return {
        name: fieldValue("projectName"),
        client: fieldValue("clientName"),
        site: fieldValue("siteName"),
        view: (typeof currentView !== "undefined") ? currentView : "top",
        meterSizePx: (typeof meterSizePx !== "undefined") ? meterSizePx : 30,
        bgOpacity: (typeof bgOpacity !== "undefined") ? bgOpacity : 0.5
    };
}

function saveDraft() {
    try {
        const meta = projectMeta();
        if (!project.bays.length && !meta.name && !meta.client && !meta.site) {
            localStorage.removeItem(DRAFT_KEY);
            return;
        }
        localStorage.setItem(DRAFT_KEY, JSON.stringify(snapshotProject(Object.assign({
            backgroundDataUrl: null
        }, meta))));
    } catch (err) {
        // Private mode and a full quota should not block the estimate.
    }
}

function restoreDraft() {
    try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        const named = data && (data.name || data.client || data.site);
        if (!data || !Array.isArray(data.bays) || (!data.bays.length && !named)) return false;
        applyLoadedProject(data);
        setStatus("projectStatus", "Restored the draft saved in this browser.");
        return true;
    } catch (err) {
        return false;
    }
}

["projectName", "clientName", "siteName"].forEach(id => on(id, "input", saveDraft));

function saveProjectFile() {
    const meta = projectMeta();
    const data = snapshotProject(Object.assign({
        backgroundDataUrl: backgroundDataUrl()
    }, meta));
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = brandFileSlug(meta.name);

    link.href = url;
    link.download = safeName + ".json";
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

    const clientInput = document.getElementById("clientName");
    if (clientInput) clientInput.value = snap.client || "";

    const siteInput = document.getElementById("siteName");
    if (siteInput) siteInput.value = snap.site || "";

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
                ? "Could not read that file. It is not a " + Brand.productName + " project."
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
    const footerReserve = 24;
    const contentW = pageW - margin * 2;
    const meta = projectMeta();
    const name = meta.name || "Untitled";

    function need(y, height) {
        if (y + height > pageH - footerReserve) {
            doc.addPage();
            return 16;
        }
        return y;
    }

    let y = 16;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(17, 17, 17);
    doc.text(Brand.productName, margin, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    doc.text(Brand.tagline, margin, y);
    y += 6;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    const disclaimerLines = doc.splitTextToSize(Brand.disclaimer, contentW - 6);
    const boxH = disclaimerLines.length * 4.2 + 4;
    doc.setFillColor(17, 17, 17);
    doc.rect(margin, y, contentW, boxH, "F");
    doc.setTextColor(255, 255, 255);
    doc.text(disclaimerLines, margin + 3, y + 5);
    y += boxH + 5;

    doc.setFontSize(11);
    doc.setTextColor(198, 40, 40);
    doc.text(Brand.estimateLabel, margin, y);
    doc.setTextColor(17, 17, 17);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("Project: " + name, margin, y);
    y += 5;
    if (meta.client) {
        doc.text("Client: " + meta.client, margin, y);
        y += 5;
    }
    if (meta.site) {
        doc.text("Site: " + meta.site, margin, y);
        y += 5;
    }
    doc.setFontSize(10);
    doc.text("System: " + Brand.systemLabel, margin, y);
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
    doc.text(Brand.estimateLabel, margin, y);
    doc.setTextColor(17, 17, 17);
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    const bomDisclaimer = doc.splitTextToSize(Brand.disclaimer, contentW);
    bomDisclaimer.forEach(line => {
        y = need(y, 4);
        doc.text(line, margin, y);
        y += 4;
    });
    y += 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);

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
    doc.text(Brand.estimateLabel, margin, y);
    doc.setTextColor(17, 17, 17);
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.text(Brand.stabilityGuide, margin, y);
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
        doc.text(Brand.estimateLabel, margin, pageH - 18);
        doc.setTextColor(17, 17, 17);
        const foot = doc.splitTextToSize(Brand.disclaimer, contentW);
        doc.text(foot, margin, pageH - 14);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(110, 110, 110);
        doc.text(Brand.productName, pageW - margin, pageH - 18, { align: "right" });
    }

    doc.save(brandFileSlug(meta.name) + ".pdf");
    setStatus("pdfStatus", "PDF downloaded.");
}
