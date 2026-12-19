# Sanika Creation
Original handmade-gift storefront, migrated from Netlify Functions/Blobs to a Vercel-ready Node.js API and a persistent PostgreSQL database. The original customer-facing visual design and images are retained. Orders, enquiries, delivery arrangements and payment conversations happen on WhatsApp; the website never collects or automatically verifies payments.

## What's working
- All 19 original products are seeded once; create, edit (including category, price and photo), archive, search, filter and share product links. Price 0 means "price on request."
- Owner login with scrypt password verification, opaque expiring database sessions in HttpOnly/SameSite cookies, per-IP rate limits, origin checks and server-side authorization.
- Shopping bag, server-priced order request, WhatsApp handoff including item prices and reference, owner order status and manual paid/unpaid marking.
- Product and custom enquiry references; owner can mark requests handled. These records indicate a WhatsApp handoff request, not proof that a message was sent.
- Digital envelopes: private random link, QR generated on our server, WhatsApp payment coordination, owner approval/revocation.
- Original JPEG assets stored in public/assets. New uploaded photos are bounded and stored in the database, avoiding ephemeral serverless filesystem storage.
- Existing WhatsApp destination is taken from the original site in public/app.js and public/index.html. Confirm it with the owner before launch.

## Deploy to Vercel
1. Create a Neon PostgreSQL project (or connect Neon from Vercel Marketplace). Copy its pooled connection string; keep it private.
2. Open the Neon SQL Editor and run the complete content of [server/schema.sql](server/schema.sql) on the production database. It creates tables and seeds the original catalogue once. Alternatively clone this repository locally, create .env.local with DATABASE_URL, run npm ci, then npm run db:setup.
3. With Node.js 24 installed, run npm ci and npm run password:generate locally. The script prints a fresh strong admin password and its scrypt hash. Give the password privately to the owner. Do not commit either value. Rotate the old Netlify password and retire the insecure old endpoint before directing customers to the new site.
4. Import this repository in Vercel. Choose **Other** framework, default root directory, Node.js 24.x, and leave the build settings provided by vercel.json. Vercel serves public/ and /api/shop.
5. In Project Settings > Environment Variables add DATABASE_URL (pooled Neon URL) and ADMIN_PASSWORD_HASH (the generated scrypt hash). Use separate database/credentials for preview deployments, or omit preview credentials. These must not be public/client variables.
6. Deploy. Check the live catalogue, log in, add/edit/delete a test product, create a test WhatsApp order and enquiry, approve a test envelope, then log out. Do not actually send a test WhatsApp message to a customer. Verify the owner is happy with contact information and permissions. Vercel Hobby is for personal/non-commercial use; use a plan that permits commercial use for a real shop.

## Local development
Use Node.js 24. Install dependencies and create your own password hash:
```sh
npm ci
npm run password:generate
```
Copy the hash into a new .env.local file as ADMIN_PASSWORD_HASH=... (see .env.example). Then:
```sh
npm start
```
Open http://localhost:3000. Without DATABASE_URL, the development server uses a persistent local PGlite database in .local-db (ignored by Git). It automatically initializes the schema. Local development listens on loopback only. Production **requires** Neon and never uses the local database. To reset the local catalogue, stop the server and remove .local-db (deletes all local records).

```sh
npm run build
npm test
```
Tests execute the actual SQL and request handler against PostgreSQL-compatible PGlite; they cover authentication and expiry, authorization, input validation, seed catalogue, image upload, editing and archive, price tampering, concurrent orders, idempotency, enquiry handling, envelope approval and rate limiting.

## Existing live data
This repository contains the original static products, not private live Netlify Blobs data. Any new products/orders/envelopes saved on the original deployment must be exported by the owner and migrated separately before switching traffic. Old envelope links are tied to the old deployment. Do not publish customer data, legacy hashes or secrets in GitHub. The new site stores no customer phone/address for orders; those details are discussed on WhatsApp instead. Envelopes do store their message and names, so the owner should establish a retention/deletion policy before launch. A shared envelope link is a bearer link: anyone who has it can read an approved note.

## API
POST /api/shop with JSON action `a`: products, login, logout, session, add, edit, del, order, orders, orderStatus, okOrder, enquiry, enquiries, enquiryStatus, lifafa, lifafaGet, lifafas, okLifafa. GET /api/shop?img=ID returns a current product's uploaded JPEG. Admin operations use the session cookie; order and envelope creation use UUID request keys to avoid duplicates. The frontend never receives database credentials or hashes. Dashboard history is paginated.

The real Neon/Vercel deployment must be configured and smoke-tested by the owner. No payment gateway, customer account, shipment integration, or automatic WhatsApp delivery/payment verification is included because the requested workflow is manual.
