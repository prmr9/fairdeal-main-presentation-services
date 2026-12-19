/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  addQuantity,
  canIncrease,
  cartLineMessage,
  decreaseQuantity,
  increaseQuantity,
  unavailableReason,
} from './cartQuantity';

// KIRA-51: customers could not reduce or remove a cart line once the product
// sold out, dropped below the chosen quantity, was switched off, or had a
// minimum quantity above 1.

const limits = (overrides: Partial<{ stock: number; minQty: number; maxQty: number; active: boolean }> = {}) => ({
  stock: 50,
  minQty: 1,
  maxQty: 20,
  active: true,
  ...overrides,
});

for (const minQty of [1, 2, 6]) {
  test(`minus at a minimum of ${minQty} removes the line`, () => {
    assert.equal(decreaseQuantity(minQty, limits({ minQty })), 0);
  });
}

test('minus above the minimum goes down by one', () => {
  assert.equal(decreaseQuantity(4, limits({ minQty: 2 })), 3);
});

test('12 in the cart with 5 in stock explains the problem and drops to 5 in one press', () => {
  const line = limits({ stock: 5, minQty: 1, maxQty: 20 });
  assert.equal(unavailableReason(12, line), 'Only 5 available');
  assert.equal(decreaseQuantity(12, line), 5);
  assert.ok(!unavailableReason(5, line), 'the line is fixed once the quantity matches the stock');
});

test('minus removes the line when the remaining stock is below the minimum', () => {
  // The API refuses quantities below the minimum, so 5 would be rejected here.
  assert.equal(decreaseQuantity(12, limits({ stock: 5, minQty: 6 })), 0);
});

test('a sold-out line gives a reason and minus removes it', () => {
  const line = limits({ stock: 0 });
  assert.match(String(unavailableReason(12, line)), /sold out/i);
  assert.equal(decreaseQuantity(12, line), 0);
});

test('a switched-off line gives its own reason and minus removes it', () => {
  const line = limits({ active: false });
  const reason = unavailableReason(12, line);
  assert.ok(reason, 'a switched-off product must give a reason');
  assert.notEqual(reason, unavailableReason(12, limits({ stock: 0 })));
  assert.equal(decreaseQuantity(12, line), 0);
});

test('an available line has no reason', () => {
  assert.ok(!unavailableReason(3, limits()));
});

test('plus stops at the lower of the maximum and the stock', () => {
  assert.equal(canIncrease(4, limits({ stock: 5, maxQty: 20 })), true);
  assert.equal(canIncrease(5, limits({ stock: 5, maxQty: 20 })), false);
  assert.equal(canIncrease(9, limits({ stock: 50, maxQty: 10 })), true);
  assert.equal(canIncrease(10, limits({ stock: 50, maxQty: 10 })), false);
  assert.equal(canIncrease(12, limits({ stock: 5, maxQty: 20 })), false);
});

test('ADD sends the minimum and plus from below the minimum jumps to it', () => {
  for (const minQty of [1, 2, 6]) assert.equal(addQuantity(limits({ minQty })), minQty);
  assert.equal(increaseQuantity(2, limits({ minQty: 6 })), 6);
  assert.equal(increaseQuantity(6, limits({ minQty: 6 })), 7);
});

test('plus is blocked when switched off or when stock is below the minimum', () => {
  assert.equal(canIncrease(1, limits({ active: false })), false);
  assert.equal(canIncrease(0, limits({ stock: 1, minQty: 2 })), false);
});

test('a catalog row without an active flag counts as active', () => {
  const row = { stock: 5, minQty: 1, maxQty: 20 };
  assert.equal(canIncrease(0, row), true);
  assert.equal(unavailableReason(1, row), null);
});

test('each blocked line gives its specific reason', () => {
  assert.equal(unavailableReason(1, limits({ active: false, stock: 0 })), 'No longer sold');
  assert.equal(
    unavailableReason(2, limits({ stock: 1, minQty: 2 })),
    'Only 1 available, below the minimum of 2. Remove this item.',
  );
  assert.equal(unavailableReason(12, limits({ maxQty: 10 })), 'Maximum 10 per order');
  assert.equal(unavailableReason(1, limits({ minQty: 2 })), 'Minimum quantity is 2');
});

test('the server flag decides whether a line is marked', () => {
  assert.equal(cartLineMessage(true, 12, limits({ stock: 5 })), null);
  assert.equal(cartLineMessage(false, 12, limits({ stock: 5 })), 'Only 5 available');
  assert.equal(cartLineMessage(false, 1, limits()), 'Not available right now. Remove this item.');
});

test('every quantity sent by minus or an enabled plus is one the API accepts', () => {
  for (const active of [true, false])
    for (const minQty of [1, 2, 6])
      for (const stock of [0, 1, 5, 50])
        for (let count = 1; count <= 25; count++) {
          const line = limits({ active, minQty, stock });
          const accepted = (n: number) =>
            n === 0 || (active && n >= minQty && n <= stock && n <= line.maxQty);
          const label = JSON.stringify({ count, ...line });
          assert.ok(accepted(decreaseQuantity(count, line)), `minus: ${label}`);
          if (canIncrease(count, line))
            assert.ok(accepted(increaseQuantity(count, line)), `plus: ${label}`);
        }
});

test('the cart screen offers Remove and explains a blocked checkout', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  assert.match(app, /Remove \$\{[\w.]+\.name\} from cart/);
  assert.ok(app.includes('Update or remove the marked items to place your order.'));
});
