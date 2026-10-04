import { registerArea } from "../catalogue.ts"
import { classified } from "./members.ts"

// `FinalizationRegistry`, `Proxy` and the remaining owners not otherwise
// grouped: no member has a translator facade row today.
// `FinalizationRegistry#register`/`unregister`'s writes, and the realm
// refusal of `new Proxy(...)`/`Proxy.revocable`, are ported into
// `catalogue.ts`'s cross-cutting tables; every lib member is still listed.
registerArea(
  classified(
    [],
    [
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
