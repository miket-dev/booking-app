import { expect, test } from "vitest";
import { pickFreeSlug, toSlug } from "@/lib/slug";

test.each([
  ["Тихий час", "tihiy-chas"],
  ["Студия йоги «Тихий час»", "studiya-yogi-tihiy-chas"],
  ["Ирина Соловьёва", "irina-soloveva"],
  ["Café  №5", "cafe-5"],
  ["Й".normalize("NFD"), "y"],
  ["✨🧘", "kalendar"],
  ["---", "kalendar"],
])("%s becomes %s", (name, slug) => expect(toSlug(name)).toBe(slug));

test("a long name is cut without a trailing dash", () => {
  expect(toSlug(`${"а".repeat(31)} б`)).toBe("a".repeat(31));
  expect(toSlug("щ".repeat(80))).toHaveLength(32);
});

test("a taken name gets the first free number", () => {
  expect(pickFreeSlug("a", new Set())).toBe("a");
  expect(pickFreeSlug("a", new Set(["a", "a-2", "a-4", "a-b"]))).toBe("a-3");
});
