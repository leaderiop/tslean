/** T-P6-786: `Object.hasOwn` of a constant that code outside the program can reach, which could define a key on it that is not enumerable. */

type Counts = Record<string, number>

export const TABLE: Readonly<Counts> = { a: 1 }
export const ownOfExported = (key: string): boolean => Object.hasOwn(TABLE, key)
const RENAMED: Counts = { a: 1 }
export { RENAMED as other }
export const ownOfRenamed = (key: string): boolean => Object.hasOwn(RENAMED, key)
const DEFAULT: Counts = { a: 1 }
export default DEFAULT
export const ownOfDefault = (key: string): boolean => Object.hasOwn(DEFAULT, key)
const PRIVATE: Counts = { a: 1 }
export const ownOfPrivate = (key: string): boolean => Object.hasOwn(PRIVATE, key)

export const SPOILT: Counts = { a: 1 }
export const ownOfSpoilt = (key: string): boolean => Object.hasOwn(SPOILT, key)
export const spoil = (): void => { Object.defineProperty(SPOILT, "hid", { value: 9, enumerable: false }) }
