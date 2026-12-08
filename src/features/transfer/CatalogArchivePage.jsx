import React, { useState } from "react";
import { useAppDialog } from "../../components/AppDialog.jsx";
import { repository } from "../../services/database.js";

export default function CatalogArchivePage({
  cases,
  catalogs,
  assets,
  setCases,
  setCatalogs,
  setAssets,
}) {
  const { confirm: showConfirm } = useAppDialog();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const savedAssets = assets.filter(
    (asset) => asset.source === "user" || asset.source === "catalog",
  );
  function exportArchive() {
    try {
      const archive = {
        format: "qa-regression-manager-catalog-archive",
        version: 1,
        exportedAt: new Date().toISOString(),
        catalogs,
        cases,
        assets: savedAssets,
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(archive, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `qa-manager-catalogs-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError("");
      setMessage(
        `Архив подготовлен: ${catalogs.length} каталогов, ${cases.length} тестов и ${savedAssets.length} вложений.`,
      );
    } catch (exportError) {
      setMessage("");
      setError(`Не удалось создать архив: ${exportError.message}`);
    }
  }
  async function importArchive(file) {
    if (!file) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = JSON.parse(await file.text());
      if (
        data.format !== "qa-regression-manager-catalog-archive" ||
        data.version !== 1 ||
        !Array.isArray(data.catalogs) ||
        !Array.isArray(data.cases) ||
        !Array.isArray(data.assets || [])
      )
        throw new Error("Формат файла не распознан или архив повреждён.");
      if (
        data.catalogs.some((item) => !item?.id || !item?.label) ||
        data.cases.some(
          (item) =>
            !item?.id || !item?.catalogType || !Array.isArray(item.steps),
        )
      )
        throw new Error(
          "В архиве есть каталог или тест с некорректными данными.",
        );
      const replacements = data.catalogs.filter((incoming) =>
        catalogs.some((current) => current.id === incoming.id),
      ).length;
      const replaceText = replacements
        ? ` Совпадающие каталоги (${replacements}) и тесты с одинаковыми ID будут обновлены из архива.`
        : "";
      if (
        !(await showConfirm(
          `Импортировать ${data.catalogs.length} каталогов, ${data.cases.length} тестов и ${(data.assets || []).length} вложений? Текущие данные сохранятся.${replaceText}`,
        ))
      )
        return;
      await repository.importCatalogArchive(data);
      const [nextCatalogs, nextCases, nextAssets] = await Promise.all([
        repository.getCatalogs(),
        repository.getCases(),
        repository.getAssets(),
      ]);
      setCatalogs(nextCatalogs);
      setCases(nextCases);
      setAssets(nextAssets);
      setMessage(
        `Импорт завершён: ${data.catalogs.length} каталогов и ${data.cases.length} тестов добавлено или обновлено.`,
      );
    } catch (importError) {
      setError(`Не удалось импортировать архив: ${importError.message}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="archive-layout">
      <section className="panel archive-panel">
        <div className="panel-heading">
          <div>
            <h2>Архив каталогов</h2>
            <p>Скачайте копию каталогов и перенесите её на другой компьютер.</p>
          </div>
          <span className="archive-icon">▣</span>
        </div>
        <div className="archive-summary">
          <div>
            <b>{catalogs.length.toLocaleString("ru-RU")}</b>
            <span>каталогов</span>
          </div>
          <div>
            <b>{cases.length.toLocaleString("ru-RU")}</b>
            <span>тестов</span>
          </div>
          <div>
            <b>{savedAssets.length.toLocaleString("ru-RU")}</b>
            <span>вложений</span>
          </div>
        </div>
        <div className="archive-actions">
          <button
            className="button button-secondary"
            onClick={exportArchive}
            disabled={!catalogs.length}
          >
            Скачать архив JSON
          </button>
          <label className="button button-secondary archive-import-button">
            {busy ? "Импорт…" : "Импортировать архив"}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => {
                importArchive(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        {message && (
          <div className="import-success" role="status">
            {message}
          </div>
        )}
        <p className="archive-note">
          Архив содержит каталоги, тесты, кейсы и прикреплённые документы или
          изображения. Регрессы и результаты прогонов в него не входят. При
          импорте данные объединяются; совпадающие записи обновляются.
        </p>
      </section>
    </div>
  );
}
