# Cloud backup setup (Supabase + Google sign-in)

The app works fully without this: rounds are saved on the device. With it, players
can sign in with Google and their rounds are backed up and synced across devices.

Everything below fits in Supabase's and Google Cloud's free tiers.

## 1. Create the Supabase project

1. Go to <https://supabase.com>, sign in (GitHub sign-in is easiest) and click **New project**.
2. Name it (e.g. `lakewood-golf`), pick the region closest to you (e.g. *Southeast Asia (Singapore)*),
   set a database password (keep it; the app doesn't need it) and create the project.

## 2. Create the tables

1. In the project, open **SQL Editor → New query**.
2. Paste all of [`schema.sql`](./schema.sql) and click **Run**. You should see *Success. No rows returned*.

This creates the `rounds` and `user_settings` tables with row-level security, so each
signed-in player can only read and change their own rows.

## 3. Create the Google login (Google Cloud Console)

1. Go to <https://console.cloud.google.com>, create a project (e.g. `Lakewood Golf`).
2. Open **Google Auth Platform** (or *APIs & Services → OAuth consent screen*) → **Get started**:
   app name `Lakewood Golf`, your email as support and contact email, audience **External**. Create.
3. Under **Audience**, click **Publish app** (basic sign-in needs no Google review), or add your
   Gmail address as a test user.
4. Under **Clients → Create client**: type **Web application**.
   - **Authorized JavaScript origins**: `https://jnebab.github.io`
   - **Authorized redirect URIs**: the *Callback URL* shown in Supabase under
     **Authentication → Sign In / Providers → Google**. It looks like
     `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`.
5. Click **Create** and copy the **Client ID** and **Client secret**.

## 4. Turn on Google in Supabase

1. **Authentication → Sign In / Providers → Google**: enable it, paste the Client ID and
   Client secret, save.
2. **Authentication → URL Configuration**:
   - **Site URL**: `https://jnebab.github.io/lakewoodgolf-app/`
   - **Redirect URLs**: add `https://jnebab.github.io/lakewoodgolf-app/**`
     (and `http://localhost:5173/**` for local development).

## 5. Connect the app

From **Connect** (top of the project) or **Settings → API Keys**, copy:

- the **Project URL** (`https://YOUR-PROJECT-REF.supabase.co`)
- the **publishable key** (`sb_publishable_…`)

Put them in `.env.production` (see `.env.example`) and rebuild with `npm run build:pages`.
Both values are public by design. **Never** put the secret key (`sb_secret_…`), the database
password or the Google client secret in the app.

## Notes

- Free Supabase projects may be paused after a week with very little use. The app keeps
  working on the device; restore the project from the Supabase dashboard and it syncs again.
- Sync is local-first: scoring never waits for the network. When the same round is changed on
  two devices, the most recent change wins. Deleting a round deletes it on every device.
