// ------------------------------------------------------
// S C A F F C A L C   C A L C U L A T I O N   E N G I N E
// ------------------------------------------------------

// The side view draws two guardrail rails and one toe board
// on every platform. The library stores one weight for each.
const GUARDRAILS_PER_PLATFORM = 2;
const TOEBOARDS_PER_PLATFORM = 1;

function bayCorners(bay) {
    const x1 = Math.min(bay.x, bay.x + bay.w);
    const x2 = Math.max(bay.x, bay.x + bay.w);
    const y1 = Math.min(bay.y, bay.y + bay.h);
    const y2 = Math.max(bay.y, bay.y + bay.h);

    return [
        [Math.round(x1), Math.round(y1)],
        [Math.round(x1), Math.round(y2)],
        [Math.round(x2), Math.round(y1)],
        [Math.round(x2), Math.round(y2)]
    ];
}

function countPlatformDecks(grid, platformLevels) {
    let decks = 0;

    for (const bay of grid) {
        if (Array.isArray(bay.platforms)) {
            decks += bay.platforms.length;
        } else {
            decks += platformLevels || 0;
        }
    }

    return decks;
}

function calculateMaterials(input) {
    const grid = Array.isArray(input.grid) ? input.grid : [];
    const liftHeight = input.liftHeightM || 2;
    const rawLifts = liftHeight > 0
        ? Math.ceil((Number(input.totalHeightM) || 0) / liftHeight)
        : 0;
    const lifts = Math.max(0, rawLifts);
    const bayCount = grid.length;

    // -----------------------------
    // STANDARDS
    // One component per lift at each plan position.
    // Adjacent bays share a standard wherever their corners meet,
    // so a run of bays is not 4 standards per bay.
    // -----------------------------
    const standardPositions = new Set();

    for (const bay of grid) {
        if (!bay) continue;
        if (![bay.x, bay.y, bay.w, bay.h].every(Number.isFinite)) continue;

        for (const [x, y] of bayCorners(bay)) {
            standardPositions.add(x + ":" + y);
        }
    }

    const standards = standardPositions.size * lifts;

    // -----------------------------
    // LEDGERS
    // 2 ledgers per bay per lift (front + back)
    // -----------------------------
    const ledgers = bayCount * lifts * 2;

    // -----------------------------
    // TRANSOMS
    // 2 transoms per bay per lift (left + right)
    // -----------------------------
    const transoms = bayCount * lifts * 2;

    // -----------------------------
    // BRACES
    // 1 brace per 3 bays per lift
    // -----------------------------
    const braces = Math.ceil((bayCount / 3) * lifts) || 0;

    // -----------------------------
    // PLATFORMS, GUARDRAILS, TOE BOARDS
    // Decks follow the platforms drawn on each bay.
    // Guardrails and toe boards follow that same drawing.
    // Ladders have a library weight, but nothing places them.
    // -----------------------------
    const platforms = countPlatformDecks(grid, input.platformLevels || 0);
    const guardrails = platforms * GUARDRAILS_PER_PLATFORM;
    const toeboards = platforms * TOEBOARDS_PER_PLATFORM;
    const ladders = null;

    // -----------------------------
    // TONNAGE
    // -----------------------------
    const standardKg = Kwikstage.standards.weightKg[2] || 0;
    const ledgerKg = Kwikstage.ledgers.weightKg[2.4] || 0;
    const transomKg = Kwikstage.transoms.weightKg[1.2] || 0;
    const braceKg = Kwikstage.braces.weightKg[3] || 0;
    const platformKg = Kwikstage.platforms.weightKg[2.4] || 0;
    const guardrailKg = (Kwikstage.guardrails && Kwikstage.guardrails.weightKg) || 0;
    const toeboardKg = (Kwikstage.toeboards && Kwikstage.toeboards.weightKg) || 0;

    const totalWeightKg =
        (standards * standardKg) +
        (ledgers * ledgerKg) +
        (transoms * transomKg) +
        (braces * braceKg) +
        (platforms * platformKg) +
        (guardrails * guardrailKg) +
        (toeboards * toeboardKg);

    const totalTons = (totalWeightKg / 1000).toFixed(2);

    // -----------------------------
    // MAN HOURS
    // 0.15 hours per m² (industry average)
    // -----------------------------
    const area = (Number(input.totalWidthM) || 0) * (Number(input.totalHeightM) || 0);
    const manHours = (area * 0.15).toFixed(1);

    return {
        bayCount,
        lifts,
        standardPositions: standardPositions.size,
        standards,
        ledgers,
        transoms,
        braces,
        platforms,
        guardrails,
        toeboards,
        ladders,
        totalTons,
        manHours
    };
}
