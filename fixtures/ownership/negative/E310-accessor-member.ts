/**
 * Realm assumption 3 (spec 007 §10): a data type with an accessor member.
 *
 * JS: `reading.value` runs a getter on every read, which may return a different number each time
 * or throw. A naive translation models the field as stored data and reads one fixed value.
 */

export interface Reading {
  get value(): number
}

export const readTwice = (r: Reading): number => r.value + r.value
