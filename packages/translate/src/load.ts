import { assertAcceptedSchemaVersion, decodeTsirProgram } from "@ts-lean/tsir"
import type { TsirProgram } from "@ts-lean/tsir"

/** Decode and validate a TSIR program from raw JSON data.
 *
 * The translator reads exactly the versions `@ts-lean/tsir` accepts
 * (`ACCEPTED_SCHEMA_VERSIONS`, EL-COMP-005 §8): any other version is refused
 * with a clear message before the shape is decoded, and the strict codec
 * refuses a key it does not declare, so a newer document is never read with
 * its new parts dropped. */
export function loadProgram(data: unknown): TsirProgram {
  assertAcceptedSchemaVersion("ts-lean/translate", data)
  return decodeTsirProgram(data)
}

/** Convenience: load a TSIR program from a JSON string. */
export function loadProgramFromJson(text: string): TsirProgram {
  return loadProgram(JSON.parse(text))
}
