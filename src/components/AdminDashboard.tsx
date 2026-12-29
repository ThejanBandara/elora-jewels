"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Minus,
  Package,
  Pencil,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { EloraCrest } from "./EloraCrest";
import { buildAdminCustomerWhatsAppUrl, formatLkr } from "@/lib/format";
import type {
  AdminOverviewStats,
  Category,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
} from "@/lib/types";

interface AdminDashboardProps {
  initialAdmin: { id: number; username: string };
  initialStats: AdminOverviewStats;
  initialProducts: Product[];
  initialCategories: Category[];
  initialOrders: Order[];
  initialSettings: StoreSettings;
}

type AdminTab = "overview" | "products" | "categories" | "orders" | "settings";

interface ProductFormState {
  id: number | null;
  name: string;
  category_id: number;
  price_lkr: string;
  compare_at_lkr: string;
  stock: string;
  images: string[];
  short_description: string;
  description: string;
  material: string;
  care_instructions: string;
  is_featured: boolean;
  is_published: boolean;
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending Payment",
  confirmed: "Paid / Confirmed",
  dispatched: "Dispatched",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function AdminDashboard({
  initialAdmin,
  initialProducts,
  initialCategories,
  initialOrders,
  initialSettings,
}: AdminDashboardProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  const [adminUser, setAdminUser] = useState(initialAdmin);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [settings, setSettings] = useState<StoreSettings>(initialSettings);

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  // Live recomputed overview stats so inline stock changes update KPIs immediately
  const liveStats = useMemo<AdminOverviewStats>(() => {
    const lowT = settings.low_stock_threshold;
    let publishedProducts = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const p of products) {
      if (p.is_published) publishedProducts += 1;
      if (p.stock === 0) outOfStockCount += 1;
      else if (p.stock <= lowT) lowStockCount += 1;
    }

    let pendingOrdersCount = 0;
    let confirmedOrdersCount = 0;
    let confirmedRevenueLkr = 0;
    for (const o of orders) {
      if (o.status === "pending") pendingOrdersCount += 1;
      if (["confirmed", "dispatched", "completed"].includes(o.status)) {
        confirmedOrdersCount += 1;
        confirmedRevenueLkr += o.total_lkr;
      }
    }

    return {
      totalProducts: products.length,
      publishedProducts,
      lowStockCount,
      outOfStockCount,
      pendingOrdersCount,
      confirmedOrdersCount,
      confirmedRevenueLkr,
    };
  }, [products, orders, settings.low_stock_threshold]);

  const refreshAllData = async () => {
    const res = await fetch("/api/admin/bootstrap");
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products);
      setCategories(data.categories);
      setOrders(data.orders);
      setSettings(data.settings);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  // =========================================================================
  // PRODUCTS & INLINE STOCK MANAGEMENT
  // =========================================================================
  const [productSearch, setProductSearch] = useState("");
  const [productCategoryFilter, setProductCategoryFilter] =
    useState<string>("all");
  const [productStockFilter, setProductStockFilter] = useState<
    "all" | "low" | "out" | "hidden"
  >("all");
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [manualImageUrl, setManualImageUrl] = useState("");
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const emptyProductForm = (): ProductFormState => ({
    id: null,
    name: "",
    category_id: categories[0]?.id || 1,
    price_lkr: "2850",
    compare_at_lkr: "",
    stock: "5",
    images: [],
    short_description: "",
    description: "",
    material: "18k Gold PVD over 316L Stainless Steel",
    care_instructions:
      "Water-resistant PVD finish. Avoid direct perfume sprays; wipe gently with a soft dry cloth after wear.",
    is_featured: false,
    is_published: true,
  });

  const [productForm, setProductForm] = useState<ProductFormState>(
    emptyProductForm()
  );

  const filteredAdminProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (
        productCategoryFilter !== "all" &&
        String(p.category_id) !== productCategoryFilter
      ) {
        return false;
      }
      if (productStockFilter === "low") {
        if (!(p.stock > 0 && p.stock <= settings.low_stock_threshold))
          return false;
      } else if (productStockFilter === "out") {
        if (p.stock !== 0) return false;
      } else if (productStockFilter === "hidden") {
        if (p.is_published) return false;
      }
      if (q) {
        const hay = `${p.name} ${p.category_name} ${p.material}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    products,
    productSearch,
    productCategoryFilter,
    productStockFilter,
    settings.low_stock_threshold,
  ]);

  const patchProductField = async (
    productId: number,
    patch: Record<string, unknown>,
    toastMsg?: string
  ) => {
    const res = await fetch(`/api/admin/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? data.product : p))
      );
      if (toastMsg) showToast(toastMsg);
    }
  };

  const adjustStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    if (nextStock === product.stock) return;
    // Optimistic update
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, stock: nextStock } : p))
    );
    await patchProductField(
      product.id,
      { stock: nextStock },
      `Stock for "${product.name}" set to ${nextStock}`
    );
  };

  const commitDirectStockInput = async (product: Product) => {
    const raw = stockDrafts[product.id];
    if (raw === undefined) return;
    const parsed = Math.max(0, Math.round(Number(raw) || 0));
    setStockDrafts((prev) => {
      const copy = { ...prev };
      delete copy[product.id];
      return copy;
    });
    if (parsed === product.stock) return;
    await patchProductField(
      product.id,
      { stock: parsed },
      `Stock for "${product.name}" updated to ${parsed}`
    );
  };

  const openAddProductModal = () => {
    setProductForm(emptyProductForm());
    setManualImageUrl("");
    setProductFormError(null);
    setProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setProductForm({
      id: product.id,
      name: product.name,
      category_id: product.category_id,
      price_lkr: String(product.price_lkr),
      compare_at_lkr: product.compare_at_lkr
        ? String(product.compare_at_lkr)
        : "",
      stock: String(product.stock),
      images: [...product.images],
      short_description: product.short_description,
      description: product.description,
      material: product.material,
      care_instructions: product.care_instructions,
      is_featured: product.is_featured,
      is_published: product.is_published,
    });
    setManualImageUrl("");
    setProductFormError(null);
    setProductModalOpen(true);
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploadingImages(true);
    setProductFormError(null);
    try {
      const fd = new FormData();
      for (const file of files) {
        fd.append("files", file);
      }
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setProductFormError(data.error || "Image upload failed.");
      } else if (Array.isArray(data.urls)) {
        setProductForm((prev) => ({
          ...prev,
          images: [...prev.images, ...data.urls],
        }));
        showToast(`Uploaded ${data.urls.length} photograph(s)`);
      }
    } catch {
      setProductFormError("Network error while uploading image files.");
    } finally {
      setUploadingImages(false);
    }
  };

  const moveFormImage = (index: number, dir: -1 | 1) => {
    setProductForm((prev) => {
      const next = [...prev.images];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return { ...prev, images: next };
    });
  };

  const removeFormImage = (index: number) => {
    setProductForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index),
    }));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFormError(null);
    if (!productForm.name.trim()) {
      setProductFormError("Product name is required.");
      return;
    }

    setSavingProduct(true);
    try {
      const payload = {
        name: productForm.name.trim(),
        category_id: Number(productForm.category_id),
        price_lkr: Math.max(0, Math.round(Number(productForm.price_lkr) || 0)),
        compare_at_lkr: productForm.compare_at_lkr
          ? Math.round(Number(productForm.compare_at_lkr))
          : null,
        stock: Math.max(0, Math.round(Number(productForm.stock) || 0)),
        images:
          productForm.images.length > 0
            ? productForm.images
            : ["/images/products/hero-obsidian-pendant.jpg"],
        short_description: productForm.short_description,
        description: productForm.description,
        material: productForm.material,
        care_instructions: productForm.care_instructions,
        is_featured: productForm.is_featured,
        is_published: productForm.is_published,
      };

      const isEdit = productForm.id !== null;
      const url = isEdit
        ? `/api/admin/products/${productForm.id}`
        : "/api/admin/products";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setProductFormError(data.error || "Unable to save product.");
        setSavingProduct(false);
        return;
      }

      await refreshAllData();
      setProductModalOpen(false);
      showToast(
        isEdit
          ? `Updated "${data.product.name}"`
          : `Added "${data.product.name}" to catalogue`
      );
    } catch {
      setProductFormError("Network error while saving product.");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    const confirmed = window.confirm(
      `Remove "${product.name}" permanently from Elora Jewels?`
    );
    if (!confirmed) return;

    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshAllData();
      showToast(`Removed "${product.name}"`);
    }
  };

  // =========================================================================
  // CATEGORIES MANAGEMENT
  // =========================================================================
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");
  const [editCatOrder, setEditCatOrder] = useState("1");
  const [catError, setCatError] = useState<string | null>(null);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError(null);
    if (!newCatName.trim()) return;

    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newCatName.trim(),
        description: newCatDesc.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCatError(data.error || "Unable to create category.");
      return;
    }
    setNewCatName("");
    setNewCatDesc("");
    await refreshAllData();
    showToast(`Created collection "${data.category.name}"`);
  };

  const handleSaveCategoryEdit = async (catId: number) => {
    setCatError(null);
    const res = await fetch(`/api/admin/categories/${catId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editCatName,
        description: editCatDesc,
        sort_order: Number(editCatOrder) || 1,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCatError(data.error || "Unable to update category.");
      return;
    }
    setEditingCatId(null);
    await refreshAllData();
    showToast(`Updated collection "${data.category.name}"`);
  };

  const handleDeleteCategory = async (cat: Category) => {
    setCatError(null);
    const res = await fetch(`/api/admin/categories/${cat.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setCatError(data.error || "Cannot delete category.");
      return;
    }
    await refreshAllData();
    showToast(`Deleted collection "${cat.name}"`);
  };

  // =========================================================================
  // ORDERS & AUTOMATIC STOCK DEDUCTION ON PAID / CONFIRMED
  // =========================================================================
  const [orderFilter, setOrderFilter] = useState<"all" | OrderStatus>("all");
  const [shortfallPrompt, setShortfallPrompt] = useState<{
    order: Order;
    targetStatus: OrderStatus;
    shortfalls: string[];
  } | null>(null);

  const filteredOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const handleOrderStatusChange = async (
    order: Order,
    newStatus: OrderStatus,
    forceClampStock = false
  ) => {
    const res = await fetch(`/api/admin/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus, forceClampStock }),
    });
    const data = await res.json();

    if (res.status === 409 && data.insufficientStock) {
      setShortfallPrompt({
        order,
        targetStatus: newStatus,
        shortfalls: data.shortfalls || [data.error],
      });
      return;
    }

    if (!res.ok) {
      showToast(data.error || "Unable to update order status.");
      return;
    }

    setShortfallPrompt(null);
    await refreshAllData();

    if (!order.stock_deducted && data.order.stock_deducted) {
      showToast(
        `Order ${order.order_code} marked ${ORDER_STATUS_LABELS[newStatus]} — Stock deducted!`
      );
    } else if (order.stock_deducted && !data.order.stock_deducted) {
      showToast(
        `Order ${order.order_code} moved to ${ORDER_STATUS_LABELS[newStatus]} — Stock restored!`
      );
    } else {
      showToast(
        `Order ${order.order_code} updated to ${ORDER_STATUS_LABELS[newStatus]}`
      );
    }
  };

  // =========================================================================
  // STORE SETTINGS & ADMIN CREDENTIALS
  // =========================================================================
  const [settingsForm, setSettingsForm] =
    useState<StoreSettings>(initialSettings);
  const [savingSettings, setSavingSettings] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState(initialAdmin.username);
  const [newPassword, setNewPassword] = useState("");
  const [credMessage, setCredMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: settingsForm }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        setSettings(data.settings);
        setSettingsForm(data.settings);
        showToast("Store settings saved");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredMessage(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credentials: {
          currentPassword,
          newUsername,
          newPassword: newPassword || undefined,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCredMessage({
        type: "err",
        text: data.error || "Unable to update credentials.",
      });
      return;
    }
    setAdminUser((prev) => ({
      ...prev,
      username: data.username || prev.username,
    }));
    setCurrentPassword("");
    setNewPassword("");
    setCredMessage({
      type: "ok",
      text: "Admin login credentials updated.",
    });
  };

  const stockAlertProducts = useMemo(
    () =>
      products.filter((p) => p.stock <= settings.low_stock_threshold),
    [products, settings.low_stock_threshold]
  );

  return (
    <div className="admin-shell">
      {/* LEFT SIDEBAR */}
      <aside className="admin-sidebar">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <EloraCrest size="sm" theme="dark" />
        </div>

        <nav className="admin-nav" aria-label="Admin Navigation">
          <button
            type="button"
            id="admin-tab-overview"
            className={`admin-nav-btn ${
              activeTab === "overview" ? "admin-nav-btn--active" : ""
            }`}
            onClick={() => setActiveTab("overview")}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem" }}>
              <LayoutDashboard size={16} />
              Overview
            </span>
          </button>

          <button
            type="button"
            id="admin-tab-products"
            className={`admin-nav-btn ${
              activeTab === "products" ? "admin-nav-btn--active" : ""
            }`}
            onClick={() => setActiveTab("products")}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem" }}>
              <Package size={16} />
              Products &amp; Stock
            </span>
            <span style={{ fontSize: "0.73rem", opacity: 0.75 }}>
              {products.length}
            </span>
          </button>

          <button
            type="button"
            id="admin-tab-categories"
            className={`admin-nav-btn ${
              activeTab === "categories" ? "admin-nav-btn--active" : ""
            }`}
            onClick={() => setActiveTab("categories")}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem" }}>
              <FolderKanban size={16} />
              Categories
            </span>
            <span style={{ fontSize: "0.73rem", opacity: 0.75 }}>
              {categories.length}
            </span>
          </button>

          <button
            type="button"
            id="admin-tab-orders"
            className={`admin-nav-btn ${
              activeTab === "orders" ? "admin-nav-btn--active" : ""
            }`}
            onClick={() => setActiveTab("orders")}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem" }}>
              <ShoppingBag size={16} />
              Orders
            </span>
            {liveStats.pendingOrdersCount > 0 && (
              <span className="bag-count-badge">
                {liveStats.pendingOrdersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            id="admin-tab-settings"
            className={`admin-nav-btn ${
              activeTab === "settings" ? "admin-nav-btn--active" : ""
            }`}
            onClick={() => setActiveTab("settings")}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem" }}>
              <Settings size={16} />
              Store Settings
            </span>
          </button>
        </nav>

        <div
          style={{
            marginTop: "auto",
            paddingTop: "1.2rem",
            borderTop: "1px solid var(--obsidian-line)",
            display: "flex",
            flexDirection: "column",
            gap: "0.65rem",
            fontSize: "0.78rem",
            color: "var(--alabaster-400)",
          }}
        >
          <div style={{ wordBreak: "break-all" }}>
            Signed in as <strong style={{ color: "var(--alabaster-50)" }}>{adminUser.username}</strong>
          </div>
          <Link
            href="/"
            className="admin-nav-btn"
            style={{ padding: "0.55rem 0.75rem" }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
              <ExternalLink size={14} />
              View Live Storefront
            </span>
          </Link>
          <button
            type="button"
            id="admin-logout-btn"
            className="admin-nav-btn"
            style={{ padding: "0.55rem 0.75rem", color: "hsl(4, 75%, 74%)" }}
            onClick={handleLogout}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
              <LogOut size={14} />
              Sign Out
            </span>
          </button>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <main className="admin-main">
        {/* ================= TAB 1: OVERVIEW ================= */}
        {activeTab === "overview" && (
          <section>
            <div className="admin-page-header">
              <div>
                <h1 className="serif-display" style={{ fontSize: "2.2rem" }}>
                  Store Overview
                </h1>
                <p style={{ fontSize: "0.88rem", color: "var(--espresso-600)" }}>
                  Live inventory health, low-stock alerts, and incoming WhatsApp
                  bank-transfer orders.
                </p>
              </div>
              <button
                type="button"
                className="btn-espresso"
                onClick={() => {
                  setActiveTab("products");
                  openAddProductModal();
                }}
              >
                <Plus size={15} />
                <span>Add New Jewellery</span>
              </button>
            </div>

            <div className="admin-kpi-grid">
              <div className="admin-kpi-card">
                <div className="admin-kpi-card__label">Catalogue Items</div>
                <div className="admin-kpi-card__value">
                  {liveStats.totalProducts}
                </div>
                <div
                  style={{
                    fontSize: "0.77rem",
                    color: "var(--espresso-600)",
                    marginTop: "0.2rem",
                  }}
                >
                  {liveStats.publishedProducts} published on storefront
                </div>
              </div>

              <div className="admin-kpi-card">
                <div className="admin-kpi-card__label">Low Stock Alerts</div>
                <div
                  className="admin-kpi-card__value"
                  style={{
                    color:
                      liveStats.lowStockCount > 0
                        ? "var(--amber-600)"
                        : undefined,
                  }}
                >
                  {liveStats.lowStockCount}
                </div>
                <div
                  style={{
                    fontSize: "0.77rem",
                    color: "var(--espresso-600)",
                    marginTop: "0.2rem",
                  }}
                >
                  Threshold: ≤ {settings.low_stock_threshold} units
                </div>
              </div>

              <div className="admin-kpi-card">
                <div className="admin-kpi-card__label">Sold Out Items</div>
                <div
                  className="admin-kpi-card__value"
                  style={{
                    color:
                      liveStats.outOfStockCount > 0
                        ? "var(--crimson-600)"
                        : undefined,
                  }}
                >
                  {liveStats.outOfStockCount}
                </div>
                <div
                  style={{
                    fontSize: "0.77rem",
                    color: "var(--espresso-600)",
                    marginTop: "0.2rem",
                  }}
                >
                  Accepting WhatsApp inquiries
                </div>
              </div>

              <div className="admin-kpi-card">
                <div className="admin-kpi-card__label">Pending Payment</div>
                <div className="admin-kpi-card__value">
                  {liveStats.pendingOrdersCount}
                </div>
                <div
                  style={{
                    fontSize: "0.77rem",
                    color: "var(--espresso-600)",
                    marginTop: "0.2rem",
                  }}
                >
                  Awaiting WhatsApp bank slip
                </div>
              </div>

              <div className="admin-kpi-card">
                <div className="admin-kpi-card__label">Confirmed Revenue</div>
                <div className="admin-kpi-card__value">
                  {formatLkr(liveStats.confirmedRevenueLkr)}
                </div>
                <div
                  style={{
                    fontSize: "0.77rem",
                    color: "var(--espresso-600)",
                    marginTop: "0.2rem",
                  }}
                >
                  Across {liveStats.confirmedOrdersCount} paid order(s)
                </div>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                gap: "1.5rem",
              }}
            >
              {/* Stock Attention Card */}
              <div className="admin-panel-card">
                <div
                  style={{
                    padding: "1.1rem 1.25rem",
                    borderBottom: "1px solid var(--ivory-line)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <strong>Low &amp; Sold-Out Stock Attention</strong>
                  <button
                    type="button"
                    style={{
                      fontSize: "0.76rem",
                      fontWeight: 600,
                      color: "var(--gold-700)",
                    }}
                    onClick={() => setActiveTab("products")}
                  >
                    Manage All →
                  </button>
                </div>

                {stockAlertProducts.length === 0 ? (
                  <p
                    style={{
                      padding: "1.5rem",
                      fontSize: "0.88rem",
                      color: "var(--espresso-600)",
                    }}
                  >
                    All catalogue items have healthy stock levels above{" "}
                    {settings.low_stock_threshold}.
                  </p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Status</th>
                          <th>Quick Restock</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stockAlertProducts.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <strong>{p.name}</strong>
                              <div
                                style={{
                                  fontSize: "0.75rem",
                                  color: "var(--espresso-600)",
                                }}
                              >
                                {p.category_name}
                              </div>
                            </td>
                            <td>
                              {p.stock === 0 ? (
                                <span className="status-badge status-badge--danger">
                                  Sold Out (0)
                                </span>
                              ) : (
                                <span className="status-badge status-badge--warn">
                                  Only {p.stock} left
                                </span>
                              )}
                            </td>
                            <td>
                              <div className="qty-stepper">
                                <button
                                  type="button"
                                  disabled={p.stock <= 0}
                                  onClick={() => adjustStock(p, -1)}
                                  aria-label={`Decrease stock for ${p.name}`}
                                >
                                  <Minus size={12} />
                                </button>
                                <span>{p.stock}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustStock(p, 1)}
                                  aria-label={`Increase stock for ${p.name}`}
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Recent Orders Card */}
              <div className="admin-panel-card">
                <div
                  style={{
                    padding: "1.1rem 1.25rem",
                    borderBottom: "1px solid var(--ivory-line)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <strong>Recent Customer Orders</strong>
                  <button
                    type="button"
                    style={{
                      fontSize: "0.76rem",
                      fontWeight: 600,
                      color: "var(--gold-700)",
                    }}
                    onClick={() => setActiveTab("orders")}
                  >
                    View Orders →
                  </button>
                </div>

                {orders.length === 0 ? (
                  <p
                    style={{
                      padding: "1.5rem",
                      fontSize: "0.88rem",
                      color: "var(--espresso-600)",
                    }}
                  >
                    No orders placed yet.
                  </p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Total</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.slice(0, 5).map((o) => (
                          <tr key={o.id}>
                            <td>
                              <strong>{o.order_code}</strong>
                              <div
                                style={{
                                  fontSize: "0.75rem",
                                  color: "var(--espresso-600)",
                                }}
                              >
                                {o.customer_name} • {o.customer_city}
                              </div>
                            </td>
                            <td>{formatLkr(o.total_lkr)}</td>
                            <td>
                              <span
                                className={`status-badge ${
                                  o.status === "pending"
                                    ? "status-badge--warn"
                                    : o.status === "cancelled"
                                      ? "status-badge--danger"
                                      : "status-badge--ok"
                                }`}
                              >
                                {ORDER_STATUS_LABELS[o.status]}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 2: PRODUCTS & STOCK ================= */}
        {activeTab === "products" && (
          <section>
            <div className="admin-page-header">
              <div>
                <h1 className="serif-display" style={{ fontSize: "2.2rem" }}>
                  Products &amp; Stock Manager
                </h1>
                <p style={{ fontSize: "0.88rem", color: "var(--espresso-600)" }}>
                  Add, edit, or remove jewellery pieces, upload multi-photo
                  galleries, and set live stock counts.
                </p>
              </div>
              <button
                type="button"
                className="btn-espresso"
                id="admin-add-product-btn"
                onClick={openAddProductModal}
              >
                <Plus size={15} />
                <span>Add Jewellery Item</span>
              </button>
            </div>

            {/* Filter Toolbar */}
            <div
              className="admin-panel-card"
              style={{
                padding: "1rem 1.2rem",
                marginBottom: "1.25rem",
                display: "flex",
                flexWrap: "wrap",
                gap: "0.75rem",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div className="search-field-wrap" style={{ maxWidth: "320px" }}>
                <Search size={15} />
                <input
                  type="search"
                  id="admin-product-search"
                  className="catalog-input"
                  placeholder="Search items..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
                <select
                  className="catalog-select"
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  aria-label="Filter by category"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  className="catalog-select"
                  value={productStockFilter}
                  onChange={(e) =>
                    setProductStockFilter(
                      e.target.value as "all" | "low" | "out" | "hidden"
                    )
                  }
                  aria-label="Filter by stock status"
                >
                  <option value="all">All Stock States</option>
                  <option value="low">
                    Low Stock (≤ {settings.low_stock_threshold})
                  </option>
                  <option value="out">Sold Out (0)</option>
                  <option value="hidden">Hidden / Drafts</option>
                </select>
              </div>
            </div>

            <div className="admin-panel-card">
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Jewellery Piece</th>
                      <th>Price (LKR)</th>
                      <th>Stock Level</th>
                      <th>Status</th>
                      <th>Visibility</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAdminProducts.map((product) => {
                      const draftVal = stockDrafts[product.id];
                      return (
                        <tr
                          key={product.id}
                          id={`admin-product-row-${product.id}`}
                        >
                          <td>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.85rem",
                              }}
                            >
                              <img
                                src={product.images[0]}
                                alt={product.name}
                                style={{
                                  width: "52px",
                                  height: "52px",
                                  borderRadius: "var(--radius-xs)",
                                  objectFit: "cover",
                                  border: "1px solid var(--ivory-line)",
                                  flexShrink: 0,
                                }}
                              />
                              <div>
                                <div
                                  style={{
                                    fontWeight: 600,
                                    color: "var(--espresso-950)",
                                  }}
                                >
                                  {product.name}
                                </div>
                                <div
                                  style={{
                                    fontSize: "0.76rem",
                                    color: "var(--espresso-600)",
                                  }}
                                >
                                  {product.category_name} •{" "}
                                  {product.images.length} photo(s)
                                </div>
                              </div>
                            </div>
                          </td>

                          <td>
                            <strong>{formatLkr(product.price_lkr)}</strong>
                            {product.compare_at_lkr && (
                              <div className="price-compare">
                                {formatLkr(product.compare_at_lkr)}
                              </div>
                            )}
                          </td>

                          <td>
                            <div
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.4rem",
                              }}
                            >
                              <div className="qty-stepper">
                                <button
                                  type="button"
                                  id={`stock-dec-${product.id}`}
                                  disabled={product.stock <= 0}
                                  onClick={() => adjustStock(product, -1)}
                                  aria-label={`Decrease stock for ${product.name}`}
                                >
                                  <Minus size={12} />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  id={`stock-input-${product.id}`}
                                  aria-label={`Exact stock for ${product.name}`}
                                  value={
                                    draftVal !== undefined
                                      ? draftVal
                                      : String(product.stock)
                                  }
                                  onChange={(e) =>
                                    setStockDrafts((prev) => ({
                                      ...prev,
                                      [product.id]: e.target.value,
                                    }))
                                  }
                                  onBlur={() => commitDirectStockInput(product)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      (e.target as HTMLInputElement).blur();
                                    }
                                  }}
                                  style={{
                                    width: "3.1rem",
                                    textAlign: "center",
                                    border: "none",
                                    background: "transparent",
                                    fontSize: "0.84rem",
                                    fontWeight: 600,
                                  }}
                                />
                                <button
                                  type="button"
                                  id={`stock-inc-${product.id}`}
                                  onClick={() => adjustStock(product, 1)}
                                  aria-label={`Increase stock for ${product.name}`}
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                            </div>
                          </td>

                          <td>
                            {product.stock === 0 ? (
                              <span className="status-badge status-badge--danger">
                                Sold Out
                              </span>
                            ) : product.stock <=
                              settings.low_stock_threshold ? (
                              <span className="status-badge status-badge--warn">
                                Low ({product.stock})
                              </span>
                            ) : (
                              <span className="status-badge status-badge--ok">
                                In Stock
                              </span>
                            )}
                          </td>

                          <td>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.45rem",
                              }}
                            >
                              <button
                                type="button"
                                title={
                                  product.is_published
                                    ? "Published on Storefront (click to hide)"
                                    : "Hidden Draft (click to publish)"
                                }
                                className={`status-badge ${
                                  product.is_published
                                    ? "status-badge--ok"
                                    : "status-badge--neutral"
                                }`}
                                onClick={() =>
                                  patchProductField(
                                    product.id,
                                    { is_published: !product.is_published },
                                    product.is_published
                                      ? `Hidden "${product.name}" from storefront`
                                      : `Published "${product.name}"`
                                  )
                                }
                              >
                                {product.is_published ? (
                                  <>
                                    <Eye size={12} /> Live
                                  </>
                                ) : (
                                  <>
                                    <EyeOff size={12} /> Hidden
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                title="Toggle Signature Featured badge"
                                onClick={() =>
                                  patchProductField(
                                    product.id,
                                    { is_featured: !product.is_featured },
                                    product.is_featured
                                      ? "Removed Signature badge"
                                      : "Marked as Signature piece"
                                  )
                                }
                                style={{
                                  color: product.is_featured
                                    ? "var(--gold-600)"
                                    : "var(--espresso-400)",
                                }}
                              >
                                <Star
                                  size={16}
                                  fill={
                                    product.is_featured
                                      ? "currentColor"
                                      : "none"
                                  }
                                />
                              </button>
                            </div>
                          </td>

                          <td style={{ textAlign: "right" }}>
                            <div
                              style={{
                                display: "inline-flex",
                                gap: "0.45rem",
                              }}
                            >
                              <button
                                type="button"
                                className="btn-outline-ivory"
                                style={{ padding: "0.42rem 0.7rem" }}
                                id={`edit-product-btn-${product.id}`}
                                onClick={() => openEditProductModal(product)}
                              >
                                <Pencil size={13} />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                className="btn-outline-ivory"
                                style={{
                                  padding: "0.42rem 0.65rem",
                                  color: "var(--crimson-600)",
                                }}
                                id={`delete-product-btn-${product.id}`}
                                aria-label={`Delete ${product.name}`}
                                onClick={() => handleDeleteProduct(product)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 3: CATEGORIES ================= */}
        {activeTab === "categories" && (
          <section>
            <div className="admin-page-header">
              <div>
                <h1 className="serif-display" style={{ fontSize: "2.2rem" }}>
                  Jewellery Categories
                </h1>
                <p style={{ fontSize: "0.88rem", color: "var(--espresso-600)" }}>
                  Organize your collections for the lookbook filmstrip and
                  boutique filter tabs.
                </p>
              </div>
            </div>

            {catError && (
              <div
                className="status-badge status-badge--danger"
                style={{
                  marginBottom: "1rem",
                  padding: "0.7rem 1rem",
                  textTransform: "none",
                  fontSize: "0.84rem",
                }}
              >
                {catError}
              </div>
            )}

            <form
              onSubmit={handleCreateCategory}
              className="admin-panel-card"
              style={{
                padding: "1.35rem",
                marginBottom: "1.5rem",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "1rem",
                alignItems: "end",
              }}
            >
              <div className="form-group">
                <label className="form-label" htmlFor="new-cat-name">
                  New Collection Name *
                </label>
                <input
                  id="new-cat-name"
                  className="form-input"
                  required
                  placeholder="e.g., Bridal Sets"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="new-cat-desc">
                  Short Lookbook Description
                </label>
                <input
                  id="new-cat-desc"
                  className="form-input"
                  placeholder="Editorial description shown on collection card..."
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                />
              </div>

              <button
                type="submit"
                id="create-category-btn"
                className="btn-espresso"
                style={{ height: "2.65rem" }}
              >
                <Plus size={15} />
                <span>Add Category</span>
              </button>
            </form>

            <div className="admin-panel-card">
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Collection</th>
                      <th>Description</th>
                      <th>Items</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((cat) => {
                      const isEditing = editingCatId === cat.id;
                      return (
                        <tr key={cat.id}>
                          <td style={{ width: "80px" }}>
                            {isEditing ? (
                              <input
                                type="number"
                                className="form-input"
                                value={editCatOrder}
                                onChange={(e) =>
                                  setEditCatOrder(e.target.value)
                                }
                              />
                            ) : (
                              cat.sort_order
                            )}
                          </td>
                          <td>
                            {isEditing ? (
                              <input
                                className="form-input"
                                value={editCatName}
                                onChange={(e) => setEditCatName(e.target.value)}
                              />
                            ) : (
                              <strong>{cat.name}</strong>
                            )}
                          </td>
                          <td>
                            {isEditing ? (
                              <input
                                className="form-input"
                                value={editCatDesc}
                                onChange={(e) => setEditCatDesc(e.target.value)}
                              />
                            ) : (
                              <span style={{ color: "var(--espresso-600)" }}>
                                {cat.description}
                              </span>
                            )}
                          </td>
                          <td>{cat.product_count ?? 0}</td>
                          <td style={{ textAlign: "right" }}>
                            {isEditing ? (
                              <div
                                style={{
                                  display: "inline-flex",
                                  gap: "0.4rem",
                                }}
                              >
                                <button
                                  type="button"
                                  className="btn-espresso"
                                  style={{ padding: "0.4rem 0.75rem" }}
                                  onClick={() => handleSaveCategoryEdit(cat.id)}
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  className="btn-outline-ivory"
                                  style={{ padding: "0.4rem 0.75rem" }}
                                  onClick={() => setEditingCatId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div
                                style={{
                                  display: "inline-flex",
                                  gap: "0.4rem",
                                }}
                              >
                                <button
                                  type="button"
                                  className="btn-outline-ivory"
                                  style={{ padding: "0.4rem 0.7rem" }}
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditCatName(cat.name);
                                    setEditCatDesc(cat.description);
                                    setEditCatOrder(String(cat.sort_order));
                                  }}
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-outline-ivory"
                                  style={{
                                    padding: "0.4rem 0.65rem",
                                    color: "var(--crimson-600)",
                                  }}
                                  onClick={() => handleDeleteCategory(cat)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 4: ORDERS & STOCK DEDUCTION ================= */}
        {activeTab === "orders" && (
          <section>
            <div className="admin-page-header">
              <div>
                <h1 className="serif-display" style={{ fontSize: "2.2rem" }}>
                  Customer Orders
                </h1>
                <p style={{ fontSize: "0.88rem", color: "var(--espresso-600)" }}>
                  Stock is deducted automatically only when you mark an order{" "}
                  <strong>Paid / Confirmed</strong>, and restored if marked{" "}
                  <strong>Cancelled</strong>.
                </p>
              </div>
            </div>

            <div
              className="category-tabs"
              style={{ marginBottom: "1.4rem" }}
            >
              {(
                [
                  ["all", "All Orders"],
                  ["pending", "Pending Payment"],
                  ["confirmed", "Paid / Confirmed"],
                  ["dispatched", "Dispatched"],
                  ["completed", "Completed"],
                  ["cancelled", "Cancelled"],
                ] as const
              ).map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  className={`category-tab ${
                    orderFilter === key ? "category-tab--active" : ""
                  }`}
                  onClick={() => setOrderFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1.1rem",
              }}
            >
              {filteredOrders.length === 0 ? (
                <div
                  className="admin-panel-card"
                  style={{ padding: "2.5rem", textAlign: "center" }}
                >
                  No orders in this status view.
                </div>
              ) : (
                filteredOrders.map((order) => (
                  <article
                    key={order.id}
                    className="admin-panel-card"
                    id={`admin-order-card-${order.order_code}`}
                    style={{ padding: "1.35rem 1.5rem" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        gap: "1rem",
                        paddingBottom: "1rem",
                        borderBottom: "1px solid var(--ivory-line)",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: "0.6rem",
                          }}
                        >
                          <strong style={{ fontSize: "1.08rem" }}>
                            {order.order_code}
                          </strong>
                          <span
                            className={`status-badge ${
                              order.status === "pending"
                                ? "status-badge--warn"
                                : order.status === "cancelled"
                                  ? "status-badge--danger"
                                  : "status-badge--ok"
                            }`}
                          >
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                          <span
                            className={`status-badge ${
                              order.stock_deducted
                                ? "status-badge--ok"
                                : "status-badge--neutral"
                            }`}
                          >
                            {order.stock_deducted
                              ? "Stock Deducted"
                              : "Stock Not Yet Deducted"}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: "0.82rem",
                            color: "var(--espresso-600)",
                            marginTop: "0.25rem",
                          }}
                        >
                          {order.customer_name} • {order.customer_phone} •{" "}
                          {order.customer_address}, {order.customer_city}
                        </div>
                        {order.customer_note && (
                          <div
                            style={{
                              fontSize: "0.81rem",
                              color: "var(--gold-700)",
                              marginTop: "0.25rem",
                            }}
                          >
                            <strong>Customer Note:</strong>{" "}
                            {order.customer_note}
                          </div>
                        )}
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "1.15rem", fontWeight: 700 }}>
                          {formatLkr(order.total_lkr)}
                        </div>
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--espresso-600)",
                          }}
                        >
                          Subtotal {formatLkr(order.subtotal_lkr)} +{" "}
                          {order.shipping_lkr === 0
                            ? "Free Courier"
                            : `${formatLkr(order.shipping_lkr)} Courier`}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        paddingBlock: "0.9rem",
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.5rem",
                      }}
                    >
                      {order.items.map((item, i) => (
                        <div
                          key={order.id + "-" + i}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            fontSize: "0.86rem",
                          }}
                        >
                          <span>
                            {item.name} × <strong>{item.quantity}</strong>
                          </span>
                          <span>
                            {formatLkr(item.priceLkr * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        paddingTop: "0.95rem",
                        borderTop: "1px solid var(--ivory-line)",
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.75rem",
                      }}
                    >
                      <a
                        href={buildAdminCustomerWhatsAppUrl(order)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-outline-ivory"
                      >
                        <MessageCircle size={14} />
                        <span>Message {order.customer_name} on WhatsApp</span>
                      </a>

                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          gap: "0.55rem",
                        }}
                      >
                        {order.status === "pending" && (
                          <button
                            type="button"
                            className="btn-espresso"
                            id={`confirm-order-btn-${order.order_code}`}
                            onClick={() =>
                              handleOrderStatusChange(order, "confirmed")
                            }
                          >
                            <Check size={14} />
                            <span>Mark Paid / Confirmed (Deduct Stock)</span>
                          </button>
                        )}

                        <select
                          aria-label={`Change status for ${order.order_code}`}
                          className="catalog-select"
                          value={order.status}
                          onChange={(e) =>
                            handleOrderStatusChange(
                              order,
                              e.target.value as OrderStatus
                            )
                          }
                        >
                          <option value="pending">Pending Payment</option>
                          <option value="confirmed">Paid / Confirmed</option>
                          <option value="dispatched">Dispatched</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        )}

        {/* ================= TAB 5: STORE SETTINGS ================= */}
        {activeTab === "settings" && (
          <section>
            <div className="admin-page-header">
              <div>
                <h1 className="serif-display" style={{ fontSize: "2.2rem" }}>
                  Store Settings &amp; Security
                </h1>
                <p style={{ fontSize: "0.88rem", color: "var(--espresso-600)" }}>
                  Configure WhatsApp ordering, Sri Lanka courier fees, bank
                  transfer details, and admin login credentials.
                </p>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                gap: "1.75rem",
              }}
            >
              <form
                onSubmit={handleSaveSettings}
                className="admin-panel-card"
                style={{
                  padding: "1.6rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1.25rem",
                }}
              >
                <h2 className="serif-display" style={{ fontSize: "1.55rem" }}>
                  Boutique, Courier &amp; Bank Transfer Configuration
                </h2>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                    gap: "1rem",
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">Store Name</label>
                    <input
                      className="form-input"
                      value={settingsForm.store_name}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          store_name: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Tagline</label>
                    <input
                      className="form-input"
                      value={settingsForm.tagline}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          tagline: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Location</label>
                    <input
                      className="form-input"
                      value={settingsForm.location}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          location: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      WhatsApp Ordering Number
                    </label>
                    <input
                      className="form-input"
                      value={settingsForm.whatsapp_number}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          whatsapp_number: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Flat Island-Wide Courier Fee (LKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      value={settingsForm.shipping_fee_lkr}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          shipping_fee_lkr: Number(e.target.value),
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Free Shipping Threshold (LKR, 0 to disable)
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      value={settingsForm.free_shipping_threshold_lkr}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          free_shipping_threshold_lkr: Number(e.target.value),
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Low-Stock Badge Threshold (Units)
                    </label>
                    <input
                      type="number"
                      min={1}
                      className="form-input"
                      value={settingsForm.low_stock_threshold}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          low_stock_threshold: Number(e.target.value),
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">TikTok Handle</label>
                    <input
                      className="form-input"
                      value={settingsForm.tiktok_handle}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          tiktok_handle: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Bank Name</label>
                    <input
                      className="form-input"
                      value={settingsForm.bank_name}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bank_name: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Bank Account Name</label>
                    <input
                      className="form-input"
                      value={settingsForm.bank_account_name}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bank_account_name: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Bank Account Number</label>
                    <input
                      className="form-input"
                      value={settingsForm.bank_account_number}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bank_account_number: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Bank Branch</label>
                    <input
                      className="form-input"
                      value={settingsForm.bank_branch}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          bank_branch: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Top Announcement Bar Text</label>
                  <input
                    className="form-input"
                    value={settingsForm.announcement_text}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        announcement_text: e.target.value,
                      })
                    }
                  />
                </div>

                <div>
                  <button
                    type="submit"
                    id="save-store-settings-btn"
                    className="btn-espresso"
                    disabled={savingSettings}
                  >
                    {savingSettings ? "Saving..." : "Save Store Settings"}
                  </button>
                </div>
              </form>

              {/* Admin Login Credentials Card */}
              <form
                onSubmit={handleSaveCredentials}
                className="admin-panel-card"
                style={{
                  padding: "1.6rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1.1rem",
                }}
              >
                <h2 className="serif-display" style={{ fontSize: "1.55rem" }}>
                  Admin Login Credentials
                </h2>

                {credMessage && (
                  <div
                    className={`status-badge ${
                      credMessage.type === "ok"
                        ? "status-badge--ok"
                        : "status-badge--danger"
                    }`}
                    style={{
                      padding: "0.65rem 0.9rem",
                      textTransform: "none",
                      fontSize: "0.84rem",
                    }}
                  >
                    {credMessage.text}
                  </div>
                )}

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "1rem",
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">Admin Email / Username</label>
                    <input
                      className="form-input"
                      required
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Current Password (Required) *
                    </label>
                    <input
                      type="password"
                      className="form-input"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      New Password (min 6 chars)
                    </label>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="Leave blank to keep current password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <button type="submit" className="btn-outline-ivory">
                    Update Admin Credentials
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}
      </main>

      {/* ================= ADD / EDIT PRODUCT MODAL ================= */}
      {productModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setProductModalOpen(false)}
        >
          <div
            className="admin-panel-card"
            role="dialog"
            aria-modal="true"
            aria-label={
              productForm.id ? "Edit Jewellery Item" : "Add Jewellery Item"
            }
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(740px, 100%)",
              maxHeight: "92vh",
              overflowY: "auto",
              padding: "1.75rem",
              backgroundColor: "var(--ivory-50)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "1.25rem",
              }}
            >
              <h2 className="serif-display" style={{ fontSize: "1.8rem" }}>
                {productForm.id
                  ? "Edit Jewellery Piece"
                  : "Add New Jewellery Piece"}
              </h2>
              <button
                type="button"
                className="dialog-close-btn"
                style={{ position: "static" }}
                onClick={() => setProductModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {productFormError && (
              <div
                className="status-badge status-badge--danger"
                style={{
                  marginBottom: "1rem",
                  padding: "0.7rem 0.95rem",
                  textTransform: "none",
                  fontSize: "0.84rem",
                }}
              >
                {productFormError}
              </div>
            )}

            <form
              onSubmit={handleSaveProduct}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1.1rem",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "1rem",
                }}
              >
                <div className="form-group">
                  <label className="form-label" htmlFor="prod-form-name">
                    Jewellery Name *
                  </label>
                  <input
                    id="prod-form-name"
                    className="form-input"
                    required
                    placeholder="e.g., Sigiriya Lotus Gold Pendant"
                    value={productForm.name}
                    onChange={(e) =>
                      setProductForm({ ...productForm, name: e.target.value })
                    }
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="prod-form-cat">
                    Collection Category *
                  </label>
                  <select
                    id="prod-form-cat"
                    className="form-select"
                    value={productForm.category_id}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        category_id: Number(e.target.value),
                      })
                    }
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="prod-form-price">
                    Price (LKR) *
                  </label>
                  <input
                    id="prod-form-price"
                    type="number"
                    min={0}
                    required
                    className="form-input"
                    value={productForm.price_lkr}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        price_lkr: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="prod-form-compare">
                    Compare-At Price (LKR, Optional)
                  </label>
                  <input
                    id="prod-form-compare"
                    type="number"
                    min={0}
                    className="form-input"
                    placeholder="Optional original price"
                    value={productForm.compare_at_lkr}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        compare_at_lkr: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="prod-form-stock">
                    Stock Level (Units) *
                  </label>
                  <input
                    id="prod-form-stock"
                    type="number"
                    min={0}
                    required
                    className="form-input"
                    value={productForm.stock}
                    onChange={(e) =>
                      setProductForm({ ...productForm, stock: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* MULTI-IMAGE DRAG & DROP UPLOAD */}
              <div className="form-group">
                <label className="form-label">
                  Product Photographs (Drag &amp; Drop Multiple Images)
                </label>
                <div
                  className={`upload-dropzone ${
                    dragActive ? "upload-dropzone--active" : ""
                  }`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    if (e.dataTransfer.files) {
                      handleUploadFiles(e.dataTransfer.files);
                    }
                  }}
                >
                  <Upload
                    size={22}
                    style={{
                      marginInline: "auto",
                      marginBottom: "0.45rem",
                      color: "var(--gold-600)",
                    }}
                  />
                  <div style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                    {uploadingImages
                      ? "Uploading photographs..."
                      : "Click or drag & drop JPG, PNG, WebP, or AVIF photos"}
                  </div>
                  <div
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--espresso-600)",
                      marginTop: "0.2rem",
                    }}
                  >
                    First image is used as the primary boutique cover; second
                    image crossfades on hover.
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files) {
                        handleUploadFiles(e.target.files);
                        e.target.value = "";
                      }
                    }}
                  />
                </div>

                {/* Optional direct URL addition */}
                <div
                  style={{
                    display: "flex",
                    gap: "0.5rem",
                    marginTop: "0.55rem",
                  }}
                >
                  <input
                    className="form-input"
                    placeholder="Or paste an image path / URL (e.g., /images/products/pearl-drop-necklace.jpg)"
                    value={manualImageUrl}
                    onChange={(e) => setManualImageUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-outline-ivory"
                    onClick={() => {
                      if (!manualImageUrl.trim()) return;
                      setProductForm((prev) => ({
                        ...prev,
                        images: [...prev.images, manualImageUrl.trim()],
                      }));
                      setManualImageUrl("");
                    }}
                  >
                    Add Photo
                  </button>
                </div>

                {productForm.images.length > 0 && (
                  <div className="uploaded-images-grid">
                    {productForm.images.map((imgUrl, idx) => (
                      <div key={imgUrl + idx} className="uploaded-thumb-card">
                        <img src={imgUrl} alt={`Gallery ${idx + 1}`} />
                        <div className="uploaded-thumb-actions">
                          <div style={{ display: "flex", gap: "4px" }}>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveFormImage(idx, -1)}
                              title="Move earlier"
                            >
                              <ArrowLeft size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === productForm.images.length - 1}
                              onClick={() => moveFormImage(idx, 1)}
                              title="Move later"
                            >
                              <ArrowRight size={12} />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFormImage(idx)}
                            title="Remove image"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="prod-form-short">
                  Short Card Summary
                </label>
                <input
                  id="prod-form-short"
                  className="form-input"
                  placeholder="One-sentence summary displayed on product card..."
                  value={productForm.short_description}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      short_description: e.target.value,
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="prod-form-desc">
                  Detailed Quick-View Story
                </label>
                <textarea
                  id="prod-form-desc"
                  className="form-textarea"
                  rows={3}
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      description: e.target.value,
                    })
                  }
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                  gap: "1rem",
                }}
              >
                <div className="form-group">
                  <label className="form-label">Material &amp; Finish</label>
                  <input
                    className="form-input"
                    value={productForm.material}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        material: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Care Instructions</label>
                  <input
                    className="form-input"
                    value={productForm.care_instructions}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        care_instructions: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "1.5rem",
                  paddingBlock: "0.35rem",
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    fontSize: "0.86rem",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={productForm.is_published}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        is_published: e.target.checked,
                      })
                    }
                  />
                  <span>Published on Storefront</span>
                </label>

                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    fontSize: "0.86rem",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={productForm.is_featured}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        is_featured: e.target.checked,
                      })
                    }
                  />
                  <span>Mark as Signature / Featured Piece</span>
                </label>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "0.75rem",
                  paddingTop: "0.75rem",
                  borderTop: "1px solid var(--ivory-line)",
                }}
              >
                <button
                  type="button"
                  className="btn-outline-ivory"
                  onClick={() => setProductModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="save-product-modal-btn"
                  className="btn-espresso"
                  disabled={savingProduct}
                >
                  {savingProduct
                    ? "Saving..."
                    : productForm.id
                      ? "Save Changes"
                      : "Create Jewellery Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= INSUFFICIENT STOCK CONFIRMATION DIALOG ================= */}
      {shortfallPrompt && (
        <div
          className="modal-backdrop"
          onClick={() => setShortfallPrompt(null)}
        >
          <div
            className="admin-panel-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(480px, 100%)",
              padding: "1.65rem",
              backgroundColor: "var(--ivory-50)",
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", color: "var(--amber-600)" }}>
              <AlertTriangle size={20} />
              <strong>Stock Shortfall Detected</strong>
            </div>

            <p style={{ fontSize: "0.88rem", color: "var(--espresso-800)" }}>
              Confirming order{" "}
              <strong>{shortfallPrompt.order.order_code}</strong> exceeds your
              current recorded stock for:
            </p>

            <ul
              style={{
                paddingLeft: "1.2rem",
                fontSize: "0.85rem",
                color: "var(--crimson-600)",
              }}
            >
              {shortfallPrompt.shortfalls.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ul>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "0.65rem",
                paddingTop: "0.5rem",
              }}
            >
              <button
                type="button"
                className="btn-outline-ivory"
                onClick={() => setShortfallPrompt(null)}
              >
                Cancel &amp; Restock First
              </button>
              <button
                type="button"
                className="btn-espresso"
                onClick={() =>
                  handleOrderStatusChange(
                    shortfallPrompt.order,
                    shortfallPrompt.targetStatus,
                    true
                  )
                }
              >
                Force Confirm &amp; Set Stock to 0
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="toast-banner">
          <Check size={15} style={{ color: "var(--gold-400)" }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
