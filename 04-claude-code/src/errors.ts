export class DomainError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = new.target.name;
  }
}
export class InvalidQuantityError extends DomainError {
  constructor(sku: string, qty: number) {
    super(`Invalid quantity ${qty} for ${sku}`, "INVALID_QUANTITY");
  }
}
export class InvalidDiscountError extends DomainError {
  constructor(percent: number) {
    super(`Discount must be between 0 and 100, got ${percent}`, "INVALID_DISCOUNT");
  }
}
