let state = [1]
// IfStatement: refused TSL-E242
if (state.length > 1) state = []
// Identifier: refused TSL-E217
export function reads(): number { return state.length }
