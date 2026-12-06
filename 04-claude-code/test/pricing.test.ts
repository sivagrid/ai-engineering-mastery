import { describe, expect, it } from "vitest";
import { InvalidDiscountError, InvalidQuantityError } from "../src/errors.js";
import { format, percentOf } from "../src/money.js";
import { calculateTotal, subtotal } from "../src/pricing.js";

const items = [
  { sku: "BOOK", unitPrice: 1999, quantity: 2 },
  { sku: "PEN", unitPrice: 250, quantity: 4 },
];

describe("money", () => {
  it("rounds percentages to whole cents", () => {
    expect(percentOf(999, 10)).toBe(100);
    expect(format(123456)).toBe("$1,234.56");
  });
});

describe("pricing", () => {
  it("sums line items", () => expect(subtotal(items)).toBe(4998));
  it("rejects invalid quantities", () => expect(() => subtotal([{ sku: "X", unitPrice: 100, quantity: 0 }])).toThrow(InvalidQuantityError));
  it("applies the discount before tax", () => {
    const t = calculateTotal(items, { discountPercent: 10, taxPercent: 8 });
    expect(t.discount).toBe(500);
    expect(t.tax).toBe(percentOf(4498, 8));
    expect(t.total).toBe(4498 + 360 + 599);
  });
  it("ships free well above the threshold", () => {
    expect(calculateTotal([{ sku: "TV", unitPrice: 20000, quantity: 1 }]).shipping).toBe(0);
  });
  it("rejects discounts outside 0-100", () => expect(() => calculateTotal(items, { discountPercent: 120 })).toThrow(InvalidDiscountError));
});
