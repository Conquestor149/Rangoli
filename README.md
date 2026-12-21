# Rangoli Mats e-commerce website

A Next.js + Supabase starter application based on the supplied master prompt. It includes a responsive customer storefront, searchable catalogue, cart, quantity pricing, checkout, offline payment selection, order creation, email notifications (Resend), WhatsApp contact, and an authenticated admin area for product and order management.

## Important scope notes

- The 46 product IDs, sizes, regular prices and specified quantity offers are preloaded in `lib/catalog.ts` as a fallback catalogue.
- The product catalogue PDF/photos were not included with the master-prompt text file. Product cards therefore show a placeholder until the administrator uploads or sets an image URL.
- Email works only after Resend credentials and a verified sender domain are configured. The sample sender `orders@resend.dev` is for initial testing; use your verified sender in production.
- This is a deployable application codebase, but it is not live until you configure Supabase, environment variables, admin authentication and hosting.
- The admin UI currently supports product add/edit/activate/deactivate and order status updates. Image storage upload UI, category/discount settings, export reports, audit logging, multiple admin roles and full order detail/PDF workflows remain extension items rather than completed features.

## Requirements

- Node.js 20.9+ (Node 22 LTS recommended)
- A Supabase project
- Optional Resend account for email

## Run locally

1. Extract this ZIP and open the `rangoli-mats-website` folder in VS Code.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key, service-role key, Resend key and business email.
4. In Supabase SQL Editor, run `supabase/schema.sql`.
5. In Supabase Authentication, create the initial administrator user with your own email and a strong password. Do not place passwords in source code.
6. Add the same user's UUID to `public.admin_users`, with role `Super Administrator` and `active=true`.
7. Run `npm run dev` and open `http://localhost:3000`. Admin login is at `/admin/login`.

## Seed products into Supabase

The storefront displays the 46 starter products even before database seeding. To make them editable in the admin panel, seed them once using the included SQL seed file generated from `lib/catalog.ts`, or add them via the admin UI. (The starter list is in `lib/catalog.ts`.)

## Storage for product photos

Create a Supabase Storage bucket named `product-images`. Set it to public for product image delivery, while restricting upload/delete operations to authenticated administrators. Add image URLs to each product's `primary_image` field. The current admin form accepts an image URL; direct file upload/crop UI is not yet implemented.

## Deployment

Deploy the project to Vercel (or another Node hosting service), set all `.env.example` variables in the hosting dashboard, then deploy. Set `NEXT_PUBLIC_SITE_URL` to the production URL. Configure the Supabase Auth redirect URLs to include your production `/admin/reset-password` URL.

## Security checklist before production

- Never expose `SUPABASE_SERVICE_ROLE_KEY` or `RESEND_API_KEY` in `NEXT_PUBLIC_` variables.
- Add and verify an `admin_users` role check on every admin data operation before production. The starter admin client uses Supabase Auth for sign-in; enforce server-side role checks and RLS policies before public launch.
- Add rate limiting / CAPTCHA to order submission and admin login.
- Configure database backups and test recovery.
- Verify sender domain in Resend and test customer/business emails.
- Review applicable privacy, shipping, refund and terms policies.

For step-by-step Vercel deployment, see [`VERCEL_DEPLOYMENT.md`](./VERCEL_DEPLOYMENT.md).
