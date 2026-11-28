const project = {
    bays: [],
    totalWidthM: 0,
    totalHeightM: 10,   // <-- MUST NOT BE ZERO
    liftHeightM: 2,
    platformLevels: 3,
    gridSizeM: 1,
    system: (typeof Brand !== "undefined" && Brand.systemLabel)
        ? Brand.systemLabel
        : "modular (cuplock-style/Kwikstage-compatible) system"
};

project.outriggers = {
    required: false,
    lengthM: 0
};

function finiteNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function snapshotProject(extra) {
    const info = extra || {};
    const background = typeof info.backgroundDataUrl === "string" &&
        info.backgroundDataUrl.indexOf("data:image/") === 0
        ? info.backgroundDataUrl
        : null;

    return {
        version: 1,
        savedAt: new Date().toISOString(),
        name: typeof info.name === "string" ? info.name : "",
        client: typeof info.client === "string" ? info.client : "",
        site: typeof info.site === "string" ? info.site : "",
        product: {
            name: Brand.productName,
            tagline: Brand.tagline,
            supportEmail: Brand.supportEmail,
            logoPath: Brand.logoPath
        },
        disclaimer: Brand.disclaimer,
        view: info.view === "side" ? "side" : "top",
        meterSizePx: finiteNumber(info.meterSizePx, 30),
        bgOpacity: finiteNumber(info.bgOpacity, 0.5),
        backgroundDataUrl: background,
        totalHeightM: project.totalHeightM,
        liftHeightM: project.liftHeightM,
        platformLevels: project.platformLevels,
        gridSizeM: project.gridSizeM,
        system: project.system,
        bays: project.bays.map(bay => ({
            x: bay.x,
            y: bay.y,
            w: bay.w,
            h: bay.h,
            widthM: bay.widthM,
            heightM: bay.heightM,
            platforms: Array.isArray(bay.platforms) ? bay.platforms.slice() : []
        }))
    };
}

function restoreProject(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.bays)) {
        throw new Error("This file is not a " + Brand.productName + " project.");
    }

    if (data.bays.length > 500) {
        throw new Error("This project has too many bays to load.");
    }

    const totalHeightM = Math.max(0, finiteNumber(data.totalHeightM, project.totalHeightM));
    const liftHeightM = finiteNumber(data.liftHeightM, project.liftHeightM);
    const meter = finiteNumber(data.meterSizePx, 30) || 30;

    const bays = data.bays.map((bay, index) => {
        const x = Number(bay && bay.x);
        const y = Number(bay && bay.y);
        const w = Number(bay && bay.w);
        const h = Number(bay && bay.h);

        if (![x, y, w, h].every(Number.isFinite)) {
            throw new Error("Bay " + (index + 1) + " is missing its grid position.");
        }

        const widthM = Math.abs(finiteNumber(bay.widthM, w / meter));
        const heightM = Math.abs(finiteNumber(bay.heightM, h / meter));
        let platforms = [];

        if (Array.isArray(bay.platforms)) {
            platforms = bay.platforms
                .map(Number)
                .filter(level => Number.isFinite(level) && level > 0 && level <= totalHeightM + 1e-6)
                .slice(0, 100);
        }

        return { x, y, w, h, widthM, heightM, platforms };
    });

    project.totalHeightM = totalHeightM;
    project.liftHeightM = liftHeightM > 0 ? liftHeightM : 2;
    project.platformLevels = Math.max(0, Math.round(finiteNumber(data.platformLevels, 0)));
    project.gridSizeM = finiteNumber(data.gridSizeM, project.gridSizeM);
    let system = typeof data.system === "string" && data.system
        ? data.system
        : Brand.systemLabel;
    if (system === "Kwikstage") system = Brand.systemLabel;
    project.system = system;
    project.bays = bays;
    project.totalWidthM = bays.reduce((sum, bay) => sum + (Number(bay.widthM) || 0), 0);
    project.outriggers.required = false;
    project.outriggers.lengthM = 0;

    let backgroundDataUrl = null;
    if (typeof data.backgroundDataUrl === "string" && data.backgroundDataUrl.indexOf("data:image/") === 0) {
        backgroundDataUrl = data.backgroundDataUrl;
    }

    return {
        name: typeof data.name === "string" ? data.name : "",
        client: typeof data.client === "string" ? data.client : "",
        site: typeof data.site === "string" ? data.site : "",
        view: data.view === "side" ? "side" : "top",
        meterSizePx: meter,
        bgOpacity: Math.min(1, Math.max(0, finiteNumber(data.bgOpacity, 0.5))),
        backgroundDataUrl
    };
}
