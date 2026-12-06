import { InvalidDiscountError, InvalidQuantityError } from "./errors.js";
import { assertCents, percentOf, type Cents } from "./money.js";

export interface LineItem {
  sku: string;
  unitPrice: Cents;
  quantity: number;
}

export interface PricingOptions {
  discountPercent?: number;
  taxPercent?: number;
  shippingFee?: Cents;
  /** Orders whose discounted subtotal is at least this amount ship free. */
  freeShippingThreshold?: Cents;
}

export interface OrderTotal {
  subtotal: Cents;
  discount: Cents;
  tax: Cents;
  shipping: Cents;
  total: Cents;
}

export function subtotal(items: LineItem[]): Cents {
  return items.reduce((sum, item) => {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new InvalidQuantityError(item.sku, item.quantity);
    return sum + assertCents(item.unitPrice) * item.quantity;
  }, 0);
}

/** subtotal -> discount -> tax (on discounted amount) -> shipping */
export function calculateTotal(items: LineItem[], opts: PricingOptions = {}): OrderTotal {
  const { discountPercent = 0, taxPercent = 0, shippingFee = 599, freeShippingThreshold = 5000 } = opts;
  if (discountPercent < 0 || discountPercent > 100) throw new InvalidDiscountError(discountPercent);
  const sub = subtotal(items);
  const discount = percentOf(sub, discountPercent);
  const discounted = sub - discount;
  const tax = percentOf(discounted, taxPercent);
  // KNOWN BUG (exercise 1 in README): the threshold is documented as "at least", but this uses ">".
  const shipping = items.length === 0 || discounted > freeShippingThreshold ? 0 : shippingFee;
  return { subtotal: sub, discount, tax, shipping, total: discounted + tax + shipping };
}
