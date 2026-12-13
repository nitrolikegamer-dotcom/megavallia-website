# Orbit Telegram Directory — starter website

## Included
- `index.html`: responsive, mobile-friendly directory website.
- Category browsing, search, country/language filters.
- 18+ entry age gate and adult-category labels.
- Community submission form with Telegram invite URL validation.
- Demo listings are clearly labelled and do not contain fabricated Telegram invite links.

## Important prototype limitations
This is a front-end starter, not a production directory backend:
- Submissions are saved only in the visitor's browser (`localStorage`).
- Submissions are not sent to you, and they are not published publicly.
- Example cards have no live Telegram invite links.
- The age gate is a basic notice, not robust age verification.
- No admin login, database, payment system, analytics, or automated link checking is included.

## Before launch
1. Choose the final brand/domain and replace “Orbit” if desired.
2. Connect the submission form to a backend/database (for example, Supabase) so submissions reach an admin queue.
3. Build a protected admin dashboard for approval/rejection and reports.
4. Add real Telegram links only after checking ownership, consent, legality, and safety.
5. Add a real age-assurance flow and clear content rules for adult listings.
6. Replace `hello@example.com` with a monitored contact address.
7. Add privacy policy, terms, takedown/reporting process, and analytics.
8. Test on mobile and desktop before publishing.

## Hosting
Upload `index.html` to any static hosting provider (Netlify, Cloudflare Pages, Render Static Site, or your own web host). For this single-file prototype, no build command is required.


## Advertising placements
The homepage now includes clearly labelled ad placeholders. They are not live ads and do not generate revenue yet. To activate ads, apply/register the domain with an advertising provider (for example Google AdSense), obtain the publisher script and approved ad-unit IDs, then insert the provider code into the marked placements. Do not click your own ads or encourage visitors to click ads. Keep ads visually separate from group listings and follow the provider's adult-content and traffic policies.

## Open submissions
The submission form accepts public Telegram group/channel invite links from visitors. In this prototype, entries remain in the submitter's browser only. Connect a server/database and moderation queue before claiming submissions are received or published.
