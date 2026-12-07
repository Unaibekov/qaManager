import React, { useRef, useState } from "react";
import { changeAdminPassword } from "./authService.js";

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
    if (password.length < 8)
      return setError("Новый пароль должен содержать не менее 8 символов.");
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
        <label className="field-label">
          Текущий пароль
          <input
            autoFocus
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            required
          />
        </label>
        <label className="field-label">
          Новый пароль
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <label className="field-label">
          Повторите новый пароль
          <input
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            required
          />
        </label>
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
