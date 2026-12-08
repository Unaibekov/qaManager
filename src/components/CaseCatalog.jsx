import React, { useEffect, useState } from "react";
import CaseEditor from "./CaseEditor.jsx";
import EmptyState from "./common/EmptyState.jsx";
import CollapsibleCaseText from "./common/CollapsibleCaseText.jsx";
import { makeId, repository } from "../services/database.js";
import { useAppDialog } from "./AppDialog.jsx";
import { fileAsDataUrl } from "../utils/files.js";
import { formatTestCount } from "../utils/format.js";
import { useAuth } from "../features/auth/useAuth.js";

const blankStep = () => ({ id: makeId(), title: "", platforms: [] });
const blankCftStep = () => ({
  ...blankStep(),
  cft: {
    source: "",
    target: "",
    amount: "",
    frontendStatus: "",
    rrn: "",
    xContextId: "",
    unifiedId: "",
  },
});
const blankHeading = () => ({
  id: makeId(),
  title: "",
  kind: "heading",
  platforms: [],
});
const blankSeparator = () => ({
  id: makeId(),
  title: "",
  kind: "separator",
  platforms: [],
});
const isHeading = (item) => item.kind === "heading";
const isSeparator = (item) => item.kind === "separator";
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function HighlightMatches({ text, query }) {
  const terms = query.split(" ").filter(Boolean);
  if (!terms.length) return text;
  const matcher = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "giu");
  return String(text || "")
    .split(matcher)
    .map((part, index) =>
      terms.includes(part.toLocaleLowerCase("ru")) ? (
        <mark className="search-match" key={index}>
          {part}
        </mark>
      ) : (
        part
      ),
    );
}
const autoResizeTextarea = (element) => {
  if (!element) return;
  element.style.height = "auto";
  element.style.height = `${element.scrollHeight}px`;
};

export default function CaseCatalog({
  cases,
  setCases,
  search,
  setSearch,
  assets = [],
  setAssets,
  catalogs = [],
  setCatalogs,
}) {
  const { canEdit } = useAuth();
  const { alert: showAlert, confirm: showConfirm } = useAppDialog();
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [assetError, setAssetError] = useState("");
  const [catalogModal, setCatalogModal] = useState(false);
  const [editingCatalog, setEditingCatalog] = useState(null);
  const [catalogName, setCatalogName] = useState("");
  const [catalogFormat, setCatalogFormat] = useState("standard");
  const [catalogError, setCatalogError] = useState("");
  const [viewingComment, setViewingComment] = useState(null);
  const [collapsedCaseIds, setCollapsedCaseIds] = useState(() => new Set());
  const [activeCatalog, setActiveCatalog] = useState(
    () => catalogs[0]?.id || "mobile",
  );
  useEffect(() => {
    if (!catalogs.some((catalog) => catalog.id === activeCatalog))
      setActiveCatalog(catalogs[0]?.id || "");
  }, [catalogs, activeCatalog]);
  const catalogCases = cases
    .filter((testCase) => (testCase.catalogType || "mobile") === activeCatalog)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const query = search
    .normalize("NFKC")
    .toLocaleLowerCase("ru")
    .trim()
    .replace(/\s+/g, " ");
  const queryTokens = query.split(" ").filter(Boolean);
  const filtered = catalogCases.filter((testCase) => {
    if (!queryTokens.length) return true;
    const content = [
      testCase.title,
      ...(testCase.steps || [])
        .filter((step) => !isHeading(step) && !isSeparator(step))
        .flatMap((step) => [step.title, step.accordionContent]),
    ]
      .filter(Boolean)
      .join(" ")
      .normalize("NFKC")
      .toLocaleLowerCase("ru");
    return queryTokens.every((token) => content.includes(token));
  });
  const allVisibleCollapsed =
    filtered.length > 0 &&
    filtered.every((testCase) => collapsedCaseIds.has(testCase.id));

  function toggleCase(testCaseId) {
    setCollapsedCaseIds((current) => {
      const next = new Set(current);
      next.has(testCaseId) ? next.delete(testCaseId) : next.add(testCaseId);
      return next;
    });
  }

  function toggleAllCases() {
    setCollapsedCaseIds((current) => {
      const next = new Set(current);
      filtered.forEach((testCase) =>
        allVisibleCollapsed ? next.delete(testCase.id) : next.add(testCase.id),
      );
      return next;
    });
  }

  function open(testCase) {
    if (!canEdit || !activeCatalog) return;
    const catalogType = testCase?.catalogType || activeCatalog;
    const selectedPlatforms = testCase?.platforms || [];
    const steps = testCase
      ? (testCase.steps?.length
          ? testCase.steps
          : [{ ...testCase, id: testCase.id }]
        ).map((step) => ({ ...step }))
      : [
          catalogs.find((catalog) => catalog.id === catalogType)?.testFormat ===
          "cft"
            ? blankCftStep()
            : blankStep(),
        ];
    const isCft =
      catalogs.find((catalog) => catalog.id === catalogType)?.testFormat ===
      "cft";
    const preparedSteps = isCft
      ? steps.map((step) =>
          step.cft ? step : { ...step, cft: blankCftStep().cft },
        )
      : steps;
    setDraft(
      testCase
        ? {
            ...testCase,
            title: testCase.title || testCase.section || "",
            platforms: selectedPlatforms,
            steps: preparedSteps,
          }
        : {
            title: "",
            catalogType,
            platforms: selectedPlatforms,
            steps: preparedSteps,
            note: "",
            systems: "",
          },
    );
    setEditing(testCase || {});
    setError("");
  }

  function updateStep(index, patch) {
    if (!canEdit) return;
    setDraft((current) => ({
      ...current,
      steps: current.steps.map((step, i) =>
        i === index ? { ...step, ...patch } : step,
      ),
    }));
  }

  function moveStep(index, offset) {
    if (!canEdit) return;
    const target = index + offset;
    if (target < 0 || target >= draft.steps.length) return;
    setDraft((current) => {
      const steps = [...current.steps];
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...current, steps };
    });
  }

  async function save(event) {
    if (!canEdit) return;
    event.preventDefault();
    if (!draft.title.trim()) return setError("Введите заголовок проверки.");
    const isCft =
      catalogs.find((catalog) => catalog.id === draft.catalogType)
        ?.testFormat === "cft";
    const steps = draft.steps
      .map((step) => ({
        ...step,
        title: step.title.trim(),
        platforms:
          isHeading(step) || isSeparator(step) ? [] : step.platforms || [],
        ...(isCft && !isHeading(step) && !isSeparator(step)
          ? { cft: { ...blankCftStep().cft, ...(step.cft || {}) } }
          : {}),
      }))
      .filter((step) => step.title || isSeparator(step));
    if (!steps.some((step) => !isHeading(step) && !isSeparator(step)))
      return setError("Добавьте хотя бы один кейс.");
    setBusy(true);
    try {
      const record = {
        ...draft,
        title: draft.title.trim(),
        steps,
        id: editing?.id || makeId(),
        order:
          editing?.order ??
          cases.filter(
            (item) => (item.catalogType || "mobile") === draft.catalogType,
          ).length,
        updatedAt: new Date().toISOString(),
      };
      await repository.saveCase(record);
      setCases(await repository.getCases());
      setEditing(null);
      setDraft(null);
    } catch (e) {
      setError(`Не удалось сохранить: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function remove(testCase) {
    if (!canEdit) return;
    if (!(await showConfirm("Удалить тест и все его кейсы из каталога?")))
      return;
    try {
      await repository.deleteCase(testCase.id);
      setCases(await repository.getCases());
    } catch (deleteError) {
      await showAlert(`Не удалось удалить тест: ${deleteError.message}`);
    }
  }

  async function moveCase(testCase, offset) {
    if (!canEdit) return;
    const from = catalogCases.findIndex((item) => item.id === testCase.id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= catalogCases.length) return;
    const reordered = [...catalogCases];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    const ordered = reordered.map((item, index) => ({ ...item, order: index }));
    const orderedById = new Map(ordered.map((item) => [item.id, item]));
    setCases((current) =>
      current.map((item) => orderedById.get(item.id) || item),
    );
    try {
      await repository.reorderCases(ordered);
    } catch (error) {
      setCases(await repository.getCases());
      await showAlert(`Не удалось сохранить новый порядок: ${error.message}`);
    }
  }

  async function saveCatalog(event) {
    if (!canEdit) return;
    event.preventDefault();
    if (!catalogName.trim())
      return setCatalogError("Введите название каталога.");
    try {
      const id = editingCatalog?.id || `catalog-${makeId()}`;
      const record = editingCatalog
        ? {
            ...editingCatalog,
            label: catalogName.trim(),
            shortLabel: catalogName.trim(),
          }
        : {
            id,
            label: catalogName.trim(),
            shortLabel: catalogName.trim(),
            testFormat: catalogFormat,
            order: catalogs.length,
            createdAt: new Date().toISOString(),
          };
      await repository.saveCatalog(record);
      const updated = await repository.getCatalogs();
      setCatalogs(updated);
      setActiveCatalog(id);
      setCatalogModal(false);
      setEditingCatalog(null);
      setCatalogName("");
      setCatalogError("");
    } catch (saveError) {
      setCatalogError(
        `Не удалось ${editingCatalog ? "сохранить каталог" : "создать каталог"}: ${saveError.message}`,
      );
    }
  }

  async function duplicateCatalog(catalog) {
    if (!canEdit) return;
    const id = `catalog-${makeId()}`;
    const label = `${catalog.label} — копия`;
    const sourceCases = cases.filter(
      (testCase) => (testCase.catalogType || "mobile") === catalog.id,
    );
    const copies = sourceCases.map((testCase, index) => ({
      ...testCase,
      id: makeId(),
      catalogType: id,
      order: index,
      steps: (testCase.steps || []).map((step) => ({
        ...step,
        id: makeId(),
        ...(step.cft ? { cft: { ...step.cft } } : {}),
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    const copy = {
      ...catalog,
      id,
      label,
      shortLabel: label,
      order: catalogs.length,
      createdAt: new Date().toISOString(),
    };
    setCatalogError("");
    try {
      await repository.importCatalogArchive({
        catalogs: [copy],
        cases: copies,
        assets: [],
      });
      const [updatedCatalogs, updatedCases] = await Promise.all([
        repository.getCatalogs(),
        repository.getCases(),
      ]);
      setCatalogs(updatedCatalogs);
      setCases(updatedCases);
      setActiveCatalog(id);
      setCatalogModal(false);
      setEditingCatalog(null);
      setCatalogName("");
    } catch (copyError) {
      setCatalogError(`Не удалось дублировать каталог: ${copyError.message}`);
    }
  }

  async function deleteCatalog(catalog) {
    if (!canEdit) return;
    const count = cases.filter(
      (testCase) => testCase.catalogType === catalog.id,
    ).length;
    const message = `Удалить каталог «${catalog.label}»${count ? ` вместе с ${count} тестами` : ""}? Уже созданные регрессы и история результатов сохранятся.`;
    if (!(await showConfirm(message))) return;
    try {
      await repository.deleteCatalog(catalog.id);
      const [updatedCatalogs, updatedCases] = await Promise.all([
        repository.getCatalogs(),
        repository.getCases(),
      ]);
      setCatalogs(updatedCatalogs);
      setCases(updatedCases);
      if (activeCatalog === catalog.id)
        setActiveCatalog(updatedCatalogs[0]?.id || "");
      setCatalogModal(false);
      setEditingCatalog(null);
      setCatalogName("");
      setCatalogError("");
    } catch (deleteError) {
      setCatalogError(`Не удалось удалить каталог: ${deleteError.message}`);
    }
  }

  function openCatalogEditor(catalog) {
    if (!canEdit) return;
    setEditingCatalog(catalog);
    setCatalogName(catalog?.label || "");
    setCatalogFormat(catalog?.testFormat || "standard");
    setCatalogError("");
    setCatalogModal(true);
  }

  async function attachFiles(files) {
    if (!canEdit) return;
    setAssetError("");
    try {
      for (const file of files) {
        if (file.size > 20 * 1024 * 1024)
          throw new Error(`Файл «${file.name}» больше 20 МБ.`);
        const asset = {
          id: makeId(),
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          dataUrl: await fileAsDataUrl(file),
          source: "user",
          addedAt: new Date().toISOString(),
        };
        await repository.saveAsset(asset);
      }
      setAssets(await repository.getAssets());
    } catch (uploadError) {
      setAssetError(`Не удалось прикрепить файл: ${uploadError.message}`);
    }
  }

  async function removeAsset(asset) {
    if (!canEdit) return;
    if (!(await showConfirm(`Удалить файл «${asset.name}»?`))) return;
    try {
      await repository.deleteAsset(asset.id);
      setAssets(await repository.getAssets());
    } catch (deleteError) {
      setAssetError(`Не удалось удалить файл: ${deleteError.message}`);
    }
  }

  return (
    <>
      <div className="catalog-page-heading">
        <h1>Каталог тестов</h1>
        {canEdit && (
          <button
            className="button button-secondary"
            onClick={() => {
              setEditingCatalog(null);
              setCatalogName("");
              setCatalogFormat("standard");
              setCatalogError("");
              setCatalogModal(true);
            }}
          >
            Создать каталог
          </button>
        )}
      </div>
      <div className="panel catalog-selector-card">
        <div className="catalog-tabs" role="tablist" aria-label="Каталоги">
          {catalogs.map((catalog) => (
            <div className="catalog-tab-item" key={catalog.id}>
              <button
                className={`catalog-tab ${activeCatalog === catalog.id ? "active" : ""}`}
                role="tab"
                aria-selected={activeCatalog === catalog.id}
                onClick={() => setActiveCatalog(catalog.id)}
              >
                <b>{catalog.label}</b>
                <small>
                  {formatTestCount(
                    cases.filter(
                      (testCase) => testCase.catalogType === catalog.id,
                    ).length,
                  )}
                </small>
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="catalog-edit-button"
                  aria-label={`Настроить каталог ${catalog.label}`}
                  title="Изменить или удалить каталог"
                  onClick={() => openCatalogEditor(catalog)}
                >
                  ⋮
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      {catalogs.length > 0 && (
        <div className="catalog-list-heading">
          <div className="catalog-list-title">
            <h2>
              {catalogs.find((catalog) => catalog.id === activeCatalog)?.label}
            </h2>
            <span className="count-pill">{filtered.length}</span>
          </div>
          <div className="catalog-toolbar">
            <label className="catalog-search">
              <span>⌕</span>
              <input
                aria-label="Поиск тестов"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Поиск тестов..."
              />
            </label>
            <button
              className="button button-secondary collapse-all-button"
              disabled={!filtered.length}
              onClick={toggleAllCases}
            >
              {allVisibleCollapsed ? "Развернуть все" : "Свернуть все"}
            </button>
            {canEdit && (
              <button
                className="button button-primary"
                onClick={() => open(null)}
              >
                Добавить тест
              </button>
            )}
          </div>
        </div>
      )}
      {catalogCases.length === 0 ? (
        <div className="panel catalog-empty-panel">
          <EmptyState
            icon="☷"
            title={
              catalogs.length
                ? "В этом каталоге пока нет тестов"
                : "Каталогов пока нет"
            }
          />
        </div>
      ) : (
        <div className="case-list">
          {filtered.map((testCase) => (
            <article className="case-row grouped-case-row" key={testCase.id}>
              <div className="case-main">
                <h3 className="case-title-heading">
                  <button
                    className="case-collapse-toggle"
                    type="button"
                    aria-expanded={!collapsedCaseIds.has(testCase.id)}
                    onClick={() => toggleCase(testCase.id)}
                  >
                    <span className="case-collapse-title">
                      <HighlightMatches text={testCase.title} query={query} />
                    </span>
                  </button>
                  {testCase.note?.trim() && (
                    <button
                      type="button"
                      className="case-comment-indicator"
                      aria-label={`Показать комментарий к тесту «${testCase.title}»`}
                      title="Показать комментарий"
                      onClick={() => setViewingComment(testCase)}
                    >
                      !
                    </button>
                  )}
                </h3>
                {!collapsedCaseIds.has(testCase.id) && (
                  <ol className="catalog-steps">
                    {(testCase.steps || []).map((step, index) => (
                      <li key={step.id || `${testCase.id}-${index}`}>
                        {isSeparator(step) ? (
                          <hr className="catalog-divider" />
                        ) : (
                          <div
                            className={`catalog-step-content ${isHeading(step) ? "catalog-subheading" : ""}`}
                          >
                            {!isHeading(step) && (
                              <span className="catalog-step-number">
                                {(testCase.steps || [])
                                  .slice(0, index)
                                  .filter(
                                    (item) =>
                                      !isHeading(item) && !isSeparator(item),
                                  ).length + 1}
                              </span>
                            )}
                            <div className="catalog-step-copy">
                              <p>
                                {isHeading(step) ? (
                                  <HighlightMatches
                                    text={step.title}
                                    query={query}
                                  />
                                ) : (
                                  <CollapsibleCaseText
                                    text={step.title}
                                    content={step.accordionContent}
                                    renderText={(text) => (
                                      <HighlightMatches
                                        text={text}
                                        query={query}
                                      />
                                    )}
                                  />
                                )}
                              </p>
                            </div>
                          </div>
                        )}
                        {!canEdit &&
                          step.cft &&
                          Object.entries(step.cft).map(([key, value]) =>
                            value ? (
                              <small className="case-note" key={key}>
                                {key}: {String(value)}
                              </small>
                            ) : null,
                          )}
                        {step.note && (
                          <small className="case-note">{step.note}</small>
                        )}
                        {step.automation?.map((automation, i) => (
                          <small className="automation-note" key={i}>
                            <b>Автоматизация:</b> {automation.value}
                          </small>
                        ))}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              {canEdit && (
                <div className="case-actions case-order-actions">
                  <button
                    className="icon-button"
                    aria-label={`Переместить «${testCase.title}» выше`}
                    title="Переместить выше"
                    disabled={
                      catalogCases.findIndex(
                        (item) => item.id === testCase.id,
                      ) === 0
                    }
                    onClick={() => moveCase(testCase, -1)}
                  >
                    ↑
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Переместить «${testCase.title}» ниже`}
                    title="Переместить ниже"
                    disabled={
                      catalogCases.findIndex(
                        (item) => item.id === testCase.id,
                      ) ===
                      catalogCases.length - 1
                    }
                    onClick={() => moveCase(testCase, 1)}
                  >
                    ↓
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Редактировать"
                    onClick={() => open(testCase)}
                  >
                    ✎
                  </button>
                  <button
                    className="icon-button danger"
                    aria-label="Удалить"
                    onClick={() => remove(testCase)}
                  >
                    ×
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <div className="panel asset-library">
        <div className="asset-library-heading">
          <h3>
            Материалы и вложения{" "}
            <span className="count-pill">{assets.length}</span>
          </h3>
          {canEdit && (
            <label className="button button-secondary asset-upload-button">
              Прикрепить файл
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx,.txt,.rtf,.xlsx,.ppt,.pptx"
                multiple
                onChange={(event) => {
                  attachFiles(Array.from(event.target.files || []));
                  event.target.value = "";
                }}
              />
            </label>
          )}
        </div>
        <p className="asset-library-help">
          Документы и изображения хранятся локально в приложении. До 20 МБ на
          файл.
        </p>
        {assetError && (
          <div className="form-error asset-error">{assetError}</div>
        )}
        {assets.length > 0 && (
          <div className="asset-grid">
            {assets.map((asset) => {
              const isImage =
                (asset.mimeType || "").startsWith("image/") ||
                asset.dataUrl?.startsWith("data:image/");
              return (
                <div className="asset-card" key={asset.id}>
                  <a
                    className="asset-open"
                    href={asset.dataUrl}
                    target={isImage ? "_blank" : undefined}
                    rel="noreferrer"
                    download={isImage ? undefined : asset.name}
                  >
                    {isImage ? (
                      <img src={asset.dataUrl} alt={asset.name} />
                    ) : (
                      <span className="asset-file-icon">
                        {asset.mimeType === "application/pdf" ? "PDF" : "DOC"}
                      </span>
                    )}
                    <span>
                      <b>{asset.name}</b>
                      <small>
                        {asset.source === "user"
                          ? "Добавлено вручную"
                          : "Материал каталога"}
                      </small>
                    </span>
                  </a>
                  {canEdit && (
                    <button
                      className="asset-remove"
                      type="button"
                      aria-label={`Удалить файл ${asset.name}`}
                      title="Удалить файл"
                      onClick={() => removeAsset(asset)}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {canEdit && editing !== null && draft && (
        <CaseEditor
          editing={editing}
          draft={draft}
          setEditing={setEditing}
          setDraft={setDraft}
          save={save}
          catalogs={catalogs}
          blankCftStep={blankCftStep}
          blankHeading={blankHeading}
          blankSeparator={blankSeparator}
          blankStep={blankStep}
          isHeading={isHeading}
          isSeparator={isSeparator}
          autoResizeTextarea={autoResizeTextarea}
          updateStep={updateStep}
          moveStep={moveStep}
          error={error}
          busy={busy}
        />
      )}
      {viewingComment && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewingComment(null);
          }}
        >
          <div
            className="edit-modal comment-view-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="case-comment-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="case-comment-title">Комментарий</h2>
                <p>{viewingComment.title}</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Закрыть"
                onClick={() => setViewingComment(null)}
              >
                ×
              </button>
            </div>
            <p className="comment-view-text">{viewingComment.note}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setViewingComment(null)}
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
      {canEdit && catalogModal && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setCatalogModal(false);
              setEditingCatalog(null);
              setCatalogError("");
            }
          }}
        >
          <form
            className="edit-modal catalog-editor-modal"
            onSubmit={saveCatalog}
          >
            <div className="modal-heading">
              <div>
                <h2>
                  {editingCatalog ? "Настроить каталог" : "Создать каталог"}
                </h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Закрыть"
                onClick={() => {
                  setCatalogModal(false);
                  setEditingCatalog(null);
                  setCatalogError("");
                }}
              >
                ×
              </button>
            </div>
            <label className="field-label">
              Название каталога
              <input
                autoFocus
                value={catalogName}
                onChange={(event) => setCatalogName(event.target.value)}
              />
            </label>
            {!editingCatalog && (
              <label className="field-label">
                Формат каталога
                <select
                  value={catalogFormat}
                  onChange={(event) => setCatalogFormat(event.target.value)}
                >
                  <option value="standard">Обычный список кейсов</option>
                  <option value="cft">ЦФТ — таблица операций</option>
                </select>
              </label>
            )}
            {catalogError && <div className="form-error">{catalogError}</div>}
            <div className="modal-actions catalog-modal-actions">
              {editingCatalog && (
                <>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => duplicateCatalog(editingCatalog)}
                  >
                    Дублировать
                  </button>
                  <button
                    type="button"
                    className="button button-danger"
                    disabled={catalogs.length <= 1}
                    title={
                      catalogs.length <= 1
                        ? "Нельзя удалить последний каталог"
                        : undefined
                    }
                    onClick={() => deleteCatalog(editingCatalog)}
                  >
                    Удалить каталог
                  </button>
                </>
              )}
              <span className="modal-actions-spacer" />
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setCatalogModal(false);
                  setEditingCatalog(null);
                  setCatalogError("");
                }}
              >
                Отмена
              </button>
              <button className="button button-primary">
                {editingCatalog ? "Сохранить" : "Создать каталог"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
