// Persistence is injected so retry behavior can be tested without a phone or network.
type Storage = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};
export function checkoutClient(
  storage: Storage,
  origin: () => string,
  post: (body: unknown, key: string) => Promise<any>,
  rejected: (error: unknown) => boolean,
) {
  const inFlight = new Set<string>();
  const keyFor = (userId: string) => "kq-checkout-" + userId;
  const pendingCheckout = async (userId: string) => {
    const raw = await storage.get(keyFor(userId));
    const pending = raw ? JSON.parse(raw) : null;
    return pending?.origin === origin() ? pending : null;
  };
  const send = async (userId: string, pending: any) => {
    try {
      const result = await post(pending.body, pending.key);
      await storage.remove(keyFor(userId));
      return result;
    } catch (error) {
      if (rejected(error)) await storage.remove(keyFor(userId));
      throw error;
    }
  };
  const lock = async (userId: string, fn: () => Promise<any>) => {
    if (inFlight.has(userId))
      throw Error("Order confirmation is already in progress.");
    inFlight.add(userId);
    try {
      return await fn();
    } finally {
      inFlight.delete(userId);
    }
  };
  return {
    pendingCheckout,
    placeOrder: (userId: string, body: unknown) =>
      lock(userId, async () => {
        if (await pendingCheckout(userId))
          throw Error("Check your pending order before placing another.");
        const pending = {
          origin: origin(),
          key:
            "mobile-" + Date.now() + "-" + Math.random().toString(36).slice(2),
          body,
        };
        await storage.set(keyFor(userId), JSON.stringify(pending));
        return send(userId, pending);
      }),
    recoverOrder: (userId: string) =>
      lock(userId, async () => {
        const pending = await pendingCheckout(userId);
        if (!pending)
          throw Error("No pending order. Refresh your cart to continue.");
        return send(userId, pending);
      }),
  };
}
