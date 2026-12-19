/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  addQuantity,
  canIncrease,
  cartLineMessage,
  decreaseQuantity,
  increaseQuantity,
  unavailableReason,
  type QuantityLimits,
} from "./cartQuantity";

// Regression tests for KIRA-51: customers could not remove or fix cart lines
// whose product sold out, dropped below the chosen quantity, was switched off,
// or had a minimum quantity above 1.

const inStock = { active: true, stock: 100, minQty: 1, maxQty: 20 };

function limits(overrides: Partial<typeof inStock> = {}) {
  return { ...inStock, ...overrides };
}

test("decreasing at a minimum of 1 removes the line", () => {
  assert.equal(decreaseQuantity(1, limits({ minQty: 1 })), 0);
});

test("decreasing at a minimum of 2 removes the line", () => {
  assert.equal(decreaseQuantity(2, limits({ minQty: 2 })), 0);
});

test("decreasing at a minimum of 6 removes the line", () => {
  assert.equal(decreaseQuantity(6, limits({ minQty: 6 })), 0);
});

test("decreasing above the minimum steps down by one", () => {
  assert.equal(decreaseQuantity(3, limits({ minQty: 1 })), 2);
  assert.equal(decreaseQuantity(7, limits({ minQty: 6 })), 6);
});

test("12 in the cart with 5 in stock says so and one decrease sets it to 5", () => {
  const line = limits({ stock: 5, minQty: 1, maxQty: 20 });
  assert.equal(unavailableReason(12, line), "Only 5 available");
  assert.equal(decreaseQuantity(12, line), 5);
});

test("decreasing removes the line when the stock left is below the minimum", () => {
  // The API refuses quantities above stock or below the minimum, so only 0 is valid.
  assert.equal(decreaseQuantity(12, limits({ stock: 5, minQty: 6 })), 0);
});

test("sold-out and switched-off products give their own reason and can be removed", () => {
  const soldOut = limits({ stock: 0 });
  const switchedOff = limits({ active: false });
  const soldOutReason = unavailableReason(12, soldOut);
  const switchedOffReason = unavailableReason(12, switchedOff);

  assert.ok(soldOutReason, "a sold-out line needs a reason");
  assert.ok(switchedOffReason, "a switched-off line needs a reason");
  assert.notEqual(soldOutReason, switchedOffReason);
  assert.equal(decreaseQuantity(12, soldOut), 0);
  assert.equal(decreaseQuantity(12, switchedOff), 0);
});

test("an orderable line has no unavailable reason", () => {
  assert.ok(!unavailableReason(2, limits({ minQty: 2 })));
  assert.ok(!unavailableReason(5, limits({ stock: 5 })));
});

test("increasing stops at the lower of the maximum and the stock", () => {
  const stockIsLower = limits({ stock: 5, maxQty: 20 });
  assert.equal(canIncrease(4, stockIsLower), true);
  assert.equal(canIncrease(5, stockIsLower), false);
  assert.equal(canIncrease(12, stockIsLower), false);

  const maximumIsLower = limits({ stock: 100, maxQty: 10 });
  assert.equal(canIncrease(9, maximumIsLower), true);
  assert.equal(canIncrease(10, maximumIsLower), false);
});

test("ADD sends the minimum and + from below the minimum jumps to it", () => {
  for (const minQty of [1, 2, 6])
    assert.equal(addQuantity(limits({ minQty })), minQty);
  assert.equal(increaseQuantity(2, limits({ minQty: 6 })), 6);
  assert.equal(increaseQuantity(6, limits({ minQty: 6 })), 7);
});

test("ADD and + are blocked when the product cannot be bought", () => {
  assert.equal(canIncrease(0, limits({ active: false })), false);
  assert.equal(canIncrease(0, limits({ stock: 0 })), false);
  assert.equal(canIncrease(0, limits({ stock: 1, minQty: 2 })), false);
});

test("a catalog row without an active flag is treated as active", () => {
  const row: QuantityLimits = { stock: 10, minQty: 1, maxQty: 20 };
  assert.equal(canIncrease(0, row), true);
  assert.equal(decreaseQuantity(3, row), 2);
  assert.equal(unavailableReason(3, row), null);
});

test("each unavailable line gives its specific reason", () => {
  assert.equal(
    unavailableReason(1, limits({ active: false, stock: 0 })),
    "No longer sold",
  );
  assert.equal(unavailableReason(1, limits({ stock: 0 })), "Sold out");
  assert.equal(
    unavailableReason(12, limits({ stock: 1, minQty: 2 })),
    "Only 1 available, below the minimum of 2. Remove this item.",
  );
  assert.equal(
    unavailableReason(15, limits({ maxQty: 10 })),
    "Maximum 10 per order",
  );
  assert.equal(
    unavailableReason(2, limits({ minQty: 6 })),
    "Minimum quantity is 6",
  );
});

test("the server's available flag decides whether a line shows a message", () => {
  assert.equal(cartLineMessage(true, 12, limits({ stock: 5 })), null);
  assert.equal(
    cartLineMessage(false, 12, limits({ stock: 5 })),
    "Only 5 available",
  );
  assert.equal(
    cartLineMessage(false, 1, limits()),
    "Not available right now. Remove this item.",
  );
});

// The API's rule: 0 always removes; anything else must be within the limits.
function apiAccepts(n: number, l: QuantityLimits) {
  return (
    n === 0 ||
    (l.active !== false && n >= l.minQty && n <= Math.min(l.stock, l.maxQty))
  );
}

test("every press the stepper allows sends a quantity the API accepts", () => {
  for (const active of [true, false])
    for (const minQty of [1, 2, 6])
      for (const stock of [0, 1, 5, 100])
        for (const maxQty of [10, 20]) {
          const l = { active, minQty, stock, maxQty };
          if (canIncrease(0, l)) assert.ok(apiAccepts(addQuantity(l), l));
          for (let count = 1; count <= 25; count++) {
            const state = JSON.stringify({ count, ...l });
            const next = decreaseQuantity(count, l);
            assert.ok(next < count, `− must reduce ${state}`);
            assert.ok(apiAccepts(next, l), `− refused for ${state}`);
            if (canIncrease(count, l))
              assert.ok(
                apiAccepts(increaseQuantity(count, l), l),
                `+ refused for ${state}`,
              );
          }
        }
});

test("one press of − fixes or removes any blocked line above its minimum", () => {
  const blocked: [number, QuantityLimits][] = [
    [12, limits({ stock: 5 })],
    [12, limits({ stock: 0 })],
    [12, limits({ active: false })],
    [12, limits({ stock: 5, minQty: 6 })],
    [15, limits({ maxQty: 10, minQty: 2 })],
  ];
  for (const [count, l] of blocked) {
    assert.notEqual(unavailableReason(count, l), null);
    const next = decreaseQuantity(count, l);
    assert.ok(next === 0 || unavailableReason(next, l) === null);
  }
});
