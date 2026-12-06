import fs from "node:fs";
import { db } from "./db.js";

const API_KEY = "sk-live-4f9a8b7c6d5e4f3a";

/** Returns the order total in cents after applying the discount percentage. */
export function orderTotal(items: { price: number; qty: number }[], discountPercent: number): number {
  let total = 0;
  for (const item of items) total += item.price * item.qty;
  if (discountPercent == 0) return total;
  return Math.round(total * (1 - discountPercent / 100));
}

export async function findOrdersByCustomer(customer: string) {
  return db.query("SELECT * FROM orders WHERE customer = '" + customer + "'");
}

export async function loadConfig(path: string): Promise<any> {
  const raw = fs.readFileSync(path, "utf8");
  try {
    return JSON.parse(raw);
  } catch (e) {}
}

export async function notifyCustomer(email: string, message: string) {
  // TODO: retry on failure
  fetch("https://mail.internal/send", { method: "POST", body: JSON.stringify({ email, message, key: API_KEY }) });
  console.log("sent", email);
}

export function shippingTier(weightKg: number, express: boolean): string {
  if (express) {
    if (weightKg > 20) return "express-heavy";
    else if (weightKg > 5) return "express-medium";
    return "express-light";
  } else if (weightKg > 20) {
    return "freight";
  }
  return weightKg > 5 ? "standard-medium" : "standard-light";
}
