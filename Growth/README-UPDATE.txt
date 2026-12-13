MEGAVALLIA GROWTH HUB UPDATE — MANUAL PAYPAL FEATURED WORKFLOW

Replace these files in the existing GitHub repository folder Growth/:
- submit-project.html
- submit.js
- my-projects.html
- my-projects.js
- admin.html
- admin.js

The database has already been updated in the existing Megavallia Supabase project:
- growth_hub_payment_notifications table with RLS
- featured_until and featured_activated_at columns on growth_hub_projects
- growth-hub-project-images public Storage bucket (JPG/PNG/WebP, max 5 MB)
- Client payment-notification insert policy permits the Client to notify payment for their own pending or approved project.

IMPORTANT:
1. The code uses the existing Growth shared.js, config.js and Supabase client.
2. PayPal payments are manual. The client submits a transaction ID and amount; an admin must check PayPal.
3. Admin must first confirm the payment, then separately activate Featured and set its duration.
4. Project deletion is manual and available to admins only.
5. No payment is collected or transferred by this code.
6. This package does not implement automatic worker payouts or full task assignment/evidence workflows.
7. After replacing files, wait for Render deployment and test with a normal Client account and an authorized admin account.
8. The Growth Hub admin account must already exist in public.growth_hub_admins.

SECURITY:
- Never put Supabase service_role/secret keys in website files.
- Project screenshots are publicly readable. Do not upload private or sensitive screenshots.
- Client transaction IDs are visible to the project owner and Growth Hub admins only.
