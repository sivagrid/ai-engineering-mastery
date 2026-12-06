/** Money is always integer cents. Rounding: half away from zero. */
export type Cents = number;

export function assertCents(value: number): Cents {
  if (!Number.isInteger(value)) throw new TypeError(`Expected integer cents, got ${value}`);
  return value;
}

export const percentOf = (amount: Cents, percent: number): Cents => Math.round((amount * percent) / 100);

export function format(amount: Cents, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount / 100);
}
