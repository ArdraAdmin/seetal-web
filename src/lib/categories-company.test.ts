import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  categoriesForCompany,
  categoryChoiceForCompany,
  categoryCompany,
  filterCategoryGroupsByCompany,
  inventoryCategoriesForCompany,
  mergeCategoryGroups,
  type CategoryGroup,
} from "./categories.ts";

const crockery: CategoryGroup = {
  name: "Crockery",
  masterCategoryId: "0002",
  awsMasterCatDir: "Crockery",
  items: [
    { _id: "sub-stl", subCategory: "Trays" },
    { _id: "sub-sarvah", subCategory: "Mugs", company: "sarvah" },
  ],
};

describe("categoryCompany", () => {
  it("treats a missing company as STL", () => {
    assert.equal(categoryCompany(undefined), "stl");
    assert.equal(categoryCompany(""), "stl");
  });
});

describe("categoriesForCompany", () => {
  it("keeps only categories for the selected company", () => {
    const items = [
      { name: "Educational Items", company: "stl" },
      { name: "Electronics & Hardware", company: "shlaxmi" },
      { name: "Legacy" },
    ];
    assert.deepEqual(
      categoriesForCompany(items, "shlaxmi").map((item) => item.name),
      ["Electronics & Hardware"],
    );
    assert.deepEqual(
      categoriesForCompany(items, "stl").map((item) => item.name),
      ["Educational Items", "Legacy"],
    );
  });
});

describe("categoryChoiceForCompany", () => {
  const items = [
    { masterCategoryId: "0001", name: "Educational Items", company: "stl" },
    { masterCategoryId: "0002", name: "Crockery", company: "stl" },
    { masterCategoryId: "0008", name: "Electronics & Hardware", company: "shlaxmi" },
  ];

  it("keeps a category that already belongs to the company", () => {
    assert.equal(
      categoryChoiceForCompany(items, "stl", "0002")?.masterCategoryId,
      "0002",
    );
  });

  it("does not keep an STL category when the company is SH Lakshmi", () => {
    assert.equal(
      categoryChoiceForCompany(items, "shlaxmi", "0001")?.name,
      "Electronics & Hardware",
    );
  });

  it("leaves the choice empty when the company has several categories", () => {
    assert.equal(categoryChoiceForCompany(items, "stl", "0008"), undefined);
  });
});

describe("mergeCategoryGroups", () => {
  it("keeps a main category that has no subcategories and marks it STL", () => {
    const merged = mergeCategoryGroups(
      [],
      [{ masterCategoryId: "0009", masterCategoryName: "New line" }],
    );
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.name, "New line");
    assert.equal(merged[0]?.company, "stl");
    assert.deepEqual(merged[0]?.items, []);
  });

  it("uses the main category company and defaults each subcategory", () => {
    const merged = mergeCategoryGroups([crockery], [
      {
        masterCategoryId: "0002",
        masterCategoryName: "Crockery",
        company: "shlaxmi",
      },
    ]);
    assert.equal(merged[0]?.company, "shlaxmi");
    assert.equal(merged[0]?.items[0]?.company, "stl");
    assert.equal(merged[0]?.items[1]?.company, "sarvah");
  });
});

describe("inventoryCategoriesForCompany", () => {
  const groups = mergeCategoryGroups(
    [
      {
        name: "Educational Items",
        masterCategoryId: "0001",
        awsMasterCatDir: "EducationalItems",
        items: [
          { _id: "books", subCategory: "Books" },
          { _id: "kettle", subCategory: "Kettle", company: "shlaxmi" },
        ],
      },
      {
        name: "Electronics & Hardware",
        masterCategoryId: "0010",
        awsMasterCatDir: "ElectronicsHardware",
        company: "shlaxmi",
        items: [
          { _id: "kettles", subCategory: "Kettles", company: "shlaxmi" },
          { _id: "cables", subCategory: "Cables" },
        ],
      },
    ],
    [
      { masterCategoryId: "0001", masterCategoryName: "Educational Items" },
      {
        masterCategoryId: "0010",
        masterCategoryName: "Electronics & Hardware",
        company: "shlaxmi",
      },
    ],
  );

  it("shows SH Lakshmi categories and their SH Lakshmi subcategories", () => {
    const visible = inventoryCategoriesForCompany(groups, "shlaxmi");
    assert.deepEqual(
      visible.map((group) => group.name),
      ["Electronics & Hardware"],
    );
    assert.deepEqual(
      visible[0]?.items.map((item) => item.subCategory),
      ["Kettles"],
    );
  });

  it("shows STL categories when STL is selected", () => {
    const visible = inventoryCategoriesForCompany(groups, "stl");
    assert.deepEqual(
      visible.map((group) => group.name),
      ["Educational Items"],
    );
    assert.deepEqual(
      visible[0]?.items.map((item) => item.subCategory),
      ["Books"],
    );
  });

  it("shows nothing until a known company is selected", () => {
    assert.deepEqual(inventoryCategoriesForCompany(groups, null), []);
    assert.deepEqual(inventoryCategoriesForCompany(groups, "shmp"), []);
  });
});

describe("filterCategoryGroupsByCompany", () => {
  it("shows every category when no company is selected", () => {
    const merged = mergeCategoryGroups([crockery], [
      { masterCategoryId: "0002", masterCategoryName: "Crockery", company: "stl" },
    ]);
    assert.equal(filterCategoryGroupsByCompany(merged, null).length, 1);
    assert.equal(filterCategoryGroupsByCompany(merged, null)[0]?.items.length, 2);
  });

  it("shows STL categories and only STL subcategories", () => {
    const merged = mergeCategoryGroups([crockery], [
      { masterCategoryId: "0002", masterCategoryName: "Crockery" },
    ]);
    const visible = filterCategoryGroupsByCompany(merged, "stl");
    assert.equal(visible.length, 1);
    assert.deepEqual(
      visible[0]?.items.map((item) => item.subCategory),
      ["Trays"],
    );
  });

  it("shows a parent on Sarvah when one subcategory belongs to Sarvah", () => {
    const merged = mergeCategoryGroups([crockery], [
      { masterCategoryId: "0002", masterCategoryName: "Crockery", company: "stl" },
    ]);
    const visible = filterCategoryGroupsByCompany(merged, "sarvah");
    assert.equal(visible.length, 1);
    assert.deepEqual(
      visible[0]?.items.map((item) => item.subCategory),
      ["Mugs"],
    );
  });

  it("hides a company that has neither the parent nor a subcategory", () => {
    const merged = mergeCategoryGroups([crockery], [
      { masterCategoryId: "0002", masterCategoryName: "Crockery", company: "stl" },
    ]);
    assert.deepEqual(filterCategoryGroupsByCompany(merged, "shlaxmi"), []);
  });
});
