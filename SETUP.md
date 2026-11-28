# Supabase setup for TDR Scaffold Estimator

Do this in a **new** Supabase project. Do not reuse the Broscience project. There is no payment step here.

The site stays static. GitHub Pages can host it. The browser talks to Supabase with the publishable key only. Row level security, in `supabase/migrations/20261128120000_accounts_and_projects.sql`, is what stops one customer from reading another customer's projects.

Until `tools/scaffcalc/js/supabase-config.js` still says `PASTE_URL_HERE`, the estimator ignores accounts and keeps working from this browser and from JSON files.

## 1. Create the project

1. In Supabase, create a project. Pick a region close to the people who will use it.
2. Wait until the database is ready.

## 2. Run the SQL

1. Open **SQL Editor**.
2. Paste the whole file `supabase/migrations/20261128120000_accounts_and_projects.sql`.
3. Run it once.

That creates:

- `projects` — owner, name, client, site, the estimate JSON, and `updated_at`. A signed-in user can read and change only their own rows.
- `companies`, `company_members`, and `company_invites` — a stub for a later Yard plan with invite links. The app has no screen for these yet. They are locked to the person who created the company.

`anon` has no grants on these tables. `authenticated` has select, insert, update, and delete, and the policies limit that to the owner.

## 3. Turn on email login

1. **Authentication → Providers → Email**: enabled.
2. For a first test, **Confirm email** can be off so sign-up logs in immediately. Turn it on before real customers use it.
3. **Authentication → URL configuration**:
   - **Site URL**: the GitHub Pages origin, for example `https://tewie42.github.io`.
   - **Redirect URLs** (add each one):
     - `https://tewie42.github.io/TDR-Group/tools/scaffcalc/scaffcalc.html`
     - `http://127.0.0.1:8765/tools/scaffcalc/scaffcalc.html`
     - `http://localhost:8765/tools/scaffcalc/scaffcalc.html`
   - If the Pages URL uses a different user or repo name, use that URL instead. The reset-password email sends people back to the estimator page.

## 4. Paste the publishable key

1. **Project Settings → API**.
2. Copy the project URL and the **publishable** key (also called the anon key).
3. Put them in `tools/scaffcalc/js/supabase-config.js`:

```javascript
const SUPABASE_URL = "https://YOUR_PROJECT.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "YOUR_PUBLISHABLE_KEY";
```

Do **not** paste the service-role key anywhere in this repo or into the page. That key bypasses row level security.

## 5. Publish the static site

1. GitHub → this repo → **Settings → Pages**.
2. Deploy from the branch you want customers to open. There is no build step.
3. Open `https://<pages-host>/TDR-Group/tools/scaffcalc/scaffcalc.html`.
4. The Account box should be visible. Create an account, draw a scaffold, and choose **Save to cloud**.
5. Open a private window, create a second account, and confirm **My projects** is empty. The first account's rows must not appear.

Local check, from the repo folder:

```bash
python3 -m http.server 8765
```

Then open `http://127.0.0.1:8765/tools/scaffcalc/scaffcalc.html`.

## What the account box does

- Create account, log in, log out, and email a reset link. The link returns to this page so the person can set a new password.
- **My projects**: open, rename, duplicate, delete.
- **Save to cloud** writes the current drawing. Saving again updates that same project.
- **Import JSON to cloud** reads a file saved by **Save Project** on this computer and stores it as a new cloud project.

The background photo is included in that JSON, so a very large photo can fail the upload. The on-this-browser draft does not keep the photo.
