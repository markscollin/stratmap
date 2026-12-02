# Custom domain setup (O-03, with O-01 Clerk and the Stripe live webhook)

**Domain: `orgsmith.app`** (the product was renamed from StratMap on 2026-12-02). Everywhere below, `<domain>` = `orgsmith.app`.
`stratmap.pro` (bought 2026-11-28, before the rename) is also yours: add it to Vercel too and set it to redirect (308) to `https://orgsmith.app`, or let it lapse at renewal.
Already in code: the Clerk host `https://clerk.orgsmith.app` in both CSP blocks, the fallback site URL and the fallback sender `hello@orgsmith.app`.

One pass, in this order. `<domain>` is the bare domain you bought (e.g. `example.com`); the app lives on the apex and `www` redirects to it.
Dashboards show the exact record values for *your* project; copy those, the ones below are what to expect, not what to type.

## 0. The name and the domain
- Check the name: UK IPO (classes 9 and 42) and USPTO trademark search for "Orgsmith". Known neighbours: two org-design consultancies,
  OrgSmith LLC (US, `orgsmith.co`) and The OrgSmith (Singapore/India, `theorgsmith.com`). Both sell services, not software, and no filing was
  found in a web search, but they work in the same field: have the trademark check done before spending on the brand.
- `.app` is HTTPS-only by design (the whole TLD is on browsers' HSTS preload list); Vercel's certificates cover it.
- Buy at a registrar with good DNS (Cloudflare Registrar sells at cost; or buy anywhere and use Vercel DNS). Turn on auto-renew and registrar lock.
- Optional: also buy the obvious misspelling/alternative TLD and redirect it.

## 1. DNS records, all in one zone

| Purpose | Type | Name | Value (copy from the dashboard) |
|---|---|---|---|
| Vercel, apex | A | `@` | Vercel's IP shown under Project → Domains |
| Vercel, www | CNAME | `www` | Vercel's CNAME target shown there |
| Clerk Frontend API | CNAME | `clerk` | from Clerk → Domains |
| Clerk account portal | CNAME | `accounts` | from Clerk |
| Clerk email (3 records) | CNAME | `clkmail`, `clk._domainkey`, `clk2._domainkey` | from Clerk |
| Resend sending (SPF + bounce) | MX + TXT | `send` | from Resend → Domains |
| Resend DKIM | TXT | `resend._domainkey` | from Resend |
| DMARC | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@<domain>` (move to `p=quarantine` after two clean weeks) |
| Mailboxes | MX (+ SPF TXT at `@`) | `@` | from your mail host (step 5) |

If you use Cloudflare DNS, set every Vercel, Clerk and Resend record to **DNS only** (grey cloud), never proxied.

## 2. Vercel
1. Project → Settings → Domains: add `<domain>` and `www.<domain>`; set `www` to redirect (308) to the apex. Wait for both certificates.
2. Environment variables, **Production**: `APP_URL=https://<domain>`, `CLERK_AUTHORIZED_PARTIES=https://<domain>`,
   `EMAIL_FROM=Orgsmith <hello@<domain>>`, `EMAIL_REPLY_TO=support@<domain>`, `VITE_SUPPORT_EMAIL=support@<domain>`, `VITE_SALES_EMAIL=sales@<domain>`.
3. Keep `stratmap-seven.vercel.app` working (Vercel does by default): old share links and embeds keep resolving.

## 3. Clerk production instance (O-01)
1. Clerk → create the production instance for the same application, domain `<domain>`; add the DNS records it lists (step 1) and wait for "Verified".
2. Google sign-in in production needs **your own** Google Cloud OAuth client: consent screen with app name "Orgsmith", the logo, `<domain>` as an
   authorised domain, links to `https://<domain>/privacy` and `/terms`; redirect URI = the one Clerk shows (on `clerk.<domain>`).
3. Customise Clerk's emails (verification codes) and its sign-in branding: logo, brand colour, app name.
4. Put `pk_live_…` in `VITE_CLERK_PUBLISHABLE_KEY` and `sk_live_…` in `CLERK_SECRET_KEY` (Production). **Ask Claude to add
   another host to the CSP** if Clerk shows a Frontend API host other than `clerk.orgsmith.app` (that one is already in `vercel.json`).

## 4. Resend (sending domain)
1. Resend → Domains → add `<domain>` (region nearest your users, e.g. eu-west-1); add its records; wait for "Verified".
2. Create a production API key restricted to sending from that domain → `RESEND_API_KEY`.
3. Send yourself an invite from the deployed app and check the headers: SPF, DKIM and DMARC all `pass`; the logo shows at the top (it loads
   `https://<domain>/apple-touch-icon.png`, so it appears once the domain serves the site), and Reply goes to `EMAIL_REPLY_TO`.

## 5. Mailboxes
The pages and emails link to `privacy@`, `legal@`, `sales@`, `support@` (and `dmarc@` for reports). Cheapest: one real mailbox
(Google Workspace, Fastmail) with the others as aliases; or free forwarding (Cloudflare Email Routing, ImprovMX) to your own inbox.
Then send Claude the legal facts (R-04) with these addresses.

## 6. Stripe (live)
1. Developers → Webhooks → add endpoint `https://<domain>/api/webhooks/stripe` with the events in `docs/BILLING.md`; copy its signing secret into
   `STRIPE_WEBHOOK_SECRET` (Production). Never point it at the `.vercel.app` address.
2. Settings → Business details: website `https://<domain>`, support email, statement descriptor `ORGSMITH`.
3. Settings → Branding: icon, logo, brand colour and accent (same as the app); this shows on Checkout, the Customer Portal and receipts.
4. Customer Portal settings: links to `https://<domain>/terms` and `/privacy`.

## 7. Redeploy and check
1. Redeploy production (the build bakes `APP_URL` into canonical tags and the sitemap). Then `npm run check:env -- <pulled file>`.
2. Open `https://<domain>/sitemap.xml` and view the source of `/`: canonical and `og:url` are on `<domain>`.
3. Paste a share link into Slack: it unfurls with the image. Open `/charts/x` directly: the app loads.
4. Sign up with Google, onboard, invite someone, check the email's link goes to `<domain>`.
5. Uptime monitors (`docs/MONITORING.md`) on `https://<domain>/` and `/api/health`; Search Console: add the domain property, submit the sitemap.
