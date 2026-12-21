# Deploying Rangoli Mats to Vercel

## 1. Configure Supabase

1. Create a Supabase project.
2. Run `supabase/schema.sql` in Supabase SQL Editor.
3. In Supabase Authentication → Users, create the first administrator with a strong password.
4. Copy that user's UUID and run this SQL after replacing the placeholders:

```sql
insert into public.admin_users (admin_id, username, email, role, active)
values ('PASTE-AUTH-USER-UUID-HERE', 'Super Administrator', 'YOUR-ADMIN-EMAIL', 'Super Administrator', true);
```

## 2. Deploy to Vercel

1. Extract the ZIP and push the contents of `rangoli-mats-website` to a GitHub repository.
2. In Vercel, choose Add New → Project and import the repository. Vercel should detect Next.js automatically.
3. Add these environment variables in Project → Settings → Environment Variables before deploying:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key, server-side only |
| `RESEND_API_KEY` | Resend API key (optional until email is configured) |
| `ORDER_NOTIFICATION_EMAIL` | Business email for new-order notifications |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | `919052345402` |
| `NEXT_PUBLIC_SITE_URL` | Your Vercel URL, including `https://` |

Never prefix the service-role key or Resend key with `NEXT_PUBLIC_`.

## 3. Configure Supabase Auth URLs

In Supabase → Authentication → URL Configuration, set Site URL to the deployed URL and add `https://YOUR-VERCEL-DOMAIN/admin/reset-password` to allowed redirect URLs.

## 4. Test before launch

- Browse the catalogue and test the cart.
- Place a test order and confirm it is stored in Supabase.
- Sign in at `/admin/login` and test product and order pages.
- Test password reset and email delivery after configuring a verified Resend sender.

## Scope notes

This package is configured for Vercel's Next.js deployment flow, but it still needs your Supabase project and environment variables. It is an initial application implementation, not a finished production-certified e-commerce system. The supplied product catalogue text did not include product photographs. Direct image upload/cropping, full category and discount administration, bulk Excel import/export, PDF reports, full role management and comprehensive automated security tests are not implemented in this version. Review and test all policies and order flows before accepting real customer orders.
