const testPluralRules = new Intl.PluralRules("ru-RU");
const testForms = { one: "тест", few: "теста", many: "тестов", other: "теста" };

export function formatTestCount(count) {
  return `${count} ${testForms[testPluralRules.select(count)]}`;
}
