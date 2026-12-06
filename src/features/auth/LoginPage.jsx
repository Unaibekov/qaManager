import React, { useState } from "react";
import { useAuth } from "./useAuth.js";

export default function LoginPage() {
  const { loginAsAdmin, loginAsGuest, passwordConfigured, authError } =
    useAuth();
  const [role, setRole] = useState("admin");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError("");
    if (role === "guest") {
      loginAsGuest();
      return;
    }
    if (passwordConfigured === false && password !== confirmation) {
      setError("Пароли не совпадают.");
      return;
    }
    setBusy(true);
    try {
      await loginAsAdmin(password);
    } catch (err) {
      setError(err.message || "Не удалось выполнить вход.");
    } finally {
      setBusy(false);
    }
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
            <h1 id="login-title">Вход в приложение</h1>
            <form onSubmit={submit}>
              <fieldset className="login-roles">
                <legend>Выберите роль</legend>
                <label>
                  <input
                    type="radio"
                    name="role"
                    checked={role === "admin"}
                    onChange={() => {
                      setRole("admin");
                      setError("");
                    }}
                  />{" "}
                  Администратор <small>Полный доступ</small>
                </label>
                <label>
                  <input
                    type="radio"
                    name="role"
                    checked={role === "guest"}
                    onChange={() => {
                      setRole("guest");
                      setError("");
                    }}
                  />{" "}
                  Гость <small>Доступ только для просмотра</small>
                </label>
              </fieldset>
              {role === "admin" ? (
                <>
                  <label className="field-label">
                    {passwordConfigured === false
                      ? "Создайте пароль"
                      : "Пароль"}
                    <span className="login-password">
                      <input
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
                        onClick={() => setVisible((value) => !value)}
                      >
                        {visible ? "Скрыть" : "Показать"}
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
                        onChange={(event) =>
                          setConfirmation(event.target.value)
                        }
                        required
                      />
                    </label>
                  )}
                </>
              ) : (
                <p>Доступен только просмотр данных</p>
              )}
              {(error || (role === "admin" && authError)) && (
                <div className="form-error" role="alert">
                  {error || authError}
                </div>
              )}
              <button
                className="button button-primary login-submit"
                disabled={
                  busy || (role === "admin" && passwordConfigured === null)
                }
              >
                {role === "guest"
                  ? "Войти как гость"
                  : passwordConfigured === false
                    ? "Сохранить пароль и войти"
                    : "Войти"}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
