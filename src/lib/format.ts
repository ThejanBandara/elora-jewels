import type { Order, StoreSettings } from "./types";

export function formatLkr(amount: number): string {
  const rounded = Math.round(amount || 0);
  return `Rs. ${rounded.toLocaleString("en-LK")}`;
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "94773588826";
  if (digits.startsWith("94") && digits.length >= 11) {
    return digits;
  }
  if (digits.startsWith("0") && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  if (digits.length === 9) {
    return `94${digits}`;
  }
  return digits;
}

export function formatDisplayPhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  if (digits.startsWith("94") && digits.length === 11) {
    return `0${digits.slice(2, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return raw;
}

export function buildOrderWhatsAppUrl(
  order: Order,
  settings: StoreSettings
): string {
  const waPhone = normalizeWhatsAppNumber(settings.whatsapp_number);
  const itemLines = order.items
    .map(
      (item) =>
        `• ${item.name} × ${item.quantity} — ${formatLkr(
          item.priceLkr * item.quantity
        )}`
    )
    .join("\n");

  const lines = [
    `✨ *New Order — ${settings.store_name}* ✨`,
    `Order Ref: *${order.order_code}*`,
    ``,
    `*Items:*`,
    itemLines,
    ``,
    `Subtotal: ${formatLkr(order.subtotal_lkr)}`,
    `Courier Delivery: ${
      order.shipping_lkr === 0 ? "Complimentary" : formatLkr(order.shipping_lkr)
    }`,
    `*Total Payable: ${formatLkr(order.total_lkr)}*`,
    ``,
    `*Delivery Details:*`,
    `Name: ${order.customer_name}`,
    `Phone: ${order.customer_phone}`,
    `Address: ${order.customer_address}, ${order.customer_city}`,
    ...(order.customer_note ? [`Note: ${order.customer_note}`] : []),
    ``,
    `💳 *Payment Method:* Bank Transfer (${settings.bank_name} • ${settings.bank_account_number})`,
    `I will attach my bank transfer slip below to confirm this order.`,
  ];

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildProductInquiryWhatsAppUrl(
  productName: string,
  priceLkr: number,
  whatsappNumber: string,
  isSoldOut = false
): string {
  const waPhone = normalizeWhatsAppNumber(whatsappNumber);
  const message = isSoldOut
    ? `Hi Elora Jewels! ✨ I'd love to inquire about restock / pre-ordering *${productName}* (${formatLkr(
        priceLkr
      )}). Could you let me know when it will be available?`
    : `Hi Elora Jewels! ✨ I'm interested in *${productName}* (${formatLkr(
        priceLkr
      )}). Could you share more details?`;
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

export function buildAdminCustomerWhatsAppUrl(order: Order): string {
  const customerPhone = normalizeWhatsAppNumber(order.customer_phone);
  const statusMessages: Record<string, string> = {
    pending: `Hi ${order.customer_name}, thank you for your Elora Jewels order *${order.order_code}* (${formatLkr(
      order.total_lkr
    )}). Please share your bank transfer receipt here so we can confirm and pack your jewellery! ✨`,
    confirmed: `Hi ${order.customer_name}! ✨ Your bank transfer for Elora Jewels order *${order.order_code}* is confirmed. We are preparing your pieces for courier dispatch from Eppawala.`,
    dispatched: `Hi ${order.customer_name}! ✨ Your Elora Jewels order *${order.order_code}* has been handed over to our island-wide courier and is on its way to ${order.customer_city}.`,
    completed: `Hi ${order.customer_name}! ✨ Thank you for shopping with Elora Jewels (${order.order_code}). We hope you adore your new jewellery!`,
    cancelled: `Hi ${order.customer_name}, regarding your Elora Jewels order *${order.order_code}*: this order has been marked cancelled. Let us know if you need assistance placing a new order.`,
  };

  const text = statusMessages[order.status] || statusMessages.pending;
  return `https://wa.me/${customerPhone}?text=${encodeURIComponent(text)}`;
}
