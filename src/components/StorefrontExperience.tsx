"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { EloraCrest } from "./EloraCrest";
import {
  buildProductInquiryWhatsAppUrl,
  formatDisplayPhone,
  formatLkr,
  normalizeWhatsAppNumber,
} from "@/lib/format";
import type { Category, Order, Product, StoreSettings } from "@/lib/types";

interface StorefrontExperienceProps {
  initialProducts: Product[];
  initialCategories: Category[];
  settings: StoreSettings;
}

interface BagEntry {
  productId: number;
  quantity: number;
}

const LOOKBOOK_COVER_BY_SLUG: Record<string, string> = {
  necklaces: "/images/products/pearl-drop-necklace.jpg",
  anklets: "/images/products/gold-charm-anklet.jpg",
  rings: "/images/products/gold-stack-rings.jpg",
  "thodu-boxes": "/images/products/thodu-studs-box.jpg",
  "earring-boxes": "/images/products/earring-hoops-box.jpg",
  "jewelry-boxes": "/images/products/travel-organizer-box.jpg",
};

const BAG_STORAGE_KEY = "elora_jewels_bag_v1";

export function StorefrontExperience({
  initialProducts,
  initialCategories,
  settings,
}: StorefrontExperienceProps) {
  const prefersReducedMotion = useReducedMotion();

  const [products] = useState<Product[]>(initialProducts);
  const [categories] = useState<Category[]>(initialCategories);

  // Dual-mood sticky header state ("dark" in editorial sections, "light" in ivory catalog)
  const [headerMood, setHeaderMood] = useState<"dark" | "light">("dark");
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  // Catalog filter / search / sort state
  const [activeCategorySlug, setActiveCategorySlug] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<
    "featured" | "price-asc" | "price-desc" | "in-stock"
  >("featured");

  // Quick-View modal state
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(
    null
  );
  const [quickViewImageIdx, setQuickViewImageIdx] = useState<number>(0);
  const [quickViewZoomed, setQuickViewZoomed] = useState<boolean>(false);

  // Shopping Bag & Checkout Drawer state
  const [bag, setBag] = useState<BagEntry[]>([]);
  const [bagOpen, setBagOpen] = useState<boolean>(false);
  const [drawerStep, setDrawerStep] = useState<"bag" | "checkout" | "receipt">(
    "bag"
  );
  const [copiedAccount, setCopiedAccount] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Checkout Form state
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [customerCity, setCustomerCity] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedReceipt, setConfirmedReceipt] = useState<{
    order: Order;
    whatsappUrl: string;
  } | null>(null);

  // Desktop viewport detection for horizontal lookbook scroll
  const [isDesktopLookbook, setIsDesktopLookbook] = useState<boolean>(false);

  useEffect(() => {
    const updateViewport = () => {
      setIsDesktopLookbook(window.innerWidth >= 900);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  // Load saved bag from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(BAG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BagEntry[];
        if (Array.isArray(parsed)) {
          setBag(
            parsed.filter(
              (x) =>
                typeof x.productId === "number" &&
                typeof x.quantity === "number" &&
                x.quantity > 0
            )
          );
        }
      }
    } catch {
      // ignore invalid storage
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(bag));
    } catch {
      // ignore quota errors
    }
  }, [bag]);

  // Dual-Mood Header watcher based on catalog section bounding box
  useEffect(() => {
    const handleScroll = () => {
      const el = catalogSectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const headerLine = 84;
      if (rect.top <= headerLine && rect.bottom >= headerLine) {
        setHeaderMood("light");
      } else {
        setHeaderMood("dark");
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  // ---------- Scroll Animation Refs & Transforms ----------
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const smoothHero = useSpring(heroScroll, {
    stiffness: 110,
    damping: 26,
    mass: 0.35,
  });

  const heroImageScale = useTransform(smoothHero, [0, 1], [1, 1.12]);
  const heroCopyY = useTransform(smoothHero, [0, 1], [0, -48]);
  const heroCaptionY = useTransform(smoothHero, [0, 1], [0, -24]);

  const craftRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: craftScroll } = useScroll({
    target: craftRef,
    offset: ["start end", "end start"],
  });
  const craftTallY = useTransform(craftScroll, [0, 1], [28, -28]);
  const craftOffsetY = useTransform(craftScroll, [0, 1], [-22, 32]);

  const lookbookRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: lookbookScroll } = useScroll({
    target: lookbookRef,
    offset: ["start start", "end end"],
  });
  const smoothLookbook = useSpring(lookbookScroll, {
    stiffness: 100,
    damping: 26,
    mass: 0.4,
  });
  const lookbookX = useTransform(smoothLookbook, [0, 1], ["0%", "-54%"]);

  // ---------- Filtered & Sorted Products ----------
  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (
        activeCategorySlug !== "all" &&
        p.category_slug !== activeCategorySlug
      ) {
        return false;
      }
      if (query) {
        const haystack =
          `${p.name} ${p.short_description} ${p.material} ${p.category_name}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "price-asc") {
      sorted.sort((a, b) => a.price_lkr - b.price_lkr);
    } else if (sortBy === "price-desc") {
      sorted.sort((a, b) => b.price_lkr - a.price_lkr);
    } else if (sortBy === "in-stock") {
      sorted.sort((a, b) => b.stock - a.stock);
    } else {
      sorted.sort((a, b) => {
        if (a.is_featured !== b.is_featured) {
          return a.is_featured ? -1 : 1;
        }
        return b.id - a.id;
      });
    }
    return sorted;
  }, [products, activeCategorySlug, searchQuery, sortBy]);

  // ---------- Bag Computations ----------
  const bagDetailed = useMemo(() => {
    return bag
      .map((entry) => {
        const product = products.find((p) => p.id === entry.productId);
        if (!product || product.stock <= 0) return null;
        const safeQty = Math.min(entry.quantity, product.stock);
        return {
          product,
          quantity: safeQty,
          lineTotal: product.price_lkr * safeQty,
        };
      })
      .filter(
        (
          item
        ): item is { product: Product; quantity: number; lineTotal: number } =>
          item !== null
      );
  }, [bag, products]);

  const bagItemCount = useMemo(
    () => bagDetailed.reduce((acc, x) => acc + x.quantity, 0),
    [bagDetailed]
  );

  const subtotalLkr = useMemo(
    () => bagDetailed.reduce((acc, x) => acc + x.lineTotal, 0),
    [bagDetailed]
  );

  const qualifiesFreeShipping =
    settings.free_shipping_threshold_lkr > 0 &&
    subtotalLkr >= settings.free_shipping_threshold_lkr;

  const shippingLkr =
    bagDetailed.length === 0
      ? 0
      : qualifiesFreeShipping
        ? 0
        : settings.shipping_fee_lkr;

  const totalLkr = subtotalLkr + shippingLkr;

  const remainingForFreeShipping = Math.max(
    0,
    settings.free_shipping_threshold_lkr - subtotalLkr
  );
  const freeShippingProgressPct =
    settings.free_shipping_threshold_lkr > 0
      ? Math.min(
          100,
          Math.round(
            (subtotalLkr / settings.free_shipping_threshold_lkr) * 100
          )
        )
      : 100;

  // ---------- Actions ----------
  const getBagQty = (productId: number): number => {
    const found = bagDetailed.find((x) => x.product.id === productId);
    return found ? found.quantity : 0;
  };

  const addToBag = (product: Product) => {
    if (product.stock <= 0) return;
    const currentQty = getBagQty(product.id);
    if (currentQty >= product.stock) {
      showToast(`Maximum available stock (${product.stock}) already in bag.`);
      setBagOpen(true);
      return;
    }

    setBag((prev) => {
      const idx = prev.findIndex((x) => x.productId === product.id);
      if (idx === -1) {
        return [...prev, { productId: product.id, quantity: 1 }];
      }
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        quantity: Math.min(product.stock, next[idx].quantity + 1),
      };
      return next;
    });
    setDrawerStep("bag");
    showToast(`Added "${product.name}" to your bag`);
  };

  const updateBagQty = (productId: number, delta: number) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    setBag((prev) => {
      return prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = Math.min(product.stock, item.quantity + delta);
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0);
    });
  };

  const removeFromBag = (productId: number) => {
    setBag((prev) => prev.filter((item) => item.productId !== productId));
  };

  const jumpToCollection = (slug: string) => {
    setActiveCategorySlug(slug);
    catalogSectionRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const openQuickView = (product: Product) => {
    setQuickViewProduct(product);
    setQuickViewImageIdx(0);
    setQuickViewZoomed(false);
  };

  const copyBankNumber = async () => {
    try {
      await navigator.clipboard.writeText(settings.bank_account_number);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      showToast(`Account No: ${settings.bank_account_number}`);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (bagDetailed.length === 0) {
      setCheckoutError("Your shopping bag is empty.");
      return;
    }

    setSubmittingOrder(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_address: customerAddress,
          customer_city: customerCity,
          customer_note: customerNote,
          items: bagDetailed.map((x) => ({
            productId: x.product.id,
            quantity: x.quantity,
          })),
        }),
      });

      const rawText = await res.text();
      let data: { error?: string; order?: Order; whatsappUrl?: string } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok || !data.order || !data.whatsappUrl) {
        setCheckoutError(
          data.error || `Unable to place order (HTTP ${res.status}).`
        );
        setSubmittingOrder(false);
        return;
      }

      setConfirmedReceipt({
        order: data.order,
        whatsappUrl: data.whatsappUrl,
      });
      setBag([]);
      setDrawerStep("receipt");
    } catch {
      setCheckoutError("Network error while saving your order. Please retry.");
    } finally {
      setSubmittingOrder(false);
    }
  };

  const directWhatsAppHref = `https://wa.me/${normalizeWhatsAppNumber(
    settings.whatsapp_number
  )}`;

  return (
    <>
      {/* Top Announcement Ribbon */}
      <div className="announcement-bar" id="store-announcement-bar">
        <span>{settings.announcement_text}</span>{" "}
        <strong>• Free Delivery Over {formatLkr(settings.free_shipping_threshold_lkr)}</strong>
      </div>

      {/* Dual-Mood Sticky Navigation */}
      <header
        className={`site-header site-header--${headerMood}`}
        id="site-main-header"
      >
        <div className="container site-header__inner">
          <a href="#hero-showcase" aria-label="Elora Jewels Home">
            <EloraCrest size="sm" theme={headerMood} />
          </a>

          <nav className="site-nav" aria-label="Primary Navigation">
            <a href="#craft-editorial" className="site-nav__link">
              Heritage
            </a>
            <a href="#collections-lookbook" className="site-nav__link">
              Collections
            </a>
            <a href="#boutique-catalog" className="site-nav__link">
              Boutique
            </a>
            <a href="#how-to-order" className="site-nav__link">
              How to Order
            </a>
          </nav>

          <div className="site-header__actions">
            <Link
              href="/admin"
              className="header-admin-link"
              id="nav-admin-portal-link"
            >
              Admin
            </Link>
            <button
              type="button"
              className="bag-trigger-btn"
              id="open-shopping-bag-btn"
              onClick={() => {
                if (drawerStep === "receipt" && bagDetailed.length > 0) {
                  setDrawerStep("bag");
                }
                setBagOpen(true);
              }}
            >
              <ShoppingBag size={15} />
              <span>Bag</span>
              <span className="bag-count-badge">{bagItemCount}</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* 1. PINNED CINEMATIC SCROLLYTELLING HERO */}
        <section
          className="hero-runway"
          id="hero-showcase"
          ref={heroRef}
        >
          <div className="hero-sticky">
            <div className="hero-backdrop-glow" />

            <div className="container hero-grid">
              <motion.div
                className="hero-copy"
                style={prefersReducedMotion ? undefined : { y: heroCopyY }}
              >
                <span className="editorial-kicker">
                  {settings.location}
                </span>

                <h1 className="serif-display hero-headline">
                  Timeless Gold, Curated for <em>Everyday Radiance.</em>
                </h1>

                <p className="hero-lead">
                  {settings.tagline} — Your favourite tarnish-resistant
                  necklaces, signature anklets, sculpted rings, and Sri Lankan
                  thodu gift boxes, all in one place.
                </p>

                <div className="hero-cta-row">
                  <a
                    href="#boutique-catalog"
                    className="btn-gold"
                    id="hero-explore-boutique-btn"
                  >
                    <span>Explore the Boutique</span>
                    <ArrowUpRight size={16} />
                  </a>
                  <a
                    href="#collections-lookbook"
                    className="btn-outline-dark"
                    id="hero-view-lookbook-btn"
                  >
                    <span>View Lookbook</span>
                  </a>
                </div>

                <div className="hero-metrics">
                  <div>
                    <div className="hero-metric__value">
                      {settings.tiktok_followers}
                    </div>
                    <div className="hero-metric__label">
                      TikTok Community
                    </div>
                  </div>
                  <div>
                    <div className="hero-metric__value">
                      {settings.tiktok_likes}
                    </div>
                    <div className="hero-metric__label">
                      Loved Across Sri Lanka
                    </div>
                  </div>
                  <div>
                    <div className="hero-metric__value">18k PVD</div>
                    <div className="hero-metric__label">
                      Tarnish-Resistant Finish
                    </div>
                  </div>
                </div>
              </motion.div>

              <div className="hero-visual-stage">
                <div className="hero-frame">
                  <motion.img
                    src="/images/products/hero-obsidian-pendant.jpg"
                    alt="Elora Jewels Aurelia 18k Gold Medallion Pendant on obsidian basalt stone"
                    style={
                      prefersReducedMotion
                        ? undefined
                        : { scale: heroImageScale }
                    }
                  />
                </div>

                <motion.div
                  className="hero-floating-caption"
                  style={
                    prefersReducedMotion ? undefined : { y: heroCaptionY }
                  }
                >
                  <div className="hero-floating-caption__tag">
                    Signature Edition • {settings.tiktok_handle}
                  </div>
                  <div className="hero-floating-caption__title">
                    Aurelia Diamond-Cut Medallion
                  </div>
                </motion.div>
              </div>
            </div>

            <div className="hero-scroll-cue" aria-hidden="true">
              <span>Scroll to Unveil</span>
              <span className="hero-scroll-line" />
            </div>
          </div>
        </section>

        {/* 2. PARALLAX CRAFT & SRI LANKAN HERITAGE SPREAD */}
        <section
          className="craft-section"
          id="craft-editorial"
          ref={craftRef}
        >
          <div className="container craft-grid">
            <div className="craft-collage">
              <motion.div
                className="craft-photo craft-photo--tall"
                style={prefersReducedMotion ? undefined : { y: craftTallY }}
              >
                <img
                  src="/images/products/pearl-drop-necklace.jpg"
                  alt="Freshwater baroque pearl drop necklace on warm travertine stone"
                />
              </motion.div>
              <motion.div
                className="craft-photo craft-photo--offset"
                style={prefersReducedMotion ? undefined : { y: craftOffsetY }}
              >
                <img
                  src="/images/products/thodu-studs-box.jpg"
                  alt="Nelum Heritage 6-pair Sri Lankan gold thodu ear studs gift box"
                />
              </motion.div>
            </div>

            <motion.div
              className="craft-copy"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="editorial-kicker">
                Crafted for Island Living
              </span>
              <h2 className="serif-display craft-heading">
                Jewellery That Holds Its Lustre Through Tropical Days &amp;
                Celebrations.
              </h2>
              <p className="craft-text">
                Born in Eppawala, Anuradhapura and trusted by thousands on{" "}
                <strong>{settings.tiktok_handle}</strong>, Elora Jewels curates
                pieces finished in thick 18k champagne-gold PVD over
                hypoallergenic 316L steel—paired with natural freshwater pearls
                and gift-ready velvet boxes.
              </p>

              <div className="craft-pillars">
                <div>
                  <h3 className="craft-pillar__title">Water-Safe Gold</h3>
                  <p className="craft-pillar__desc">
                    Engineered for Sri Lanka&apos;s warmth without green marks
                    or rapid fading.
                  </p>
                </div>
                <div>
                  <h3 className="craft-pillar__title">Gift-Box Ready</h3>
                  <p className="craft-pillar__desc">
                    Signature Thodu Boxes, hoop collections, and anti-tarnish
                    travel cases.
                  </p>
                </div>
                <div>
                  <h3 className="craft-pillar__title">Island-Wide Courier</h3>
                  <p className="craft-pillar__desc">
                    Carefully packed in Anuradhapura and delivered directly to
                    your doorstep.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 3. HORIZONTAL-SCROLL COLLECTION LOOKBOOK */}
        <section
          className="lookbook-runway"
          id="collections-lookbook"
          ref={lookbookRef}
        >
          <div className="lookbook-sticky">
            <div className="container lookbook-header">
              <div>
                <span className="editorial-kicker">Curated Playlists</span>
                <h2 className="serif-display lookbook-title">
                  Six Signature Worlds of Elora
                </h2>
              </div>
              <p className="lookbook-subtitle">
                Inspired directly by our most-watched TikTok playlists. Select
                any collection to filter the boutique below.
              </p>
            </div>

            <div className="lookbook-track-viewport">
              <motion.div
                className="lookbook-track"
                style={
                  isDesktopLookbook && !prefersReducedMotion
                    ? { x: lookbookX }
                    : undefined
                }
              >
                {categories.map((cat, idx) => {
                  const firstProductInCat = products.find(
                    (p) => p.category_id === cat.id
                  );
                  const coverSrc =
                    LOOKBOOK_COVER_BY_SLUG[cat.slug] ||
                    firstProductInCat?.images[0] ||
                    "/images/products/hero-obsidian-pendant.jpg";

                  return (
                    <button
                      type="button"
                      key={cat.id}
                      className="lookbook-card"
                      id={`lookbook-collection-${cat.slug}`}
                      onClick={() => jumpToCollection(cat.slug)}
                    >
                      <img
                        src={coverSrc}
                        alt={cat.name}
                        className="lookbook-card__img"
                      />
                      <div className="lookbook-card__overlay">
                        <span className="lookbook-card__index">
                          0{idx + 1} • {cat.product_count ?? 0} Pieces
                        </span>
                        <h3 className="lookbook-card__name">{cat.name}</h3>
                        <p className="lookbook-card__desc">{cat.description}</p>
                        <span className="lookbook-card__cta">
                          <span>Shop Collection</span>
                          <ArrowUpRight size={14} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            </div>
          </div>
        </section>

        {/* Smooth Dual-Mood Gradient Transition: Obsidian -> Warm Ivory */}
        <div className="mood-transition-bridge" aria-hidden="true" />

        {/* 4. WARM IVORY BOUTIQUE CATALOG */}
        <section
          className="catalog-section"
          id="boutique-catalog"
          ref={catalogSectionRef}
        >
          <div className="container">
            <div className="catalog-header">
              <span className="editorial-kicker editorial-kicker--light">
                The Boutique Collection
              </span>
              <div className="catalog-title-row">
                <h2 className="serif-display catalog-heading">
                  All Jewellery, In One Place
                </h2>
                <p className="catalog-summary">
                  Prices in Sri Lankan Rupees (LKR). Add your favourite pieces
                  to your bag and confirm via WhatsApp bank transfer.
                </p>
              </div>
            </div>

            {/* Filter Tabs, Search & Sort */}
            <div className="catalog-toolbar">
              <div
                className="category-tabs"
                role="tablist"
                aria-label="Filter jewelry by category"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategorySlug === "all"}
                  id="filter-tab-all"
                  className={`category-tab ${
                    activeCategorySlug === "all" ? "category-tab--active" : ""
                  }`}
                  onClick={() => setActiveCategorySlug("all")}
                >
                  All Pieces
                  <span className="category-tab__count">
                    ({products.length})
                  </span>
                </button>
                {categories.map((cat) => (
                  <button
                    type="button"
                    role="tab"
                    key={cat.id}
                    id={`filter-tab-${cat.slug}`}
                    aria-selected={activeCategorySlug === cat.slug}
                    className={`category-tab ${
                      activeCategorySlug === cat.slug
                        ? "category-tab--active"
                        : ""
                    }`}
                    onClick={() => setActiveCategorySlug(cat.slug)}
                  >
                    {cat.name}
                    <span className="category-tab__count">
                      ({cat.product_count ?? 0})
                    </span>
                  </button>
                ))}
              </div>

              <div className="catalog-search-sort">
                <div className="search-field-wrap">
                  <Search size={15} />
                  <input
                    type="search"
                    id="catalog-search-input"
                    className="catalog-input"
                    placeholder="Search pearl, thodu, anklet..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Search jewelry catalog"
                  />
                </div>

                <select
                  id="catalog-sort-select"
                  className="catalog-select"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | "featured"
                        | "price-asc"
                        | "price-desc"
                        | "in-stock"
                    )
                  }
                  aria-label="Sort jewelry items"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="in-stock">Availability: In Stock First</option>
                </select>
              </div>
            </div>

            {/* Product Grid */}
            {filteredProducts.length === 0 ? (
              <div className="catalog-empty">
                <h3
                  className="serif-display"
                  style={{ fontSize: "1.75rem", marginBottom: "0.5rem" }}
                >
                  No matching pieces found
                </h3>
                <p style={{ color: "var(--espresso-600)", marginBottom: "1.2rem" }}>
                  Try clearing your search filter or exploring another Elora
                  collection.
                </p>
                <button
                  type="button"
                  className="btn-espresso"
                  id="reset-catalog-filters-btn"
                  onClick={() => {
                    setActiveCategorySlug("all");
                    setSearchQuery("");
                  }}
                >
                  Show All Jewellery
                </button>
              </div>
            ) : (
              <div className="product-grid">
                {filteredProducts.map((product, index) => {
                  const isSoldOut = product.stock <= 0;
                  const isLowStock =
                    product.stock > 0 &&
                    product.stock <= settings.low_stock_threshold;
                  const inBagQty = getBagQty(product.id);

                  return (
                    <motion.article
                      key={product.id}
                      className="product-card"
                      id={`product-card-${product.id}`}
                      initial={
                        prefersReducedMotion ? false : { opacity: 0, y: 26 }
                      }
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.12 }}
                      transition={{
                        duration: 0.55,
                        delay: Math.min(index % 3, 2) * 0.08,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      <div
                        className="product-card__media"
                        onClick={() => openQuickView(product)}
                      >
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          className="product-card__img product-card__img--primary"
                        />
                        {product.images[1] && (
                          <img
                            src={product.images[1]}
                            alt={`${product.name} close-up view`}
                            className="product-card__img product-card__img--secondary"
                          />
                        )}

                        <div className="product-card__badges">
                          {isSoldOut ? (
                            <span className="stock-pill stock-pill--soldout">
                              Sold Out
                            </span>
                          ) : isLowStock ? (
                            <span className="stock-pill stock-pill--low">
                              Only {product.stock} left
                            </span>
                          ) : product.is_featured ? (
                            <span className="stock-pill stock-pill--featured">
                              Signature
                            </span>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          className="product-card__quickview-btn"
                          id={`quickview-btn-${product.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openQuickView(product);
                          }}
                        >
                          <Eye
                            size={12}
                            style={{
                              display: "inline",
                              verticalAlign: "-1px",
                              marginRight: "4px",
                            }}
                          />
                          Quick View
                        </button>
                      </div>

                      <div className="product-card__body">
                        <span className="product-card__category">
                          {product.category_name}
                        </span>
                        <h3
                          className="product-card__title"
                          onClick={() => openQuickView(product)}
                        >
                          {product.name}
                        </h3>
                        <p className="product-card__desc">
                          {product.short_description}
                        </p>

                        <div className="product-card__footer">
                          <div className="price-stack">
                            <span className="price-current">
                              {formatLkr(product.price_lkr)}
                            </span>
                            {product.compare_at_lkr &&
                              product.compare_at_lkr > product.price_lkr && (
                                <span className="price-compare">
                                  {formatLkr(product.compare_at_lkr)}
                                </span>
                              )}
                          </div>

                          {isSoldOut ? (
                            <a
                              href={buildProductInquiryWhatsAppUrl(
                                product.name,
                                product.price_lkr,
                                settings.whatsapp_number,
                                true
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-outline-ivory"
                              id={`inquire-soldout-btn-${product.id}`}
                            >
                              <MessageCircle size={14} />
                              <span>Inquire on WhatsApp</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              className="btn-espresso"
                              id={`add-to-bag-btn-${product.id}`}
                              onClick={() => addToBag(product)}
                            >
                              <ShoppingBag size={14} />
                              <span>
                                {inBagQty > 0
                                  ? `In Bag (${inBagQty})`
                                  : "Add to Bag"}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 5. TIKTOK SOCIAL PROOF & 3-STEP NO-COD ORDERING GUIDE */}
        <section className="social-order-section" id="how-to-order">
          <div className="container order-guide-grid">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="editorial-kicker">Seamless Ordering</span>
              <h2
                className="serif-display"
                style={{
                  fontSize: "clamp(2.1rem, 3.7vw, 3.2rem)",
                  marginTop: "0.75rem",
                }}
              >
                How Ordering Works at Elora Jewels
              </h2>
              <p
                style={{
                  color: "var(--alabaster-400)",
                  marginTop: "0.75rem",
                  maxWidth: "52ch",
                }}
              >
                To keep courier rates low and prevent uncollected parcels across
                Sri Lanka, we operate exclusively via verified bank transfer
                orders—no Cash on Delivery.
              </p>

              <div className="steps-list">
                <div className="step-row">
                  <span className="step-number">01</span>
                  <div>
                    <h3 className="step-title">
                      Curate Your Bag &amp; Add Sizing Notes
                    </h3>
                    <p className="step-desc">
                      Select your favourite pieces from our boutique and mention
                      any ring sizes or gift card messages in your checkout
                      note.
                    </p>
                  </div>
                </div>

                <div className="step-row">
                  <span className="step-number">02</span>
                  <div>
                    <h3 className="step-title">
                      Complete Your Bank Transfer (No COD)
                    </h3>
                    <p className="step-desc">
                      Transfer your order total to our{" "}
                      <strong>{settings.bank_name}</strong> account shown at
                      checkout. Your order reference (e.g.,{" "}
                      <code>ELR-1003</code>) is reserved immediately.
                    </p>
                  </div>
                </div>

                <div className="step-row">
                  <span className="step-number">03</span>
                  <div>
                    <h3 className="step-title">
                      Share Your Slip on WhatsApp ({formatDisplayPhone(settings.whatsapp_number)})
                    </h3>
                    <p className="step-desc">
                      One tap opens WhatsApp with your pre-filled order summary.
                      Send your transfer receipt and we dispatch from Eppawala
                      via tracked island-wide courier.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.aside
              className="tiktok-spotlight-card"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.65,
                delay: 0.1,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <span className="editorial-kicker">
                Seen on {settings.tiktok_handle}
              </span>
              <h3
                className="serif-display"
                style={{ fontSize: "2rem", lineHeight: 1.15 }}
              >
                Join Our Jewellery Community on TikTok
              </h3>
              <p style={{ color: "var(--alabaster-200)", fontSize: "0.92rem" }}>
                Watch close-up sparkle videos, unboxing reels, new Thodu Box
                drops, and restock announcements from our Anuradhapura studio.
              </p>

              <div className="tiktok-stats-row">
                <div>
                  <div className="hero-metric__value">
                    {settings.tiktok_followers}
                  </div>
                  <div className="hero-metric__label">Followers</div>
                </div>
                <div>
                  <div className="hero-metric__value">
                    {settings.tiktok_likes}
                  </div>
                  <div className="hero-metric__label">Total Likes</div>
                </div>
              </div>

              <div className="policy-callout">
                <strong style={{ color: "var(--gold-400)" }}>
                  Direct Studio Contact:
                </strong>{" "}
                {settings.location} • Call / WhatsApp{" "}
                <strong>{formatDisplayPhone(settings.whatsapp_number)}</strong>{" "}
                • COD Not Available
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
                <a
                  href={settings.tiktok_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-gold"
                  id="visit-tiktok-profile-btn"
                  style={{ flex: 1 }}
                >
                  <span>Follow {settings.tiktok_handle}</span>
                  <ArrowUpRight size={15} />
                </a>
                <a
                  href={directWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline-dark"
                  id="direct-whatsapp-chat-btn"
                >
                  <MessageCircle size={15} />
                  <span>WhatsApp Us</span>
                </a>
              </div>
            </motion.aside>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="site-footer">
        <div className="container">
          <div className="site-footer__grid">
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <EloraCrest size="md" theme="dark" />
              <p style={{ maxWidth: "38ch", lineHeight: 1.65 }}>
                {settings.tagline}. Thoughtfully curated necklaces, anklets,
                rings, thodu gift boxes, and velvet travel organizers.
              </p>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.35rem",
                  fontSize: "0.82rem",
                  color: "var(--alabaster-200)",
                }}
              >
                <span>
                  <MapPin
                    size={13}
                    style={{ display: "inline", marginRight: "6px", color: "var(--gold-400)" }}
                  />
                  {settings.location}
                </span>
                <span>
                  <Phone
                    size={13}
                    style={{ display: "inline", marginRight: "6px", color: "var(--gold-400)" }}
                  />
                  {formatDisplayPhone(settings.whatsapp_number)} (Bank Transfer
                  Orders • No COD)
                </span>
              </div>
            </div>

            <div>
              <h4 className="footer-heading">Collections</h4>
              <div className="footer-links">
                {categories.map((cat) => (
                  <button
                    type="button"
                    key={cat.id}
                    style={{ textAlign: "left" }}
                    onClick={() => jumpToCollection(cat.slug)}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h4 className="footer-heading">Boutique Links</h4>
              <div className="footer-links">
                <a href="#hero-showcase">Top of Page</a>
                <a href="#boutique-catalog">Shop All Jewellery</a>
                <a href="#how-to-order">Bank Transfer Ordering Guide</a>
                <a
                  href={settings.tiktok_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  TikTok ({settings.tiktok_handle})
                </a>
                <Link href="/admin" id="footer-admin-login-link">
                  Store Manager Portal (/admin)
                </Link>
              </div>
            </div>
          </div>

          <div className="site-footer__bottom">
            <span>
              © {new Date().getFullYear()} {settings.store_name}. All rights
              reserved.
            </span>
            <span>Eppawala, Anuradhapura • Island-Wide Delivery Across Sri Lanka</span>
          </div>
        </div>
      </footer>

      {/* QUICK-VIEW PRODUCT MODAL WITH ZOOM GALLERY */}
      <AnimatePresence>
        {quickViewProduct && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQuickViewProduct(null)}
          >
            <motion.div
              className="quickview-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="quickview-product-title"
              initial={{ opacity: 0, scale: 0.96, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 14 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="quickview-gallery">
                <div
                  className={`quickview-main-img-wrap ${
                    quickViewZoomed ? "quickview-main-img-wrap--zoomed" : ""
                  }`}
                  onClick={() => setQuickViewZoomed((z) => !z)}
                  title={
                    quickViewZoomed
                      ? "Click to reset zoom"
                      : "Click to inspect macro detail"
                  }
                >
                  <img
                    src={
                      quickViewProduct.images[quickViewImageIdx] ||
                      quickViewProduct.images[0]
                    }
                    alt={quickViewProduct.name}
                    className="quickview-main-img"
                    style={{
                      transform: quickViewZoomed ? "scale(1.6)" : "scale(1)",
                    }}
                  />
                </div>

                {quickViewProduct.images.length > 1 && (
                  <div className="quickview-thumbs">
                    {quickViewProduct.images.map((imgUrl, idx) => (
                      <button
                        type="button"
                        key={imgUrl + idx}
                        className={`quickview-thumb ${
                          idx === quickViewImageIdx
                            ? "quickview-thumb--active"
                            : ""
                        }`}
                        onClick={() => {
                          setQuickViewImageIdx(idx);
                          setQuickViewZoomed(false);
                        }}
                      >
                        <img
                          src={imgUrl}
                          alt={`${quickViewProduct.name} view ${idx + 1}`}
                        />
                      </button>
                    ))}
                  </div>
                )}
                <span
                  style={{
                    fontSize: "0.73rem",
                    color: "var(--espresso-600)",
                    textAlign: "center",
                  }}
                >
                  Click main photograph to toggle macro zoom
                </span>
              </div>

              <div className="quickview-details">
                <button
                  type="button"
                  className="dialog-close-btn"
                  id="close-quickview-modal-btn"
                  aria-label="Close product quick view"
                  onClick={() => setQuickViewProduct(null)}
                >
                  <X size={16} />
                </button>

                <span className="product-card__category">
                  {quickViewProduct.category_name}
                </span>

                <h2
                  id="quickview-product-title"
                  className="serif-display"
                  style={{ fontSize: "2rem", paddingRight: "2rem" }}
                >
                  {quickViewProduct.name}
                </h2>

                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: "0.75rem",
                  }}
                >
                  <span
                    style={{
                      fontSize: "1.35rem",
                      fontWeight: 700,
                      color: "var(--espresso-950)",
                    }}
                  >
                    {formatLkr(quickViewProduct.price_lkr)}
                  </span>
                  {quickViewProduct.compare_at_lkr &&
                    quickViewProduct.compare_at_lkr >
                      quickViewProduct.price_lkr && (
                      <span className="price-compare">
                        {formatLkr(quickViewProduct.compare_at_lkr)}
                      </span>
                    )}
                </div>

                <div>
                  {quickViewProduct.stock <= 0 ? (
                    <span className="status-badge status-badge--danger">
                      Sold Out — Available for Restock Inquiry
                    </span>
                  ) : quickViewProduct.stock <= settings.low_stock_threshold ? (
                    <span className="status-badge status-badge--warn">
                      Low Stock — Only {quickViewProduct.stock} left
                    </span>
                  ) : (
                    <span className="status-badge status-badge--ok">
                      In Stock ({quickViewProduct.stock} available)
                    </span>
                  )}
                </div>

                <p
                  style={{
                    fontSize: "0.9rem",
                    color: "var(--espresso-800)",
                    lineHeight: 1.68,
                  }}
                >
                  {quickViewProduct.description ||
                    quickViewProduct.short_description}
                </p>

                <div className="spec-box">
                  <div>
                    <strong>Material &amp; Finish:</strong>{" "}
                    <span style={{ color: "var(--espresso-600)" }}>
                      {quickViewProduct.material}
                    </span>
                  </div>
                  <div>
                    <strong>Jewellery Care:</strong>{" "}
                    <span style={{ color: "var(--espresso-600)" }}>
                      {quickViewProduct.care_instructions}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    marginTop: "auto",
                    paddingTop: "0.75rem",
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "0.75rem",
                  }}
                >
                  {quickViewProduct.stock <= 0 ? (
                    <a
                      href={buildProductInquiryWhatsAppUrl(
                        quickViewProduct.name,
                        quickViewProduct.price_lkr,
                        settings.whatsapp_number,
                        true
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-espresso"
                      style={{ flex: 1 }}
                      id="quickview-whatsapp-inquire-btn"
                    >
                      <MessageCircle size={15} />
                      <span>Inquire on WhatsApp</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="btn-espresso"
                      style={{ flex: 1 }}
                      id="quickview-add-to-bag-btn"
                      onClick={() => {
                        addToBag(quickViewProduct);
                        setQuickViewProduct(null);
                        setBagOpen(true);
                      }}
                    >
                      <ShoppingBag size={15} />
                      <span>Add to Bag &amp; View</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SLIDE-OVER SHOPPING BAG & BANK-TRANSFER CHECKOUT DRAWER */}
      <AnimatePresence>
        {bagOpen && (
          <motion.div
            className="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setBagOpen(false)}
          >
            <motion.aside
              className="bag-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Shopping Bag and Checkout"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bag-drawer__header">
                <div>
                  <h2
                    className="serif-display"
                    style={{ fontSize: "1.6rem" }}
                  >
                    {drawerStep === "bag"
                      ? "Your Jewellery Bag"
                      : drawerStep === "checkout"
                        ? "Bank Transfer Checkout"
                        : "Order Reserved"}
                  </h2>
                  <span
                    style={{ fontSize: "0.75rem", color: "var(--espresso-600)" }}
                  >
                    {drawerStep === "receipt"
                      ? "Confirm via WhatsApp to dispatch"
                      : "Island-Wide Delivery • No Cash on Delivery"}
                  </span>
                </div>
                <button
                  type="button"
                  className="dialog-close-btn"
                  style={{ position: "static" }}
                  id="close-bag-drawer-btn"
                  aria-label="Close shopping bag"
                  onClick={() => setBagOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>

              {/* STEP 1: BAG ITEMS */}
              {drawerStep === "bag" && (
                <>
                  <div className="bag-drawer__body">
                    {settings.free_shipping_threshold_lkr > 0 &&
                      bagDetailed.length > 0 && (
                        <div className="shipping-meter">
                          {qualifiesFreeShipping ? (
                            <span>
                              <Sparkles
                                size={13}
                                style={{
                                  display: "inline",
                                  marginRight: "5px",
                                  color: "var(--gold-600)",
                                }}
                              />
                              You unlocked{" "}
                              <strong>complimentary island-wide courier</strong>!
                            </span>
                          ) : (
                            <span>
                              Add{" "}
                              <strong>
                                {formatLkr(remainingForFreeShipping)}
                              </strong>{" "}
                              more for complimentary island-wide delivery.
                            </span>
                          )}
                          <div className="shipping-meter__track">
                            <div
                              className="shipping-meter__fill"
                              style={{ width: `${freeShippingProgressPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                    {bagDetailed.length === 0 ? (
                      <div
                        style={{
                          textAlign: "center",
                          paddingBlock: "3.5rem",
                          color: "var(--espresso-600)",
                        }}
                      >
                        <ShoppingBag
                          size={34}
                          style={{
                            marginInline: "auto",
                            marginBottom: "0.85rem",
                            opacity: 0.45,
                          }}
                        />
                        <p style={{ marginBottom: "1.2rem" }}>
                          Your Elora Jewels bag is currently empty.
                        </p>
                        <button
                          type="button"
                          className="btn-espresso"
                          onClick={() => {
                            setBagOpen(false);
                            catalogSectionRef.current?.scrollIntoView({
                              behavior: "smooth",
                            });
                          }}
                        >
                          Browse the Boutique
                        </button>
                      </div>
                    ) : (
                      bagDetailed.map(({ product, quantity, lineTotal }) => (
                        <div key={product.id} className="bag-item">
                          <img
                            src={product.images[0]}
                            alt={product.name}
                            className="bag-item__img"
                          />
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: "0.35rem",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                gap: "0.5rem",
                              }}
                            >
                              <strong
                                style={{
                                  fontFamily: "var(--font-serif), serif",
                                  fontSize: "1.12rem",
                                  lineHeight: 1.2,
                                }}
                              >
                                {product.name}
                              </strong>
                              <button
                                type="button"
                                aria-label={`Remove ${product.name}`}
                                onClick={() => removeFromBag(product.id)}
                                style={{ color: "var(--espresso-400)" }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>

                            <span
                              style={{
                                fontSize: "0.78rem",
                                color: "var(--espresso-600)",
                              }}
                            >
                              {formatLkr(product.price_lkr)} each •{" "}
                              {product.stock} in stock
                            </span>

                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                marginTop: "0.25rem",
                              }}
                            >
                              <div className="qty-stepper">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() => updateBagQty(product.id, -1)}
                                >
                                  <Minus size={12} />
                                </button>
                                <span>{quantity}</span>
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  disabled={quantity >= product.stock}
                                  onClick={() => updateBagQty(product.id, 1)}
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                              <strong style={{ fontSize: "0.92rem" }}>
                                {formatLkr(lineTotal)}
                              </strong>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {bagDetailed.length > 0 && (
                    <div className="bag-drawer__footer">
                      <div className="summary-row">
                        <span>Subtotal</span>
                        <span>{formatLkr(subtotalLkr)}</span>
                      </div>
                      <div className="summary-row">
                        <span>Island-Wide Courier</span>
                        <span>
                          {shippingLkr === 0
                            ? "Complimentary"
                            : formatLkr(shippingLkr)}
                        </span>
                      </div>
                      <div className="summary-row summary-row--total">
                        <span>Total (LKR)</span>
                        <span>{formatLkr(totalLkr)}</span>
                      </div>

                      <button
                        type="button"
                        className="btn-espresso"
                        id="proceed-to-checkout-btn"
                        style={{ width: "100%", paddingBlock: "0.95rem" }}
                        onClick={() => {
                          setCheckoutError(null);
                          setDrawerStep("checkout");
                        }}
                      >
                        Proceed to WhatsApp Checkout
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* STEP 2: DELIVERY & BANK TRANSFER CHECKOUT FORM */}
              {drawerStep === "checkout" && (
                <form
                  onSubmit={handlePlaceOrder}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    overflow: "hidden",
                  }}
                >
                  <div className="bag-drawer__body">
                    <button
                      type="button"
                      onClick={() => setDrawerStep("bag")}
                      style={{
                        alignSelf: "flex-start",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        color: "var(--gold-700)",
                      }}
                    >
                      ← Back to Bag ({bagItemCount} items)
                    </button>

                    <div className="bank-transfer-card">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <strong
                          style={{
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                            fontSize: "0.74rem",
                            color: "var(--gold-700)",
                          }}
                        >
                          Bank Transfer Details (No COD)
                        </strong>
                        <button
                          type="button"
                          onClick={copyBankNumber}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            fontSize: "0.73rem",
                            fontWeight: 600,
                            color: "var(--espresso-800)",
                          }}
                        >
                          {copiedAccount ? (
                            <>
                              <Check size={12} /> Copied
                            </>
                          ) : (
                            <>
                              <Copy size={12} /> Copy Acc No
                            </>
                          )}
                        </button>
                      </div>
                      <div>
                        <strong>Bank:</strong> {settings.bank_name} (
                        {settings.bank_branch})
                      </div>
                      <div>
                        <strong>Account Name:</strong>{" "}
                        {settings.bank_account_name}
                      </div>
                      <div>
                        <strong>Account Number:</strong>{" "}
                        <code>{settings.bank_account_number}</code>
                      </div>
                    </div>

                    {checkoutError && (
                      <div
                        className="status-badge status-badge--danger"
                        style={{
                          padding: "0.65rem 0.85rem",
                          textTransform: "none",
                          fontSize: "0.82rem",
                        }}
                      >
                        {checkoutError}
                      </div>
                    )}

                    <div className="form-group">
                      <label className="form-label" htmlFor="checkout-name">
                        Full Name *
                      </label>
                      <input
                        id="checkout-name"
                        className="form-input"
                        required
                        placeholder="e.g., Kavindi Perera"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="checkout-phone">
                        WhatsApp / Mobile Number *
                      </label>
                      <input
                        id="checkout-phone"
                        className="form-input"
                        required
                        placeholder="e.g., 077 123 4567"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="checkout-address">
                        Street Delivery Address *
                      </label>
                      <input
                        id="checkout-address"
                        className="form-input"
                        required
                        placeholder="House No, Street, Area"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="checkout-city">
                        City / District *
                      </label>
                      <input
                        id="checkout-city"
                        className="form-input"
                        required
                        placeholder="e.g., Colombo / Kandy / Anuradhapura"
                        value={customerCity}
                        onChange={(e) => setCustomerCity(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="checkout-note">
                        Ring Size or Gift Note (Optional)
                      </label>
                      <textarea
                        id="checkout-note"
                        className="form-textarea"
                        rows={2}
                        placeholder="e.g., Ring Size 7, or birthday gift message..."
                        value={customerNote}
                        onChange={(e) => setCustomerNote(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="bag-drawer__footer">
                    <div className="summary-row summary-row--total">
                      <span>Amount to Transfer</span>
                      <span>{formatLkr(totalLkr)}</span>
                    </div>
                    <button
                      type="submit"
                      className="btn-espresso"
                      id="submit-whatsapp-order-btn"
                      disabled={submittingOrder}
                      style={{ width: "100%", paddingBlock: "0.95rem" }}
                    >
                      <MessageCircle size={16} />
                      <span>
                        {submittingOrder
                          ? "Reserving Your Order..."
                          : "Place Order & Open WhatsApp"}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: ORDER RECORDED + WHATSAPP LAUNCH RECEIPT */}
              {drawerStep === "receipt" && confirmedReceipt && (
                <div className="bag-drawer__body">
                  <div
                    style={{
                      backgroundColor: "var(--sage-bg)",
                      color: "var(--sage-600)",
                      padding: "1rem 1.1rem",
                      borderRadius: "var(--radius-sm)",
                      fontSize: "0.86rem",
                    }}
                  >
                    <strong>
                      Order {confirmedReceipt.order.order_code} Recorded!
                    </strong>
                    <p style={{ marginTop: "0.25rem" }}>
                      Your order is saved as <em>Pending Payment</em>. Send the
                      pre-filled WhatsApp message below along with your bank
                      transfer slip to{" "}
                      <strong>
                        {formatDisplayPhone(settings.whatsapp_number)}
                      </strong>
                      .
                    </p>
                  </div>

                  <div className="bank-transfer-card">
                    <strong>
                      Transfer {formatLkr(confirmedReceipt.order.total_lkr)} to:
                    </strong>
                    <div>
                      {settings.bank_name} • {settings.bank_branch}
                    </div>
                    <div>Account Name: {settings.bank_account_name}</div>
                    <div>
                      Account No:{" "}
                      <strong>{settings.bank_account_number}</strong>
                    </div>
                  </div>

                  <a
                    href={confirmedReceipt.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-espresso"
                    id="launch-whatsapp-confirmation-btn"
                    style={{ width: "100%", paddingBlock: "1rem" }}
                  >
                    <MessageCircle size={16} />
                    <span>Send Order &amp; Slip on WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    className="btn-outline-ivory"
                    style={{ width: "100%" }}
                    onClick={() => {
                      setDrawerStep("bag");
                      setBagOpen(false);
                    }}
                  >
                    Continue Exploring Elora Jewels
                  </button>
                </div>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOAST FEEDBACK */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            className="toast-banner"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
          >
            <Check size={15} style={{ color: "var(--gold-400)" }} />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
