// Quantity rules for the cart, shared by product cards, the product page and
// the cart. Pure: no React Native or api.ts imports, so node:test can run it.
//
// The API refuses any quantity above stock or maxQty, or below minQty, and
// always accepts 0 (which removes the line). Every value returned here is one
// the API accepts.

export type QuantityLimits = {
  stock: number;
  minQty: number;
  maxQty: number;
  /** Catalog rows may omit this; only an explicit false means switched off. */
  active?: boolean;
};

/** The most the customer can hold: the lower of maxQty and stock, never below 0. */
export function quantityCap(l: QuantityLimits): number {
  return Math.max(0, Math.min(l.maxQty, l.stock));
}

/** What ADD sends: the product's minimum quantity. */
export function addQuantity(l: QuantityLimits): number {
  return l.minQty;
}

/** What + sends. From below the minimum it jumps to the minimum. */
export function increaseQuantity(count: number, l: QuantityLimits): number {
  return Math.max(count + 1, l.minQty);
}

/** Whether + (or ADD, with count 0) would send a quantity the API accepts. */
export function canIncrease(count: number, l: QuantityLimits): boolean {
  return l.active !== false && increaseQuantity(count, l) <= quantityCap(l);
}

/**
 * What − sends. At or below the minimum, or when the product can no longer be
 * bought at all, it removes the line (0). Above the cap it drops to the cap.
 */
export function decreaseQuantity(count: number, l: QuantityLimits): number {
  const cap = quantityCap(l);
  if (l.active === false || cap < l.minQty || count <= l.minQty) return 0;
  if (count > cap) return cap;
  return count - 1;
}

/** Why a line with this count cannot be ordered, or null if it can. */
export function unavailableReason(
  count: number,
  l: QuantityLimits,
): string | null {
  const cap = quantityCap(l);
  if (l.active === false) return "No longer sold";
  if (l.stock <= 0) return "Sold out";
  if (l.stock < l.minQty)
    return `Only ${l.stock} available, below the minimum of ${l.minQty}. Remove this item.`;
  if (count > cap && l.stock <= l.maxQty) return `Only ${l.stock} available`;
  if (count > cap) return `Maximum ${l.maxQty} per order`;
  if (count < l.minQty) return `Minimum quantity is ${l.minQty}`;
  return null;
}

/**
 * The message shown on a cart line. The server's `available` flag decides
 * whether the line blocks checkout; this only explains it.
 */
export function cartLineMessage(
  available: boolean,
  count: number,
  l: QuantityLimits,
): string | null {
  if (available) return null;
  return (
    unavailableReason(count, l) ?? "Not available right now. Remove this item."
  );
}

/** The message above Place order, or null when no line blocks checkout. */
export function checkoutBlockedMessage(
  items: { available: boolean }[],
): string | null {
  return items.some((i) => !i.available)
    ? "Update or remove the marked items to place your order."
    : null;
}

/**
 * Saves a new quantity (0 removes the line) and shows the cart that results.
 * If the API refuses it, stock or limits changed since the cart loaded, so the
 * cart is reloaded to show the reason. The error is always passed on.
 */
export async function changeQuantity(
  p: { id: string; name: string },
  n: number,
  deps: {
    save: (body: { productId: string; quantity: number }) => Promise<any>;
    reload: () => Promise<any>;
    refused: (e: unknown) => boolean;
    show: (cart: any) => void;
    notify: (message: string) => void;
  },
): Promise<void> {
  let cart;
  try {
    cart = await deps.save({ productId: p.id, quantity: n });
  } catch (e) {
    if (deps.refused(e)) {
      const latest = await deps.reload().catch(() => null);
      if (latest) deps.show(latest);
    }
    throw e;
  }
  deps.show(cart);
  if (n === 0) deps.notify(`${p.name} removed from your cart`);
}
