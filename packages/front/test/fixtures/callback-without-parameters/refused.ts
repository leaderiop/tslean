/** T-P6-261: `arguments` has what the function does not declare. */
export function reads(ns: readonly number[]): readonly number[] { return ns.map(function () { return arguments.length }) }
