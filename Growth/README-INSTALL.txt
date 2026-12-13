MEGAVALLIA GROWTH HUB — INSTALLATION

WHAT THIS ZIP CONTAINS
A mobile-friendly static website with:
- On-page registration and login using the existing Megavallia Supabase Auth project.
- Builder / Earner / Both role selection.
- Builder submission form and private project list.
- Admin approval / rejection queue.
- Earner project discovery, details, and applications.
- 30-day listing expiry set by the database default.

IMPORTANT AUTH DETAIL
The site uses the same Supabase project and public key already present in the existing Megavallia website app.js. The public key is safe to use in browser code; NEVER add a service-role key.

DEPLOYMENT
1. Extract this ZIP.
2. Upload the contents of the extracted folder into a new folder named "growth" in the megavallia-website GitHub repository. Do not replace the main website files.
3. Create a separate Render Static Site using the same repository, branch main, and publish directory: growth.
4. Add growth.megavallia.com as the custom domain on Render and configure the DNS record Render gives you.
5. In Supabase Dashboard > Authentication > URL Configuration, add:
   https://growth.megavallia.com
   and https://growth.megavallia.com/**
   to the allowed redirect URLs (also keep existing Megavallia URLs).
6. Open https://growth.megavallia.com/login.html and test with an existing Megavallia account.

DATABASE
The first four Growth Hub tables and RLS policies have already been created in the existing Megavallia Supabase project:
growth_hub_admins, growth_hub_memberships, growth_hub_projects, growth_hub_applications.

ADMIN SETUP — REQUIRED BEFORE APPROVALS
An admin account row must be inserted into public.growth_hub_admins for your authenticated Megavallia user UUID. Do not make yourself admin from the browser.
To find your UUID after signing in, use Supabase Dashboard > Authentication > Users and find the account by email. Then run this SQL in Supabase SQL Editor, replacing the UUID:
INSERT INTO public.growth_hub_admins (user_id)
VALUES ('YOUR-AUTH-USER-UUID')
ON CONFLICT (user_id) DO NOTHING;

The admin dashboard is admin.html.

KNOWN MVP LIMITATIONS
- This is the initial marketplace MVP, not a finished payments or rewards system.
- No payment gateway or automated payouts are connected.
- Builder/earner application management and reward verification will be added in the next phase.
- Project expiry is enforced in public discovery queries; expired rows remain stored for history.
- The first schema migration does not yet include a campaign workflow, tester assignment, evidence submissions, reward ledger, or featured-placement billing.
- Admin approval uses the admin allowlist table; do not expose service-role keys.
- Test registration, confirmation email, login, role selection, project submission, approval and earner application before public launch.

SECURITY NOTE
The database policies restrict access by authenticated user and admin allowlist. Review Supabase Security Advisor findings separately; this setup did not modify existing Megavallia tables or existing authentication functions.
