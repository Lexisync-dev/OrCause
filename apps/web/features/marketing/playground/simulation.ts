export const defaultOrder = { quantity: 4, giftWrap: true };
export type Order = typeof defaultOrder;
export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
type Fields = Record<string, string | number | boolean>;
export type Frame = { input: Fields | Fields[]; output: Fields | null };

export function rules(subtotal: number, wrap: boolean) {
  return {
    shippingCents: subtotal >= 10000 ? 0 : 795,
    wrapCents: wrap ? 350 : 0,
    route: subtotal >= 50000 ? "review" : "fulfillment",
  };
}

// A local illustration of the built-in order starter. No arbitrary graph evaluation.
export function simulate({ quantity, giftWrap }: Order) {
  const order = { orderId: "ORD-1042", unitCents: 3200, quantity, giftWrap };
  const price = { ...order, totalCents: order.unitCents };
  const subtotal = price.totalCents * quantity;
  const base = { ...price, totalCents: subtotal };
  const { shippingCents, wrapCents, route } = rules(subtotal, giftWrap);
  const shipping = { ...base, shippingCents };
  const packaging = { ...base, wrapCents };
  const routing = { ...base, route };
  const combined = { ...shipping, ...packaging, ...routing };
  const freight = { ...combined, totalCents: subtotal + shippingCents };
  const total = freight.totalCents + wrapCents;
  const packing = { ...freight, totalCents: total };
  const summary = {
    ...packing,
    receipt: `${order.orderId} · ${subtotal} cents subtotal · ${total} cents total · ${route}`,
  };
  const frames: Record<string, Frame> = {};
  function step(id: string, input: Frame["input"], output: Frame["output"]) {
    frames[id] = { input, output };
  }
  step("order", {}, order);
  step("price", order, price);
  step("subtotal", price, base);
  function branch(
    test: string,
    yes: string,
    no: string,
    condition: boolean,
    value: Fields,
  ) {
    step(test, base, base);
    step(yes, condition ? base : {}, condition ? value : null);
    step(no, condition ? {} : base, condition ? null : value);
  }
  branch("shipping", "free", "standard", shippingCents === 0, shipping);
  branch("wrap", "gift", "plain", giftWrap, packaging);
  branch("review", "hold", "ready", route === "review", routing);
  step("combine", [shipping, packaging, routing], combined);
  step("freight", combined, freight);
  step("packing", freight, packing);
  step("summary", packing, summary);
  step("receipt", summary, summary);
  return { order, subtotal, shippingCents, wrapCents, route, total, frames };
}
export type Result = ReturnType<typeof simulate>;
