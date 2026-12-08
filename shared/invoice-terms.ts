import type { OrderItem } from "./schema";
import { z } from "zod";

export const INVOICE_PAYMENT_PLACEHOLDER = "[Add payment details]";
export const DEFAULT_INVOICE_TERMS_DAYS = 14;
export const DEFAULT_DISPATCH_BUFFER_DAYS = 4;
export const invoiceTermsSchema = z.object({
  days: z.number().int().min(0).max(365),
  dispatchBufferDays: z.number().int().min(0).max(365).optional(),
  accountName: z.string().trim().max(200).regex(/^[^\r\n]*$/, "Use a single line for the account name.").optional(),
  paymentDetails: z.string().trim().max(1000, "Use at most 1,000 characters for payment details.").optional(),
});
export type InvoiceTerms = z.infer<typeof invoiceTermsSchema>;
export const invoiceNumberSchema = z.string().regex(/^\d{6}$/);
export const invoiceDraftSettingsSchema = invoiceTermsSchema.extend({ invoiceNumber: invoiceNumberSchema, savedHtml: z.string().optional() });

const sydneyDate = new Intl.DateTimeFormat("en-AU", {
  day: "numeric", month: "numeric", year: "numeric", timeZone: "Australia/Sydney",
});
const dueDate = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium", timeZone: "UTC",
});

export function invoicePaymentDue(days: number, sentAt = new Date()): string {
  const parts = Object.fromEntries(sydneyDate.formatToParts(sentAt).map(({ type, value }) => [type, value]));
  return dueDate.format(new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + days)));
}

export function invoiceDueHtml(days: number): string {
  return `<span data-invoice-due="true">${invoicePaymentDue(days)}</span>`;
}

const makingTimePattern = /^(\d+(?:\.\d+)?)(?:(?:\s*(days?|business days?|working days?|weeks?))?\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?))?\s*(days?|business days?|working days?|weeks?)$/i;

export function dispatchEstimate(items: OrderItem[], bufferDays = DEFAULT_DISPATCH_BUFFER_DAYS): string {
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
