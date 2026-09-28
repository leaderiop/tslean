// T-P0-26: two modules export the same name; the importer must bind the
// declaration its import names, not the last module in sort order.
export const f = (x: number): number => x + 1
