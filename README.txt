Megavallia website SEO update

Files:
- robots.txt: allows crawling and points search engines to sitemap.xml.
- sitemap.xml: lists public-facing HTML pages from the current website repository.
- homepage-head-seo.html: replacement SEO metadata snippet for the homepage <head>.

Manual installation:
1. Upload robots.txt and sitemap.xml to the website's published root directory.
   They should be reachable at:
   https://www.megavallia.com/robots.txt
   https://www.megavallia.com/sitemap.xml
2. Open index.html in the GitHub repository.
3. Replace only the existing homepage SEO metadata block, from the current
   theme-color/description metadata through the title, with the contents of
   homepage-head-seo.html.
4. Do not remove or replace the existing AdSense script, Google Analytics,
   Supabase, stylesheet, app.js, authentication modal, or Connect links.
5. Deploy the static site, then test both URLs above and submit the sitemap
   in Google Search Console.

Notes:
- This package does not alter AdSense ad units or promise increased earnings.
- It does not change the mobile app or API/backend.
- The sitemap intentionally excludes private-tg-admin.html and
  private-tg-submit.html. It also excludes connect.html because profile
  discovery pages may contain user-generated/personal content; only add it
  after confirming it is intended to be publicly indexed.
- Review every listed page before submission if any are drafts, redirects,
  or not intended for search indexing.
