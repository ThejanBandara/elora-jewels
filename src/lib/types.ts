export type OrderStatus =
  | "pending"
  | "confirmed"
  | "dispatched"
  | "completed"
  | "cancelled";

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  product_count?: number;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  price_lkr: number;
  compare_at_lkr: number | null;
  stock: number;
  images: string[];
  short_description: string;
  description: string;
  material: string;
  care_instructions: string;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  productId: number;
  name: string;
  priceLkr: number;
  quantity: number;
  image: string;
}

export interface Order {
  id: number;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  customer_city: string;
  customer_note: string;
  items: OrderItem[];
  subtotal_lkr: number;
  shipping_lkr: number;
  total_lkr: number;
  status: OrderStatus;
  stock_deducted: boolean;
  created_at: string;
  updated_at: string;
}

export interface StoreSettings {
  store_name: string;
  tagline: string;
  location: string;
  whatsapp_number: string;
  tiktok_handle: string;
  tiktok_url: string;
  tiktok_followers: string;
  tiktok_likes: string;
  shipping_fee_lkr: number;
  free_shipping_threshold_lkr: number;
  low_stock_threshold: number;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_branch: string;
  announcement_text: string;
}

export interface AdminOverviewStats {
  totalProducts: number;
  publishedProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
  pendingOrdersCount: number;
  confirmedOrdersCount: number;
  confirmedRevenueLkr: number;
}
