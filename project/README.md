# THOMAS ECOM SERVICES on Cloudflare Workers

The Worker serves the storefront and handles Stripe Checkout, payment-status
verification, Stripe webhooks, and support-form email through Resend.

## Deploy

1. Install Node.js 20 or later and npm, then install Wrangler if it is not
   already available: `npm install --global wrangler`.
2. Authenticate Wrangler with `wrangler login`, then run `wrangler deploy` once
   to create the Worker.
3. In **Cloudflare Dashboard → Workers & Pages → thomas-ecom-services →
   Settings → Variables and Secrets**, confirm or update these plain-text
   variables:

   | Variable | Example |
   | --- | --- |
   | `SITE_URL` | `https://thecoms.top` |
   | `SUPPORT_EMAIL` | `admin@thecoms.top` |
   | `RESEND_FROM_EMAIL` | `THOMAS ECOM SERVICES <orders@thecoms.top>` |

   Use your final HTTPS domain and a sender address verified in Resend.
4. Add these secrets in the same settings screen:

   | Secret | Purpose |
   | --- | --- |
   | `STRIPE_SECRET_KEY` | Stripe secret API key (`sk_test_...` for testing, `sk_live_...` for production) |
   | `STRIPE_WEBHOOK_SECRET` | Signing secret for the Stripe webhook endpoint |
   | `RESEND_API_KEY` | API key for sending support and order emails |

   `keep_vars` preserves Dashboard variable overrides on later deploys. The
   Worker requires these secrets at runtime for checkout, Stripe webhook
   processing, and email; add them before using those features. Remove any old
   `SMTP_*` settings after switching contact email to Resend.
5. Add your production domain under **Settings → Domains & Routes → Custom
   Domains**. Set `SITE_URL` to that exact HTTPS origin.
6. In Stripe, enable Stripe Tax, enable successful payment receipts in the
   customer email settings, and create a webhook endpoint at
   `https://YOUR-DOMAIN/api/stripe/webhook`. Subscribe to
   `checkout.session.completed` and
   `checkout.session.async_payment_succeeded`. Add the endpoint's signing
   secret as `STRIPE_WEBHOOK_SECRET` in Worker settings.
7. Deploy again with `wrangler deploy` after configuring settings. Cloudflare
   serves the static site from this directory; the Worker source and
   deployment files are excluded from public assets.

The contact form sends a support notification and a customer confirmation.
Paid-order notifications are sent from the Stripe webhook. Stripe Checkout
collects payment details; card data is not handled by this Worker.

## Local preview

For local development, create a `.dev.vars` file with the following keys and
local/test values, then run `wrangler dev`. This file is ignored by deployment
and source control. Use Stripe test keys and a matching test-mode webhook
signing secret for local testing.

```dotenv
SITE_URL=http://localhost:8787
SUPPORT_EMAIL=admin@thecoms.top
RESEND_FROM_EMAIL="THOMAS ECOM SERVICES <orders@thecoms.top>"
STRIPE_SECRET_KEY=sk_test_replace_me
STRIPE_WEBHOOK_SECRET=whsec_replace_me
RESEND_API_KEY=re_replace_me
```
