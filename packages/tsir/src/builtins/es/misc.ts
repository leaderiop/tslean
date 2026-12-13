import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"
import { NATIVE_ERROR_CONSTRUCTORS } from "../forms.ts"
import { classified } from "./members.ts"

// `Error` and the six NativeErrors (T-P6-17): the constructor called with `new` and no argument or one string message
// builds the modelled error record (`Error.new`, `ERROR_VALUE_TYPE` in `forms.ts`). The row-level facts stay the
// conservative ones (a message that is not a string, or an `options` bag, can run user code); the form, which admits
// neither, never throws. The lib members of the error objects are listed with the conservative facts and no form.
const errorConstructor = (owner: string): RowSeed => ({
  owner,
  member: "constructor",
  placement: "constructor",
  facts: {},
  forms: ["Error.new"],
  spec: owner === "Error" ? "ECMA-262 §20.5.1.1 Error ( message [ , options ] )" : `ECMA-262 §20.5.6.1 NativeError ( message [ , options ] ) (${owner})`,
})

// `FinalizationRegistry`, `Proxy` and the remaining owners not otherwise
// grouped: no member has a translator facade row today.
// `FinalizationRegistry#register`/`unregister`'s writes, and the realm
// refusal of `new Proxy(...)`/`Proxy.revocable`, are ported into
// `catalogue.ts`'s cross-cutting tables; every lib member is still listed.
registerArea(
  classified(
    NATIVE_ERROR_CONSTRUCTORS.map(errorConstructor),
    [
      // The NativeError prototypes declare no member of their own in the lib (each `extends Error`).
      { owner: "Error", placement: "instance", spec: "ECMA-262 §20.5.3 Properties of the Error Prototype Object (name, message)", names: "name message" },
      { owner: "Error", placement: "instance", spec: "ECMA-262 §20.5.8.1 InstallErrorCause (the own `cause` property)", names: "cause" },
      { owner: "Error", placement: "instance", spec: "TC39 proposal-error-stacks (Error.prototype.stack; host-defined in ECMA-262)", names: "stack" },
      { owner: "Error", placement: "static", spec: "TC39 proposal-is-error (Error.isError)", names: "isError" },
      { owner: "FinalizationRegistry", placement: "instance", spec: "ECMA-262 §26.2.3 Properties of the FinalizationRegistry Prototype Object", names: "register unregister" },
      // `cleanupCallback(heldValue)` runs after a collection, never during the call that registers it.
      {
        owner: "FinalizationRegistry",
        placement: "constructor",
        spec: "ECMA-262 §26.2.1 The FinalizationRegistry Constructor",
        names: "constructor",
        facts: { callbacks: [{ arg: 0, params: ["value"], result: null }], callbacksRunSynchronously: false },
      },
      { owner: "Proxy", placement: "static", spec: "ECMA-262 §28.2.2 Properties of the Proxy Constructor", names: "revocable" },
      { owner: "Proxy", placement: "constructor", spec: "ECMA-262 §28.2.1 The Proxy Constructor", names: "constructor" },
    ],
  ),
)
