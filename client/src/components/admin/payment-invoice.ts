import { DEFAULT_DISPATCH_BUFFER_DAYS, INVOICE_PAYMENT_PLACEHOLDER, invoiceDueHtml, type InvoiceTerms } from "@shared/invoice-terms";
import { INVOICE_LOGO_HTML } from "@shared/branding";
import type { Order, OrderItem } from "@shared/schema";

const businessEmail = "order@stitchhandmade.shop";
const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const date = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: "Australia/Sydney" });

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function invoiceShippingAddress(address: string): string {
  const [first, second] = address.split(",", 2);
  if (!second || !/^\s*\d/.test(first)) return address;

  const normalizeStreet = (line: string) => line.trim().toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s+ave\.?$/, " avenue");

  return normalizeStreet(first) === normalizeStreet(second)
    ? address.slice(first.length + 1).trimStart()
    : address;
}

const makingTimePattern = /^(\d+(?:\.\d+)?)(?:(?:\s*(days?|business days?|working days?|weeks?))?\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?))?\s*(days?|business days?|working days?|weeks?)$/i;

function dispatchEstimate(items: OrderItem[], bufferDays: number): string {
  let earliest = bufferDays;
  let latest = bufferDays;
  for (const item of items) {
    const match = item.timeToMake?.trim().match(makingTimePattern);
    if (!match) return "To be confirmed";
    const [, first, firstUnit, last, lastUnit] = match;
    const toBusinessDays = (amount: string, unit: string) => Number(amount) * (/^week/i.test(unit) ? 5 : 1);
    const minimum = toBusinessDays(first, firstUnit ?? lastUnit);
    const maximum = toBusinessDays(last ?? first, lastUnit);
    if (minimum > maximum) return "To be confirmed";
    earliest += minimum * item.quantity;
    latest += maximum * item.quantity;
  }
  earliest = Math.ceil(earliest);
  latest = Math.ceil(latest);
  if (!Number.isSafeInteger(latest)) return "To be confirmed";
  const days = earliest === latest ? earliest : `${earliest}–${latest}`;
  return `${days} business days after payment is received`;
}

export type InvoiceDraft = { orderId: string; to: string; invoiceNumber: string; html: string };

export function parseInvoicePaymentDetails(paymentDetails?: string) {
  const paymentLines = (paymentDetails ?? "").split(/\s*(BSB|(?:Acct|Account)(?:\s+(?:number|name))?)\s*:\s*/i);
  const bankDetails = new Map<string, string>();
  for (let index = 1; index < paymentLines.length; index += 2) {
    const label = paymentLines[index].toLowerCase();
    const field = label === "bsb" ? "BSB" : label.endsWith("name") ? "Acct Name" : "Acct number";
    bankDetails.set(field, paymentLines[index + 1].trim());
  }
  return { bankDetails, extra: paymentLines[0].trim() };
}

export function createInvoiceDraft(order: Order, items: OrderItem[], { days, paymentDetails, accountName, invoiceNumber, dispatchBufferDays = DEFAULT_DISPATCH_BUFFER_DAYS }: InvoiceTerms & { invoiceNumber: string }): InvoiceDraft {
  let subtotal = 0;
  const rows = items.map((item) => {
    const unitPrice = item.unitPrice ?? item.priceAtTime ?? 0;
    const amount = unitPrice * item.quantity;
    subtotal += amount;
    const options = (item.options ?? []).map(({ name, choice }) => `${name}: ${choice}`).join(", ");
    const name = escapeHtml(item.productName || "Item");
    return `<tr><td>${name}${options ? ` (${escapeHtml(options)})` : ""}</td><td align="center" style="text-align:center">${item.quantity}</td><td>${money.format(unitPrice / 100)}</td><td>${money.format(amount / 100)}</td></tr>`;
  }).join("");
  const shipping = order.shippingAmount ?? order.totalAmount - subtotal;
  const address = escapeHtml(invoiceShippingAddress(order.address)).replace(/\r?\n/g, "<br>");
  const { bankDetails, extra } = parseInvoicePaymentDetails(paymentDetails);
  if (accountName !== undefined) bankDetails.set("Acct Name", accountName);
  const paymentInstructions = [
    ...["BSB", "Acct number", "Acct Name"].map(
      (field) => `${field}: ${bankDetails.get(field) || INVOICE_PAYMENT_PLACEHOLDER}`,
    ),
    extra,
  ].filter(Boolean).map((line) => escapeHtml(line).replace(/\r?\n/g, "<br>")).join("<br>");
  const postcode = order.shippingPostcode ? `<br>Postcode ${escapeHtml(order.shippingPostcode)}` : "";

  return {
    orderId: order.id,
    to: order.email,
    invoiceNumber,
    html: `${INVOICE_LOGO_HTML}
<h2>STITCH — Payment Invoice</h2>
<p><strong>Invoice number</strong> ${escapeHtml(invoiceNumber)}<br>
<strong>Order date</strong> ${date.format(new Date(order.createdAt))}<br>
<strong>Payment due</strong> ${invoiceDueHtml(days)}</p>
<p><strong>From</strong><br>STITCH<br>${businessEmail}</p>
<p><strong>Bill to</strong><br>${escapeHtml(order.name)}<br>${escapeHtml(order.email)}</p>
<p><strong>Ship to</strong><br>${address}${postcode}</p>
<p><strong>Estimated dispatch</strong> ${dispatchEstimate(items, dispatchBufferDays)}</p>
<table cellpadding="6" cellspacing="0" border="1">
<thead><tr><th>Item</th><th>Quantity</th><th>Unit price (AUD)</th><th>Amount (AUD)</th></tr></thead>
<tbody>${rows}
<tr><th colspan="3" align="left">Subtotal</th><td>${money.format(subtotal / 100)}</td></tr>
<tr><th colspan="3" align="left">Shipping</th><td>${shipping === 0 ? "Free" : money.format(shipping / 100)}</td></tr>
<tr><th colspan="3" align="left">Total due</th><td><strong>${money.format(order.totalAmount / 100)}</strong></td></tr>
</tbody></table>
<h3>How to pay</h3>
<p><strong>Payment details</strong><br>
${paymentInstructions}<br>
<strong>Payment reference</strong> ${escapeHtml(invoiceNumber)}</p>
<p>We’ll begin making your order once payment has been received. If you have any questions, reply to this email.</p>
<p>Thank you for shopping with STITCH!</p>`,
  };
}
