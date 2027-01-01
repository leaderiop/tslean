/** `ready` is refused. The file throws each time it loads, so nobody gets `rate`, and no file that imports it loads. */
export const rate = 2
export const ready = await Promise.reject(new Error("no service"))
