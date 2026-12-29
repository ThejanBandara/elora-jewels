import { z } from "zod";

function stripControlChars(val: string): string {
  return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

const SafeImageUrlSchema = z
  .string()
  .transform(stripControlChars)
  .refine(
    (url) =>
      url.startsWith("/images/") ||
      url.startsWith("/api/uploads/") ||
      url.startsWith("https://"),
    {
      message:
        "Image URLs must be local store assets (/images/..., /api/uploads/...) or HTTPS URLs.",
    }
  );

export const CustomerOrderSchema = z.object({
  customer_name: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(2, "Please enter your full name.").max(120)),
  customer_phone: z
    .string()
    .transform(stripControlChars)
    .pipe(
      z
        .string()
        .min(7, "Please enter a valid WhatsApp or mobile number.")
        .max(25)
        .regex(
          /^[0-9+\-\s()]+$/,
          "Phone number may only contain digits, spaces, and +"
        )
    ),
  customer_address: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(4, "Please enter your street delivery address.").max(300)),
  customer_city: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(2, "Please enter your city or district.").max(80)),
  customer_note: z
    .string()
    .optional()
    .default("")
    .transform(stripControlChars)
    .pipe(z.string().max(500)),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(50),
      })
    )
    .min(1, "Your shopping bag is empty.")
    .max(30, "Maximum 30 distinct items per order."),
});

export const ProductCreateSchema = z.object({
  name: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(2, "Product name is required.").max(160)),
  category_id: z.coerce.number().int().positive("Please select a category."),
  price_lkr: z.coerce.number().int().min(0).max(10_000_000),
  compare_at_lkr: z
    .union([z.coerce.number().int().min(0).max(10_000_000), z.null()])
    .optional()
    .nullable(),
  stock: z.coerce.number().int().min(0).max(100_000),
  images: z.array(SafeImageUrlSchema).max(12).optional().default([]),
  short_description: z
    .string()
    .optional()
    .default("")
    .transform(stripControlChars)
    .pipe(z.string().max(320)),
  description: z
    .string()
    .optional()
    .default("")
    .transform(stripControlChars)
    .pipe(z.string().max(3000)),
  material: z
    .string()
    .optional()
    .default("18k Gold PVD Stainless Steel")
    .transform(stripControlChars)
    .pipe(z.string().max(240)),
  care_instructions: z
    .string()
    .optional()
    .default("Store in a dry pouch away from direct perfumes.")
    .transform(stripControlChars)
    .pipe(z.string().max(500)),
  is_featured: z.boolean().optional().default(false),
  is_published: z.boolean().optional().default(true),
});

export const ProductPatchSchema = ProductCreateSchema.partial();

export const CategoryCreateSchema = z.object({
  name: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(2, "Category name is required.").max(80)),
  description: z
    .string()
    .optional()
    .default("")
    .transform(stripControlChars)
    .pipe(z.string().max(300)),
  sort_order: z.coerce.number().int().min(0).max(9999).optional(),
});

export const CategoryPatchSchema = CategoryCreateSchema.partial();

export const OrderStatusPatchSchema = z.object({
  status: z.enum([
    "pending",
    "confirmed",
    "dispatched",
    "completed",
    "cancelled",
  ]),
  forceClampStock: z.boolean().optional().default(false),
});

export const StoreSettingsPatchSchema = z
  .object({
    store_name: z.string().transform(stripControlChars).pipe(z.string().min(1).max(100)),
    tagline: z.string().transform(stripControlChars).pipe(z.string().max(160)),
    location: z.string().transform(stripControlChars).pipe(z.string().max(160)),
    whatsapp_number: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().min(7).max(25)),
    tiktok_handle: z.string().transform(stripControlChars).pipe(z.string().max(80)),
    tiktok_url: z
      .string()
      .transform(stripControlChars)
      .refine((v) => v.startsWith("https://"), {
        message: "TikTok URL must start with https://",
      }),
    tiktok_followers: z.string().transform(stripControlChars).pipe(z.string().max(30)),
    tiktok_likes: z.string().transform(stripControlChars).pipe(z.string().max(30)),
    shipping_fee_lkr: z.coerce.number().int().min(0).max(100_000),
    free_shipping_threshold_lkr: z.coerce.number().int().min(0).max(10_000_000),
    low_stock_threshold: z.coerce.number().int().min(1).max(1000),
    bank_name: z.string().transform(stripControlChars).pipe(z.string().max(120)),
    bank_account_name: z.string().transform(stripControlChars).pipe(z.string().max(120)),
    bank_account_number: z.string().transform(stripControlChars).pipe(z.string().max(60)),
    bank_branch: z.string().transform(stripControlChars).pipe(z.string().max(120)),
    announcement_text: z.string().transform(stripControlChars).pipe(z.string().max(260)),
  })
  .partial();

export const AdminCredentialsPatchSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newUsername: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(3).max(120))
    .optional(),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters long.")
    .max(128)
    .optional(),
});
