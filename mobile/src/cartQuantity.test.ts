/// <reference types="node" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  addQuantity,
  canIncrease,
  cartLineMessage,
  changeQuantity,
  checkoutBlockedMessage,
  decreaseQuantity,
  increaseQuantity,
  unavailableReason,
} from "./cartQuantity";

// KIRA-51: customers could not reduce or remove a cart line once the product
// sold out, dropped below the chosen quantity, was switched off, or had a
// minimum quantity above 1.

const limits = (
  overrides: Partial<{
    stock: number;
    minQty: number;
    maxQty: number;
    active: boolean;
  }> = {},
) => ({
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

test("minus above the minimum goes down by one", () => {
  assert.equal(decreaseQuantity(4, limits({ minQty: 2 })), 3);
});

test("12 in the cart with 5 in stock explains the problem and drops to 5 in one press", () => {
  const line = limits({ stock: 5, minQty: 1, maxQty: 20 });
  assert.equal(unavailableReason(12, line), "Only 5 available");
  assert.equal(decreaseQuantity(12, line), 5);
  assert.ok(
    !unavailableReason(5, line),
    "the line is fixed once the quantity matches the stock",
  );
});

test("minus removes the line when the remaining stock is below the minimum", () => {
  // The API refuses quantities below the minimum, so 5 would be rejected here.
  assert.equal(decreaseQuantity(12, limits({ stock: 5, minQty: 6 })), 0);
});

test("a sold-out line gives a reason and minus removes it", () => {
  const line = limits({ stock: 0 });
  assert.match(String(unavailableReason(12, line)), /sold out/i);
  assert.equal(decreaseQuantity(12, line), 0);
});

test("a switched-off line gives its own reason and minus removes it", () => {
  const line = limits({ active: false });
  const reason = unavailableReason(12, line);
  assert.ok(reason, "a switched-off product must give a reason");
  assert.notEqual(reason, unavailableReason(12, limits({ stock: 0 })));
  assert.equal(decreaseQuantity(12, line), 0);
});

test("an available line has no reason", () => {
  assert.ok(!unavailableReason(3, limits()));
});

test("plus stops at the lower of the maximum and the stock", () => {
  assert.equal(canIncrease(4, limits({ stock: 5, maxQty: 20 })), true);
  assert.equal(canIncrease(5, limits({ stock: 5, maxQty: 20 })), false);
  assert.equal(canIncrease(9, limits({ stock: 50, maxQty: 10 })), true);
  assert.equal(canIncrease(10, limits({ stock: 50, maxQty: 10 })), false);
  assert.equal(canIncrease(12, limits({ stock: 5, maxQty: 20 })), false);
});

test("ADD sends the minimum and plus from below the minimum jumps to it", () => {
  for (const minQty of [1, 2, 6])
    assert.equal(addQuantity(limits({ minQty })), minQty);
  assert.equal(increaseQuantity(2, limits({ minQty: 6 })), 6);
  assert.equal(increaseQuantity(6, limits({ minQty: 6 })), 7);
});

test("plus is blocked when switched off or when stock is below the minimum", () => {
  assert.equal(canIncrease(1, limits({ active: false })), false);
  assert.equal(canIncrease(0, limits({ stock: 1, minQty: 2 })), false);
});

test("a catalog row without an active flag counts as active", () => {
  const row = { stock: 5, minQty: 1, maxQty: 20 };
  assert.equal(canIncrease(0, row), true);
  assert.equal(unavailableReason(1, row), null);
});

test("each blocked line gives its specific reason", () => {
  assert.equal(
    unavailableReason(1, limits({ active: false, stock: 0 })),
    "No longer sold",
  );
  assert.equal(
    unavailableReason(2, limits({ stock: 1, minQty: 2 })),
    "Only 1 available, below the minimum of 2. Remove this item.",
  );
  assert.equal(
    unavailableReason(12, limits({ maxQty: 10 })),
    "Maximum 10 per order",
  );
  assert.equal(
    unavailableReason(1, limits({ minQty: 2 })),
    "Minimum quantity is 2",
  );
});

test("the server flag decides whether a line is marked", () => {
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

test("every quantity sent by minus or an enabled plus is one the API accepts", () => {
  for (const active of [true, false])
    for (const minQty of [1, 2, 6])
      for (const stock of [0, 1, 5, 50])
        for (let count = 1; count <= 25; count++) {
          const line = limits({ active, minQty, stock });
          const accepted = (n: number) =>
            n === 0 ||
            (active && n >= minQty && n <= stock && n <= line.maxQty);
          const label = JSON.stringify({ count, ...line });
          assert.ok(accepted(decreaseQuantity(count, line)), `minus: ${label}`);
          if (canIncrease(count, line))
            assert.ok(
              accepted(increaseQuantity(count, line)),
              `plus: ${label}`,
            );
        }
});

// Boundary cases: each comparison in cartQuantity.ts is checked one below, on
// and one above its boundary, so flipping < and <= (or > and >=) fails a test.

test("minus at exactly the cap steps down by one instead of staying put", () => {
  const line = limits({ stock: 5, maxQty: 20 });
  assert.equal(decreaseQuantity(4, line), 3, "one below the cap");
  assert.equal(decreaseQuantity(5, line), 4, "on the cap");
  assert.equal(
    decreaseQuantity(6, line),
    5,
    "one above the cap drops to the cap",
  );
});

test("minus keeps the line when the stock left exactly equals the minimum", () => {
  // cap === minQty is still orderable, so minus drops to the cap, not to 0.
  assert.equal(
    decreaseQuantity(3, limits({ stock: 2, minQty: 2 })),
    2,
    "stock on the minimum",
  );
  assert.equal(
    decreaseQuantity(3, limits({ stock: 1, minQty: 2 })),
    0,
    "stock one below the minimum",
  );
  assert.equal(
    decreaseQuantity(4, limits({ stock: 3, minQty: 2 })),
    3,
    "stock one above the minimum",
  );
});

test("stock exactly at the minimum is not reported as below the minimum", () => {
  assert.equal(
    unavailableReason(2, limits({ stock: 2, minQty: 2 })),
    null,
    "on the minimum",
  );
  assert.equal(
    unavailableReason(3, limits({ stock: 2, minQty: 2 })),
    "Only 2 available",
  );
  assert.equal(
    unavailableReason(2, limits({ stock: 1, minQty: 2 })),
    "Only 1 available, below the minimum of 2. Remove this item.",
    "one below the minimum",
  );
});

test("when stock equals the maximum, an over-quantity line names the stock", () => {
  assert.equal(
    unavailableReason(12, limits({ stock: 9, maxQty: 10 })),
    "Only 9 available",
    "stock below the maximum",
  );
  assert.equal(
    unavailableReason(12, limits({ stock: 10, maxQty: 10 })),
    "Only 10 available",
    "stock on the maximum",
  );
  assert.equal(
    unavailableReason(12, limits({ stock: 11, maxQty: 10 })),
    "Maximum 10 per order",
    "stock above the maximum",
  );
});

test("stock of exactly 1 is not sold out, and 0 is", () => {
  assert.equal(unavailableReason(1, limits({ stock: 1 })), null);
  assert.equal(unavailableReason(1, limits({ stock: 0 })), "Sold out");
});

test("a quantity exactly at the minimum or the cap is not flagged", () => {
  const line = limits({ stock: 10, minQty: 2, maxQty: 20 });
  assert.equal(
    unavailableReason(1, line),
    "Minimum quantity is 2",
    "one below the minimum",
  );
  assert.equal(unavailableReason(2, line), null, "on the minimum");
  assert.equal(unavailableReason(10, line), null, "on the cap");
  assert.equal(
    unavailableReason(11, line),
    "Only 10 available",
    "one above the cap",
  );
});

test("checkout is blocked while any line is unavailable, and only then", () => {
  const message = "Update or remove the marked items to place your order.";
  assert.equal(checkoutBlockedMessage([]), null);
  assert.equal(
    checkoutBlockedMessage([{ available: true }, { available: true }]),
    null,
  );
  assert.equal(
    checkoutBlockedMessage([{ available: true }, { available: false }]),
    message,
  );
  assert.equal(checkoutBlockedMessage([{ available: false }]), message);
});

// Runs changeQuantity against a fake API and records every call in order.
const rice = { id: "p1", name: "Rice" };
const refusal = new Error("Quantity is outside the available range");
function fakeCart(
  save: () => Promise<unknown>,
  reload: () => Promise<unknown> = async () => "reloaded cart",
) {
  const calls: unknown[][] = [];
  return {
    calls,
    deps: {
      save: (body: { productId: string; quantity: number }) => {
        calls.push(["save", body]);
        return save();
      },
      reload: () => {
        calls.push(["reload"]);
        return reload();
      },
      refused: (e: unknown) => e === refusal,
      show: (cart: unknown) => {
        calls.push(["show", cart]);
      },
      notify: (message: string) => {
        calls.push(["notify", message]);
      },
    },
  };
}

test("removing a line sends 0, shows the new cart, then notifies once", async () => {
  const { calls, deps } = fakeCart(async () => "saved cart");
  await changeQuantity(rice, 0, deps);
  assert.deepEqual(calls, [
    ["save", { productId: "p1", quantity: 0 }],
    ["show", "saved cart"],
    ["notify", "Rice removed from your cart"],
  ]);
});

test("a quantity of 1 is sent unchanged and gives no removal notice", async () => {
  const { calls, deps } = fakeCart(async () => "saved cart");
  await changeQuantity(rice, 1, deps);
  assert.deepEqual(calls, [
    ["save", { productId: "p1", quantity: 1 }],
    ["show", "saved cart"],
  ]);
});

test("a refused change reloads the cart, reports the error and never notifies", async () => {
  const { calls, deps } = fakeCart(() => Promise.reject(refusal));
  await assert.rejects(changeQuantity(rice, 0, deps), refusal);
  assert.deepEqual(calls.slice(1), [["reload"], ["show", "reloaded cart"]]);
});

test("if the reload fails too, the original refusal is reported", async () => {
  const { calls, deps } = fakeCart(
    () => Promise.reject(refusal),
    () => Promise.reject(new Error("offline")),
  );
  await assert.rejects(changeQuantity(rice, 11, deps), refusal);
  assert.deepEqual(calls.slice(1), [["reload"]]);
});

test("a network failure does not reload the cart", async () => {
  const offline = new Error("offline");
  const { calls, deps } = fakeCart(() => Promise.reject(offline));
  await assert.rejects(changeQuantity(rice, 0, deps), offline);
  assert.equal(calls.length, 1);
});

test("the cart screen offers Remove and explains a blocked checkout", () => {
  const app = readFileSync(
    new URL("../App.tsx", import.meta.url),
    "utf8",
  ).replace(/\s+/g, " ");
  assert.match(app, /Remove \$\{[\w.]+\.name\} from cart/);
  assert.match(app, /void quantity\(p, 0\)/);
  assert.match(app, /blockedMessage = checkoutBlockedMessage\(cart\.items\)/);
  assert.match(app, /\{blockedMessage\} <\/T>/);
  assert.match(app, /\|\| !!blockedMessage \}/);
});
