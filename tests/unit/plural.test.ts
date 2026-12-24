import { expect, test } from "vitest";
import { pluralizatorFactory } from "@/lib/plural";

const places = pluralizatorFactory("место", "места", "мест");

test.each([
  [0, "мест"],
  [1, "место"],
  [2, "места"],
  [4, "места"],
  [5, "мест"],
  [11, "мест"],
  [12, "мест"],
  [14, "мест"],
  [21, "место"],
  [22, "места"],
  [25, "мест"],
  [101, "место"],
  [111, "мест"],
  [112, "мест"],
])("%i %s", (num, expected) => {
  expect(places(num)).toBe(expected);
});
