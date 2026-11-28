// Cloud accounts. With the placeholder config this file does nothing:
// it does not load supabase-js, and the account box stays hidden.
// The estimator then keeps using the JSON file and the browser draft.

const SUPABASE_JS_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js";

let cloudClient = null;
let cloudProjectId = null;

function setAccountStatus(message) {
    const el = document.getElementById("accountStatus");
    if (el) el.textContent = message || "";
}

function showAccountError(error, fallback) {
    const message = (error && error.message) ? error.message : (fallback || "Something went wrong.");
    if (/relation .* does not exist|schema cache/i.test(message)) {
        setAccountStatus("The projects table is missing. Run the SQL in supabase/migrations, then refresh.");
        return;
    }
    setAccountStatus(message);
}

function currentSessionUser(session) {
    return session && session.user ? session.user : null;
}

function renderProjects(rows) {
    const list = document.getElementById("projectList");
    if (!list) return;
    list.textContent = "";

    if (!rows || !rows.length) {
        const empty = document.createElement("p");
        empty.className = "hint";
        empty.textContent = "No saved projects yet.";
        list.appendChild(empty);
        return;
    }

    rows.forEach(row => {
        const card = document.createElement("article");
        card.className = "project-row";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.value = row.name || "Untitled";
        nameInput.maxLength = 200;
        nameInput.setAttribute("aria-label", "Project name");

        const meta = document.createElement("p");
        meta.className = "hint";
        const when = row.updated_at ? new Date(row.updated_at).toLocaleString() : "";
        const bits = [row.client, row.site, when].filter(Boolean);
        meta.textContent = bits.join(" · ");

        const actions = document.createElement("div");
        actions.className = "row-actions";

        function button(label, className, onClick) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = className;
            btn.textContent = label;
            btn.addEventListener("click", onClick);
            actions.appendChild(btn);
        }

        button("Open", "export-btn", () => openCloudProject(row.id));
        button("Rename", "export-btn secondary", () => renameCloudProject(row.id, nameInput.value));
        button("Duplicate", "export-btn secondary", () => duplicateCloudProject(row.id));
        button("Delete", "export-btn secondary", () => deleteCloudProject(row.id, row.name));

        card.appendChild(nameInput);
        card.appendChild(meta);
        card.appendChild(actions);
        list.appendChild(card);
    });
}

async function listProjects() {
    const { data, error } = await cloudClient
        .from("projects")
        .select("id,name,client,site,updated_at")
        .order("updated_at", { ascending: false });

    if (error) {
        showAccountError(error, "Could not load projects.");
        return;
    }
    renderProjects(data || []);
}

async function openCloudProject(id) {
    const { data, error } = await cloudClient
        .from("projects")
        .select("id,data")
        .eq("id", id)
        .single();

    if (error) {
        showAccountError(error, "Could not open that project.");
        return;
    }

    cloudProjectId = data.id;
    applyLoadedProject(data.data || {});
    setAccountStatus("Opened the cloud project. Save to cloud updates this one.");
}

async function renameCloudProject(id, name) {
    const next = (name || "").trim();
    if (!next) {
        setAccountStatus("The project needs a name.");
        return;
    }
    const { error } = await cloudClient.from("projects").update({ name: next }).eq("id", id);
    if (error) {
        showAccountError(error, "Could not rename that project.");
        return;
    }
    if (cloudProjectId === id) {
        const input = document.getElementById("projectName");
        if (input) input.value = next;
    }
    setAccountStatus("Renamed.");
    await listProjects();
}

async function duplicateCloudProject(id) {
    const session = await cloudClient.auth.getSession();
    const user = currentSessionUser(session.data.session);
    if (!user) return;

    const { data, error } = await cloudClient
        .from("projects")
        .select("name,client,site,data")
        .eq("id", id)
        .single();

    if (error) {
        showAccountError(error, "Could not duplicate that project.");
        return;
    }

    const copyName = (data.name || "Untitled") + " copy";
    const payload = Object.assign({}, data.data || {}, { name: copyName });
    const inserted = await cloudClient.from("projects").insert({
        owner: user.id,
        name: copyName,
        client: data.client || "",
        site: data.site || "",
        data: payload
    });

    if (inserted.error) {
        showAccountError(inserted.error, "Could not duplicate that project.");
        return;
    }
    setAccountStatus("Duplicated.");
    await listProjects();
}

async function deleteCloudProject(id, name) {
    const label = name || "this project";
    if (!window.confirm("Delete " + label + "? This cannot be undone.")) return;

    const { error } = await cloudClient.from("projects").delete().eq("id", id);
    if (error) {
        showAccountError(error, "Could not delete that project.");
        return;
    }
    if (cloudProjectId === id) cloudProjectId = null;
    setAccountStatus("Deleted.");
    await listProjects();
}

async function saveToCloud() {
    const session = await cloudClient.auth.getSession();
    const user = currentSessionUser(session.data.session);
    if (!user) {
        setAccountStatus("Log in before saving to the cloud.");
        return;
    }

    const meta = projectMeta();
    const snapshot = snapshotProject(Object.assign({
        backgroundDataUrl: backgroundDataUrl()
    }, meta));
    const row = {
        name: meta.name || "Untitled",
        client: meta.client,
        site: meta.site,
        data: snapshot
    };

    if (cloudProjectId) {
        const { error } = await cloudClient.from("projects").update(row).eq("id", cloudProjectId);
        if (error) {
            showAccountError(error, "Could not update the cloud project.");
            return;
        }
        setAccountStatus("Saved to cloud.");
    } else {
        const { data, error } = await cloudClient
            .from("projects")
            .insert(Object.assign({ owner: user.id }, row))
            .select("id")
            .single();
        if (error) {
            showAccountError(error, "Could not save a new cloud project.");
            return;
        }
        cloudProjectId = data.id;
        setAccountStatus("Saved to cloud as a new project.");
    }
    await listProjects();
}

function showSession(session) {
    const form = document.getElementById("authForm");
    const box = document.getElementById("sessionBox");
    const email = document.getElementById("sessionEmail");
    const user = currentSessionUser(session);

    if (form) form.hidden = !!user;
    if (box) box.hidden = !user;
    if (email) email.textContent = user ? user.email : "";
    if (user) listProjects();
}

function showNewPassword(show) {
    const box = document.getElementById("newPasswordBox");
    if (box) box.hidden = !show;
}

function readAuthFields() {
    return {
        email: (document.getElementById("authEmail").value || "").trim(),
        password: document.getElementById("authPassword").value || ""
    };
}

function startClient() {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
        setAccountStatus("The account library did not load.");
        return;
    }

    cloudClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    });

    const form = document.getElementById("authForm");
    if (form) {
        form.addEventListener("submit", async event => {
            event.preventDefault();
            const fields = readAuthFields();
            const { error } = await cloudClient.auth.signInWithPassword(fields);
            if (error) showAccountError(error, "Could not log in.");
            else setAccountStatus("Logged in.");
        });
    }

    document.getElementById("signupBtn").addEventListener("click", async () => {
        const fields = readAuthFields();
        if (fields.password.length < 6) {
            setAccountStatus("Use a password of at least 6 characters.");
            return;
        }
        const { data, error } = await cloudClient.auth.signUp(fields);
        if (error) {
            showAccountError(error, "Could not create the account.");
            return;
        }
        if (data.session) setAccountStatus("Account created.");
        else setAccountStatus("Account created. Check your email to confirm it, then log in.");
    });

    document.getElementById("resetBtn").addEventListener("click", async () => {
        const email = readAuthFields().email;
        if (!email) {
            setAccountStatus("Enter the email address first.");
            return;
        }
        const redirectTo = window.location.href.split("#")[0];
        const { error } = await cloudClient.auth.resetPasswordForEmail(email, { redirectTo: redirectTo });
        if (error) showAccountError(error, "Could not send the reset email.");
        else setAccountStatus("Reset link sent. Open it on this page, then choose a new password.");
    });

    document.getElementById("updatePasswordBtn").addEventListener("click", async () => {
        const password = document.getElementById("newPassword").value || "";
        if (password.length < 6) {
            setAccountStatus("Use a password of at least 6 characters.");
            return;
        }
        const { error } = await cloudClient.auth.updateUser({ password: password });
        if (error) showAccountError(error, "Could not change the password.");
        else {
            document.getElementById("newPassword").value = "";
            showNewPassword(false);
            setAccountStatus("Password updated.");
        }
    });

    document.getElementById("logoutBtn").addEventListener("click", async () => {
        const { error } = await cloudClient.auth.signOut();
        cloudProjectId = null;
        if (error) showAccountError(error, "Could not log out.");
        else setAccountStatus("Logged out.");
    });

    document.getElementById("cloudSaveBtn").addEventListener("click", saveToCloud);

    document.getElementById("importCloudBtn").addEventListener("click", () => {
        document.getElementById("importCloudFile").click();
    });

    document.getElementById("importCloudFile").addEventListener("change", event => {
        const file = event.target.files && event.target.files[0];
        event.target.value = "";
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const data = JSON.parse(String(reader.result));
                cloudProjectId = null;
                applyLoadedProject(data);
                await saveToCloud();
            } catch (err) {
                setAccountStatus(err.message || "Could not import that file.");
            }
        };
        reader.readAsText(file);
    });

    cloudClient.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY") showNewPassword(true);
        showSession(session);
    });

    cloudClient.auth.getSession().then(({ data }) => {
        showSession(data.session);
    });
}

function bootAccounts() {
    const panel = document.getElementById("accountPanel");
    if (!panel || typeof supabaseConfigured !== "function" || !supabaseConfigured()) {
        if (panel) panel.hidden = true;
        return;
    }

    panel.hidden = false;
    setAccountStatus("Loading account tools…");

    const script = document.createElement("script");
    script.src = SUPABASE_JS_URL;
    script.async = true;
    script.onload = startClient;
    script.onerror = () => setAccountStatus("The account library did not load. Check the network and refresh.");
    document.head.appendChild(script);
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAccounts);
} else {
    bootAccounts();
}
