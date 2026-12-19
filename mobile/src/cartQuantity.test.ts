/// <reference types="node" />
import test, { describe } from "node:test";
import assert from "node:assert/strict";

// KIRA-51: customers must be able to remove or fix any cart line. These rules
// are shared by product cards, the product page and the cart.
import {
  addQuantity,
  canIncrease,
  cartLineMessage,
  decreaseQuantity,
  increaseQuantity,
  quantityCap,
  unavailableReason,
} from "./cartQuantity";

const limits = (over: Partial<Parameters<typeof quantityCap>[0]> = {}) => ({
  stock: 50,
  minQty: 1,
  maxQty: 20,
  ...over,
});

describe("quantityCap", () => {
  test("is the lower of maxQty and stock", () => {
    assert.equal(quantityCap(limits({ stock: 5 })), 5);
    assert.equal(quantityCap(limits({ stock: 50, maxQty: 20 })), 20);
  });
  test("never goes below zero for negative stock", () => {
    assert.equal(quantityCap(limits({ stock: -3 })), 0);
  });
});

describe("ADD and +", () => {
  test("ADD sends the minimum quantity", () => {
    assert.equal(addQuantity(limits({ minQty: 1 })), 1);
    assert.equal(addQuantity(limits({ minQty: 6 })), 6);
  });
  test("+ adds one above the minimum", () => {
    assert.equal(increaseQuantity(3, limits({ minQty: 2 })), 4);
  });
  test("+ from below the minimum jumps to the minimum", () => {
    assert.equal(increaseQuantity(0, limits({ minQty: 6 })), 6);
    assert.equal(increaseQuantity(1, limits({ minQty: 6 })), 6);
  });
  test("+ is allowed below the cap", () => {
    assert.equal(canIncrease(4, limits({ stock: 5 })), true);
  });
  test("+ is refused at the stock limit (AC-4)", () => {
    assert.equal(canIncrease(5, limits({ stock: 5, maxQty: 20 })), false);
  });
  test("+ is refused at the maximum (AC-4)", () => {
    assert.equal(canIncrease(20, limits({ stock: 50, maxQty: 20 })), false);
  });
  test("ADD is refused when sold out, below minimum stock or switched off", () => {
    assert.equal(canIncrease(0, limits({ stock: 0 })), false);
    assert.equal(canIncrease(0, limits({ stock: 3, minQty: 6 })), false);
    assert.equal(canIncrease(0, limits({ active: false })), false);
  });
  test("a missing active flag counts as active", () => {
    assert.equal(canIncrease(0, limits({ active: undefined })), true);
  });
});

describe("− (decreaseQuantity)", () => {
  for (const minQty of [1, 2, 6]) {
    test(`at the minimum of ${minQty} it removes the line (AC-2)`, () => {
      assert.equal(
        decreaseQuantity(minQty, { stock: 50, minQty, maxQty: 20 }),
        0,
      );
    });
  }
  test("above the minimum it subtracts one", () => {
    assert.equal(decreaseQuantity(3, limits({ minQty: 2 })), 2);
    assert.equal(decreaseQuantity(7, limits({ minQty: 6 })), 6);
  });
  test("with 12 in the cart and 5 in stock it drops to 5 (AC-3)", () => {
    assert.equal(decreaseQuantity(12, { stock: 5, minQty: 1, maxQty: 20 }), 5);
  });
  test("above the maximum it drops to the maximum", () => {
    assert.equal(decreaseQuantity(25, limits({ maxQty: 20 })), 20);
  });
  test("sold out removes the line (AC-3)", () => {
    assert.equal(decreaseQuantity(12, limits({ stock: 0 })), 0);
  });
  test("switched off removes the line (AC-3)", () => {
    assert.equal(decreaseQuantity(12, limits({ active: false })), 0);
  });
  test("stock below the minimum removes the line", () => {
    assert.equal(decreaseQuantity(6, limits({ stock: 3, minQty: 6 })), 0);
  });
});

describe("unavailableReason", () => {
  test("12 in cart, 5 in stock says 'Only 5 available' (AC-3)", () => {
    assert.equal(
      unavailableReason(12, { stock: 5, minQty: 1, maxQty: 20 }),
      "Only 5 available",
    );
  });
  test("switched off wins over everything", () => {
    assert.equal(
      unavailableReason(12, limits({ active: false, stock: 0 })),
      "No longer sold",
    );
  });
  test("sold out", () => {
    assert.equal(unavailableReason(12, limits({ stock: 0 })), "Sold out");
  });
  test("stock below minimum", () => {
    assert.equal(
      unavailableReason(6, limits({ stock: 3, minQty: 6 })),
      "Only 3 available, below the minimum of 6. Remove this item.",
    );
  });
  test("over the per-order maximum", () => {
    assert.equal(
      unavailableReason(25, limits({ stock: 50, maxQty: 20 })),
      "Maximum 20 per order",
    );
  });
  test("below the minimum", () => {
    assert.equal(
      unavailableReason(1, limits({ minQty: 2 })),
      "Minimum quantity is 2",
    );
  });
  test("an orderable line has no reason", () => {
    assert.equal(unavailableReason(5, limits({ stock: 5 })), null);
  });
});

describe("cartLineMessage", () => {
  test("is null when the server says the line is available", () => {
    assert.equal(cartLineMessage(true, 12, limits({ stock: 5 })), null);
  });
  test("explains an unavailable line", () => {
    assert.equal(
      cartLineMessage(false, 12, limits({ stock: 5 })),
      "Only 5 available",
    );
  });
  test("falls back when no local rule explains it", () => {
    assert.equal(
      cartLineMessage(false, 3, limits()),
      "Not available right now. Remove this item.",
    );
  });
});
