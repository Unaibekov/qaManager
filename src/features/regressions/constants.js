export const runStatuses = [
  "Не проверено",
  "В процессе",
  "Успешно",
  "Не успешно",
  "Пропущено",
];
export const runStatusTone = {
  "Не проверено": "unchecked",
  "В процессе": "in-progress",
  Успешно: "success",
  "Не успешно": "failure",
  Пропущено: "skipped",
};
export const runPlatformOptions = [
  "Android",
  "iOS",
  "adaptive iOs",
  "adaptive android",
  "WEB",
];
export const platformsForCatalog = () => runPlatformOptions;
