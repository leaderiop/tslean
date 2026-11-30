/**
 * The `this`-mutation rule (spec 007 §10, TSL-E311): a method that writes through `this`.
 *
 * JS: `bumper.bump()` writes the shared record, so every alias of `bumper` reads `n === 1`. A naive
 * translation of the method as a function of a copied receiver loses the write.
 *
 * TSL-E311 has no producer: v0 admits no object-literal method (TSL-E214), so the record-method
 * form the rule guards is refused before any ownership pass runs.
 */

export const bumper = {
  n: 0,
  bump() {
    this.n = this.n + 1
  },
}
