const rules = new Intl.PluralRules("ru");

/** Forms for 1, 2–4 and 5+ items: pluralizatorFactory("место", "места", "мест"). */
export const pluralizatorFactory =
  (singular: string, plural2_4: string, plural: string) =>
  (num: number): string => {
    const category = rules.select(num);
    if (category === "one") return singular;
    // Fractions take the same form as 2–4: "1,5 места".
    return category === "many" ? plural : plural2_4;
  };
