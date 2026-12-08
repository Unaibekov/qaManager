import { requireAdmin } from "../auth/permissions.js";
import { executionGroups } from "../../services/caseModel.js";
import { repository } from "../../services/database.js";
import { runStatusTone } from "./constants.js";

const statusColors = {
  unchecked: ["FFF2F2F2", "FF333333"],
  "in-progress": ["FFFFF2CC", "FF7F6000"],
  success: ["FFE2F0D9", "FF375623"],
  failure: ["FFFCE8E6", "FF9C0006"],
  skipped: ["FFE7E6E6", "FF595959"],
};
const cftLabels = {
  source: "Источник",
  target: "Получатель",
  amount: "Сумма",
  frontendStatus: "Статус",
  rrn: "RRN",
  xContextId: "X-Context-Id",
  unifiedId: "Unified ID",
};
const fill = (color) => ({
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: color },
});
const gridBorder = Object.fromEntries(
  ["top", "left", "bottom", "right"].map((side) => [
    side,
    { style: "thin", color: { argb: "FFD0D0D0" } },
  ]),
);

export async function exportRegressionExcel(regression) {
  requireAdmin();
  if (!regression || regression.status !== "completed")
    throw new Error("Экспорт доступен только для завершённого регресса.");
  const results = await repository.getResults(regression.id);
  requireAdmin();
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Результаты", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const groups = executionGroups(regression.cases || []).filter(
    (group) => group.steps.length,
  );
  const inferred = [
    ...new Set(
      groups.flatMap((group) =>
        group.steps.flatMap((step) => step.platforms || []),
      ),
    ),
  ];
  const platforms = regression.platforms?.length
    ? regression.platforms
    : inferred.length
      ? inferred
      : ["WEB"];
  const lastColumn = platforms.length + 2;
  const resultsBySlot = new Map(
    results.map((result) => [`${result.caseId}:${result.platform}`, result]),
  );
  sheet.columns = [
    { width: 58 },
    ...platforms.map(() => ({ width: 19 })),
    { width: 48 },
  ];
  const header = sheet.addRow(["Операции/функционал", ...platforms, ""]);
  header.height = 30;
  header.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = fill("FFE6E6E6");
    cell.font = { bold: true, color: { argb: "FF222222" } };
    cell.border = gridBorder;
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  for (const group of groups) {
    const heading = sheet.addRow([String(group.title || "")]);
    sheet.mergeCells(heading.number, 1, heading.number, lastColumn);
    heading.height = 29;
    heading.getCell(1).fill = fill("FFF2F2F2");
    heading.getCell(1).border = gridBorder;
    heading.getCell(1).font = {
      bold: true,
      color: { argb: "FF222222" },
      size: 12,
    };
    heading.getCell(1).alignment = { vertical: "middle", wrapText: true };
    if (group.note) heading.getCell(1).note = String(group.note);
    let stepNumber = 0;
    for (const step of group.steps) {
      if (step.kind === "heading" || step.kind === "separator") {
        const structural = sheet.addRow([
          step.kind === "heading" ? String(step.title || "") : "",
        ]);
        sheet.mergeCells(structural.number, 1, structural.number, lastColumn);
        structural.height = step.kind === "heading" ? 25 : 12;
        structural.getCell(1).fill = fill("FFF7F7F7");
        structural.getCell(1).border = gridBorder;
        structural.getCell(1).font = {
          bold: true,
          color: { argb: "FF333333" },
        };
        if (step.kind === "separator")
          structural.getCell(1).border = {
            ...gridBorder,
            bottom: { style: "thin", color: { argb: "FFB0B0B0" } },
          };
        continue;
      }
      stepNumber += 1;
      const applicable = platforms.filter(
        (platform) =>
          !step.platforms?.length || step.platforms.includes(platform),
      );
      const stepResults = applicable.map(
        (platform) => resultsBySlot.get(`${step.id}:${platform}`) || {},
      );
      const comment =
        stepResults.find((result) => result.comment)?.comment || "";
      const attachments = [
        ...new Map(
          stepResults
            .flatMap((result) => result.attachments || [])
            .map((item) => [item.id, item]),
        ).values(),
      ];
      const logs = attachments
        .filter(
          (item) =>
            item.type === "log" ||
            (!item.type && !item.mimeType?.startsWith("image/")),
        )
        .map((item) => [item.name, item.content].filter(Boolean).join("\n"));
      const additional = [comment, ...logs].filter(Boolean).join("\n\n");
      const chunks = [];
      if (additional.length > 32767) {
        const characters = Array.from(additional);
        for (let i = 0; i < characters.length; i += 16000)
          chunks.push(characters.slice(i, i + 16000).join(""));
      } else chunks.push(additional);
      const row = sheet.addRow([
        `${stepNumber}  ${[step.title, step.accordionContent].filter(Boolean).join("\n\n")}`,
        ...platforms.map((platform) =>
          applicable.includes(platform)
            ? String(
                resultsBySlot.get(`${step.id}:${platform}`)?.status ||
                  "Не проверено",
              )
            : "—",
        ),
        String(chunks[0]),
      ]);
      row.alignment = { vertical: "middle", wrapText: true };
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill = fill("FFFFFFFF");
        cell.font = { color: { argb: "FF222222" } };
        cell.border = gridBorder;
      });
      row.height = Math.min(
        240,
        Math.max(
          28,
          Math.ceil(
            Math.max(
              [step.title, step.accordionContent].filter(Boolean).join("\n\n")
                .length / 50,
              (
                [step.title, step.accordionContent]
                  .filter(Boolean)
                  .join("\n\n")
                  .match(/\n/g) || []
              ).length + 1,
              additional.length / 40,
              (additional.match(/\n/g) || []).length + 1,
            ),
          ) * 15,
        ),
      );
      const details = [
        step.note,
        ...Object.entries(step.cft || {})
          .filter(([, value]) => value !== "" && value != null)
          .map(([key, value]) => `${cftLabels[key] || key}: ${String(value)}`),
      ].filter(Boolean);
      if (details.length) row.getCell(1).note = details.join("\n");
      platforms.forEach((platform, index) => {
        if (!applicable.includes(platform)) return;
        const cell = row.getCell(index + 2);
        const [background, foreground] =
          statusColors[runStatusTone[cell.value] || "unchecked"];
        cell.fill = fill(background);
        cell.font = { color: { argb: foreground } };
        cell.alignment = {
          horizontal: "center",
          vertical: "middle",
          wrapText: true,
        };
      });
      if (chunks.length > 1) {
        for (const chunk of chunks.slice(1)) {
          const continuation = sheet.addRow([
            ...Array(lastColumn - 1).fill(""),
            chunk,
          ]);
          continuation.height = 240;
          continuation.eachCell({ includeEmpty: true }, (cell) => {
            cell.fill = fill("FFFFFFFF");
            cell.font = { color: { argb: "FF222222" } };
            cell.border = gridBorder;
            cell.alignment = { vertical: "top", wrapText: true };
          });
        }
        for (let column = 1; column < lastColumn; column += 1)
          sheet.mergeCells(
            row.number,
            column,
            row.number + chunks.length - 1,
            column,
          );
      }
    }
  }
  const buffer = await workbook.xlsx.writeBuffer();
  requireAdmin();
  const date = regression.completedAt ? new Date(regression.completedAt) : null;
  const datePart =
    date && !Number.isNaN(date.getTime())
      ? date.toLocaleDateString("ru-RU")
      : "без даты";
  const name =
    String(regression.name || "Регресс")
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .replace(/[. ]+$/, "")
      .slice(0, 180) || "Регресс";
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name} — ${datePart}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
