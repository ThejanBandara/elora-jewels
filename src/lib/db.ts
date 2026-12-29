import fs from "fs";
import { createRequire } from "module";
import path from "path";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  lte,
  sql,
} from "drizzle-orm";
import {
  drizzle,
  type SQLJsDatabase,
} from "drizzle-orm/sql-js";
import { hashPassword, verifyPassword } from "./auth-crypto";
import {
  adminsTable,
  categoriesTable,
  ordersTable,
  productsTable,
  schema,
  settingsTable,
} from "./schema";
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

// ---------- Built-in node:sqlite Adapter for Drizzle ORM ----------
// Eliminates native C++ node-gyp dependencies (such as better-sqlite3) so
// `npm install` succeeds cleanly across Windows, macOS, Linux, and Docker.
interface NativeStatementSync {
  run: (...params: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint };
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
  setReturnArrays: (enabled: boolean) => void;
}

interface NativeDatabaseSync {
  exec: (sqlText: string) => void;
  prepare: (sqlText: string) => NativeStatementSync;
}

function createNodeSqliteDrizzleClient(dbPath: string) {
  const nodeRequire = createRequire(path.join(process.cwd(), "package.json"));
  const { DatabaseSync } = nodeRequire("node:sqlite") as {
    DatabaseSync: new (filename: string) => NativeDatabaseSync;
  };

  const nativeDb = new DatabaseSync(dbPath);
  nativeDb.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

  // Implements the synchronous sql.js client contract expected by drizzle-orm/sql-js
  const client = {
    exec: (sqlText: string) => nativeDb.exec(sqlText),
    run: (sqlText: string, params?: unknown[]) => {
      nativeDb.prepare(sqlText).run(...(params ?? []));
      return client;
    },
    prepare: (sqlText: string) => {
      let arrayRows: unknown[][] = [];
      let objectRows: Record<string, unknown>[] = [];
      let cursor = -1;
      let isBound = false;

      return {
        run(params?: unknown[]) {
          const stmt = nativeDb.prepare(sqlText);
          stmt.run(...(params ?? []));
        },
        bind(params?: unknown[]) {
          const bound = params ?? [];
          const arrStmt = nativeDb.prepare(sqlText);
          arrStmt.setReturnArrays(true);
          arrayRows = arrStmt.all(...bound) as unknown[][];

          const objStmt = nativeDb.prepare(sqlText);
          objStmt.setReturnArrays(false);
          objectRows = objStmt.all(...bound) as Record<string, unknown>[];

          cursor = -1;
          isBound = true;
          return true;
        },
        step() {
          if (!isBound) {
            this.bind([]);
          }
          cursor += 1;
          return cursor < arrayRows.length;
        },
        get(params?: unknown[]) {
          if (params !== undefined) {
            const arrStmt = nativeDb.prepare(sqlText);
            arrStmt.setReturnArrays(true);
            const row = arrStmt.get(...params) as unknown[] | undefined;
            return row ?? [];
          }
          return arrayRows[cursor] ?? [];
        },
        getAsObject(params?: unknown[]) {
          if (params !== undefined) {
            const objStmt = nativeDb.prepare(sqlText);
            objStmt.setReturnArrays(false);
            const row = objStmt.get(...params) as
              | Record<string, unknown>
              | undefined;
            return row ? { ...row } : {};
          }
          const current = objectRows[cursor];
          return current ? { ...current } : {};
        },
        free() {
          arrayRows = [];
          objectRows = [];
          cursor = -1;
          isBound = false;
          return true;
        },
      };
    },
  };

  return { nativeDb, client };
}

type EloraDrizzleDb = SQLJsDatabase<typeof schema>;

declare global {
  // eslint-disable-next-line no-var
  var __eloraDrizzleDb: EloraDrizzleDb | undefined;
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

export function getDb(): EloraDrizzleDb {
  if (global.__eloraDrizzleDb) {
    return global.__eloraDrizzleDb;
  }

  const dbPath = path.join(getDataDir(), "elora.db");
  const { nativeDb, client } = createNodeSqliteDrizzleClient(dbPath);
  initSchemaTables(nativeDb);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const orm = drizzle(client as any, { schema });
  seedIfEmpty(orm);

  global.__eloraDrizzleDb = orm;
  return orm;
}

function initSchemaTables(nativeDb: NativeDatabaseSync): void {
  nativeDb.exec(`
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

function seedIfEmpty(db: EloraDrizzleDb): void {
  const existingAdmins = db
    .select({ count: sql<number>`count(*)` })
    .from(adminsTable)
    .get();

  if (!existingAdmins || existingAdmins.count === 0) {
    const defaultUser = process.env.ADMIN_USERNAME || "admin@elorajewels.lk";
    const defaultPass = process.env.ADMIN_PASSWORD || "EloraAdmin2026!";
    db.insert(adminsTable)
      .values({
        username: defaultUser.trim().toLowerCase(),
        passwordHash: hashPassword(defaultPass),
      })
      .run();
  }

  for (const [key, val] of Object.entries(DEFAULT_SETTINGS)) {
    db.insert(settingsTable)
      .values({ key, value: String(val) })
      .onConflictDoNothing()
      .run();
  }

  const existingCategories = db
    .select({ count: sql<number>`count(*)` })
    .from(categoriesTable)
    .get();
  if (existingCategories && existingCategories.count > 0) {
    return;
  }

  db.transaction((tx) => {
    const categoriesSeed = [
      {
        name: "Necklaces",
        slug: "necklaces",
        description:
          "Delicate 18k gold-vermeil chains, freshwater pearl drops, and everyday layering pendants.",
        sortOrder: 1,
      },
      {
        name: "Anklet Collection",
        slug: "anklets",
        description:
          "Signature Sri Lankan double-strand charm anklets and tarnish-resistant seed pearl chains.",
        sortOrder: 2,
      },
      {
        name: "Rings",
        slug: "rings",
        description:
          "Sculpted gold signets, dainty cubic zirconia solitaires, and 925 sterling silver stackable bands.",
        sortOrder: 3,
      },
      {
        name: "Thodu Boxes",
        slug: "thodu-boxes",
        description:
          "Curated velvet gift sets of traditional-meets-modern Sri Lankan thodu ear studs.",
        sortOrder: 4,
      },
      {
        name: "Earring Boxes",
        slug: "earring-boxes",
        description:
          "Multi-pair huggie hoop, pearl drop, and crystal pavé ear cuff gift collections.",
        sortOrder: 5,
      },
      {
        name: "Travel Jewelry Boxes",
        slug: "jewelry-boxes",
        description:
          "Plush suede-lined zip organizers and curated starter boxes to protect your favourite pieces.",
        sortOrder: 6,
      },
    ];

    const catIds: Record<string, number> = {};
    for (const c of categoriesSeed) {
      const inserted = tx
        .insert(categoriesTable)
        .values(c)
        .returning({ id: categoriesTable.id })
        .get();
      catIds[c.slug] = inserted.id;
    }

    const defaultCare =
      "Water-resistant PVD finish. Avoid direct perfume sprays; wipe gently with a soft dry cloth after wear and store inside your Elora pouch or organizer box.";

    const productsSeed = [
      {
        name: "Aurelia Diamond-Cut Medallion Pendant",
        slug: "aurelia-diamond-cut-medallion-pendant",
        categoryId: catIds["necklaces"],
        priceLkr: 3450,
        compareAtLkr: 3950,
        stock: 9,
        imagesJson: JSON.stringify([
          "/images/products/hero-obsidian-pendant.jpg",
          "/images/products/obsidian-pendant-macro.jpg",
        ]),
        shortDescription:
          "Faceted cushion medallion set with micro-pavé zirconia on a diamond-cut cable chain.",
        description:
          "Our signature hero piece inspired by the Elora diamond crest. Crafted over surgical-grade 316L stainless steel with thick 18k champagne-gold PVD plating that resists tropical humidity and tarnishing.",
        material: "18k Gold PVD over 316L Stainless Steel • AAA Cubic Zirconia",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
      {
        name: "Anuradha Baroque Pearl Drop Necklace",
        slug: "anuradha-baroque-pearl-drop-necklace",
        categoryId: catIds["necklaces"],
        priceLkr: 2850,
        compareAtLkr: 3200,
        stock: 2,
        imagesJson: JSON.stringify([
          "/images/products/pearl-drop-necklace.jpg",
          "/images/products/pearl-drop-macro.jpg",
        ]),
        shortDescription:
          "Natural organic freshwater baroque pearl suspended from a whisper-thin 18k gold chain.",
        description:
          "Each cultured freshwater pearl carries its own organic contour and satin lustre, paired with an adjustable 40cm–45cm tarnish-free gold chain suited for both office wear and evening sarees.",
        material: "18k Gold-Plated Titanium Steel • Cultured Freshwater Pearl",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
      {
        name: "Serendib Layered Herringbone & Solitaire Set",
        slug: "serendib-layered-herringbone-solitaire-set",
        categoryId: catIds["necklaces"],
        priceLkr: 3690,
        compareAtLkr: 4250,
        stock: 11,
        imagesJson: JSON.stringify([
          "/images/products/layered-gold-necklace.jpg",
          "/images/products/solitaire-chain-detail.jpg",
        ]),
        shortDescription:
          "Two-in-one liquid-gold herringbone ribbon paired with a floating 4-prong solitaire drop.",
        description:
          "Effortless collarbone layering in a single clasp. Wear both chains together for luminous evening reflection or detach to style solo.",
        material: "18k Gold PVD Stainless Steel • Solitaire Cubic Zirconia",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
      {
        name: "Petite Solitaire Collar Chain",
        slug: "petite-solitaire-collar-chain",
        categoryId: catIds["necklaces"],
        priceLkr: 2190,
        compareAtLkr: null,
        stock: 14,
        imagesJson: JSON.stringify([
          "/images/products/solitaire-chain-detail.jpg",
          "/images/products/layered-gold-necklace.jpg",
        ]),
        shortDescription:
          "Minimalist single-stone bezel solitaire designed for everyday tropical wear.",
        description:
          "Featherlight and hypoallergenic, this everyday solitaire sits cleanly at the hollow of the neck and layers seamlessly with longer pendants.",
        material: "Hypoallergenic 316L Stainless Steel • 18k Gold Finish",
        careInstructions: defaultCare,
        isFeatured: false,
        isPublished: true,
      },
      {
        name: "Celeste Double-Strand Star & Teardrop Anklet",
        slug: "celeste-double-strand-star-anklet",
        categoryId: catIds["anklets"],
        priceLkr: 2350,
        compareAtLkr: 2750,
        stock: 8,
        imagesJson: JSON.stringify([
          "/images/products/gold-charm-anklet.jpg",
          "/images/products/star-anklet-detail.jpg",
        ]),
        shortDescription:
          "Best-selling TikTok double chain anklet with alternating pavé stars and pear-cut drops.",
        description:
          "A customer favourite from our @elorajewels.lk Anklet Collection. Features an adjustable 21cm + 5cm extender clasp so it drapes gracefully at the ankle.",
        material: "Tarnish-Free 18k Gold PVD • Micro-Pavé Zirconia Charms",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
      {
        name: "Mirissa Seed-Pearl Gold Link Anklet",
        slug: "mirissa-seed-pearl-gold-anklet",
        categoryId: catIds["anklets"],
        priceLkr: 1990,
        compareAtLkr: null,
        stock: 3,
        imagesJson: JSON.stringify([
          "/images/products/pearl-chain-anklet.jpg",
          "/images/products/gold-charm-anklet.jpg",
        ]),
        shortDescription:
          "Dainty wire-wrapped seed pearls hand-linked along a coastal gold cable chain.",
        description:
          "Delicate, luminous, and featherlight on the skin—crafted for coastal getaways, bridal trousseaus, and everyday barefoot elegance.",
        material: "18k Gold-Plated Stainless Steel • Freshwater Seed Pearls",
        careInstructions: defaultCare,
        isFeatured: false,
        isPublished: true,
      },
      {
        name: "Lumière Starlight Charm Anklet",
        slug: "lumiere-starlight-charm-anklet",
        categoryId: catIds["anklets"],
        priceLkr: 1850,
        compareAtLkr: 2200,
        stock: 0,
        imagesJson: JSON.stringify([
          "/images/products/star-anklet-detail.jpg",
          "/images/products/gold-charm-anklet.jpg",
        ]),
        shortDescription:
          "Fine single-strand ankle chain accented with petite zirconia teardrops.",
        description:
          "Subtle movement and sparkle with every step. Currently sold out from our latest TikTok drop—tap Inquire on WhatsApp to reserve from our upcoming restock.",
        material: "18k Gold PVD • Cubic Zirconia",
        careInstructions: defaultCare,
        isFeatured: false,
        isPublished: true,
      },
      {
        name: "Sovereign Gold Trio Stacking Ring Set",
        slug: "sovereign-gold-trio-stacking-rings",
        categoryId: catIds["rings"],
        priceLkr: 2950,
        compareAtLkr: 3450,
        stock: 7,
        imagesJson: JSON.stringify([
          "/images/products/gold-stack-rings.jpg",
          "/images/products/gold-signet-detail.jpg",
        ]),
        shortDescription:
          "Set of 3 sculpted rings: oval solitaire, braided rope band, and brushed satin oval signet.",
        description:
          "Three complementary textures curated to stack across multiple fingers. Mention your preferred US ring size (6, 7, or 8) in the checkout note.",
        material: "18k Brushed & Polished Gold PVD • Oval-Cut Zirconia",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
      {
        name: "Ribbon & Solitaire 925 Silver Ring Selection",
        slug: "ribbon-solitaire-925-silver-ring",
        categoryId: catIds["rings"],
        priceLkr: 1650,
        compareAtLkr: 1950,
        stock: 16,
        imagesJson: JSON.stringify([
          "/images/products/silver-ring-tray.jpg",
          "/images/products/silver-bow-ring-detail.jpg",
        ]),
        shortDescription:
          "Dainty sterling-finish bow motif, pear solitaire, or eternity band from our velvet ring bar.",
        description:
          "Inspired directly by our viral TikTok Ring Tray reel. Add your preferred motif (Bow Pavé, Pear Solitaire, or Beaded Band) and ring size in your order note.",
        material: "Rhodium-Plated 925 Sterling Silver Finish • AAA Zirconia",
        careInstructions: defaultCare,
        isFeatured: false,
        isPublished: true,
      },
      {
        name: "Nelum Heritage 6-Pair Thodu Gift Box",
        slug: "nelum-heritage-6-pair-thodu-box",
        categoryId: catIds["thodu-boxes"],
        priceLkr: 4450,
        compareAtLkr: 5100,
        stock: 2,
        imagesJson: JSON.stringify([
          "/images/products/thodu-studs-box.jpg",
          "/images/products/lotus-thodu-detail.jpg",
        ]),
        shortDescription:
          "Six pairs of 18k gold lotus, pearl-halo, and starburst Sri Lankan thodu studs in a cream suede keepsake box.",
        description:
          "Our signature giftable Thodu Box. Includes two pairs of sculpted Nelum lotus studs, two pairs of pearl-cluster florets, and two pairs of sunburst crystal studs nestled in a reusable cream suede box.",
        material: "18k Gold-Plated Hypoallergenic Posts • Micro Pearls & Zirconia",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
      {
        name: "Kandyan Blossom Mini Thodu Trio",
        slug: "kandyan-blossom-mini-thodu-trio",
        categoryId: catIds["thodu-boxes"],
        priceLkr: 2790,
        compareAtLkr: null,
        stock: 6,
        imagesJson: JSON.stringify([
          "/images/products/lotus-thodu-detail.jpg",
          "/images/products/thodu-studs-box.jpg",
        ]),
        shortDescription:
          "Three everyday floral and pearl thodu stud pairs presented in a compact velvet gift case.",
        description:
          "Designed for sensitive ears with comfort screw-style and butterfly backs, making it an effortless birthday or bridesmaid gift across Sri Lanka.",
        material: "18k Gold PVD Surgical Steel Posts • Freshwater Micro-Pearls",
        careInstructions: defaultCare,
        isFeatured: false,
        isPublished: true,
      },
      {
        name: "Éclat 3-Pair Huggie & Pearl Hoop Box",
        slug: "eclat-3-pair-huggie-pearl-hoop-box",
        categoryId: catIds["earring-boxes"],
        priceLkr: 4250,
        compareAtLkr: 4800,
        stock: 5,
        imagesJson: JSON.stringify([
          "/images/products/earring-hoops-box.jpg",
          "/images/products/pearl-huggie-detail.jpg",
        ]),
        shortDescription:
          "Complete ear-wardrobe gift box: polished gold dome huggies, removable baroque pearl drops, and pavé crystal hoops.",
        description:
          "Three versatile hoop silhouettes housed in a linen-bound velvet slot box so you can transition effortlessly from morning lectures or meetings to evening celebrations.",
        material: "18k Gold Vermeil Finish over 316L Steel • Baroque Pearls & Pavé CZ",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
      {
        name: "Elora Signature Velvet Travel Jewelry Organizer",
        slug: "elora-signature-velvet-travel-organizer",
        categoryId: catIds["jewelry-boxes"],
        priceLkr: 3250,
        compareAtLkr: 3750,
        stock: 10,
        imagesJson: JSON.stringify([
          "/images/products/travel-organizer-box.jpg",
          "/images/products/earring-hoops-box.jpg",
        ]),
        shortDescription:
          "Structured ivory linen & plush suede jewelry box with dedicated ring rolls and earring dividers.",
        description:
          "Keep chains tangle-free and gold finishes gleaming against Sri Lanka's humidity. Compact enough for weekend travel yet spacious enough for 12+ rings, hoops, and necklaces.",
        material: "Woven Cream Linen Exterior • Anti-Tarnish Micro-Suede Lining",
        careInstructions:
          "Spot clean exterior gently with a slightly damp cloth. Keep closed in a cool, dry drawer.",
        isFeatured: false,
        isPublished: true,
      },
      {
        name: "Grand Bridal Curated Jewelry Box (5-Piece Edition)",
        slug: "grand-bridal-curated-jewelry-box",
        categoryId: catIds["jewelry-boxes"],
        priceLkr: 8950,
        compareAtLkr: 10400,
        stock: 1,
        imagesJson: JSON.stringify([
          "/images/products/earring-hoops-box.jpg",
          "/images/products/pearl-drop-necklace.jpg",
          "/images/products/thodu-studs-box.jpg",
        ]),
        shortDescription:
          "Luxury gift bundle: travel organizer box pre-filled with our baroque pearl necklace, huggie hoops, lotus thodu pair & gold anklet.",
        description:
          "Our ultimate all-in-one gift experience—curated directly from Elora Jewels' top TikTok playlists and packed ready to gift with a handwritten calligraphy card.",
        material: "18k Gold PVD Curated Suite + Anti-Tarnish Organizer Box",
        careInstructions: defaultCare,
        isFeatured: true,
        isPublished: true,
      },
    ];

    const insertedProductIds: number[] = [];
    for (const p of productsSeed) {
      const inserted = tx
        .insert(productsTable)
        .values(p)
        .returning({ id: productsTable.id })
        .get();
      insertedProductIds.push(inserted.id);
    }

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
    tx.insert(ordersTable)
      .values({
        orderCode: "ELR-1001",
        customerName: "Kavindi Perera",
        customerPhone: "071 482 9910",
        customerAddress: "No. 42, Temple Road, New Town",
        customerCity: "Anuradhapura",
        customerNote: "Gift wrap please! Sending BOC slip on WhatsApp.",
        itemsJson: JSON.stringify(sampleOrder1Items),
        subtotalLkr: 5800,
        shippingLkr: 450,
        totalLkr: 6250,
        status: "confirmed",
        stockDeducted: true,
      })
      .run();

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
    tx.insert(ordersTable)
      .values({
        orderCode: "ELR-1002",
        customerName: "Dilshani Jayawardena",
        customerPhone: "077 819 3345",
        customerAddress: "18/B Flower Terrace, Peradeniya Road",
        customerCity: "Kandy",
        customerNote: "Ring Size 7 please.",
        itemsJson: JSON.stringify(sampleOrder2Items),
        subtotalLkr: 7400,
        shippingLkr: 0,
        totalLkr: 7400,
        status: "pending",
        stockDeducted: false,
      })
      .run();
  });
}

// ---------- Settings (Drizzle ORM) ----------

export function getSettings(): StoreSettings {
  const db = getDb();
  const rows = db.select().from(settingsTable).all();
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
  db.transaction((tx) => {
    for (const [k, v] of Object.entries(partial)) {
      if (v !== undefined && k in DEFAULT_SETTINGS) {
        tx.insert(settingsTable)
          .values({ key: k, value: String(v) })
          .onConflictDoUpdate({
            target: settingsTable.key,
            set: { value: String(v) },
          })
          .run();
      }
    }
  });
  return getSettings();
}

// ---------- Admin Auth (Drizzle ORM) ----------

export function authenticateAdmin(
  username: string,
  password: string
): { id: number; username: string; passwordHash: string } | null {
  const db = getDb();
  const normalized = username.trim().toLowerCase();
  const row = db
    .select()
    .from(adminsTable)
    .where(sql`lower(${adminsTable.username}) = ${normalized}`)
    .get();
  if (!row) return null;
  if (!verifyPassword(password, row.passwordHash)) return null;
  return { id: row.id, username: row.username, passwordHash: row.passwordHash };
}

export function getAdminById(
  adminId: number
): { id: number; username: string; passwordHash: string } | null {
  const db = getDb();
  const row = db
    .select()
    .from(adminsTable)
    .where(eq(adminsTable.id, adminId))
    .get();
  return row ?? null;
}

export function updateAdminCredentials(
  adminId: number,
  currentPassword: string,
  newUsername?: string,
  newPassword?: string
): {
  ok: boolean;
  error?: string;
  username?: string;
  passwordHash?: string;
} {
  const db = getDb();
  const row = getAdminById(adminId);
  if (!row) {
    return { ok: false, error: "Admin account not found." };
  }
  if (!verifyPassword(currentPassword, row.passwordHash)) {
    return { ok: false, error: "Current password is incorrect." };
  }

  const finalUsername = newUsername?.trim().toLowerCase() || row.username;
  const finalHash =
    newPassword && newPassword.length >= 8
      ? hashPassword(newPassword)
      : row.passwordHash;

  db.update(adminsTable)
    .set({
      username: finalUsername,
      passwordHash: finalHash,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(adminsTable.id, adminId))
    .run();

  return { ok: true, username: finalUsername, passwordHash: finalHash };
}

// ---------- Categories (Drizzle ORM) ----------

export function listCategories(includeDraftCounts = false): Category[] {
  const db = getDb();
  const joinCond = includeDraftCounts
    ? eq(productsTable.categoryId, categoriesTable.id)
    : and(
        eq(productsTable.categoryId, categoriesTable.id),
        eq(productsTable.isPublished, true)
      );

  const rows = db
    .select({
      id: categoriesTable.id,
      name: categoriesTable.name,
      slug: categoriesTable.slug,
      description: categoriesTable.description,
      sort_order: categoriesTable.sortOrder,
      product_count: sql<number>`count(${productsTable.id})`,
    })
    .from(categoriesTable)
    .leftJoin(productsTable, joinCond)
    .groupBy(categoriesTable.id)
    .orderBy(asc(categoriesTable.sortOrder), asc(categoriesTable.id))
    .all();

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
    db
      .select({ id: categoriesTable.id })
      .from(categoriesTable)
      .where(eq(categoriesTable.slug, slug))
      .get() !== undefined
  ) {
    counter += 1;
    slug = `${baseSlug}-${counter}`;
  }

  const maxSortRow = db
    .select({ maxSort: sql<number>`coalesce(max(${categoriesTable.sortOrder}), 0)` })
    .from(categoriesTable)
    .get();
  const nextSort = (maxSortRow?.maxSort ?? 0) + 1;

  const inserted = db
    .insert(categoriesTable)
    .values({
      name: input.name.trim(),
      slug,
      description: (input.description || "").trim(),
      sortOrder: input.sort_order ?? nextSort,
    })
    .returning()
    .get();

  return {
    id: inserted.id,
    name: inserted.name,
    slug: inserted.slug,
    description: inserted.description,
    sort_order: inserted.sortOrder,
  };
}

export function updateCategory(
  id: number,
  input: { name?: string; description?: string; sort_order?: number }
): Category | null {
  const db = getDb();
  const existing = db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.id, id))
    .get();
  if (!existing) return null;

  const updated = db
    .update(categoriesTable)
    .set({
      name: input.name?.trim() || existing.name,
      description:
        input.description !== undefined
          ? input.description.trim()
          : existing.description,
      sortOrder: input.sort_order ?? existing.sortOrder,
    })
    .where(eq(categoriesTable.id, id))
    .returning()
    .get();

  return {
    id: updated.id,
    name: updated.name,
    slug: updated.slug,
    description: updated.description,
    sort_order: updated.sortOrder,
  };
}

export function deleteCategory(id: number): { ok: boolean; error?: string } {
  const db = getDb();
  const prodCountRow = db
    .select({ count: sql<number>`count(*)` })
    .from(productsTable)
    .where(eq(productsTable.categoryId, id))
    .get();
  const count = prodCountRow?.count ?? 0;

  if (count > 0) {
    return {
      ok: false,
      error: `Cannot remove category while ${count} product(s) belong to it. Reassign or remove those items first.`,
    };
  }

  db.delete(categoriesTable).where(eq(categoriesTable.id, id)).run();
  return { ok: true };
}

// ---------- Products (Drizzle ORM) ----------

interface JoinedProductRow {
  product: typeof productsTable.$inferSelect;
  categoryName: string | null;
  categorySlug: string | null;
}

function mapJoinedProduct(row: JoinedProductRow): Product {
  const p = row.product;
  let images: string[] = [];
  try {
    const parsed = JSON.parse(p.imagesJson);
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
    id: p.id,
    name: p.name,
    slug: p.slug,
    category_id: p.categoryId,
    category_name: row.categoryName || "Collection",
    category_slug: row.categorySlug || "collection",
    price_lkr: p.priceLkr,
    compare_at_lkr: p.compareAtLkr,
    stock: p.stock,
    images,
    short_description: p.shortDescription,
    description: p.description,
    material: p.material,
    care_instructions: p.careInstructions,
    is_featured: Boolean(p.isFeatured),
    is_published: Boolean(p.isPublished),
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

export function listProducts(options?: { includeHidden?: boolean }): Product[] {
  const db = getDb();
  const baseQuery = db
    .select({
      product: productsTable,
      categoryName: categoriesTable.name,
      categorySlug: categoriesTable.slug,
    })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(categoriesTable.id, productsTable.categoryId));

  const rows = options?.includeHidden
    ? baseQuery
        .orderBy(desc(productsTable.isFeatured), desc(productsTable.id))
        .all()
    : baseQuery
        .where(eq(productsTable.isPublished, true))
        .orderBy(desc(productsTable.isFeatured), desc(productsTable.id))
        .all();

  return rows.map(mapJoinedProduct);
}

export function getProductById(id: number): Product | null {
  const db = getDb();
  const row = db
    .select({
      product: productsTable,
      categoryName: categoriesTable.name,
      categorySlug: categoriesTable.slug,
    })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(categoriesTable.id, productsTable.categoryId))
    .where(eq(productsTable.id, id))
    .get();

  return row ? mapJoinedProduct(row) : null;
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
    db
      .select({ id: productsTable.id })
      .from(productsTable)
      .where(eq(productsTable.slug, slug))
      .get() !== undefined
  ) {
    counter += 1;
    slug = `${baseSlug}-${counter}`;
  }

  const images =
    input.images && input.images.length > 0
      ? input.images
      : ["/images/products/hero-obsidian-pendant.jpg"];

  const inserted = db
    .insert(productsTable)
    .values({
      name: input.name.trim(),
      slug,
      categoryId: Number(input.category_id),
      priceLkr: Math.max(0, Math.round(Number(input.price_lkr))),
      compareAtLkr: input.compare_at_lkr
        ? Math.round(Number(input.compare_at_lkr))
        : null,
      stock: Math.max(0, Math.round(Number(input.stock))),
      imagesJson: JSON.stringify(images),
      shortDescription: (input.short_description || "").trim(),
      description: (input.description || "").trim(),
      material: (input.material || "18k Gold PVD Stainless Steel").trim(),
      careInstructions: (
        input.care_instructions ||
        "Store in a dry pouch away from direct perfumes."
      ).trim(),
      isFeatured: Boolean(input.is_featured),
      isPublished: input.is_published !== false,
    })
    .returning({ id: productsTable.id })
    .get();

  return getProductById(inserted.id)!;
}

export function updateProduct(
  id: number,
  partial: Partial<ProductUpsertInput>
): Product | null {
  const db = getDb();
  const existing = getProductById(id);
  if (!existing) return null;

  const images =
    partial.images !== undefined && partial.images.length > 0
      ? partial.images
      : existing.images;

  db.update(productsTable)
    .set({
      name: partial.name !== undefined ? partial.name.trim() : existing.name,
      categoryId:
        partial.category_id !== undefined
          ? Number(partial.category_id)
          : existing.category_id,
      priceLkr:
        partial.price_lkr !== undefined
          ? Math.max(0, Math.round(Number(partial.price_lkr)))
          : existing.price_lkr,
      compareAtLkr:
        partial.compare_at_lkr !== undefined
          ? partial.compare_at_lkr
            ? Math.round(Number(partial.compare_at_lkr))
            : null
          : existing.compare_at_lkr,
      stock:
        partial.stock !== undefined
          ? Math.max(0, Math.round(Number(partial.stock)))
          : existing.stock,
      imagesJson: JSON.stringify(images),
      shortDescription:
        partial.short_description !== undefined
          ? partial.short_description.trim()
          : existing.short_description,
      description:
        partial.description !== undefined
          ? partial.description.trim()
          : existing.description,
      material:
        partial.material !== undefined
          ? partial.material.trim()
          : existing.material,
      careInstructions:
        partial.care_instructions !== undefined
          ? partial.care_instructions.trim()
          : existing.care_instructions,
      isFeatured:
        partial.is_featured !== undefined
          ? Boolean(partial.is_featured)
          : existing.is_featured,
      isPublished:
        partial.is_published !== undefined
          ? Boolean(partial.is_published)
          : existing.is_published,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(productsTable.id, id))
    .run();

  return getProductById(id);
}

export function deleteProduct(id: number): boolean {
  const db = getDb();
  const existing = db
    .select({ id: productsTable.id })
    .from(productsTable)
    .where(eq(productsTable.id, id))
    .get();
  if (!existing) return false;
  db.delete(productsTable).where(eq(productsTable.id, id)).run();
  return true;
}

// ---------- Orders & Stock Deduction State Machine (Drizzle ORM) ----------

function mapOrderRow(row: typeof ordersTable.$inferSelect): Order {
  let items: OrderItem[] = [];
  try {
    items = JSON.parse(row.itemsJson) as OrderItem[];
  } catch {
    items = [];
  }
  return {
    id: row.id,
    order_code: row.orderCode,
    customer_name: row.customerName,
    customer_phone: row.customerPhone,
    customer_address: row.customerAddress,
    customer_city: row.customerCity,
    customer_note: row.customerNote,
    items,
    subtotal_lkr: row.subtotalLkr,
    shipping_lkr: row.shippingLkr,
    total_lkr: row.totalLkr,
    status: row.status as OrderStatus,
    stock_deducted: Boolean(row.stockDeducted),
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function listOrders(): Order[] {
  const db = getDb();
  const rows = db
    .select()
    .from(ordersTable)
    .orderBy(desc(ordersTable.id))
    .all();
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

  // Consolidate duplicate product IDs in request so stock validation cannot be bypassed
  const mergedQuantities = new Map<number, number>();
  for (const reqItem of input.items) {
    const pid = Number(reqItem.productId);
    const qty = Math.max(1, Math.round(Number(reqItem.quantity)));
    mergedQuantities.set(pid, (mergedQuantities.get(pid) || 0) + qty);
  }

  const orderItems: OrderItem[] = [];
  let subtotal = 0;

  for (const [productId, qty] of mergedQuantities.entries()) {
    const prod = getProductById(productId);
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

  const order = db.transaction((tx) => {
    const maxRow = tx
      .select({ maxId: sql<number>`coalesce(max(${ordersTable.id}), 0)` })
      .from(ordersTable)
      .get();
    const orderCode = `ELR-${1001 + (maxRow?.maxId ?? 0)}`;

    const inserted = tx
      .insert(ordersTable)
      .values({
        orderCode,
        customerName: input.customer_name.trim(),
        customerPhone: input.customer_phone.trim(),
        customerAddress: input.customer_address.trim(),
        customerCity: input.customer_city.trim(),
        customerNote: (input.customer_note || "").trim(),
        itemsJson: JSON.stringify(orderItems),
        subtotalLkr: subtotal,
        shippingLkr: shipping,
        totalLkr: total,
        status: "pending",
        stockDeducted: false,
      })
      .returning()
      .get();

    return mapOrderRow(inserted);
  });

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

  return db.transaction((tx) => {
    const row = tx
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, orderId))
      .get();
    if (!row) {
      return { ok: false, error: "Order not found." };
    }

    const order = mapOrderRow(row);
    const needsDeduction = DEDUCTED_STATUSES.includes(newStatus);

    if (!order.stock_deducted && needsDeduction) {
      const shortfalls: string[] = [];
      for (const item of order.items) {
        const prodRow = tx
          .select({
            id: productsTable.id,
            name: productsTable.name,
            stock: productsTable.stock,
          })
          .from(productsTable)
          .where(eq(productsTable.id, item.productId))
          .get();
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

      for (const item of order.items) {
        tx.update(productsTable)
          .set({
            stock: sql`MAX(0, ${productsTable.stock} - ${item.quantity})`,
            updatedAt: sql`datetime('now')`,
          })
          .where(eq(productsTable.id, item.productId))
          .run();
      }

      tx.update(ordersTable)
        .set({
          status: newStatus,
          stockDeducted: true,
          updatedAt: sql`datetime('now')`,
        })
        .where(eq(ordersTable.id, orderId))
        .run();
    } else if (order.stock_deducted && !needsDeduction) {
      for (const item of order.items) {
        tx.update(productsTable)
          .set({
            stock: sql`${productsTable.stock} + ${item.quantity}`,
            updatedAt: sql`datetime('now')`,
          })
          .where(eq(productsTable.id, item.productId))
          .run();
      }

      tx.update(ordersTable)
        .set({
          status: newStatus,
          stockDeducted: false,
          updatedAt: sql`datetime('now')`,
        })
        .where(eq(ordersTable.id, orderId))
        .run();
    } else {
      tx.update(ordersTable)
        .set({
          status: newStatus,
          updatedAt: sql`datetime('now')`,
        })
        .where(eq(ordersTable.id, orderId))
        .run();
    }

    const updated = tx
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, orderId))
      .get()!;
    return { ok: true, order: mapOrderRow(updated) };
  });
}

export function getAdminOverviewStats(): AdminOverviewStats {
  const db = getDb();
  const settings = getSettings();
  const lowThreshold = settings.low_stock_threshold;

  const totalProducts =
    db
      .select({ count: sql<number>`count(*)` })
      .from(productsTable)
      .get()?.count ?? 0;

  const publishedProducts =
    db
      .select({ count: sql<number>`count(*)` })
      .from(productsTable)
      .where(eq(productsTable.isPublished, true))
      .get()?.count ?? 0;

  const lowStockCount =
    db
      .select({ count: sql<number>`count(*)` })
      .from(productsTable)
      .where(
        and(gt(productsTable.stock, 0), lte(productsTable.stock, lowThreshold))
      )
      .get()?.count ?? 0;

  const outOfStockCount =
    db
      .select({ count: sql<number>`count(*)` })
      .from(productsTable)
      .where(eq(productsTable.stock, 0))
      .get()?.count ?? 0;

  const pendingOrdersCount =
    db
      .select({ count: sql<number>`count(*)` })
      .from(ordersTable)
      .where(eq(ordersTable.status, "pending"))
      .get()?.count ?? 0;

  const confirmedSummary = db
    .select({
      count: sql<number>`count(*)`,
      revenue: sql<number>`coalesce(sum(${ordersTable.totalLkr}), 0)`,
    })
    .from(ordersTable)
    .where(inArray(ordersTable.status, ["confirmed", "dispatched", "completed"]))
    .get();

  return {
    totalProducts,
    publishedProducts,
    lowStockCount,
    outOfStockCount,
    pendingOrdersCount,
    confirmedOrdersCount: confirmedSummary?.count ?? 0,
    confirmedRevenueLkr: confirmedSummary?.revenue ?? 0,
  };
}
