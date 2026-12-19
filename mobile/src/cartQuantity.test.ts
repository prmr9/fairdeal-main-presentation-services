/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { canIncrease, decreaseQuantity, unavailableReason } from './cartQuantity';

// KIRA-51: the API refuses any quantity below the minimum, above the maximum or
// above stock, and always accepts 0 (which removes the line). Every quantity the
// cart controls produce must therefore be 0 or inside that range.
const base = { active: true, stock: 50, minQty: 1, maxQty: 20 };
const limits = (overrides: Partial<typeof base> = {}) => ({ ...base, ...overrides });

for (const minQty of [1, 2, 6]) {
  test(`decreasing at a minimum of ${minQty} removes the line`, () => {
    assert.equal(decreaseQuantity(minQty, limits({ minQty })), 0);
  });

  test(`decreasing just above a minimum of ${minQty} steps down by one`, () => {
    assert.equal(decreaseQuantity(minQty + 1, limits({ minQty })), minQty);
  });
}

test('12 in the cart with 5 in stock says so and drops to 5 in one press', () => {
  const lowStock = limits({ stock: 5, minQty: 1, maxQty: 20 });
  assert.equal(unavailableReason(12, lowStock), 'Only 5 available');
  assert.equal(decreaseQuantity(12, lowStock), 5);
});

test('decreasing from above the maximum drops straight to the maximum', () => {
  assert.equal(decreaseQuantity(12, limits({ maxQty: 10 })), 10);
});

test('decreasing removes the line when stock is below the minimum', () => {
  assert.equal(decreaseQuantity(6, limits({ stock: 3, minQty: 6 })), 0);
});

test('a sold-out line says so and decreasing removes it', () => {
  const soldOut = limits({ stock: 0 });
  assert.match(String(unavailableReason(12, soldOut)), /sold out|out of stock/i);
  assert.equal(decreaseQuantity(12, soldOut), 0);
});

test('a switched-off line has its own reason and decreasing removes it', () => {
  const switchedOff = limits({ active: false });
  const reason = unavailableReason(12, switchedOff);
  assert.ok(reason, 'a switched-off product needs a reason');
  assert.notEqual(reason, unavailableReason(12, limits({ stock: 0 })));
  assert.equal(decreaseQuantity(12, switchedOff), 0);
});

test('a line inside its limits has no unavailable reason', () => {
  assert.ok(!unavailableReason(5, limits({ stock: 5 })));
  assert.ok(!unavailableReason(2, limits({ minQty: 2 })));
});

test('increasing stops at the lower of the maximum and the stock', () => {
  const stockIsLower = limits({ stock: 5, maxQty: 20 });
  assert.equal(canIncrease(4, stockIsLower), true);
  assert.equal(canIncrease(5, stockIsLower), false);
  assert.equal(canIncrease(12, stockIsLower), false);

  const maximumIsLower = limits({ stock: 50, maxQty: 10 });
  assert.equal(canIncrease(9, maximumIsLower), true);
  assert.equal(canIncrease(10, maximumIsLower), false);
});
