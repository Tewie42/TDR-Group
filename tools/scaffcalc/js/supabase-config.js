// Paste the values from the Supabase project created for this estimator.
// Use a new project. Do not reuse the Broscience project.
// Use the publishable (anon) key. Never put the service-role key here.
const SUPABASE_URL = "PASTE_URL_HERE";
const SUPABASE_PUBLISHABLE_KEY = "PASTE_PUBLISHABLE_KEY_HERE";

function supabaseConfigured() {
    if (typeof SUPABASE_URL !== "string" || typeof SUPABASE_PUBLISHABLE_KEY !== "string") return false;
    if (SUPABASE_URL.indexOf("https://") !== 0) return false;
    if (SUPABASE_URL.indexOf("PASTE_URL_HERE") !== -1) return false;
    if (!SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.indexOf("PASTE_") === 0) return false;
    return true;
}
