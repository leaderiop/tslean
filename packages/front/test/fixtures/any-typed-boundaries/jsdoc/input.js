// JSDoc `any` in checked JavaScript (`*` and `any`), and a JSDoc-typed function the checker checked.

/**
 * @param {*} x
 * @returns {number}
 */
export function star(x) {
  return 1
}

/**
 * @param {any} x
 * @returns {number}
 */
export function anyTag(x) {
  return 1
}

/**
 * @param {number} n
 * @returns {number}
 */
export function typed(n) {
  return n + 1
}

/** @returns {number} */
export function untypedLocal() {
  let y
  y = JSON.parse("1")
  return y
}
