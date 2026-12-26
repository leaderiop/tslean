// A data class of another module that is a member of a union: only its declared fields are its record's.
import type { Gone, Late } from "./errors.ts"
type Failure = Gone | Late
export function id(e: Gone): number { return e.id }
export function message(e: Gone): string { return e.message }
export function failure(e: Failure): string { return e._tag }
