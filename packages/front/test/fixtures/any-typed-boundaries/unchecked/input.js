// allowJs without checkJs: the checker reports no error here, so nothing in this file is evidence.

export function untypedParam(x) {
  return x
}

/**
 * @param {number} n
 * @returns {number}
 */
export function typed(n) {
  return n + 1
}

export const wrongButUnchecked = /** @type {number} */ ("not a number")
