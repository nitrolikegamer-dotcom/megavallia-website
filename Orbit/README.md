# Orbit Directory — connected starter

This bundle connects the public directory and admin dashboard to the new Supabase project.

## Files
- `index.html` — public directory, search, filters and public submission form.
- `admin.html` — passwordless email sign-in, admin queue, approval/rejection/removal and reports.
- `config.js` — Supabase project URL and browser-safe publishable key.

## Supabase project
URL: https://xqftpmufpnlgnirchbjt.supabase.co
Project ref: xqftpmufpnlgnirchbjt

The publishable key in `config.js` is intended for browser use. Never put a Supabase service-role or secret key in website files.

## IMPORTANT: one-time owner activation
The database and row-level security are already set up. The first admin must sign in once so Supabase creates the Auth account.

1. Upload all three files to your static website host, keeping them in the same folder.
2. Open `admin.html`.
3. Sign in using `nitrolikegamer@gmail.com` and click the secure link sent by Supabase.
4. Once the account has been created, the project owner must run this one-time SQL in Supabase SQL Editor:

```sql
insert into public.admin_profiles (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = 'nitrolikegamer@gmail.com'
on conflict (user_id) do update set role = 'admin';
```

5. Refresh `admin.html`. The dashboard will then load.

Do not run the SQL until the user has completed email sign-in, otherwise no matching Auth user exists yet.

## Auth redirect
In Supabase Dashboard → Authentication → URL Configuration, add the deployed `admin.html` URL to the allowed redirect URLs (or add the exact site origin/path used by your host).

## Security notes
- Public visitors can insert listings only with `status = 'pending'`.
- Public visitors can read approved listings only.
- Admin updates and report review require an `admin_profiles` row.
- Adult listings are labelled 18+; the simple label is not identity or age verification.
- Review and moderation are still required. This directory only links to external Telegram communities.
- Before production launch, add rate limiting / CAPTCHA for public submissions and reports, spam protection, a privacy notice and terms/takedown process.
