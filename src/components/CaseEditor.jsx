import React from "react";

export default function CaseEditor({
  editing,
  draft,
  setEditing,
  setDraft,
  save,
  catalogs,
  blankCftStep,
  blankHeading,
  blankSeparator,
  blankStep,
  isHeading,
  isSeparator,
  autoResizeTextarea,
  updateStep,
  moveStep,
  error,
  busy,
}) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setEditing(null);
          setDraft(null);
        }
      }}
    >
      <form className="edit-modal case-editor-modal" onSubmit={save}>
        <div className="modal-heading">
          <div>
            <h2>{editing.id ? "Редактировать тест" : "Новая проверка"}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={() => {
              setEditing(null);
              setDraft(null);
            }}
          >
            ×
          </button>
        </div>
        <label className="field-label">
          Заголовок
          <input
            autoFocus
            value={draft.title}
            onChange={(event) =>
              setDraft({ ...draft, title: event.target.value })
            }
            placeholder="Например, Регистрация и доступ"
          />
        </label>
        <div className="step-editor-heading">
          <b>
            {catalogs.find((catalog) => catalog.id === draft.catalogType)
              ?.testFormat === "cft"
              ? "Операции"
              : "Кейсы проверки"}
          </b>
          <div className="step-editor-add-actions">
            {catalogs.find((catalog) => catalog.id === draft.catalogType)
              ?.testFormat === "cft" ? (
              <>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      steps: [...current.steps, blankCftStep()],
                    }))
                  }
                >
                  Добавить операцию
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      steps: [...current.steps, blankHeading()],
                    }))
                  }
                >
                  Подзаголовок
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      steps: [...current.steps, blankSeparator()],
                    }))
                  }
                >
                  Разделитель
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      steps: [...current.steps, blankStep()],
                    }))
                  }
                >
                  Добавить кейс
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      steps: [...current.steps, blankHeading()],
                    }))
                  }
                >
                  Подзаголовок
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      steps: [...current.steps, blankSeparator()],
                    }))
                  }
                >
                  Разделитель
                </button>
              </>
            )}
          </div>
        </div>
        <div className="step-editor-list">
          {draft.steps.map((step, index) => (
            <div
              className={`step-editor-row${isHeading(step) ? " step-editor-heading-row" : ""}${isSeparator(step) ? " step-editor-separator-row" : ""}`}
              key={step.id || index}
            >
              {!isSeparator(step) &&
                (isHeading(step) ? null : (
                  <span className="step-editor-number">
                    {draft.steps
                      .slice(0, index)
                      .filter((item) => !isHeading(item) && !isSeparator(item))
                      .length + 1}
                  </span>
                ))}
              {isSeparator(step) ? (
                <div className="editor-divider-preview">
                  <hr />
                </div>
              ) : (
                <div className="step-editor-fields">
                  <div className="step-editor-title-row">
                    <textarea
                      ref={autoResizeTextarea}
                      className={
                        isHeading(step) ? "step-editor-subheading" : ""
                      }
                      aria-label={
                        isHeading(step)
                          ? `Текст подзаголовка ${draft.steps.slice(0, index).filter(isHeading).length + 1}`
                          : `Текст кейса ${draft.steps.slice(0, index).filter((item) => !isHeading(item) && !isSeparator(item)).length + 1}`
                      }
                      rows="1"
                      value={step.title}
                      onChange={(event) => {
                        autoResizeTextarea(event.currentTarget);
                        updateStep(index, { title: event.target.value });
                      }}
                      placeholder={
                        isHeading(step)
                          ? "Название раздела"
                          : "Опишите проверяемое действие или ожидаемый результат"
                      }
                    />
                    {!isHeading(step) &&
                      step.accordionContent === undefined && (
                        <button
                          type="button"
                          className="step-accordion-add"
                          onClick={() =>
                            updateStep(index, { accordionContent: "" })
                          }
                        >
                          + список
                        </button>
                      )}
                  </div>
                  {!isHeading(step) && step.accordionContent !== undefined && (
                    <>
                      <textarea
                        ref={autoResizeTextarea}
                        aria-label="Содержимое списка кейса"
                        placeholder="Введите список или описание"
                        rows="3"
                        value={step.accordionContent}
                        onChange={(event) => {
                          autoResizeTextarea(event.currentTarget);
                          updateStep(index, {
                            accordionContent: event.target.value,
                          });
                        }}
                      />
                      <button
                        type="button"
                        className="case-text-toggle"
                        onClick={() =>
                          updateStep(index, { accordionContent: undefined })
                        }
                      >
                        Удалить список
                      </button>
                    </>
                  )}
                </div>
              )}
              <div className="step-editor-actions">
                <button
                  type="button"
                  aria-label="Переместить выше"
                  title="Переместить выше"
                  disabled={index === 0}
                  onClick={() => moveStep(index, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Переместить ниже"
                  title="Переместить ниже"
                  disabled={index === draft.steps.length - 1}
                  onClick={() => moveStep(index, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={
                    isHeading(step)
                      ? "Удалить подзаголовок"
                      : isSeparator(step)
                        ? "Удалить разделитель"
                        : "Удалить кейс"
                  }
                  title="Удалить"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      steps: current.steps.filter((_, i) => i !== index),
                    }))
                  }
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
        {catalogs.find((catalog) => catalog.id === draft.catalogType)
          ?.testFormat !== "cft" && (
          <label className="field-label">
            Общий комментарий
            <textarea
              rows="2"
              value={draft.note || ""}
              onChange={(event) =>
                setDraft({ ...draft, note: event.target.value })
              }
            />
          </label>
        )}
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              setEditing(null);
              setDraft(null);
            }}
          >
            Отмена
          </button>
          <button className="button button-primary" disabled={busy}>
            {busy ? "Сохранение…" : "Сохранить тест"}
          </button>
        </div>
      </form>
    </div>
  );
}
