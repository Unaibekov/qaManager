import React, { useRef, useState } from "react";
import { changeAdminPassword } from "./authService.js";

function PasswordField({ label, value, onChange, autoComplete, autoFocus }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="field-label">
      {label}
      <span className="change-password-field">
        <input
          autoFocus={autoFocus}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          required
        />
        <button
          type="button"
          className="change-password-toggle"
          aria-label={`${visible ? "Скрыть" : "Показать"} ${label.toLocaleLowerCase("ru")}`}
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3 21 21" />}
          </svg>
        </button>
      </span>
    </label>
  );
}

export default function ChangePasswordDialog({ onClose }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    if (!/^\d{4}$/.test(password))
      return setError("Новый пароль должен состоять из 4 цифр.");
    if (password !== confirmation)
      return setError("Новые пароли не совпадают.");
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await changeAdminPassword(current, password);
      onClose(true);
    } catch (err) {
      setError(err.message || "Не удалось изменить пароль.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <form
        className="edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        onSubmit={submit}
      >
        <div className="modal-heading">
          <h2 id="change-password-title">Изменить пароль</h2>
          <button
            className="icon-button"
            type="button"
            aria-label="Закрыть"
            disabled={busy}
            onClick={() => onClose(false)}
          >
            ×
          </button>
        </div>
        <PasswordField
          label="Текущий пароль"
          autoFocus
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
        <PasswordField
          label="Новый пароль"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <PasswordField
          label="Повторите новый пароль"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <button
            className="button button-secondary"
            type="button"
            disabled={busy}
            onClick={() => onClose(false)}
          >
            Отмена
          </button>
          <button className="button button-primary" disabled={busy}>
            {busy ? "Сохранение…" : "Сохранить"}
          </button>
        </div>
      </form>
    </div>
  );
}
