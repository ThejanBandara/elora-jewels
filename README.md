# Elora Jewels (`elorajewels.lk`)

Modern luxury jewellery storefront and full store manager built for **Elora Jewels** (`@elorajewels.lk` — Eppawala, Anuradhapura, Sri Lanka).

## Features
- **Dual-Mood Scrollytelling Storefront**: Obsidian & champagne-gold pinned hero reveal, parallax craft spread, horizontal-scroll collection lookbook, smooth transition into a warm ivory boutique catalog, macro zoom quick-view modal, and 3-step No-COD ordering guide.
- **Sri Lanka Bank-Transfer + WhatsApp Checkout**: Calculates LKR subtotals and flat/free courier thresholds, records orders (`ELR-XXXX`) in SQLite as *Pending Payment*, displays copyable bank account details, and opens a pre-filled WhatsApp order message to `077 358 8826`.
- **Full Admin Panel (`/admin`)**:
  - HTTP-only signed session authentication (`/admin/login`)
  - Multi-image drag-and-drop product photo upload (persisted in `./data/uploads` and served dynamically via `/api/uploads/...`)
  - Inline `- / +` stock quick-steppers, direct stock editing, low-stock (`Only X left`) & sold-out (`Inquire on WhatsApp`) badges, and Draft/Hidden toggles
  - Automatic stock deduction **only** when an order is marked **Paid / Confirmed** (and automatic stock restoration if cancelled)
  - Category management, store settings, and admin credential updates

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
  -e SESSION_SECRET="change-this-to-a-secure-random-secret" \
  -v elora_data:/app/data \
  elora-jewels
```

- **Storefront:** `http://localhost:3000`
- **Admin Panel:** `http://localhost:3000/admin`
- **Persistent Data:** Both `elora.db` (SQLite) and `uploads/` (uploaded product photos) live inside `/app/data`, so mounting `-v elora_data:/app/data` preserves all inventory, orders, settings, and uploaded photos across container restarts and image upgrades.

*(Optional)* You can also launch via Docker Compose:
```bash
docker compose up -d --build
```

---

## Local Development

```bash
npm install
npm run dev
```
