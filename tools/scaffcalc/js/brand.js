// Single source for the product name and the words that must match
// on the page, in the PDF, and in saved files. The product name is a
// placeholder until TDR Group chooses the final one.
const Brand = {
    productName: "TDR Scaffold Estimator",
    tagline: "Material estimates for a modular scaffold, before you order.",
    logoPath: "assets/tdr-logo.svg",
    supportEmail: "support@example.com",
    systemLabel: "modular (cuplock-style/Kwikstage-compatible) system",
    disclaimer: "Estimate only. Not a structural design. A competent person must check and sign off the scaffold before erection.",
    estimateLabel: "Estimate, verify on site",
    stabilityGuide: "This 3:1 figure is a guide, not a design check."
};

function brandLogoUrl() {
    const path = String(Brand.logoPath || "").replace(/^\//, "");
    const nested = /\/tools\//.test(window.location.pathname);
    return (nested ? "../../" : "") + path;
}

function brandFileSlug(name) {
    const raw = (name || Brand.productName || "estimate").trim();
    return raw.replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "") || "estimate";
}

function applyBrand() {
    const text = {
        name: Brand.productName,
        tagline: Brand.tagline,
        system: Brand.systemLabel,
        disclaimer: Brand.disclaimer,
        guide: Brand.stabilityGuide,
        estimate: Brand.estimateLabel
    };

    document.querySelectorAll("[data-brand]").forEach(el => {
        const key = el.getAttribute("data-brand");
        if (key === "email") {
            el.textContent = Brand.supportEmail;
            if (el.tagName === "A") el.href = "mailto:" + Brand.supportEmail;
            return;
        }
        if (text[key]) el.textContent = text[key];
    });

    const logo = document.getElementById("brandLogo");
    if (logo) {
        logo.src = brandLogoUrl();
        logo.alt = "";
    }

    if (document.body && document.body.getAttribute("data-title") === "product") {
        document.title = Brand.productName;
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyBrand);
} else {
    applyBrand();
}
