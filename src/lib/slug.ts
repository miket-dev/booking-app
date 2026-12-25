const MAX_LENGTH = 32;
const FALLBACK = "kalendar";

const letters: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

/** Readable link part: "Тихий час" becomes "tihiy-chas". */
export function toSlug(name: string): string {
  const latin = Array.from(name.normalize("NFC").toLowerCase(), (char) => letters[char] ?? char)
    .join("")
    // Splits accents from Latin letters, so "é" becomes "e" instead of a dash.
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  const slug = latin.replace(/[^a-z0-9]+/g, "-").replace(/^-/, "").slice(0, MAX_LENGTH);
  return slug.replace(/-$/, "") || FALLBACK;
}

/** Adds -2, -3 and so on when the name is taken. */
export function pickFreeSlug(base: string, taken: Set<string>): string {
  let slug = base;
  for (let number = 2; taken.has(slug); number++) slug = `${base}-${number}`;
  return slug;
}
