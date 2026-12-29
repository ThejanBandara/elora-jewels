# Elora Jewels (`elorajewels.lk`)

Modern luxury jewellery storefront and full store manager built for **Elora Jewels** (`@elorajewels.lk` — Eppawala, Anuradhapura, Sri Lanka).

## Architecture & Security Highlights
- **Drizzle ORM + Built-in `node:sqlite` (`src/lib/schema.ts`, `src/lib/db.ts`)**:
  - Strongly typed relational schema and parameterized query builder powered by **Drizzle ORM** (`admins`, `settings`, `categories`, `products`, `orders`) with atomic transactions.
  - Uses Node.js's built-in `node:sqlite` engine (**Node.js 22.5+**) with **zero native C++ `node-gyp` packages**, so `npm install` works cleanly across Windows, macOS, Linux, and Docker without C++ build tools.
- **Store Security Hardening (`src/lib/security.ts`, `src/lib/validation.ts`, `src/lib/auth.ts`)**:
  - **Runtime Schema Validation (`Zod`)**: Strict validation and control-character sanitization on all customer orders, product edits, categories, store settings, and image URLs (blocking `javascript:` and non-HTTPS external schemes), with server-side LKR price calculation.
  - **Memory-Hard Password Hashing & Session Revocation**: `crypto.scryptSync` with 16-byte random salts, timing-safe verification, auto-generated 256-bit cryptographic session secret persisted outside Git (`./data/.session_secret`), `HttpOnly` + `SameSite=Strict` cookies (`Secure` auto-enabled on HTTPS), and automatic revocation of existing sessions whenever the admin password changes.
  - **CSRF & Rate Limiting**: Same-origin (`Origin` / `Referer`) verification on every mutating endpoint plus sliding-window IP rate limiting on `/api/admin/login` (brute-force protection) and `/api/orders` (order-spam protection).
  - **Binary Magic-Byte Image Verification**: Inspects raw file headers (`JPEG`, `PNG`, `WebP`, `GIF`, `AVIF`) rather than trusting file extensions, blocks SVG/script uploads, assigns random UUID filenames, and serves uploads with `X-Content-Type-Options: nosniff` and locked-down CSP headers.

---

## Local Development

Requires **Node.js 22.5+** (recommended: Node 22 LTS or newer).

```bash
git clone https://github.com/ThejanBandara/elora-jewels.git
cd elora-jewels
npm install
npm run dev
```

- **Storefront:** `http://localhost:3000`
- **Admin Panel:** `http://localhost:3000/admin` (default seeded login: `admin@elorajewels.lk` / `EloraAdmin2026!`)

---

## Deploy with `docker build` & `docker run`

### 1. Build the Docker Image
```bash
docker build -t elora-jewels .
```

### 2. Run the Container (with Persistent SQLite + Uploads Volume)
```bash
docker run -d \
  --name elora-jewels \
  --restart unless-stopped \
  -p 3000:3000 \
  -e ADMIN_USERNAME="admin@elorajewels.lk" \
  -e ADMIN_PASSWORD="EloraAdmin2026!" \
  -e SESSION_SECRET="replace-with-a-32-char-or-longer-random-secret" \
  -v elora_data:/app/data \
  elora-jewels
```
