import React, { useEffect, useState } from "react";
import CaseCatalog from "./components/CaseCatalog.jsx";
import BugLogo from "./components/BugLogo.jsx";

import { useAppData } from "./hooks/useAppData.js";
import LoginPage from "./features/auth/LoginPage.jsx";
import ChangePasswordDialog from "./features/auth/ChangePasswordDialog.jsx";
import { useAuth } from "./features/auth/useAuth.js";
import KnowledgeBase from "./features/knowledge/KnowledgeBase.jsx";
import ImportExportPage from "./features/transfer/ImportExportPage.jsx";
import RegressionManager from "./features/regressions/RegressionManager.jsx";
import EmptyState from "./components/common/EmptyState.jsx";

const navigation = [
  {
    id: "cases",
    label: "Каталог тестов",
    icon: "catalog",
  },
  {
    id: "regressions",
    label: "Регрессы",
    icon: "regression",
  },
  {
    id: "knowledge",
    label: "База знаний",
    icon: "knowledge",
  },
  {
    id: "history",
    label: "История",
    icon: "history",
  },
  {
    id: "transfer",
    label: "Импорт / экспорт",
    icon: "transfer",
  },
];

export default function App() {
  const { isAuthenticated, role } = useAuth();
  if (!isAuthenticated) return <LoginPage />;
  return <AdminApp key={role} />;
}

function AdminApp() {
  const { logout, canEdit } = useAuth();
  const [page, setPage] = useState("cases");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const {
    cases,
    setCases,
    regressions,
    setRegressions,
    assets,
    setAssets,
    catalogs,
    setCatalogs,
    dataReady,
    dataError,
    retryDataLoad,
    notice,
    setNotice,
  } = useAppData();
  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    const updateScrollState = () => setShowScrollTop(window.scrollY > 240);
    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollState);
  }, []);

  return (
    <div className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <BugLogo />
          </span>
          <span className="brand-copy">
            <span className="brand-label">
              BUG <b>HUNTERS</b>
            </span>
            <small>QA REGRESSION MANAGER</small>
          </span>
        </div>
        <nav aria-label={"Основная навигация"}>
          {navigation
            .filter(
              (item) =>
                canEdit || !["transfer", "regressions"].includes(item.id),
            )
            .map((item) => (
              <button
                key={item.id}
                aria-label={item.label}
                title={sidebarCollapsed ? item.label : undefined}
                className={`nav-item ${page === item.id ? "active" : ""}`}
                onClick={() => setPage(item.id)}
              >
                <span className="nav-icon" aria-hidden="true">
                  {item.icon === "catalog"
                    ? "▤"
                    : item.icon === "knowledge"
                      ? "▣"
                      : item.icon === "regression"
                        ? "◷"
                        : item.icon === "history"
                          ? "↻"
                          : "⇄"}
                </span>
                {item.label}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <span
              className="sidebar-profile-role"
              title={canEdit ? "Администратор" : "Гость"}
            >
              {canEdit ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              ) : (
                <svg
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
                </svg>
              )}
              <span>{canEdit ? "Администратор" : "Гость"}</span>
            </span>
            {canEdit && (
              <button
                type="button"
                className="sidebar-profile-action sidebar-profile-settings"
                title="Изменить пароль"
                aria-label="Изменить пароль"
                onClick={() => setPasswordDialogOpen(true)}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35A1.724 1.724 0 0 0 5.383 7.75c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.064Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className="sidebar-profile-action sidebar-profile-logout"
              title="Выйти"
              aria-label="Выйти"
              onClick={logout}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10" />
              </svg>
            </button>
          </div>
          <button
            type="button"
            className="nav-item sidebar-collapse-button"
            aria-label={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
            title={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
            onClick={() => setSidebarCollapsed((value) => !value)}
          >
            <span className="nav-icon">{sidebarCollapsed ? "»" : "«"}</span>
            {sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
          </button>
        </div>
      </aside>
      <main className="main-area">
        <section className="content">
          {notice && (
            <div className="notice" role="status">
              <span>{notice}</span>
              <button
                aria-label="Закрыть уведомление"
                onClick={() => setNotice("")}
              >
                ×
              </button>
            </div>
          )}
          {!dataReady ? (
            dataError ? (
              <div className="panel">
                <p role="alert">{dataError}</p>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={retryDataLoad}
                >
                  Повторить загрузку
                </button>
              </div>
            ) : (
              <div className="app-loading-state" role="status">
                <span className="loading-indicator" /> Загрузка локальных
                данных…
              </div>
            )
          ) : page === "cases" ? (
            <CaseCatalog
              cases={cases}
              setCases={setCases}
              search={search}
              setSearch={setSearch}
              assets={assets}
              setAssets={setAssets}
              catalogs={catalogs}
              setCatalogs={setCatalogs}
            />
          ) : page === "knowledge" ? (
            <KnowledgeBase />
          ) : page === "transfer" && canEdit ? (
            <ImportExportPage
              cases={cases}
              setCases={setCases}
              regressions={regressions || []}
              setRegressions={setRegressions}
              assets={assets}
              setAssets={setAssets}
              catalogs={catalogs}
              setCatalogs={setCatalogs}
            />
          ) : (page === "regressions" && canEdit) || page === "history" ? (
            <RegressionManager
              cases={cases}
              catalogs={catalogs}
              regressions={regressions || []}
              setRegressions={setRegressions}
              historyOnly={page === "history"}
              dataReady={dataReady}
            />
          ) : (
            <div className="panel placeholder-panel">
              <EmptyState
                icon="◷"
                title="Создайте первый регресс"
                text="Новый регресс сохранит снимок тестов, чтобы история не менялась при редактировании каталога."
                action="Новый регресс"
                onAction={() => setPage("regressions")}
              />
            </div>
          )}{" "}
        </section>
      </main>
      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-button"
          aria-label="Наверх"
          title="Наверх"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          ↑
        </button>
      )}
      {canEdit && passwordDialogOpen && (
        <ChangePasswordDialog
          onClose={(changed) => {
            setPasswordDialogOpen(false);
            if (changed) setNotice("Пароль успешно изменён.");
          }}
        />
      )}
    </div>
  );
}
