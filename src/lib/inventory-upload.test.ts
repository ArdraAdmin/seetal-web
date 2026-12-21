import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  categoriesForUploadCompany,
  existingUploadKey,
  matchUploadCompany,
  resolveUploadRowCompany,
  uploadCompanyKey,
  type UploadCompanyRecord,
  type UploadCompanyRow,
} from "./inventory-upload-scope.ts";
import type { CategoryGroup } from "./categories.ts";

const companies: UploadCompanyRecord[] = [
  { _id: "stl-1", name: "STL", prefix: "STL" },
  { _id: "sarvah-1", name: "Sarvah", prefix: "SARVAH" },
  { _id: "shmp-1", name: "SHMP", prefix: "SHMP" },
];

function row(partial: Partial<UploadCompanyRow> = {}): UploadCompanyRow {
  return {
    itemRef: "SH-SB-55",
    company: "Sarvah",
    ...partial,
  };
}

describe("company-scoped inventory upload", () => {
  it("matches Sarvah from the spreadsheet company name", () => {
    assert.equal(matchUploadCompany("Sarvah", companies)?._id, "sarvah-1");
    assert.equal(uploadCompanyKey(companies[1]), "sarvah");
  });

  it("keeps a Sarvah upload on Sarvah even when the sheet names Sarvah", () => {
    const resolved = resolveUploadRowCompany(row(), companies, companies[1]);
    assert.equal(resolved.company?._id, "sarvah-1");
    assert.equal(resolved.error, "");
  });

  it("rejects a Sarvah upload row that names another company", () => {
    const resolved = resolveUploadRowCompany(
      row({ company: "STL" }),
      companies,
      companies[1],
    );
    assert.equal(resolved.company, null);
    assert.match(resolved.error, /does not match/);
  });

  it("treats the same item ref as different stock on each company", () => {
    assert.notEqual(
      existingUploadKey("sarvah-1", "SH-SB-55"),
      existingUploadKey("shmp-1", "SH-SB-55"),
    );
  });

  it("matches categories only for the upload company", () => {
    const groups: CategoryGroup[] = [
      {
        name: "PLASTIC HOUSEHOLD ITEMS",
        masterCategoryId: "0003",
        awsMasterCatDir: "Plastic",
        items: [
          {
            _id: "stl-storage",
            subCategory: "STORAGE BOX",
            company: "stl",
          },
          {
            _id: "sarvah-storage",
            subCategory: "STORAGE BOX",
            company: "sarvah",
          },
        ],
      },
    ];
    const sarvah = categoriesForUploadCompany(groups, "sarvah");
    assert.deepEqual(
      sarvah[0]?.items.map((item) => item._id),
      ["sarvah-storage"],
    );
  });
});
