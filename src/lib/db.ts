import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { hashPassword, verifyPassword } from "./auth";
import type {
  AdminOverviewStats,
  Category,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  StoreSettings,
} from "./types";

export function getDataDir(): string {
  const dir = process.env.ELORA_DATA_DIR || path.join(process.cwd(), "data");
  if (!fs.existsSync(/* turbopackIgnore: true */ dir)) {
    fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  }
  return dir;
}

export function getUploadsDir(): string {
  const dir = path.join(getDataDir(), "uploads");
  if (!fs.existsSync(/* turbopackIgnore: true */ dir)) {
    fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  }
  return dir;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

declare global {
  // eslint-disable-next-line no-var
  var __eloraSqliteDb: Database.Database | undefined;
}

const DEFAULT_SETTINGS: StoreSettings = {
  store_name: "Elora Jewels",
  tagline: "Elegant Jewellery • Sri Lanka",
  location: "Eppawala, Anuradhapura, Sri Lanka",
  whatsapp_number: "0773588826",
  tiktok_handle: "@elorajewels.lk",
  tiktok_url: "https://www.tiktok.com/@elorajewels.lk",
  tiktok_followers: "8,811+",
  tiktok_likes: "268.8K",
  shipping_fee_lkr: 450,
  free_shipping_threshold_lkr: 6500,
  low_stock_threshold: 3,
  bank_name: "Bank of Ceylon (BOC)",
  bank_account_name: "Elora Jewels",
  bank_account_number: "8745 1029 4410",
  bank_branch: "Eppawala Branch",
  announcement_text:
    "Island-wide Courier Delivery from Anuradhapura • Bank Transfer Orders Only (No Cash on Delivery)",
};

export function getDb(): Database.Database {
  if (global.__eloraSqliteDb) {
    return global.__eloraSqliteDb;
  }

  const dbPath = path.join(getDataDir(), "elora.db");
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  initSchema(db);
  seedIfEmpty(db);

  global.__eloraSqliteDb = db;
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category_id INTEGER NOT NULL,
      price_lkr INTEGER NOT NULL,
      compare_at_lkr INTEGER,
      stock INTEGER NOT NULL DEFAULT 0,
      images_json TEXT NOT NULL DEFAULT '[]',
      short_description TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      material TEXT NOT NULL DEFAULT '',
      care_instructions TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_address TEXT NOT NULL,
      customer_city TEXT NOT NULL,
      customer_note TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL DEFAULT '[]',
      subtotal_lkr INTEGER NOT NULL,
      shipping_lkr INTEGER NOT NULL,
      total_lkr INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      stock_deducted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedIfEmpty(db: Database.Database): void {
  const adminCount = (
    db.prepare("SELECT COUNT(*) as c FROM admins").get() as { c: number }
  ).c;
  if (adminCount === 0) {
    const defaultUser =
      process.env.ADMIN_USERNAME || "admin@elorajewels.lk";
    const defaultPass = process.env.ADMIN_PASSWORD || "EloraAdmin2026!";
    db.prepare(
      "INSERT INTO admins (username, password_hash) VALUES (?, ?)"
    ).run(defaultUser.trim().toLowerCase(), hashPassword(defaultPass));
  }

  const upsertSetting = db.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  for (const [key, val] of Object.entries(DEFAULT_SETTINGS)) {
    upsertSetting.run(key, String(val));
  }

  const catCount = (
    db.prepare("SELECT COUNT(*) as c FROM categories").get() as { c: number }
  ).c;
  if (catCount > 0) {
    return;
  }

  const seedTransaction = db.transaction(() => {
    const insertCat = db.prepare(
      "INSERT INTO categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)"
    );

    const categoriesSeed = [
      {
        name: "Necklaces",
        slug: "necklaces",
        description:
          "Delicate 18k gold-vermeil chains, freshwater pearl drops, and everyday layering pendants.",
        sort_order: 1,
      },
      {
        name: "Anklet Collection",
        slug: "anklets",
        description:
          "Signature Sri Lankan double-strand charm anklets and tarnish-resistant seed pearl chains.",
        sort_order: 2,
      },
      {
        name: "Rings",
        slug: "rings",
        description:
          "Sculpted gold signets, dainty cubic zirconia solitaires, and 925 sterling silver stackable bands.",
        sort_order: 3,
      },
      {
        name: "Thodu Boxes",
        slug: "thodu-boxes",
        description:
          "Curated velvet gift sets of traditional-meets-modern Sri Lankan thodu ear studs.",
        sort_order: 4,
      },
      {
        name: "Earring Boxes",
        slug: "earring-boxes",
        description:
          "Multi-pair huggie hoop, pearl drop, and crystal pavé ear cuff gift collections.",
        sort_order: 5,
      },
      {
        name: "Travel Jewelry Boxes",
        slug: "jewelry-boxes",
        description:
          "Plush suede-lined zip organizers and curated starter boxes to protect your favourite pieces.",
        sort_order: 6,
      },
    ];

    const catIds: Record<string, number> = {};
    for (const c of categoriesSeed) {
      const info = insertCat.run(c.name, c.slug, c.description, c.sort_order);
      catIds[c.slug] = Number(info.lastInsertRowid);
    }

    const defaultCare =
      "Water-resistant PVD finish. Avoid direct perfume sprays; wipe gently with a soft dry cloth after wear and store inside your Elora pouch or organizer box.";

    const productsSeed = [
      {
        name: "Aurelia Diamond-Cut Medallion Pendant",
        slug: "aurelia-diamond-cut-medallion-pendant",
        category_id: catIds["necklaces"],
        price_lkr: 3450,
        compare_at_lkr: 3950,
        stock: 9,
        images: [
          "/images/products/hero-obsidian-pendant.jpg",
          "/images/products/obsidian-pendant-macro.jpg",
        ],
        short_description:
          "Faceted cushion medallion set with micro-pavé zirconia on a diamond-cut cable chain.",
        description:
          "Our signature hero piece inspired by the Elora diamond crest. Crafted over surgical-grade 316L stainless steel with thick 18k champagne-gold PVD plating that resists tropical humidity and tarnishing.",
        material: "18k Gold PVD over 316L Stainless Steel • AAA Cubic Zirconia",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
      {
        name: "Anuradha Baroque Pearl Drop Necklace",
        slug: "anuradha-baroque-pearl-drop-necklace",
        category_id: catIds["necklaces"],
        price_lkr: 2850,
        compare_at_lkr: 3200,
        stock: 2,
        images: [
          "/images/products/pearl-drop-necklace.jpg",
          "/images/products/pearl-drop-macro.jpg",
        ],
        short_description:
          "Natural organic freshwater baroque pearl suspended from a whisper-thin 18k gold chain.",
        description:
          "Each cultured freshwater pearl carries its own organic contour and satin lustre, paired with an adjustable 40cm–45cm tarnish-free gold chain suited for both office wear and evening sarees.",
        material: "18k Gold-Plated Titanium Steel • Cultured Freshwater Pearl",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
      {
        name: "Serendib Layered Herringbone & Solitaire Set",
        slug: "serendib-layered-herringbone-solitaire-set",
        category_id: catIds["necklaces"],
        price_lkr: 3690,
        compare_at_lkr: 4250,
        stock: 11,
        images: [
          "/images/products/layered-gold-necklace.jpg",
          "/images/products/solitaire-chain-detail.jpg",
        ],
        short_description:
          "Two-in-one liquid-gold herringbone ribbon paired with a floating 4-prong solitaire drop.",
        description:
          "Effortless collarbone layering in a single clasp. Wear both chains together for luminous evening reflection or detach to style solo.",
        material: "18k Gold PVD Stainless Steel • Solitaire Cubic Zirconia",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
      {
        name: "Petite Solitaire Collar Chain",
        slug: "petite-solitaire-collar-chain",
        category_id: catIds["necklaces"],
        price_lkr: 2190,
        compare_at_lkr: null,
        stock: 14,
        images: [
          "/images/products/solitaire-chain-detail.jpg",
          "/images/products/layered-gold-necklace.jpg",
        ],
        short_description:
          "Minimalist single-stone bezel solitaire designed for everyday tropical wear.",
        description:
          "Featherlight and hypoallergenic, this everyday solitaire sits cleanly at the hollow of the neck and layers seamlessly with longer pendants.",
        material: "Hypoallergenic 316L Stainless Steel • 18k Gold Finish",
        care_instructions: defaultCare,
        is_featured: 0,
        is_published: 1,
      },
      {
        name: "Celeste Double-Strand Star & Teardrop Anklet",
        slug: "celeste-double-strand-star-anklet",
        category_id: catIds["anklets"],
        price_lkr: 2350,
        compare_at_lkr: 2750,
        stock: 8,
        images: [
          "/images/products/gold-charm-anklet.jpg",
          "/images/products/star-anklet-detail.jpg",
        ],
        short_description:
          "Best-selling TikTok double chain anklet with alternating pavé stars and pear-cut drops.",
        description:
          "A customer favourite from our @elorajewels.lk Anklet Collection. Features an adjustable 21cm + 5cm extender clasp so it drapes gracefully at the ankle.",
        material: "Tarnish-Free 18k Gold PVD • Micro-Pavé Zirconia Charms",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
      {
        name: "Mirissa Seed-Pearl Gold Link Anklet",
        slug: "mirissa-seed-pearl-gold-anklet",
        category_id: catIds["anklets"],
        price_lkr: 1990,
        compare_at_lkr: null,
        stock: 3,
        images: [
          "/images/products/pearl-chain-anklet.jpg",
          "/images/products/gold-charm-anklet.jpg",
        ],
        short_description:
          "Dainty wire-wrapped seed pearls hand-linked along a coastal gold cable chain.",
        description:
          "Delicate, luminous, and featherlight on the skin—crafted for coastal getaways, bridal trousseaus, and everyday barefoot elegance.",
        material: "18k Gold-Plated Stainless Steel • Freshwater Seed Pearls",
        care_instructions: defaultCare,
        is_featured: 0,
        is_published: 1,
      },
      {
        name: "Lumière Starlight Charm Anklet",
        slug: "lumiere-starlight-charm-anklet",
        category_id: catIds["anklets"],
        price_lkr: 1850,
        compare_at_lkr: 2200,
        stock: 0,
        images: [
          "/images/products/star-anklet-detail.jpg",
          "/images/products/gold-charm-anklet.jpg",
        ],
        short_description:
          "Fine single-strand ankle chain accented with petite zirconia teardrops.",
        description:
          "Subtle movement and sparkle with every step. Currently sold out from our latest TikTok drop—tap Inquire on WhatsApp to reserve from our upcoming restock.",
        material: "18k Gold PVD • Cubic Zirconia",
        care_instructions: defaultCare,
        is_featured: 0,
        is_published: 1,
      },
      {
        name: "Sovereign Gold Trio Stacking Ring Set",
        slug: "sovereign-gold-trio-stacking-rings",
        category_id: catIds["rings"],
        price_lkr: 2950,
        compare_at_lkr: 3450,
        stock: 7,
        images: [
          "/images/products/gold-stack-rings.jpg",
          "/images/products/gold-signet-detail.jpg",
        ],
        short_description:
          "Set of 3 sculpted rings: oval solitaire, braided rope band, and brushed satin oval signet.",
        description:
          "Three complementary textures curated to stack across multiple fingers. Mention your preferred US ring size (6, 7, or 8) in the checkout note.",
        material: "18k Brushed & Polished Gold PVD • Oval-Cut Zirconia",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
      {
        name: "Ribbon & Solitaire 925 Silver Ring Selection",
        slug: "ribbon-solitaire-925-silver-ring",
        category_id: catIds["rings"],
        price_lkr: 1650,
        compare_at_lkr: 1950,
        stock: 16,
        images: [
          "/images/products/silver-ring-tray.jpg",
          "/images/products/silver-bow-ring-detail.jpg",
        ],
        short_description:
          "Dainty sterling-finish bow motif, pear solitaire, or eternity band from our velvet ring bar.",
        description:
          "Inspired directly by our viral TikTok Ring Tray reel. Add your preferred motif (Bow Pavé, Pear Solitaire, or Beaded Band) and ring size in your order note.",
        material: "Rhodium-Plated 925 Sterling Silver Finish • AAA Zirconia",
        care_instructions: defaultCare,
        is_featured: 0,
        is_published: 1,
      },
      {
        name: "Nelum Heritage 6-Pair Thodu Gift Box",
        slug: "nelum-heritage-6-pair-thodu-box",
        category_id: catIds["thodu-boxes"],
        price_lkr: 4450,
        compare_at_lkr: 5100,
        stock: 2,
        images: [
          "/images/products/thodu-studs-box.jpg",
          "/images/products/lotus-thodu-detail.jpg",
        ],
        short_description:
          "Six pairs of 18k gold lotus, pearl-halo, and starburst Sri Lankan thodu studs in a cream suede keepsake box.",
        description:
          "Our signature giftable Thodu Box. Includes two pairs of sculpted Nelum lotus studs, two pairs of pearl-cluster florets, and two pairs of sunburst crystal studs nestled in a reusable cream suede box.",
        material: "18k Gold-Plated Hypoallergenic Posts • Micro Pearls & Zirconia",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
      {
        name: "Kandyan Blossom Mini Thodu Trio",
        slug: "kandyan-blossom-mini-thodu-trio",
        category_id: catIds["thodu-boxes"],
        price_lkr: 2790,
        compare_at_lkr: null,
        stock: 6,
        images: [
          "/images/products/lotus-thodu-detail.jpg",
          "/images/products/thodu-studs-box.jpg",
        ],
        short_description:
          "Three everyday floral and pearl thodu stud pairs presented in a compact velvet gift case.",
        description:
          "Designed for sensitive ears with comfort screw-style and butterfly backs, making it an effortless birthday or bridesmaid gift across Sri Lanka.",
        material: "18k Gold PVD Surgical Steel Posts • Freshwater Micro-Pearls",
        care_instructions: defaultCare,
        is_featured: 0,
        is_published: 1,
      },
      {
        name: "Éclat 3-Pair Huggie & Pearl Hoop Box",
        slug: "eclat-3-pair-huggie-pearl-hoop-box",
        category_id: catIds["earring-boxes"],
        price_lkr: 4250,
        compare_at_lkr: 4800,
        stock: 5,
        images: [
          "/images/products/earring-hoops-box.jpg",
          "/images/products/pearl-huggie-detail.jpg",
        ],
        short_description:
          "Complete ear-wardrobe gift box: polished gold dome huggies, removable baroque pearl drops, and pavé crystal hoops.",
        description:
          "Three versatile hoop silhouettes housed in a linen-bound velvet slot box so you can transition effortlessly from morning lectures or meetings to evening celebrations.",
        material: "18k Gold Vermeil Finish over 316L Steel • Baroque Pearls & Pavé CZ",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
      {
        name: "Elora Signature Velvet Travel Jewelry Organizer",
        slug: "elora-signature-velvet-travel-organizer",
        category_id: catIds["jewelry-boxes"],
        price_lkr: 3250,
        compare_at_lkr: 3750,
        stock: 10,
        images: [
          "/images/products/travel-organizer-box.jpg",
          "/images/products/earring-hoops-box.jpg",
        ],
        short_description:
          "Structured ivory linen & plush suede jewelry box with dedicated ring rolls and earring dividers.",
        description:
          "Keep chains tangle-free and gold finishes gleaming against Sri Lanka's humidity. Compact enough for weekend travel yet spacious enough for 12+ rings, hoops, and necklaces.",
        material: "Woven Cream Linen Exterior • Anti-Tarnish Micro-Suede Lining",
        care_instructions:
          "Spot clean exterior gently with a slightly damp cloth. Keep closed in a cool, dry drawer.",
        is_featured: 0,
        is_published: 1,
      },
      {
        name: "Grand Bridal Curated Jewelry Box (5-Piece Edition)",
        slug: "grand-bridal-curated-jewelry-box",
        category_id: catIds["jewelry-boxes"],
        price_lkr: 8950,
        compare_at_lkr: 10400,
        stock: 1,
        images: [
          "/images/products/earring-hoops-box.jpg",
          "/images/products/pearl-drop-necklace.jpg",
          "/images/products/thodu-studs-box.jpg",
        ],
        short_description:
          "Luxury gift bundle: travel organizer box pre-filled with our baroque pearl necklace, huggie hoops, lotus thodu pair & gold anklet.",
        description:
          "Our ultimate all-in-one gift experience—curated directly from Elora Jewels' top TikTok playlists and packed ready to gift with a handwritten calligraphy card.",
        material: "18k Gold PVD Curated Suite + Anti-Tarnish Organizer Box",
        care_instructions: defaultCare,
        is_featured: 1,
        is_published: 1,
      },
    ];

    const insertProd = db.prepare(`
      INSERT INTO products (
        name, slug, category_id, price_lkr, compare_at_lkr, stock,
        images_json, short_description, description, material, care_instructions,
        is_featured, is_published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertedProductIds: number[] = [];
    for (const p of productsSeed) {
      const res = insertProd.run(
        p.name,
        p.slug,
        p.category_id,
        p.price_lkr,
        p.compare_at_lkr,
        p.stock,
        JSON.stringify(p.images),
        p.short_description,
        p.description,
        p.material,
        p.care_instructions,
        p.is_featured,
        p.is_published
      );
      insertedProductIds.push(Number(res.lastInsertRowid));
    }

    // Seed 2 realistic Sri Lankan sample orders (1 confirmed, 1 pending payment)
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_code, customer_name, customer_phone, customer_address, customer_city,
        customer_note, items_json, subtotal_lkr, shipping_lkr, total_lkr,
        status, stock_deducted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const sampleOrder1Items: OrderItem[] = [
      {
        productId: insertedProductIds[0],
        name: "Aurelia Diamond-Cut Medallion Pendant",
        priceLkr: 3450,
        quantity: 1,
        image: "/images/products/hero-obsidian-pendant.jpg",
      },
      {
        productId: insertedProductIds[4],
        name: "Celeste Double-Strand Star & Teardrop Anklet",
        priceLkr: 2350,
        quantity: 1,
        image: "/images/products/gold-charm-anklet.jpg",
      },
    ];
    insertOrder.run(
      "ELR-1001",
      "Kavindi Perera",
      "071 482 9910",
      "No. 42, Temple Road, New Town",
      "Anuradhapura",
      "Gift wrap please! Sending BOC slip on WhatsApp.",
      JSON.stringify(sampleOrder1Items),
      5800,
      450,
      6250,
      "confirmed",
      1
    );

    const sampleOrder2Items: OrderItem[] = [
      {
        productId: insertedProductIds[9],
        name: "Nelum Heritage 6-Pair Thodu Gift Box",
        priceLkr: 4450,
        quantity: 1,
        image: "/images/products/thodu-studs-box.jpg",
      },
      {
        productId: insertedProductIds[7],
        name: "Sovereign Gold Trio Stacking Ring Set",
        priceLkr: 2950,
        quantity: 1,
        image: "/images/products/gold-stack-rings.jpg",
      },
    ];
    insertOrder.run(
      "ELR-1002",
      "Dilshani Jayawardena",
      "077 819 3345",
      "18/B Flower Terrace, Peradeniya Road",
      "Kandy",
      "Ring Size 7 please.",
      JSON.stringify(sampleOrder2Items),
      7400,
      0,
      7400,
      "pending",
      0
    );
  });

  seedTransaction();
}

// ---------- Settings ----------

export function getSettings(): StoreSettings {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM settings").all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }

  return {
    store_name: map.store_name ?? DEFAULT_SETTINGS.store_name,
    tagline: map.tagline ?? DEFAULT_SETTINGS.tagline,
    location: map.location ?? DEFAULT_SETTINGS.location,
    whatsapp_number: map.whatsapp_number ?? DEFAULT_SETTINGS.whatsapp_number,
    tiktok_handle: map.tiktok_handle ?? DEFAULT_SETTINGS.tiktok_handle,
    tiktok_url: map.tiktok_url ?? DEFAULT_SETTINGS.tiktok_url,
    tiktok_followers: map.tiktok_followers ?? DEFAULT_SETTINGS.tiktok_followers,
    tiktok_likes: map.tiktok_likes ?? DEFAULT_SETTINGS.tiktok_likes,
    shipping_fee_lkr: Number(
      map.shipping_fee_lkr ?? DEFAULT_SETTINGS.shipping_fee_lkr
    ),
    free_shipping_threshold_lkr: Number(
      map.free_shipping_threshold_lkr ??
        DEFAULT_SETTINGS.free_shipping_threshold_lkr
    ),
    low_stock_threshold: Number(
      map.low_stock_threshold ?? DEFAULT_SETTINGS.low_stock_threshold
    ),
    bank_name: map.bank_name ?? DEFAULT_SETTINGS.bank_name,
    bank_account_name:
      map.bank_account_name ?? DEFAULT_SETTINGS.bank_account_name,
    bank_account_number:
      map.bank_account_number ?? DEFAULT_SETTINGS.bank_account_number,
    bank_branch: map.bank_branch ?? DEFAULT_SETTINGS.bank_branch,
    announcement_text:
      map.announcement_text ?? DEFAULT_SETTINGS.announcement_text,
  };
}

export function updateSettings(partial: Partial<StoreSettings>): StoreSettings {
  const db = getDb();
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(partial)) {
      if (v !== undefined && k in DEFAULT_SETTINGS) {
        upsert.run(k, String(v));
      }
    }
  });
  tx();
  return getSettings();
}

// ---------- Admin Auth ----------

export function authenticateAdmin(
  username: string,
  password: string
): { id: number; username: string } | null {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, username, password_hash FROM admins WHERE lower(username) = lower(?)"
    )
    .get(username.trim()) as
    | { id: number; username: string; password_hash: string }
    | undefined;
  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;
  return { id: row.id, username: row.username };
}

export function updateAdminCredentials(
  adminId: number,
  currentPassword: string,
  newUsername?: string,
  newPassword?: string
): { ok: boolean; error?: string; username?: string } {
  const db = getDb();
  const row = db
    .prepare("SELECT id, username, password_hash FROM admins WHERE id = ?")
    .get(adminId) as
    | { id: number; username: string; password_hash: string }
    | undefined;
  if (!row) {
    return { ok: false, error: "Admin account not found." };
  }
  if (!verifyPassword(currentPassword, row.password_hash)) {
    return { ok: false, error: "Current password is incorrect." };
  }

  const finalUsername = newUsername?.trim().toLowerCase() || row.username;
  const finalHash =
    newPassword && newPassword.length >= 6
      ? hashPassword(newPassword)
      : row.password_hash;

  db.prepare(
    "UPDATE admins SET username = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(finalUsername, finalHash, adminId);

  return { ok: true, username: finalUsername };
}

// ---------- Categories ----------

export function listCategories(includeDraftCounts = false): Category[] {
  const db = getDb();
  const countFilter = includeDraftCounts ? "" : "AND p.is_published = 1";
  const rows = db
    .prepare(
      `
      SELECT
        c.id,
        c.name,
        c.slug,
        c.description,
        c.sort_order,
        COUNT(p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id ${countFilter}
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.id ASC
    `
    )
    .all() as Category[];
  return rows;
}

export function createCategory(input: {
  name: string;
  description?: string;
  sort_order?: number;
}): Category {
  const db = getDb();
  const baseSlug = slugify(input.name) || `category-${Date.now()}`;
  let slug = baseSlug;
  let counter = 1;
  while (
    db.prepare("SELECT id FROM categories WHERE slug = ?").get(slug) !==
    undefined
  ) {
    counter += 1;
    slug = `${baseSlug}-${counter}`;
  }

  const maxSort =
    (
      db
        .prepare("SELECT COALESCE(MAX(sort_order), 0) as m FROM categories")
        .get() as { m: number }
    ).m + 1;

  const res = db
    .prepare(
      "INSERT INTO categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)"
    )
    .run(
      input.name.trim(),
      slug,
      (input.description || "").trim(),
      input.sort_order ?? maxSort
    );

  return db
    .prepare("SELECT * FROM categories WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as Category;
}

export function updateCategory(
  id: number,
  input: { name?: string; description?: string; sort_order?: number }
): Category | null {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM categories WHERE id = ?")
    .get(id) as Category | undefined;
  if (!existing) return null;

  const name = input.name?.trim() || existing.name;
  const description =
    input.description !== undefined
      ? input.description.trim()
      : existing.description;
  const sort_order = input.sort_order ?? existing.sort_order;

  db.prepare(
    "UPDATE categories SET name = ?, description = ?, sort_order = ? WHERE id = ?"
  ).run(name, description, sort_order, id);

  return db
    .prepare("SELECT * FROM categories WHERE id = ?")
    .get(id) as Category;
}

export function deleteCategory(id: number): { ok: boolean; error?: string } {
  const db = getDb();
  const count = (
    db
      .prepare("SELECT COUNT(*) as c FROM products WHERE category_id = ?")
      .get(id) as { c: number }
  ).c;
  if (count > 0) {
    return {
      ok: false,
      error: `Cannot remove category while ${count} product(s) belong to it. Reassign or remove those items first.`,
    };
  }
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  return { ok: true };
}

// ---------- Products ----------

interface RawProductRow {
  id: number;
  name: string;
  slug: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  price_lkr: number;
  compare_at_lkr: number | null;
  stock: number;
  images_json: string;
  short_description: string;
  description: string;
  material: string;
  care_instructions: string;
  is_featured: number;
  is_published: number;
  created_at: string;
  updated_at: string;
}

function mapProductRow(row: RawProductRow): Product {
  let images: string[] = [];
  try {
    const parsed = JSON.parse(row.images_json);
    if (Array.isArray(parsed)) {
      images = parsed.filter((x) => typeof x === "string" && x.length > 0);
    }
  } catch {
    images = [];
  }
  if (images.length === 0) {
    images = ["/images/products/hero-obsidian-pendant.jpg"];
  }

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category_id: row.category_id,
    category_name: row.category_name || "Collection",
    category_slug: row.category_slug || "collection",
    price_lkr: row.price_lkr,
    compare_at_lkr: row.compare_at_lkr,
    stock: row.stock,
    images,
    short_description: row.short_description,
    description: row.description,
    material: row.material,
    care_instructions: row.care_instructions,
    is_featured: Boolean(row.is_featured),
    is_published: Boolean(row.is_published),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listProducts(options?: {
  includeHidden?: boolean;
}): Product[] {
  const db = getDb();
  const where = options?.includeHidden ? "" : "WHERE p.is_published = 1";
  const rows = db
    .prepare(
      `
      SELECT
        p.*,
        c.name as category_name,
        c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      ${where}
      ORDER BY p.is_featured DESC, p.id DESC
    `
    )
    .all() as RawProductRow[];
  return rows.map(mapProductRow);
}

export function getProductById(id: number): Product | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        p.*,
        c.name as category_name,
        c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = ?
    `
    )
    .get(id) as RawProductRow | undefined;
  return row ? mapProductRow(row) : null;
}

export interface ProductUpsertInput {
  name: string;
  category_id: number;
  price_lkr: number;
  compare_at_lkr?: number | null;
  stock: number;
  images: string[];
  short_description?: string;
  description?: string;
  material?: string;
  care_instructions?: string;
  is_featured?: boolean;
  is_published?: boolean;
}

export function createProduct(input: ProductUpsertInput): Product {
  const db = getDb();
  const baseSlug = slugify(input.name) || `piece-${Date.now()}`;
  let slug = baseSlug;
  let counter = 1;
  while (
    db.prepare("SELECT id FROM products WHERE slug = ?").get(slug) !== undefined
  ) {
    counter += 1;
    slug = `${baseSlug}-${counter}`;
  }

  const images =
    input.images && input.images.length > 0
      ? input.images
      : ["/images/products/hero-obsidian-pendant.jpg"];

  const res = db
    .prepare(
      `
      INSERT INTO products (
        name, slug, category_id, price_lkr, compare_at_lkr, stock,
        images_json, short_description, description, material, care_instructions,
        is_featured, is_published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      input.name.trim(),
      slug,
      Number(input.category_id),
      Math.max(0, Math.round(Number(input.price_lkr))),
      input.compare_at_lkr ? Math.round(Number(input.compare_at_lkr)) : null,
      Math.max(0, Math.round(Number(input.stock))),
      JSON.stringify(images),
      (input.short_description || "").trim(),
      (input.description || "").trim(),
      (input.material || "18k Gold PVD Stainless Steel").trim(),
      (
        input.care_instructions ||
        "Store in a dry pouch away from direct perfumes."
      ).trim(),
      input.is_featured ? 1 : 0,
      input.is_published === false ? 0 : 1
    );

  return getProductById(Number(res.lastInsertRowid))!;
}

export function updateProduct(
  id: number,
  partial: Partial<ProductUpsertInput>
): Product | null {
  const db = getDb();
  const existing = getProductById(id);
  if (!existing) return null;

  const name = partial.name !== undefined ? partial.name.trim() : existing.name;
  const category_id =
    partial.category_id !== undefined
      ? Number(partial.category_id)
      : existing.category_id;
  const price_lkr =
    partial.price_lkr !== undefined
      ? Math.max(0, Math.round(Number(partial.price_lkr)))
      : existing.price_lkr;
  const compare_at_lkr =
    partial.compare_at_lkr !== undefined
      ? partial.compare_at_lkr
        ? Math.round(Number(partial.compare_at_lkr))
        : null
      : existing.compare_at_lkr;
  const stock =
    partial.stock !== undefined
      ? Math.max(0, Math.round(Number(partial.stock)))
      : existing.stock;
  const images =
    partial.images !== undefined && partial.images.length > 0
      ? partial.images
      : existing.images;
  const short_description =
    partial.short_description !== undefined
      ? partial.short_description.trim()
      : existing.short_description;
  const description =
    partial.description !== undefined
      ? partial.description.trim()
      : existing.description;
  const material =
    partial.material !== undefined ? partial.material.trim() : existing.material;
  const care_instructions =
    partial.care_instructions !== undefined
      ? partial.care_instructions.trim()
      : existing.care_instructions;
  const is_featured =
    partial.is_featured !== undefined
      ? partial.is_featured
      : existing.is_featured;
  const is_published =
    partial.is_published !== undefined
      ? partial.is_published
      : existing.is_published;

  db.prepare(
    `
    UPDATE products SET
      name = ?,
      category_id = ?,
      price_lkr = ?,
      compare_at_lkr = ?,
      stock = ?,
      images_json = ?,
      short_description = ?,
      description = ?,
      material = ?,
      care_instructions = ?,
      is_featured = ?,
      is_published = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(
    name,
    category_id,
    price_lkr,
    compare_at_lkr,
    stock,
    JSON.stringify(images),
    short_description,
    description,
    material,
    care_instructions,
    is_featured ? 1 : 0,
    is_published ? 1 : 0,
    id
  );

  return getProductById(id);
}

export function deleteProduct(id: number): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM products WHERE id = ?").run(id);
  return res.changes > 0;
}

// ---------- Orders & Stock Deduction State Machine ----------

interface RawOrderRow {
  id: number;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  customer_city: string;
  customer_note: string;
  items_json: string;
  subtotal_lkr: number;
  shipping_lkr: number;
  total_lkr: number;
  status: OrderStatus;
  stock_deducted: number;
  created_at: string;
  updated_at: string;
}

function mapOrderRow(row: RawOrderRow): Order {
  let items: OrderItem[] = [];
  try {
    items = JSON.parse(row.items_json) as OrderItem[];
  } catch {
    items = [];
  }
  return {
    id: row.id,
    order_code: row.order_code,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    customer_address: row.customer_address,
    customer_city: row.customer_city,
    customer_note: row.customer_note,
    items,
    subtotal_lkr: row.subtotal_lkr,
    shipping_lkr: row.shipping_lkr,
    total_lkr: row.total_lkr,
    status: row.status,
    stock_deducted: Boolean(row.stock_deducted),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listOrders(): Order[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM orders ORDER BY id DESC")
    .all() as RawOrderRow[];
  return rows.map(mapOrderRow);
}

export function createCustomerOrder(input: {
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  customer_city: string;
  customer_note?: string;
  items: Array<{ productId: number; quantity: number }>;
}): { ok: boolean; error?: string; order?: Order } {
  const db = getDb();
  const settings = getSettings();

  if (!input.items || input.items.length === 0) {
    return { ok: false, error: "Your shopping bag is empty." };
  }

  const orderItems: OrderItem[] = [];
  let subtotal = 0;

  for (const reqItem of input.items) {
    const qty = Math.max(1, Math.round(Number(reqItem.quantity)));
    const prod = getProductById(Number(reqItem.productId));
    if (!prod || !prod.is_published) {
      return {
        ok: false,
        error: "One of the selected items is no longer available.",
      };
    }
    if (prod.stock <= 0) {
      return {
        ok: false,
        error: `"${prod.name}" is currently sold out. Please use WhatsApp inquiry for restocks.`,
      };
    }
    if (qty > prod.stock) {
      return {
        ok: false,
        error: `Only ${prod.stock} unit(s) of "${prod.name}" are currently in stock.`,
      };
    }

    orderItems.push({
      productId: prod.id,
      name: prod.name,
      priceLkr: prod.price_lkr,
      quantity: qty,
      image: prod.images[0] || "/images/products/hero-obsidian-pendant.jpg",
    });
    subtotal += prod.price_lkr * qty;
  }

  const shipping =
    settings.free_shipping_threshold_lkr > 0 &&
    subtotal >= settings.free_shipping_threshold_lkr
      ? 0
      : settings.shipping_fee_lkr;
  const total = subtotal + shipping;

  // Note: Per store policy, placing an order records it as 'pending' WITHOUT deducting stock.
  // Stock is deducted only when Admin marks the order 'confirmed' (Paid / Confirmed).
  const createTx = db.transaction(() => {
    const maxId = (
      db
        .prepare("SELECT COALESCE(MAX(id), 0) as m FROM orders")
        .get() as { m: number }
    ).m;
    const orderCode = `ELR-${1001 + maxId}`;

    const res = db
      .prepare(
        `
        INSERT INTO orders (
          order_code, customer_name, customer_phone, customer_address, customer_city,
          customer_note, items_json, subtotal_lkr, shipping_lkr, total_lkr,
          status, stock_deducted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0)
      `
      )
      .run(
        orderCode,
        input.customer_name.trim(),
        input.customer_phone.trim(),
        input.customer_address.trim(),
        input.customer_city.trim(),
        (input.customer_note || "").trim(),
        JSON.stringify(orderItems),
        subtotal,
        shipping,
        total
      );

    const row = db
      .prepare("SELECT * FROM orders WHERE id = ?")
      .get(Number(res.lastInsertRowid)) as RawOrderRow;
    return mapOrderRow(row);
  });

  const order = createTx();
  return { ok: true, order };
}

const DEDUCTED_STATUSES: OrderStatus[] = [
  "confirmed",
  "dispatched",
  "completed",
];

export function updateOrderStatus(
  orderId: number,
  newStatus: OrderStatus,
  forceClampStock = false
): {
  ok: boolean;
  error?: string;
  insufficientStock?: boolean;
  shortfalls?: string[];
  order?: Order;
} {
  const db = getDb();

  const tx = db.transaction(() => {
    const row = db
      .prepare("SELECT * FROM orders WHERE id = ?")
      .get(orderId) as RawOrderRow | undefined;
    if (!row) {
      return { ok: false, error: "Order not found." };
    }

    const order = mapOrderRow(row);
    const needsDeduction = DEDUCTED_STATUSES.includes(newStatus);

    // Case 1: Order was not yet stock-deducted, and new status is Paid/Confirmed (or Dispatched/Completed)
    if (!order.stock_deducted && needsDeduction) {
      const shortfalls: string[] = [];
      for (const item of order.items) {
        const prodRow = db
          .prepare("SELECT id, name, stock FROM products WHERE id = ?")
          .get(item.productId) as
          | { id: number; name: string; stock: number }
          | undefined;
        if (prodRow && prodRow.stock < item.quantity) {
          shortfalls.push(
            `${prodRow.name} (ordered ${item.quantity}, only ${prodRow.stock} in stock)`
          );
        }
      }

      if (shortfalls.length > 0 && !forceClampStock) {
        return {
          ok: false,
          insufficientStock: true,
          shortfalls,
          error: `Insufficient stock to confirm payment: ${shortfalls.join(
            "; "
          )}.`,
        };
      }

      const deductStmt = db.prepare(
        "UPDATE products SET stock = MAX(0, stock - ?), updated_at = datetime('now') WHERE id = ?"
      );
      for (const item of order.items) {
        deductStmt.run(item.quantity, item.productId);
      }

      db.prepare(
        "UPDATE orders SET status = ?, stock_deducted = 1, updated_at = datetime('now') WHERE id = ?"
      ).run(newStatus, orderId);
    }
    // Case 2: Order already had stock deducted, and is now Cancelled or reverted to Pending Payment -> restore stock!
    else if (order.stock_deducted && !needsDeduction) {
      const restoreStmt = db.prepare(
        "UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?"
      );
      for (const item of order.items) {
        restoreStmt.run(item.quantity, item.productId);
      }

      db.prepare(
        "UPDATE orders SET status = ?, stock_deducted = 0, updated_at = datetime('now') WHERE id = ?"
      ).run(newStatus, orderId);
    }
    // Case 3: Status transition within same deduction state (e.g. confirmed -> dispatched -> completed, or pending -> cancelled)
    else {
      db.prepare(
        "UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(newStatus, orderId);
    }

    const updated = db
      .prepare("SELECT * FROM orders WHERE id = ?")
      .get(orderId) as RawOrderRow;
    return { ok: true, order: mapOrderRow(updated) };
  });

  return tx();
}

export function getAdminOverviewStats(): AdminOverviewStats {
  const db = getDb();
  const settings = getSettings();
  const lowThreshold = settings.low_stock_threshold;

  const prodStats = db
    .prepare(
      `
      SELECT
        COUNT(*) as totalProducts,
        SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END) as publishedProducts,
        SUM(CASE WHEN stock > 0 AND stock <= ? THEN 1 ELSE 0 END) as lowStockCount,
        SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) as outOfStockCount
      FROM products
    `
    )
    .get(lowThreshold) as {
    totalProducts: number;
    publishedProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
  };

  const orderStats = db
    .prepare(
      `
      SELECT
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pendingOrdersCount,
        SUM(CASE WHEN status IN ('confirmed', 'dispatched', 'completed') THEN 1 ELSE 0 END) as confirmedOrdersCount,
        COALESCE(SUM(CASE WHEN status IN ('confirmed', 'dispatched', 'completed') THEN total_lkr ELSE 0 END), 0) as confirmedRevenueLkr
      FROM orders
    `
    )
    .get() as {
    pendingOrdersCount: number;
    confirmedOrdersCount: number;
    confirmedRevenueLkr: number;
  };

  return {
    totalProducts: prodStats.totalProducts || 0,
    publishedProducts: prodStats.publishedProducts || 0,
    lowStockCount: prodStats.lowStockCount || 0,
    outOfStockCount: prodStats.outOfStockCount || 0,
    pendingOrdersCount: orderStats.pendingOrdersCount || 0,
    confirmedOrdersCount: orderStats.confirmedOrdersCount || 0,
    confirmedRevenueLkr: orderStats.confirmedRevenueLkr || 0,
  };
}
