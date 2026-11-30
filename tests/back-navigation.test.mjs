import assert from "node:assert/strict";
import test from "node:test";
import { addEntryParents } from "../src/back-navigation.mjs";

test("un acceso directo a registro agrega acceso y perfiles una sola vez", (t) => {
  const calls = [];
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.defineProperties(globalThis, {
    location: {
      configurable: true,
      value: { pathname: "/", search: "", hash: "#acceso/cliente/registro" },
    },
    history: {
      configurable: true,
      value: {
        state: null,
        replaceState(state, _, path) {
          this.state = state;
          calls.push(path);
        },
        pushState(state, _, path) {
          this.state = state;
          calls.push(path);
        },
      },
    },
  });
  t.after(() => {
    for (const key of ["history", "location"]) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else delete globalThis[key];
    }
  });
  addEntryParents(["/#accesos", "/#acceso/cliente"]);
  addEntryParents(["/#accesos", "/#acceso/cliente"]);
  assert.deepEqual(calls, [
    "/#accesos",
    "/#acceso/cliente",
    "/#acceso/cliente/registro",
  ]);
});
