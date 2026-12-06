import React, { useEffect, useState } from "react";
import CaseCatalog from "./components/CaseCatalog.jsx";

import { useAppData } from "./hooks/useAppData.js";
import LoginPage from "./features/auth/LoginPage.jsx";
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
          <span className="brand-mark">Q</span>
          <span className="brand-copy">
            <span className="brand-label">
              BUG <b>HUNTERS</b>
            </span>
            <small>QA REGRESSION MANAGER</small>
          </span>
        </div>
        <nav aria-label={"Основная навигация"}>
          {navigation
            .filter((item) => canEdit || item.id !== "transfer")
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
          <div
            className="local-status"
            title={
              canEdit
                ? "Администратор · Полный доступ"
                : "Гость · Только чтение"
            }
          >
            <span aria-hidden="true">{canEdit ? "◆" : "◉"}</span>
            {!sidebarCollapsed && (
              <span>
                <b>{canEdit ? "Администратор" : "Гость"}</b>
                <small>{canEdit ? "Полный доступ" : "Только чтение"}</small>
              </span>
            )}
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
          <button
            type="button"
            className="nav-item sidebar-logout-button"
            aria-label="Выйти на экран авторизации"
            title={sidebarCollapsed ? "Выйти" : undefined}
            onClick={logout}
          >
            <span className="nav-icon" aria-hidden="true">
              ↪
            </span>
            {"Выйти"}
          </button>
        </div>
      </aside>
      <main className="main-area">
        <section className="content">
          {notice && (
            <div className="notice" role="status">
              <span>{notice}</span>
              <button onClick={() => setNotice("")}>Г—</button>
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
          ) : page === "regressions" || page === "history" ? (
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
                icon="в—·"
                title="РЎРѕР·РґР°Р№С‚Рµ РїРµСЂРІС‹Р№ СЂРµРіСЂРµСЃСЃ"
                text="РќРѕРІС‹Р№ СЂРµРіСЂРµСЃСЃ СЃРѕС…СЂР°РЅРёС‚ СЃРЅРёРјРѕРє С‚РµСЃС‚РѕРІ, С‡С‚РѕР±С‹ РёСЃС‚РѕСЂРёСЏ РЅРµ РјРµРЅСЏР»Р°СЃСЊ РїСЂРё СЂРµРґР°РєС‚РёСЂРѕРІР°РЅРёРё РєР°С‚Р°Р»РѕРіР°."
                action="РќРѕРІС‹Р№ СЂРµРіСЂРµСЃСЃ"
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
          aria-label="РќР°РІРµСЂС…"
          title="РќР°РІРµСЂС…"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          в†‘
        </button>
      )}
    </div>
  );
}
