/**
 * Invoice arithmetic.
 *
 * Pure and dependency-free so it can be tested directly: this is patient money,
 * and a rounding or clamping mistake here is a wrong figure on a receipt.
 *
 * All amounts are whole taka held as integers, matching the rest of the schema.
 * Nothing here accepts a total from a client — totals are always recomputed
 * from the lines.
 */

export interface LineInput {
  description: string;
  qty?: number;
  unitPriceBdt: number;
}

export interface ComputedLine {
  description: string;
  qty: number;
  unitPriceBdt: number;
  amountBdt: number;
}

export interface InvoiceTotals {
  lines: ComputedLine[];
  subtotalBdt: number;
  discountBdt: number;
  totalBdt: number;
}

/**
 * Compute line amounts and totals.
 *
 * A discount larger than the subtotal is clamped rather than producing a
 * negative total — a clinic gives at most the whole bill away, and a negative
 * invoice would read as the clinic owing the patient.
 */
export function computeInvoice(lines: LineInput[], discountBdt = 0): InvoiceTotals {
  const computed: ComputedLine[] = lines.map((l) => {
    const qty = Math.max(1, Math.trunc(l.qty ?? 1));
    const unit = Math.max(0, Math.trunc(l.unitPriceBdt));
    return { description: l.description, qty, unitPriceBdt: unit, amountBdt: qty * unit };
  });
  const subtotal = computed.reduce((s, l) => s + l.amountBdt, 0);
  const discount = Math.min(Math.max(0, Math.trunc(discountBdt)), subtotal);
  return { lines: computed, subtotalBdt: subtotal, discountBdt: discount, totalBdt: subtotal - discount };
}

/** Outstanding balance. Never negative, even if an overpayment slipped through. */
export function dueOf(totalBdt: number, paidBdt: number): number {
  return Math.max(0, totalBdt - paidBdt);
}

/**
 * Status derived from the money, never set directly — a "paid" flag that can
 * disagree with the payments is how a due ledger goes wrong.
 */
export function statusFor(totalBdt: number, paidBdt: number, voided = false): 'void' | 'paid' | 'partly_paid' | 'issued' {
  if (voided) return 'void';
  if (paidBdt >= totalBdt && totalBdt > 0) return 'paid';
  // A zero-total invoice (fully discounted) is settled, not perpetually open.
  if (totalBdt === 0) return 'paid';
  if (paidBdt > 0) return 'partly_paid';
  return 'issued';
}

/**
 * How much of a proposed payment may be accepted.
 *
 * Overpayment is refused rather than silently kept: a clinic taking more than
 * the bill has to issue change, not carry a negative balance.
 */
export function acceptablePayment(totalBdt: number, paidBdt: number, amountBdt: number) {
  const amount = Math.trunc(amountBdt);
  if (amount <= 0) return { ok: false as const, reason: 'Payment must be more than zero.' };
  const due = dueOf(totalBdt, paidBdt);
  if (due === 0) return { ok: false as const, reason: 'This invoice is already settled.' };
  if (amount > due) return { ok: false as const, reason: `Payment exceeds the ৳${due} still due.` };
  return { ok: true as const, amount };
}

/** Invoice numbers are read aloud at a counter: date-scoped and sequential. */
export function formatInvoiceNumber(seq: number, date = new Date()): string {
  const y = String(date.getFullYear()).slice(-2);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `INV-${y}${m}${d}-${String(seq).padStart(4, '0')}`;
}
