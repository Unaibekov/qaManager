import React, { useRef, useState } from "react";
import { useAppDialog } from "../../components/AppDialog.jsx";
import CollapsibleCaseText from "../../components/common/CollapsibleCaseText.jsx";
import { makeId } from "../../services/database.js";
import { fileAsDataUrl } from "../../utils/files.js";
import { runStatuses, runStatusTone } from "./constants.js";
import RunAttachments from "./RunAttachments.jsx";
import StatusPicker from "./StatusPicker.jsx";

export default function RegressionResults({
  groups,
  results,
  selected,
  statusFilter,
  onSave,
  onSaveGroup,
}) {
  const { alert: showAlert } = useAppDialog();
  const headerRef = useRef(null);
  const [expandedCompletedGroups, setExpandedCompletedGroups] = useState(
    () => new Set(),
  );
  const [viewingComment, setViewingComment] = useState(null);
  const resultByCasePlatform = new Map(
    results
      .filter((result) => result.regressionId === selected.id)
      .map((result) => [`${result.caseId}:${result.platform}`, result]),
  );
  if (!groups.length)
    return <div className="empty-filter">В регрессе пока нет тестов.</div>;
  const inferredPlatforms = [
    ...new Set(
      groups.flatMap((group) =>
        group.steps.flatMap((step) => step.platforms || []),
      ),
    ),
  ];
  const columns = selected.platforms?.length
    ? selected.platforms
    : inferredPlatforms.length
      ? inferredPlatforms
      : ["WEB"];
  const gridStyle = {
    gridTemplateColumns: `minmax(24rem, 1fr) repeat(${columns.length}, var(--layout-platform)) 5rem`,
  };
  const tableMinWidth = `calc(29rem + ${columns.map(() => "var(--layout-platform)").join(" + ")})`;
  function matchesStep(step) {
    if (step.kind === "heading" || step.kind === "separator") return false;
    if (!statusFilter) return true;
    return columns.some((platform) => {
      if (step.platforms?.length && !step.platforms.includes(platform))
        return false;
      const status = resultByCasePlatform.get(`${step.id}:${platform}`)?.status;
      return statusFilter.includes(
        runStatuses.includes(status) ? status : "Не проверено",
      );
    });
  }
  const hasMatches = groups.some((group) => group.steps.some(matchesStep));
  return (
    <>
      <div
        className="run-table-shell"
        role="table"
        aria-label="Результаты регресса"
      >
        <div className="run-table-header-viewport" ref={headerRef}>
          <div
            className="run-table-header"
            style={{ ...gridStyle, minWidth: tableMinWidth }}
            role="row"
          >
            <b role="columnheader">Операции/функционал</b>
            {columns.map((platform) => (
              <b role="columnheader" key={platform}>
                {platform}
              </b>
            ))}
            <b role="columnheader" aria-label="Дополнительно" />
          </div>
        </div>
        <div
          className="run-table-wrap"
          onScroll={(event) => {
            if (headerRef.current)
              headerRef.current.scrollLeft = event.currentTarget.scrollLeft;
          }}
        >
          <div
            className="run-table"
            style={{ ...gridStyle, minWidth: tableMinWidth }}
          >
            <div className="run-case-list">
              {groups.map((group) => {
                const testSteps = group.steps.filter(
                  (step) =>
                    step.kind !== "heading" && step.kind !== "separator",
                );
                const applicableSlots = testSteps.flatMap((step) =>
                  columns
                    .filter(
                      (platform) =>
                        !step.platforms?.length ||
                        step.platforms.includes(platform),
                    )
                    .map((platform) =>
                      (
                        resultByCasePlatform.get(`${step.id}:${platform}`)
                          ?.status || "Не проверено"
                      ).trim(),
                    ),
                );
                const isAllSuccessful =
                  applicableSlots.length > 0 &&
                  applicableSlots.every(
                    (status) => runStatusTone[status] === "success",
                  );
                const collapsed =
                  !statusFilter &&
                  isAllSuccessful &&
                  !expandedCompletedGroups.has(group.id);
                const matchingSteps = group.steps.map(matchesStep);
                function isVisibleStructure(step, index) {
                  if (!statusFilter) return true;
                  if (step.kind === "heading") {
                    const nextHeading = group.steps.findIndex(
                      (item, next) => next > index && item.kind === "heading",
                    );
                    return matchingSteps
                      .slice(
                        index + 1,
                        nextHeading === -1 ? undefined : nextHeading,
                      )
                      .some(Boolean);
                  }
                  return (
                    matchingSteps.slice(0, index).some(Boolean) &&
                    matchingSteps.slice(index + 1).some(Boolean)
                  );
                }
                return (
                  <section
                    className={`run-group ${collapsed ? "run-group-collapsed" : ""}`}
                    key={`${selected.id}-${group.id}`}
                    role="rowgroup"
                    hidden={
                      Boolean(statusFilter) && !matchingSteps.some(Boolean)
                    }
                  >
                    <div className="run-group-heading">
                      {isAllSuccessful ? (
                        <button
                          type="button"
                          className="run-group-title-toggle"
                          aria-expanded={!collapsed}
                          onClick={() => {
                            setExpandedCompletedGroups((current) => {
                              const next = new Set(current);
                              if (collapsed) next.add(group.id);
                              else next.delete(group.id);
                              return next;
                            });
                          }}
                        >
                          <h3>{group.title}</h3>
                        </button>
                      ) : (
                        <div className="run-group-title-toggle run-group-title-static">
                          <h3>{group.title}</h3>
                        </div>
                      )}
                      {group.note?.trim() && (
                        <button
                          type="button"
                          className="case-comment-indicator run-comment-indicator"
                          aria-label={`Показать комментарий к тесту «${group.title}»`}
                          title="Показать комментарий"
                          onClick={() => setViewingComment(group)}
                        >
                          i
                        </button>
                      )}
                      {isAllSuccessful && (
                        <span className="run-group-complete-label">
                          Успешно
                        </span>
                      )}
                    </div>
                    {group.steps.map((step, index) => {
                      if (step.kind === "heading")
                        return (
                          <div
                            className="run-table-structural run-subheading"
                            role="row"
                            key={step.id || `${group.id}-${index}`}
                            hidden={
                              collapsed || !isVisibleStructure(step, index)
                            }
                          >
                            {step.title}
                          </div>
                        );
                      if (step.kind === "separator")
                        return (
                          <div
                            className="run-table-structural run-divider-row"
                            role="row"
                            key={step.id || `${group.id}-${index}`}
                            hidden={
                              collapsed || !isVisibleStructure(step, index)
                            }
                          >
                            <hr className="catalog-divider" />
                          </div>
                        );
                      const stepPlatforms = columns.filter(
                        (platform) =>
                          !step.platforms?.length ||
                          step.platforms.includes(platform),
                      );
                      const stepResults = stepPlatforms.map(
                        (platform) =>
                          resultByCasePlatform.get(`${step.id}:${platform}`) ||
                          {},
                      );
                      const stepStatuses = stepResults.map(
                        (result) => result.status || "Не проверено",
                      );
                      const stepTone =
                        stepStatuses.length &&
                        stepStatuses.every(
                          (status) => status === stepStatuses[0],
                        )
                          ? runStatusTone[stepStatuses[0]]
                          : "mixed";
                      const comment =
                        stepResults.find((item) => item.comment)?.comment || "";
                      return (
                        <div
                          className={`run-table-row run-row-${stepTone}`}
                          style={gridStyle}
                          role="row"
                          key={step.id || `${group.id}-${index}`}
                          hidden={
                            collapsed ||
                            Boolean(statusFilter && !matchingSteps[index])
                          }
                        >
                          <div className="run-table-step" role="cell">
                            <span className="catalog-step-number run-table-step-number">
                              {group.steps
                                .slice(0, index)
                                .filter(
                                  (item) =>
                                    item.kind !== "heading" &&
                                    item.kind !== "separator",
                                ).length + 1}
                            </span>
                            <b>
                              <CollapsibleCaseText
                                text={step.title}
                                content={step.accordionContent}
                              />
                            </b>
                          </div>
                          {columns.map((platform) => {
                            if (!stepPlatforms.includes(platform))
                              return (
                                <div
                                  className="run-table-unavailable"
                                  role="cell"
                                  key={platform}
                                >
                                  —
                                </div>
                              );
                            const result =
                              resultByCasePlatform.get(
                                `${step.id}:${platform}`,
                              ) || {};
                            const status = result.status || "Не проверено";
                            return (
                              <div
                                className="run-table-status"
                                role="cell"
                                key={platform}
                              >
                                <StatusPicker
                                  value={status}
                                  options={runStatuses}
                                  label={`${platform}, ${step.title}`}
                                  disabled={selected.status !== "active"}
                                  onChange={async (nextStatus) => {
                                    const saved = await onSave(step, platform, {
                                      status: nextStatus,
                                    });
                                    if (saved && nextStatus !== "Успешно")
                                      setExpandedCompletedGroups((current) => {
                                        const next = new Set(current);
                                        next.delete(group.id);
                                        return next;
                                      });
                                  }}
                                  onMarkAll={() =>
                                    onSaveGroup(
                                      group.steps.filter(
                                        (item) =>
                                          item.kind !== "heading" &&
                                          item.kind !== "separator" &&
                                          (!item.platforms?.length ||
                                            item.platforms.includes(platform)),
                                      ),
                                      platform,
                                      { status: "Успешно" },
                                    )
                                  }
                                />
                              </div>
                            );
                          })}
                          <div className="run-table-comment" role="cell">
                            <RunAttachments
                              comment={comment}
                              onCommentChange={(value) =>
                                stepPlatforms.forEach((platform) =>
                                  onSave(step, platform, { comment: value }),
                                )
                              }
                              attachments={[
                                ...new Map(
                                  stepResults
                                    .flatMap(
                                      (result) => result.attachments || [],
                                    )
                                    .map((attachment) => [
                                      attachment.id,
                                      attachment,
                                    ]),
                                ).values(),
                              ]}
                              disabled={selected.status !== "active"}
                              onAdd={async (item) => {
                                try {
                                  let attachment = item;
                                  if (item.type === "photo") {
                                    if (item.file.size > 20 * 1024 * 1024) {
                                      await showAlert(
                                        "Размер фото не должен превышать 20 МБ.",
                                      );
                                      return false;
                                    }
                                    attachment = {
                                      id: makeId(),
                                      type: "photo",
                                      name: item.file.name,
                                      mimeType: item.file.type || "image/*",
                                      dataUrl: await fileAsDataUrl(item.file),
                                      addedAt: new Date().toISOString(),
                                    };
                                  }
                                  const saved = await Promise.all(
                                    stepPlatforms.map((platform) =>
                                      onSave(
                                        step,
                                        platform,
                                        {},
                                        { add: attachment },
                                      ),
                                    ),
                                  );
                                  return saved.every(Boolean);
                                } catch (attachmentError) {
                                  await showAlert(
                                    `Не удалось сохранить вложение: ${attachmentError.message}`,
                                  );
                                  return false;
                                }
                              }}
                              onRemove={async (attachmentId) =>
                                (
                                  await Promise.all(
                                    stepPlatforms.map((platform) =>
                                      onSave(
                                        step,
                                        platform,
                                        {},
                                        { removeId: attachmentId },
                                      ),
                                    ),
                                  )
                                ).every(Boolean)
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {statusFilter && !hasMatches && (
        <div className="empty-filter">Нет кейсов с выбранными статусами.</div>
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
            aria-labelledby="run-case-comment-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="run-case-comment-title">Комментарий к тесту</h2>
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
    </>
  );
}
