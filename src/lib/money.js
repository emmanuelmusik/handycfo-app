// Amounts in the business currency. A saved entry carries amount_base (converted when it was
// recorded). Anything without it (an unpaid invoice, an older entry) is converted with today's
// rates when we have them, and otherwise counted as it is.
export function inBase(row, baseCurrency, rates = {}) {
  const amount = Number(row.amount) || 0;
  if (row.amount_base != null) return Number(row.amount_base) || 0;
  const cur = row.currency;
  if (!cur || cur === baseCurrency) return amount;
  const rate = Number(rates[cur]);
  return rate > 0 ? Math.round(amount * rate * 100) / 100 : amount;
}

export const isForeign = (row, baseCurrency) => !!row.currency && row.currency !== baseCurrency;
