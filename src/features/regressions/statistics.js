import { runStatuses } from "./constants.js";

export function calculateRegressionStatistics(steps, platforms, results) {
  const counts = Object.fromEntries(runStatuses.map((status) => [status, 0]));
  const selectedPlatforms = Array.isArray(platforms)
    ? platforms
    : [...new Set(steps.flatMap((step) => step.platforms || []))];
  const slots = new Map();
  for (const step of steps) {
    if (!step.id) continue;
    const allowed = slots.get(step.id) || new Map();
    for (const platform of selectedPlatforms) {
      if (!step.platforms?.length || step.platforms.includes(platform))
        allowed.set(platform, "Не проверено");
    }
    slots.set(step.id, allowed);
  }
  for (const result of results) {
    const allowed = slots.get(result.caseId);
    if (allowed?.has(result.platform))
      allowed.set(
        result.platform,
        runStatuses.includes(result.status) ? result.status : "Не проверено",
      );
  }
  let totalResultSlots = 0;
  for (const allowed of slots.values()) {
    for (const status of allowed.values()) {
      counts[status] += 1;
      totalResultSlots += 1;
    }
  }
  const completed =
    counts["Успешно"] + counts["Не успешно"] + counts["Пропущено"];
  const completionPercent = totalResultSlots
    ? Math.round((completed / totalResultSlots) * 100)
    : 0;
  return { counts, totalResultSlots, completionPercent };
}
