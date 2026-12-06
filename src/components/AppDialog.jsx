import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const activeDialog = useRef(null);
  const queuedDialogs = useRef([]);

  const request = useCallback(
    (options) =>
      new Promise((resolve) => {
        const next = { id: `${Date.now()}-${Math.random()}`, options, resolve };
        if (activeDialog.current) queuedDialogs.current.push(next);
        else {
          activeDialog.current = next;
          setDialog(next);
        }
      }),
    [],
  );

  const finish = useCallback((value) => {
    const current = activeDialog.current;
    if (!current) return;
    current.resolve(value);
    const next = queuedDialogs.current.shift() || null;
    activeDialog.current = next;
    setDialog(next);
  }, []);

  const api = useMemo(
    () => ({
      alert: (message, title = "Сообщение") =>
        request({ type: "alert", message, title }),
      confirm: (message, title = "Подтверждение") =>
        request({ type: "confirm", message, title }),
      prompt: (message, title = "Введите значение", defaultValue = "") =>
        request({
          type: "prompt",
          message,
          title,
          defaultValue,
          confirmLabel: "Добавить",
        }),
    }),
    [request],
  );

  return (
    <DialogContext.Provider value={api}>
      {children}
      {dialog && (
        <Dialog key={dialog.id} options={dialog.options} onFinish={finish} />
      )}
    </DialogContext.Provider>
  );
}

export function useAppDialog() {
  const context = useContext(DialogContext);
  if (!context)
    throw new Error("useAppDialog must be used inside DialogProvider");
  return context;
}

function Dialog({ options, onFinish }) {
  const [value, setValue] = useState(options.defaultValue || "");
  const inputRef = useRef(null);
  const isPrompt = options.type === "prompt";

  useEffect(() => {
    if (isPrompt) inputRef.current?.focus();
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onFinish(isPrompt ? null : false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPrompt, onFinish]);

  function submit(event) {
    event.preventDefault();
    onFinish(isPrompt ? value : true);
  }

  return (
    <div
      className="modal-backdrop app-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget)
          onFinish(isPrompt ? null : false);
      }}
    >
      <form
        className="edit-modal app-dialog"
        role={options.type === "alert" ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby="app-dialog-title"
        onSubmit={submit}
      >
        <div className="modal-heading">
          <h2 id="app-dialog-title">{options.title}</h2>
        </div>
        <p className="app-dialog-message">{options.message}</p>
        {isPrompt && (
          <input
            ref={inputRef}
            className="app-dialog-input"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
        <div className="modal-actions">
          {(options.type === "confirm" || isPrompt) && (
            <button
              type="button"
              autoFocus={options.type === "confirm"}
              className="button button-secondary"
              onClick={() => onFinish(isPrompt ? null : false)}
            >
              Отмена
            </button>
          )}
          <button
            autoFocus={options.type === "alert"}
            className="button button-primary"
          >
            {options.type === "alert"
              ? "ОК"
              : options.confirmLabel || "Подтвердить"}
          </button>
        </div>
      </form>
    </div>
  );
}
