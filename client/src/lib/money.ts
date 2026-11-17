/** What the buyer pays for an order. Orders from before the fee existed have no total, so it is the price. (The server already sends the buyer ONE amount.) */
export const orderTotal = (o: { priceETB: number; totalETB?: number }) => (o.totalETB && o.totalETB > 0 ? o.totalETB : o.priceETB);
