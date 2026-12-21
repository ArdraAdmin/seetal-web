import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  companiesFromStore,
  formatStoreCompanyLabels,
  isShmpOnlyStore,
  parseStoreCompanies,
} from "./store-companies.ts";

describe("store companies", () => {
  it("leaves existing stores on the companies they already use", () => {
    assert.deepEqual(companiesFromStore({ environment: "shmp" }), ["shmp"]);
    assert.deepEqual(companiesFromStore({}), ["stl", "sarvah", "shlaxmi"]);
  });

  it("treats a store as SHMP-only only when no selling company is selected", () => {
    assert.equal(isShmpOnlyStore({ environment: "shmp" }), true);
    assert.equal(isShmpOnlyStore({ companies: ["shmp"] }), true);
    assert.equal(
      isShmpOnlyStore({
        environment: "shmp",
        companies: ["shmp", "stl", "sarvah", "shlaxmi"],
      }),
      false,
    );
  });

  it("keeps a shared store on every selected company", () => {
    assert.deepEqual(
      companiesFromStore({ companies: ["shmp", "stl", "shlaxmi", "sarvah"] }),
      ["shmp", "stl", "sarvah", "shlaxmi"],
    );
    assert.equal(
      formatStoreCompanyLabels({ companies: ["shmp", "stl", "shlaxmi"] }),
      "SHMP, Seetal, SH Lakshmi",
    );
  });

  it("drops unknown company keys from the form", () => {
    assert.deepEqual(parseStoreCompanies(["stl", "other", "shmp"]), ["shmp", "stl"]);
    assert.equal(parseStoreCompanies(undefined), null);
  });
});
