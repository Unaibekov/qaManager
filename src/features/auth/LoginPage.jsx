import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "./useAuth.js";

export default function LoginPage() {
  const { loginAsAdmin, loginAsGuest, passwordConfigured, authError } =
    useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const busyRef = useRef(false);
  const passwordRef = useRef(null);
  useEffect(() => {
    if (modalOpen) passwordRef.current?.focus();
  }, [modalOpen]);

  async function submit(event) {
    event.preventDefault();
    if (busyRef.current) return;
    setError("");
    if (passwordConfigured === false && password !== confirmation) {
      setError("Пароли не совпадают.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await loginAsAdmin(password);
    } catch (err) {
      setError(err.message || "Не удалось выполнить вход.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function enterAsGuest() {
    if (busyRef.current) return;
    setPassword("");
    setConfirmation("");
    setVisible(false);
    loginAsGuest();
  }

  return (
    <main className="login-screen">
      <div className="login-shade" aria-hidden="true" />
      <section className="login-content" aria-label="Вход в QA Manager">
        <img
          className="login-logo"
          src="/images/bug-hunters-logo.png"
          alt="Bug Hunters"
        />
        <button
          type="button"
          className="login-button"
          onClick={() => setModalOpen(true)}
        >
          Войти
        </button>
      </section>
      {modalOpen && (
        <div className="login-modal-backdrop">
          <div
            className="login-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-title"
          >
            <p className="login-app-name">QA REGRESSION MANAGER</p>
            <h1 id="login-title">Войти</h1>
            <form onSubmit={submit}>
              <label className="field-label">
                {passwordConfigured === false ? "Создайте пароль" : "Пароль"}
                <span className="login-password">
                  <input
                    ref={passwordRef}
                    autoComplete={
                      passwordConfigured === false
                        ? "new-password"
                        : "current-password"
                    }
                    type={visible ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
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
              {passwordConfigured === false && (
                <label className="field-label">
                  Повторите пароль
                  <input
                    type={visible ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                    required
                  />
                </label>
              )}
              {(error || authError) && (
                <div className="form-error" role="alert">
                  {error || authError}
                </div>
              )}
              <button
                className="button button-primary login-submit"
                disabled={busy || passwordConfigured === null}
              >
                {passwordConfigured === false
                  ? "Сохранить пароль и войти"
                  : "Войти"}
              </button>
              <button
                type="button"
                className="login-guest-link"
                onClick={enterAsGuest}
                disabled={busy}
              >
                Войти как гость
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
