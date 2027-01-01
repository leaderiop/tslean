// A record field is evaluated when the record is built: `LATER` is read in its dead zone.
export const R = { a: true ? LATER : 0, b: 1 }
export const LATER = 5
