import React, { useEffect, useRef, useState } from 'react';
import CaseCatalog from './components/CaseCatalog.jsx';
import { useAppDialog } from './components/AppDialog.jsx';
import { makeId, repository } from './services/database.js';
import { executionGroups } from './services/caseModel.js';

const navigation = [
  { id: 'cases', label: 'Каталог тестов', icon: 'catalog' },
  { id: 'regressions', label: 'Регрессы', icon: 'regression' },
  { id: 'knowledge', label: 'База знаний', icon: 'knowledge' },
  { id: 'history', label: 'История', icon: 'history' },
  { id: 'transfer', label: 'Импорт / экспорт', icon: 'transfer' },
];

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => sessionStorage.getItem('qa-manager-session') === 'active');
  const [page, setPage] = useState('cases');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [cases, setCases] = useState([]);
  const [regressions, setRegressions] = useState([]);
  const [assets, setAssets] = useState([]);
  const [catalogs, setCatalogs] = useState([]);
  const [dataReady, setDataReady] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    const updateScrollState = () => setShowScrollTop(window.scrollY > 240);
    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      try {
        const runs = await repository.getRegressions();
        if (!cancelled) { setRegressions(runs); setDataReady(true); }
        const [items, importedAssets, savedCatalogs] = await Promise.all([repository.getCases(), repository.getAssets(), repository.getCatalogs()]);
        if (!cancelled) { setCases(items); setAssets(importedAssets); setCatalogs(savedCatalogs); }
      } catch (error) {
        if (!cancelled) { setNotice(`Не удалось открыть локальную базу: ${error.message}`); setDataReady(true); }
      }
    }
    initialize();
    return () => { cancelled = true; };
  }, []);

  if (!isAuthenticated) {
    return <LoginPage onLogin={() => { sessionStorage.setItem('qa-manager-session', 'active'); setIsAuthenticated(true); }} />;
  }

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">Q</span><span className="brand-copy"><span className="brand-label">BUG <b>HUNTERS</b></span><small>QA REGRESSION MANAGER</small></span></div>
        <nav aria-label="Основная навигация">
          {navigation.map((item) => <button key={item.id} aria-label={item.label} title={sidebarCollapsed ? item.label : undefined} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => setPage(item.id)}><span className="nav-icon" aria-hidden="true">{item.icon === 'catalog' ? '▤' : item.icon === 'knowledge' ? '▣' : item.icon === 'regression' ? '◷' : item.icon === 'history' ? '↻' : '⇄'}</span>{item.label}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <button type="button" className="nav-item sidebar-collapse-button" aria-label={sidebarCollapsed ? 'Развернуть меню' : 'Свернуть меню'} title={sidebarCollapsed ? 'Развернуть меню' : 'Свернуть меню'} onClick={() => setSidebarCollapsed(value => !value)}><span className="nav-icon">{sidebarCollapsed ? '»' : '«'}</span>{sidebarCollapsed ? 'Развернуть меню' : 'Свернуть меню'}</button>
          <button type="button" className="nav-item sidebar-logout-button" aria-label="Выйти на экран авторизации" title={sidebarCollapsed ? 'Выйти' : undefined} onClick={() => { sessionStorage.removeItem('qa-manager-session'); setIsAuthenticated(false); }}><span className="nav-icon" aria-hidden="true">↪</span>Выйти</button>
        </div>
      </aside>
      <main className="main-area">
        <section className="content">
          {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice('')}>×</button></div>}
          {!dataReady ? <div className="app-loading-state" role="status"><span className="loading-indicator" />Загрузка локальных данных…</div> : page === 'cases' ? <CaseCatalog cases={cases} setCases={setCases} search={search} setSearch={setSearch} assets={assets} setAssets={setAssets} catalogs={catalogs} setCatalogs={setCatalogs} /> : page === 'knowledge' ? <KnowledgeBase /> : page === 'transfer' ? <ImportExportPage cases={cases} setCases={setCases} regressions={regressions || []} assets={assets} setAssets={setAssets} catalogs={catalogs} setCatalogs={setCatalogs} /> : (page === 'regressions' || page === 'history') ? <RegressionManager cases={cases} catalogs={catalogs} regressions={regressions || []} setRegressions={setRegressions} historyOnly={page === 'history'} dataReady={dataReady} /> : <div className="panel placeholder-panel"><EmptyState icon="◷" title="Создайте первый регресс" text="Новый регресс сохранит снимок тестов, чтобы история не менялась при редактировании каталога." action="Новый регресс" onAction={() => setPage('regressions')} /></div>}        </section>
      </main>
      {showScrollTop && <button type="button" className="scroll-top-button" aria-label="Наверх" title="Наверх" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>}
    </div>
  );
}

function LoginPage({ onLogin }) {
  return <main className="login-screen">
    <div className="login-shade" aria-hidden="true" />
    <section className="login-content" aria-label="Вход в QA Manager">
      <img className="login-logo" src="/images/bug-hunters-logo.png" alt="Охотники за багами — Bug Hunters" />
      <button type="button" className="login-button" onClick={onLogin}>Войти</button>
    </section>
  </main>;
}

function KnowledgeBase() {
  const { confirm: showConfirm, prompt: showPrompt } = useAppDialog();
  const defaultTabs = [
    { id: 'knowledge-accounts', label: 'Учетные записи' },
    { id: 'knowledge-details', label: 'Реквизиты' },
    { id: 'knowledge-mocks', label: 'Моки' },
  ];
  const [tabs, setTabs] = useState([]);
  const [activeTab, setActiveTab] = useState(null);
  const [entries, setEntries] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [entryDraft, setEntryDraft] = useState(null);
  const [entryActiveTab, setEntryActiveTab] = useState('details');
  const [entryDragOver, setEntryDragOver] = useState(false);
  const [logEditorDraft, setLogEditorDraft] = useState(null);
  const [logPreview, setLogPreview] = useState(null);
  const [tabEditOpen, setTabEditOpen] = useState(false);
  const [tabDrafts, setTabDrafts] = useState([]);
  const [tabEditError, setTabEditError] = useState('');
  const [collapsedEntries, setCollapsedEntries] = useState(() => new Set());
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    repository.getSetting('knowledge-base').then(saved => {
      if (cancelled) return;
      const value = saved?.value || {};
      const savedTabs = Array.isArray(value.tabs) && value.tabs.length ? value.tabs : defaultTabs;
      setTabs(savedTabs);
      setEntries(Array.isArray(value.entries) ? value.entries : []);
      setActiveTab(value.activeTab && savedTabs.some(tab => tab.id === value.activeTab) ? value.activeTab : savedTabs[0]?.id || null);
    }).catch(loadError => setError(`Не удалось загрузить базу знаний: ${loadError.message}`)).finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (loaded) repository.setSetting('knowledge-base', { tabs, activeTab, entries }).catch(saveError => setError(`Не удалось сохранить базу знаний: ${saveError.message}`));
  }, [loaded, tabs, activeTab, entries]);
  async function addTab() {
    const label = await showPrompt('Название вкладки', 'Новая вкладка');
    if (!label?.trim()) return;
    const tab = { id: makeId(), label: label.trim() };
    setTabs(current => [...current, tab]);
    setActiveTab(tab.id);
  }
  function openTabEditor() {
    setTabDrafts(tabs.map(tab => ({ ...tab })));
    setTabEditError('');
    setTabEditOpen(true);
  }
  function moveTab(index, offset) {
    const target = index + offset;
    if (target < 0 || target >= tabDrafts.length) return;
    setTabDrafts(current => {
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  }
  async function removeTab(tab) {
    if (tabDrafts.length <= 1 || !await showConfirm(`Удалить вкладку «${tab.label}»?`, 'Удалить вкладку')) return;
    setTabDrafts(current => current.filter(item => item.id !== tab.id));
  }
  function saveTabEdits(event) {
    event.preventDefault();
    const updatedTabs = tabDrafts.map(tab => ({ ...tab, label: tab.label.trim() }));
    if (updatedTabs.some(tab => !tab.label)) return setTabEditError('Название вкладки не может быть пустым.');
    setTabs(updatedTabs);
    if (!updatedTabs.some(tab => tab.id === activeTab)) setActiveTab(updatedTabs[0]?.id || null);
    setTabEditOpen(false);
    setTabEditError('');
  }
  function saveEntry(event) {
    event.preventDefault();
    if (!entryDraft?.title.trim()) return setError('Введите название записи.');
    const record = { ...entryDraft, title: entryDraft.title.trim(), content: entryDraft.content.trim(), updatedAt: new Date().toISOString() };
    setEntries(current => entryDraft.id ? current.map(item => item.id === record.id ? record : item) : [...current, { ...record, id: makeId(), tabId: activeTab }]);
    setEntryDraft(null);
    setError('');
  }
  async function addFiles(event, type) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (type === 'log') {
      if (files[0]) loadLogForEditing(files[0]);
      return;
    }
    await addAttachmentFiles(files, type);
  }
  async function loadLogForEditing(file) {
    try {
      const content = await file.text();
      setLogEditorDraft({ name: file.name || `log-${(entryDraft?.attachments || []).filter(item => item.type === 'log').length + 1}.txt`, content });
      setError('');
    } catch {
      setError('Не удалось прочитать файл лога.');
    }
  }
  function saveKnowledgeLog() {
    if (!logEditorDraft?.content.trim()) return;
    const attachment = { id: makeId(), type: 'log', name: logEditorDraft.name.trim() || `log-${(entryDraft.attachments || []).filter(item => item.type === 'log').length + 1}.txt`, content: logEditorDraft.content, mimeType: 'text/plain', addedAt: new Date().toISOString() };
    setEntryDraft(current => ({ ...current, attachments: [...(current.attachments || []), attachment] }));
    setLogEditorDraft(null);
    setError('');
  }
  async function addAttachmentFiles(files, type) {
    try {
      const additions = [];
      for (const file of files) {
        if (file.size > 20 * 1024 * 1024) throw new Error(`Файл «${file.name}» больше 20 МБ.`);
        additions.push(type === 'photo'
          ? { id: makeId(), type, name: file.name, mimeType: file.type || 'image/*', dataUrl: await fileAsDataUrl(file) }
          : { id: makeId(), type, name: file.name, mimeType: file.type || 'text/plain', content: await file.text() });
      }
      setEntryDraft(current => ({ ...current, attachments: [...(current.attachments || []), ...additions] }));
      setError('');
    } catch (fileError) { setError(`Не удалось прикрепить файл: ${fileError.message}`); }
  }
  useEffect(() => {
    if (!entryDraft || !['photos', 'logs'].includes(entryActiveTab) || entryActiveTab === 'logs' && logEditorDraft) return undefined;
    function handleAttachmentPaste(event) {
      const items = Array.from(event.clipboardData?.items || []);
      if (entryActiveTab === 'photos') {
        const image = items.find(item => item.type.startsWith('image/'))?.getAsFile();
        if (!image) return;
        event.preventDefault();
        const extension = image.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
        addAttachmentFiles([new File([image], image.name || `screenshot-${(entryDraft.attachments || []).filter(file => file.type === 'photo').length + 1}.${extension}`, { type: image.type })], 'photo');
        return;
      }
      const file = items.find(item => item.kind === 'file' && (item.type.startsWith('text/') || item.type === 'application/json'))?.getAsFile();
      const text = event.clipboardData?.getData('text/plain');
      if (file) {
        event.preventDefault();
        loadLogForEditing(file);
      } else if (text) {
        event.preventDefault();
        const count = (entryDraft.attachments || []).filter(item => item.type === 'log').length + 1;
        setLogEditorDraft({ name: `log-${count}.txt`, content: text });
      }
    }
    window.addEventListener('paste', handleAttachmentPaste);
    return () => window.removeEventListener('paste', handleAttachmentPaste);
  }, [entryDraft, entryActiveTab, logEditorDraft]);
  function handleEntryFilesDrop(event) {
    event.preventDefault();
    setEntryDragOver(false);
    const type = entryActiveTab === 'photos' ? 'photo' : 'log';
    const files = Array.from(event.dataTransfer.files || []).filter(file => type === 'photo' ? file.type.startsWith('image/') : file.type.startsWith('text/') || file.type === 'application/json' || /\.(txt|log|json)$/i.test(file.name));
    if (files.length) {
      if (type === 'log') loadLogForEditing(files[0]);
      else addAttachmentFiles(files, type);
    }
  }
  function formatKnowledgeLog(content) {
    try { return JSON.stringify(JSON.parse(content), null, 2); } catch { return content || ''; }
  }
  async function deleteEntry(entry) {
    if (!await showConfirm(`Удалить запись «${entry.title}»?`, 'Удалить запись')) return;
    setEntries(current => current.filter(item => item.id !== entry.id));
  }
  function moveEntry(entry, offset) {
    setEntries(current => {
      const tabEntries = current.filter(item => item.tabId === entry.tabId);
      const index = tabEntries.findIndex(item => item.id === entry.id);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= tabEntries.length) return current;
      const reordered = [...current];
      const sourceIndex = reordered.findIndex(item => item.id === entry.id);
      const targetIndex = reordered.findIndex(item => item.id === tabEntries[target].id);
      [reordered[sourceIndex], reordered[targetIndex]] = [reordered[targetIndex], reordered[sourceIndex]];
      return reordered;
    });
  }
  const activeEntries = entries.filter(entry => entry.tabId === activeTab);
  const allEntriesCollapsed = activeEntries.length > 0 && activeEntries.every(entry => collapsedEntries.has(entry.id));
  return <div className="knowledge-page">
    <div className="knowledge-page-heading"><h1>База знаний</h1><div className="knowledge-heading-actions"><button type="button" className="button button-secondary knowledge-add-button" onClick={openTabEditor} disabled={!tabs.length}>Редактировать</button><button type="button" className="button button-secondary knowledge-add-button" onClick={addTab}>Добавить</button></div></div>
    <div className="knowledge-tabs-bar" role="tablist" aria-label="Разделы базы знаний" onWheel={event => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) { event.currentTarget.scrollLeft += event.deltaY; event.preventDefault(); } }}>
      {tabs.map(tab => <button type="button" role="tab" aria-selected={activeTab === tab.id} className={`knowledge-tab ${activeTab === tab.id ? 'active' : ''}`} key={tab.id} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}
    </div>
    {activeTab && <section className="knowledge-content" aria-label="Информация выбранного раздела">
      <div className="knowledge-content-heading"><h2>{tabs.find(tab => tab.id === activeTab)?.label}</h2><div className="knowledge-content-actions"><button type="button" className="button button-secondary knowledge-content-collapse-button" disabled={!activeEntries.length} onClick={() => setCollapsedEntries(current => { const next = new Set(current); activeEntries.forEach(entry => allEntriesCollapsed ? next.delete(entry.id) : next.add(entry.id)); return next; })}>{allEntriesCollapsed ? 'Развернуть все' : 'Свернуть все'}</button><button type="button" className="button button-secondary knowledge-content-add-button" onClick={() => { setError(''); setLogEditorDraft(null); setEntryActiveTab('details'); setEntryDraft({ title: '', content: '', attachments: [] }); }}>Добавить</button></div></div>
      {activeEntries.length ? <div className="knowledge-entry-list">{activeEntries.map((entry, index) => <KnowledgeEntry key={entry.id} entry={entry} collapsed={collapsedEntries.has(entry.id)} onToggle={() => setCollapsedEntries(current => { const next = new Set(current); next.has(entry.id) ? next.delete(entry.id) : next.add(entry.id); return next; })} onMoveUp={() => moveEntry(entry, -1)} onMoveDown={() => moveEntry(entry, 1)} canMoveUp={index > 0} canMoveDown={index < activeEntries.length - 1} onEdit={() => { setError(''); setLogEditorDraft(null); setEntryActiveTab('details'); setEntryDraft({ ...entry, attachments: entry.attachments || [] }); }} onDelete={() => deleteEntry(entry)} onPreview={setLogPreview} formatLog={formatKnowledgeLog} />)}</div> : <div className="knowledge-empty">В этом разделе пока нет информации.</div>}
    </section>}
    {error && <div className="form-error knowledge-error" role="alert">{error}</div>}
    {tabEditOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setTabEditOpen(false); }}><form className="edit-modal knowledge-tabs-editor-modal" onSubmit={saveTabEdits}><div className="modal-heading"><div><h2>Редактирование вкладок</h2><p>Переименуйте вкладки или измените их порядок.</p></div><button type="button" className="icon-button" aria-label="Закрыть" onClick={() => setTabEditOpen(false)}>×</button></div><ol className="knowledge-tab-editor-list">{tabDrafts.map((tab, index) => <li key={tab.id}><input aria-label={`Название вкладки ${index + 1}`} value={tab.label} onChange={event => setTabDrafts(current => current.map(item => item.id === tab.id ? { ...item, label: event.target.value } : item))} /><div className="knowledge-tab-editor-actions"><button type="button" className="button button-secondary" aria-label={`Переместить ${tab.label} выше`} title="Переместить выше" disabled={index === 0} onClick={() => moveTab(index, -1)}>↑</button><button type="button" className="button button-secondary" aria-label={`Переместить ${tab.label} ниже`} title="Переместить ниже" disabled={index === tabDrafts.length - 1} onClick={() => moveTab(index, 1)}>↓</button><button type="button" className="button button-danger" disabled={tabDrafts.length <= 1} onClick={() => removeTab(tab)}>Удалить</button></div></li>)}</ol>{tabEditError && <div className="form-error" role="alert">{tabEditError}</div>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setTabEditOpen(false)}>Отмена</button><button className="button button-primary">Сохранить</button></div></form></div>}
    {entryDraft && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setEntryDraft(null); }}><form className="edit-modal knowledge-entry-modal" onSubmit={saveEntry}>
      <div className="modal-heading"><div><h2>{entryDraft.id ? 'Изменить запись' : 'Новая запись'}</h2></div><button type="button" className="icon-button" aria-label="Закрыть" onClick={() => setEntryDraft(null)}>×</button></div>
      {(() => {
        const attachments = entryDraft.attachments || [];
        const photos = attachments.filter(file => file.type === 'photo');
        const logs = attachments.filter(file => file.type === 'log');
        const removeFile = async fileId => {
          const file = attachments.find(item => item.id === fileId);
          if (file?.type === 'log' && !await showConfirm(`Удалить лог «${file.name}»?`, 'Удалить лог')) return;
          setEntryDraft(current => ({ ...current, attachments: (current.attachments || []).filter(item => item.id !== fileId) }));
        };
        return <>
          <div className="knowledge-entry-tabs" role="tablist" aria-label="Поля и вложения записи">
            <button type="button" role="tab" aria-selected={entryActiveTab === 'details'} className={entryActiveTab === 'details' ? 'active' : ''} onClick={() => setEntryActiveTab('details')}>Описание</button>
            <button type="button" role="tab" aria-selected={entryActiveTab === 'photos'} className={entryActiveTab === 'photos' ? 'active' : ''} onClick={() => setEntryActiveTab('photos')}>Фото <span>{photos.length}</span></button>
            <button type="button" role="tab" aria-selected={entryActiveTab === 'logs'} className={entryActiveTab === 'logs' ? 'active' : ''} onClick={() => setEntryActiveTab('logs')}>Логи <span>{logs.length}</span></button>
          </div>
          {entryActiveTab === 'details' && <div className="knowledge-entry-tab-panel" role="tabpanel">
            <label className="field-label">Название<input autoFocus value={entryDraft.title} onChange={event => setEntryDraft(current => ({ ...current, title: event.target.value }))} /></label>
            <label className="field-label">Информация<textarea rows="8" value={entryDraft.content} onChange={event => setEntryDraft(current => ({ ...current, content: event.target.value }))} /></label>
          </div>}
          {entryActiveTab === 'photos' && <div className="knowledge-entry-tab-panel" role="tabpanel">
            <div className={`knowledge-attachment-dropzone ${entryDragOver ? 'is-drag-over' : ''}`} onDragEnter={event => { event.preventDefault(); setEntryDragOver(true); }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setEntryDragOver(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setEntryDragOver(false); }} onDrop={handleEntryFilesDrop}><span>Добавь, перетащи или вставь из буфера</span><label className="button button-secondary">Выбрать фото<input type="file" accept="image/*" multiple onChange={event => addFiles(event, 'photo')} /></label></div>
            <div className="knowledge-draft-attachments">{photos.map(file => <div className="knowledge-draft-photo" key={file.id}><img src={file.dataUrl} alt={file.name} /><span title={file.name}>{file.name}</span><button type="button" className="icon-button danger" aria-label={`Убрать ${file.name}`} onClick={() => removeFile(file.id)}>×</button></div>)}</div>
          </div>}
          {entryActiveTab === 'logs' && <div className="knowledge-entry-tab-panel" role="tabpanel">
            {logEditorDraft ? <div className="knowledge-log-editor"><label className="field-label">Название файла<input value={logEditorDraft.name} onChange={event => setLogEditorDraft(current => ({ ...current, name: event.target.value }))} /></label><label className="field-label">Текст лога<textarea className="knowledge-log-editor-text" rows="12" value={logEditorDraft.content} onChange={event => setLogEditorDraft(current => ({ ...current, content: event.target.value }))} placeholder="Вставьте лог или JSON…" /></label><div className="knowledge-log-editor-actions"><button type="button" className="button button-secondary" onClick={() => setLogEditorDraft(null)}>Отмена</button><button type="button" className="button button-primary" disabled={!logEditorDraft.content.trim()} onClick={saveKnowledgeLog}>Сохранить лог</button><button type="button" className="button button-secondary" onClick={() => setEntryDraft(null)}>Закрыть</button></div></div> : <><div className={`knowledge-attachment-dropzone ${entryDragOver ? 'is-drag-over' : ''}`} onDragEnter={event => { event.preventDefault(); setEntryDragOver(true); }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setEntryDragOver(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setEntryDragOver(false); }} onDrop={handleEntryFilesDrop}><span>Добавь, перетащи или вставь из буфера</span><label className="button button-secondary">Выбрать файл<input type="file" accept=".txt,.log,.json,text/plain,application/json" onChange={event => addFiles(event, 'log')} /></label></div><div className="knowledge-draft-files">{logs.map(file => <div key={file.id}><span>{file.name}</span><button type="button" className="icon-button danger" aria-label={`Убрать ${file.name}`} onClick={() => removeFile(file.id)}>×</button></div>)}</div></>}
          </div>}
        </>;
      })()}
      {error && <div className="form-error" role="alert">{error}</div>}
      {!(logEditorDraft && entryActiveTab === 'logs') && <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setEntryDraft(null)}>Отмена</button><button className="button button-primary" disabled={!entryDraft.title.trim() || Boolean(logEditorDraft)}>Сохранить</button></div>}
    </form></div>}
    {logPreview && <div className="modal-backdrop knowledge-preview-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setLogPreview(null); }}><section className="edit-modal knowledge-preview-modal" role="dialog" aria-modal="true" aria-labelledby="knowledge-preview-title"><div className="modal-heading"><div><h2 id="knowledge-preview-title">{logPreview.type === 'photo' ? 'Просмотр фото' : 'Просмотр лога'}</h2><p>{logPreview.name}</p></div><button type="button" className="icon-button" aria-label="Закрыть" onClick={() => setLogPreview(null)}>×</button></div>{logPreview.type === 'photo' ? <img className="knowledge-preview-image" src={logPreview.dataUrl} alt={logPreview.name} /> : <pre className="knowledge-preview-log">{formatKnowledgeLog(logPreview.content)}</pre>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setLogPreview(null)}>Закрыть</button></div></section></div>}
  </div>;
}

function KnowledgeEntry({ entry, collapsed, onToggle, onMoveUp, onMoveDown, canMoveUp, canMoveDown, onEdit, onDelete, onPreview, formatLog }) {
  return <article className={`knowledge-entry ${collapsed ? 'is-collapsed' : ''}`}>
    <div className="knowledge-entry-heading"><button type="button" className="knowledge-entry-toggle case-collapse-toggle" aria-expanded={!collapsed} onClick={onToggle}><span className="case-collapse-title">{entry.title}</span></button><div className="knowledge-entry-controls"><button type="button" className="icon-button" aria-label={`Переместить «${entry.title}» выше`} title="Переместить выше" disabled={!canMoveUp} onClick={onMoveUp}>↑</button><button type="button" className="icon-button" aria-label={`Переместить «${entry.title}» ниже`} title="Переместить ниже" disabled={!canMoveDown} onClick={onMoveDown}>↓</button><button type="button" className="icon-button" aria-label={`Изменить «${entry.title}»`} title="Изменить" onClick={onEdit}>✎</button><button type="button" className="icon-button danger" aria-label={`Удалить «${entry.title}»`} title="Удалить" onClick={onDelete}>×</button></div></div>
    {!collapsed && <>{entry.content && <p>{entry.content}</p>}{entry.attachments?.length > 0 && <div className="knowledge-attachments">{entry.attachments.map(file => file.type === 'photo' ? <button type="button" className="knowledge-photo" key={file.id} onClick={() => onPreview({ ...file, type: 'photo' })}><img src={file.dataUrl} alt={file.name} /><span>{file.name}</span></button> : <button type="button" className="knowledge-log" key={file.id} onClick={() => onPreview(file)}><span className="run-log-file-icon">LOG</span><span>{file.name}</span></button>)}</div>}</>}
  </article>;
}

function EmptyState({ icon, title, text, action, onAction }) { return <div className="empty-state"><span className="empty-icon">{icon}</span><h3>{title}</h3>{text && <p>{text}</p>}{action && <button className="button button-secondary" onClick={onAction}>{action}</button>}</div>; }

function CatalogArchivePage({ cases, catalogs, assets, setCases, setCatalogs, setAssets }) {
  const { confirm: showConfirm } = useAppDialog();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const savedAssets = assets.filter(asset => asset.source === 'user' || asset.source === 'catalog');
  function exportArchive() {
    try {
      const archive = { format: 'qa-regression-manager-catalog-archive', version: 1, exportedAt: new Date().toISOString(), catalogs, cases, assets: savedAssets };
      const url = URL.createObjectURL(new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `qa-manager-catalogs-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError(''); setMessage(`Архив подготовлен: ${catalogs.length} каталогов, ${cases.length} тестов и ${savedAssets.length} вложений.`);
    } catch (exportError) { setMessage(''); setError(`Не удалось создать архив: ${exportError.message}`); }
  }
  async function importArchive(file) {
    if (!file) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const data = JSON.parse(await file.text());
      if (data.format !== 'qa-regression-manager-catalog-archive' || data.version !== 1 || !Array.isArray(data.catalogs) || !Array.isArray(data.cases) || !Array.isArray(data.assets || [])) throw new Error('Формат файла не распознан или архив повреждён.');
      if (data.catalogs.some(item => !item?.id || !item?.label) || data.cases.some(item => !item?.id || !item?.catalogType || !Array.isArray(item.steps))) throw new Error('В архиве есть каталог или тест с некорректными данными.');
      const replacements = data.catalogs.filter(incoming => catalogs.some(current => current.id === incoming.id)).length;
      const replaceText = replacements ? ` Совпадающие каталоги (${replacements}) и тесты с одинаковыми ID будут обновлены из архива.` : '';
      if (!await showConfirm(`Импортировать ${data.catalogs.length} каталогов, ${data.cases.length} тестов и ${(data.assets || []).length} вложений? Текущие данные сохранятся.${replaceText}`)) return;
      await repository.importCatalogArchive(data);
      const [nextCatalogs, nextCases, nextAssets] = await Promise.all([repository.getCatalogs(), repository.getCases(), repository.getAssets()]);
      setCatalogs(nextCatalogs); setCases(nextCases); setAssets(nextAssets);
      setMessage(`Импорт завершён: ${data.catalogs.length} каталогов и ${data.cases.length} тестов добавлено или обновлено.`);
    } catch (importError) { setError(`Не удалось импортировать архив: ${importError.message}`); }
    finally { setBusy(false); }
  }
  return <div className="archive-layout">
    <section className="panel archive-panel"><div className="panel-heading"><div><h2>Архив каталогов</h2><p>Скачайте копию каталогов и перенесите её на другой компьютер.</p></div><span className="archive-icon">▣</span></div>
      <div className="archive-summary"><div><b>{catalogs.length.toLocaleString('ru-RU')}</b><span>каталогов</span></div><div><b>{cases.length.toLocaleString('ru-RU')}</b><span>тестов</span></div><div><b>{savedAssets.length.toLocaleString('ru-RU')}</b><span>вложений</span></div></div>
      <div className="archive-actions"><button className="button button-secondary" onClick={exportArchive} disabled={!catalogs.length}>Скачать архив JSON</button><label className="button button-secondary archive-import-button">{busy ? 'Импорт…' : 'Импортировать архив'}<input type="file" accept=".json,application/json" disabled={busy} onChange={event => { importArchive(event.target.files?.[0]); event.target.value = ''; }} /></label></div>
      {error && <div className="form-error" role="alert">{error}</div>}{message && <div className="import-success" role="status">{message}</div>}
      <p className="archive-note">Архив содержит каталоги, тесты, шаги и прикреплённые документы или изображения. Регрессы и результаты прогонов в него не входят. При импорте данные объединяются; совпадающие записи обновляются.</p>
    </section>
  </div>;
}

function ImportExportPage({ cases, setCases, regressions, assets, setAssets, catalogs, setCatalogs }) {
  const { confirm: showConfirm } = useAppDialog();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function downloadBackup() {
    try {
      const backup = await repository.getBackup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `qa-manager-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError(''); setMessage('Резервная копия сохранена.');
    } catch (downloadError) { setMessage(''); setError(`Не удалось создать копию: ${downloadError.message}`); }
  }
  async function restoreBackup(file) {
    if (!file) return;
    setError(''); setMessage('');
    try {
      const data = JSON.parse(await file.text());
      if (data.format !== 'qa-regression-manager-backup' || !Array.isArray(data.cases) || !Array.isArray(data.regressions) || !Array.isArray(data.results)) throw new Error('Формат файла не распознан.');
      if (!await showConfirm(`Восстановить полную копию: ${data.cases.length} тестов и ${data.regressions.length} регрессов? Текущие данные будут заменены.`)) return;
      await repository.saveBackup(data);
      setCases(await repository.getCases()); setAssets(await repository.getAssets()); setCatalogs(await repository.getCatalogs());
      setMessage('Полная резервная копия восстановлена.');
    } catch (restoreError) { setError(`Не удалось восстановить копию: ${restoreError.message}`); }
  }
  return <div className="transfer-layout transfer-layout-backups">
    <div className="transfer-side-stack">
      <div className="panel backup-panel">
        <div className="panel-heading"><div><h2>Полная резервная копия</h2><p>Включает каталоги, тесты, вложения, регрессы и результаты прогонов.</p></div><span className="backup-icon">▣</span></div>
        <div className="backup-summary"><span><b>{cases.length.toLocaleString('ru-RU')}</b><small>тестов</small></span><span><b>{regressions.length.toLocaleString('ru-RU')}</b><small>регрессов</small></span><span><b>{assets.length.toLocaleString('ru-RU')}</b><small>вложений</small></span></div>
        <div className="backup-actions"><button className="button button-secondary" onClick={downloadBackup}>Скачать полную копию</button><label className="button button-secondary restore-button">Импортировать полную копию<input type="file" accept=".json,application/json" onChange={event => { restoreBackup(event.target.files?.[0]); event.target.value = ''; }} /></label></div>
        <small className="backup-hint">Импорт заменяет все локальные данные, включая историю регрессов.</small>
        {error && <div className="form-error" role="alert">{error}</div>}{message && <div className="import-success" role="status">{message}</div>}
      </div>
      <CatalogArchivePage cases={cases} catalogs={catalogs} assets={assets} setCases={setCases} setCatalogs={setCatalogs} setAssets={setAssets} />
    </div>
  </div>;
}
const runStatuses = ['Не проверено', 'В процессе', 'Успешно', 'Не успешно', 'Пропущено'];
const runStatusTone = { 'Не проверено': 'unchecked', 'В процессе': 'in-progress', 'Успешно': 'success', 'Не успешно': 'failure', 'Пропущено': 'skipped' };
const runPlatformOptions = ['Android', 'iOS', 'adaptive iOs', 'adaptive android', 'WEB'];
const platformsForCatalog = () => runPlatformOptions;
function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file);
  });
}
function RegressionManager({ cases, catalogs, regressions, setRegressions, historyOnly, dataReady }) {
  const { confirm: showConfirm } = useAppDialog();
  const [historyDetailOpen, setHistoryDetailOpen] = useState(false);
  const visibleRuns = regressions.filter(run => historyOnly ? run.status === 'completed' : run.status === 'active');
  const selectionMode = historyOnly ? 'history' : 'active';
  const selectionStorageKey = `qa-manager-selected-${selectionMode}-regression`;
  const [selectedIds, setSelectedIds] = useState(() => ({
    active: localStorage.getItem('qa-manager-selected-active-regression'),
    history: localStorage.getItem('qa-manager-selected-history-regression'),
  }));
  const selectedId = selectedIds[selectionMode] || null;
  function setSelectedId(id) { setSelectedIds(current => ({ ...current, [selectionMode]: id })); }
  const [runMenuOpen, setRunMenuOpen] = useState(false);
  const runMenuRef = useRef(null);
  const [results, setResults] = useState([]);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editRunOpen, setEditRunOpen] = useState(false);
  const [editRunName, setEditRunName] = useState('');
  const [editRunPlatforms, setEditRunPlatforms] = useState([]);
  const [name, setName] = useState('');
  const [runCatalog, setRunCatalog] = useState(cases.some(testCase => testCase.catalogType === 'mobile') ? 'mobile' : cases[0]?.catalogType || 'mobile');
  const [runPlatforms, setRunPlatforms] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = visibleRuns.find(run => run.id === selectedId) || visibleRuns[0] || null;
  useEffect(() => { if (!catalogs.some(catalog => catalog.id === runCatalog)) setRunCatalog(catalogs.find(catalog => cases.some(item => item.catalogType === catalog.id))?.id || catalogs[0]?.id || ''); }, [catalogs, cases, runCatalog]);
  useEffect(() => {
    if (!dataReady) return;
    if (selectedId && !visibleRuns.some(run => run.id === selectedId)) setSelectedId(visibleRuns[0]?.id || null);
    else if (!selectedId && visibleRuns.length) setSelectedId(visibleRuns[0].id);
  }, [dataReady, selectionMode, selectedId, regressions]);
  useEffect(() => {
    if (selectedId) localStorage.setItem(selectionStorageKey, selectedId);
    else localStorage.removeItem(selectionStorageKey);
  }, [selectionStorageKey, selectedId]);
  useEffect(() => {
    if (!selectedId) { setResults([]); setResultsLoading(false); return undefined; }
    let cancelled = false;
    setResultsLoading(true);
    repository.getResults(selectedId)
      .then(items => { if (!cancelled) setResults(items); })
      .catch(e => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setResultsLoading(false); });
    return () => { cancelled = true; };
  }, [selectedId]);
  useEffect(() => {
    if (!runMenuOpen) return undefined;
    const closeOnOutsideClick = event => { if (!runMenuRef.current?.contains(event.target)) setRunMenuOpen(false); };
    const closeOnEscape = event => { if (event.key === 'Escape') setRunMenuOpen(false); };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('pointerdown', closeOnOutsideClick); document.removeEventListener('keydown', closeOnEscape); };
  }, [runMenuOpen]);

  async function createRun(event) {
    event.preventDefault(); if (!name.trim()) return;
    if (!runPlatforms.length) return setError('Выберите хотя бы одну платформу.');
    const casesForRun = cases.filter(testCase => testCase.catalogType === runCatalog);
    if (!casesForRun.length) return setError('В выбранном каталоге пока нет тестов. Выберите другой каталог или добавьте проверки.');
    setBusy(true); setError('');
    try {
      const now = new Date().toISOString();
      const catalog = catalogs.find(item => item.id === runCatalog);
      const run = { id: makeId(), name: name.trim(), catalogType: runCatalog, catalogTitle: catalog?.label || runCatalog, platforms: [...runPlatforms], createdAt: now, status: 'active', cases: casesForRun.map(item => ({ id: item.id, title: item.title, note: item.note || '', catalogType: item.catalogType, steps: (item.steps || []).map(step => ({ id: step.id, title: step.title, kind: step.kind })), snapshotAt: now })) };
      await repository.saveRegression(run); setRegressions(await repository.getRegressions()); setSelectedId(run.id); setName(''); setCreateOpen(false);
    } catch (e) { setError(`Не удалось создать регресс: ${e.message}`); } finally { setBusy(false); }
  }
  async function saveResult(testCase, platform, patch) {
    if (!selected || selected.status !== 'active') return;
    const id = `${selected.id}:${testCase.id}:${platform}`;
    const previous = results.find(item => item.id === id) || {};
    const result = { ...previous, ...patch, id, regressionId: selected.id, caseId: testCase.id, platform, updatedAt: new Date().toISOString() };
    try {
      await repository.saveResult(result);
      setResults(old => [...old.filter(item => item.id !== id), result]);
    } catch (saveError) {
      setError(`Не удалось сохранить результат: ${saveError.message}`);
    }
  }
  async function saveGroupResults(testCases, platform, patch) {
    if (!selected || selected.status !== 'active' || !testCases.length) return;
    const timestamp = new Date().toISOString();
    const updates = testCases.map(testCase => {
      const id = `${selected.id}:${testCase.id}:${platform}`;
      const previous = results.find(item => item.id === id) || {};
      return { ...previous, ...patch, id, regressionId: selected.id, caseId: testCase.id, platform, updatedAt: timestamp };
    });
    try {
      await repository.saveResults(updates);
      setResults(current => [...current.filter(item => !updates.some(update => update.id === item.id)), ...updates]);
    } catch (saveError) {
      setError(`Не удалось сохранить результаты: ${saveError.message}`);
    }
  }
  async function finishRun() {
    if (!selected || !await showConfirm(`Завершить регресс «${selected.name}»? Его результаты останутся доступными в истории.`)) return;
    const updated = { ...selected, status: 'completed', completedAt: new Date().toISOString() };
    await repository.saveRegression(updated); setRegressions(await repository.getRegressions()); setSelectedId(null);
  }
  function openEditRun() {
    if (!selected) return;
    setEditRunName(selected.name || '');
    setEditRunPlatforms(selected.platforms || []);
    setError('');
    setEditRunOpen(true);
  }
  async function saveRunEdits(event) {
    event.preventDefault();
    if (!selected || !editRunName.trim()) return setError('Введите название регресса.');
    if (!editRunPlatforms.length) return setError('Выберите хотя бы одну платформу.');
    setBusy(true); setError('');
    try {
      await repository.saveRegression({ ...selected, name: editRunName.trim(), platforms: [...editRunPlatforms] });
      setRegressions(await repository.getRegressions());
      setEditRunOpen(false);
    } catch (saveError) { setError(`Не удалось сохранить регресс: ${saveError.message}`); }
    finally { setBusy(false); }
  }
  async function deleteRun() {
    if (!selected || !await showConfirm(`Удалить регресс «${selected.name}» и все его результаты? Это действие нельзя отменить.`)) return;
    try {
      await repository.deleteRegression(selected.id);
      setRegressions(await repository.getRegressions()); setSelectedId(null); setResults([]); setError(''); setEditRunOpen(false);
    } catch (deleteError) { setError(`Не удалось удалить регресс: ${deleteError.message}`); }
  }
  const runGroups = executionGroups(selected?.cases || []).map(group => {
    const currentCase = cases.find(item => item.id === group.id);
    return { ...group, title: currentCase?.title || group.title, note: group.note ?? currentCase?.note ?? '' };
  }).filter(group => group.steps.length);
  const allSteps = executionGroups(selected?.cases || []).flatMap(group => group.steps).filter(step => step.kind !== 'heading' && step.kind !== 'separator');
  const counts = runStatuses.reduce((acc, status) => { acc[status] = results.filter(r => r.status === status).length; return acc; }, {});
  const resultPlatforms = selected?.platforms?.length ? selected.platforms : [...new Set(allSteps.flatMap(step => step.platforms || []))];
  const totalResultSlots = allSteps.reduce((sum, step) => sum + resultPlatforms.filter(platform => !step.platforms?.length || step.platforms.includes(platform)).length, 0);
  counts['Не проверено'] = Math.max(0, totalResultSlots - results.filter(r => r.status && r.status !== 'Не проверено').length);
  const completedResultSlots = ['В процессе', 'Успешно', 'Не успешно', 'Пропущено'].reduce((sum, status) => sum + (counts[status] || 0), 0);
  const completionPercent = totalResultSlots ? Math.min(100, Math.round(completedResultSlots / totalResultSlots * 100)) : 0;
  function openCreateRun() {
    setName(`Регресс ${new Date().toLocaleDateString('ru-RU')}`);
    const nextCatalog = catalogs.find(catalog => cases.some(testCase => testCase.catalogType === catalog.id)) || catalogs[0];
    setRunCatalog(nextCatalog?.id || '');
    setRunPlatforms([]);
    setError(''); setCreateOpen(true);
  }
  if (historyOnly && !historyDetailOpen) return <>
    <div className="regressions-page-heading"><h1>История регрессов</h1></div>
    {!dataReady ? <div className="panel run-details-panel run-loading-panel"><div className="app-loading-state" role="status"><span className="loading-indicator" />Загрузка истории…</div></div>
      : visibleRuns.length ? <div className="history-run-list">{visibleRuns.map(run => <button type="button" className="history-run-card" key={run.id} onClick={() => { setSelectedId(run.id); setHistoryDetailOpen(true); }}><span className="history-run-card-title">{run.name}</span><span className="history-run-card-date">{run.completedAt ? new Date(run.completedAt).toLocaleString('ru-RU') : run.createdAt ? new Date(run.createdAt).toLocaleString('ru-RU') : 'Дата не указана'}</span></button>)}</div>
        : <div className="panel run-details-panel"><EmptyState icon="◷" title="История пока пуста" text="Завершённые прогоны появятся здесь." /></div>}
  </>;
  return <>
    <div className="regressions-page-heading"><h1>{historyOnly ? 'История регрессов' : 'Регрессы'}</h1>{!historyOnly && <button className="button button-primary" onClick={openCreateRun} disabled={!cases.length || !catalogs.length}>Новый регресс</button>}</div>
    <div className="regression-layout">
    {!dataReady ? <div className="panel run-details-panel run-loading-panel"><div className="app-loading-state" role="status"><span className="loading-indicator" />Загрузка регрессов…</div></div> : selected && resultsLoading ? <div className="panel run-details-panel run-loading-panel"><div className="app-loading-state" role="status"><span className="loading-indicator" />Загрузка результатов регресса…</div></div> : selected ? <div className="run-details-stack">
      <div className="panel run-overview-panel"><div className="run-detail-heading"><div><div className="run-title-line">{visibleRuns.length > 1 ? <div className="run-dropdown run-title-dropdown" ref={runMenuRef}>
          <button type="button" className={`run-title-trigger ${runMenuOpen ? 'open' : ''}`} aria-label="Выбрать регресс" aria-haspopup="listbox" aria-expanded={runMenuOpen} onClick={() => setRunMenuOpen(open => !open)}><h2>{selected.name}{selected.platforms?.length ? ` · ${selected.platforms.join(', ')}` : ''}</h2><i aria-hidden="true" /></button>
          {runMenuOpen && <div className="run-dropdown-menu" role="listbox" aria-label="Список регрессов">{visibleRuns.map(run => <button type="button" role="option" aria-selected={selectedId === run.id} className={`run-dropdown-option ${selectedId === run.id ? 'active' : ''}`} key={run.id} onClick={() => { setSelectedId(run.id); setRunMenuOpen(false); }}><b>{run.name}{run.platforms?.length ? ` · ${run.platforms.join(', ')}` : ''}</b><small>{run.catalogTitle || catalogs.find(catalog => catalog.id === run.catalogType)?.shortLabel || 'Каталог'}</small></button>)}</div>}
        </div> : <h2>{selected.name}{selected.platforms?.length ? ` · ${selected.platforms.join(', ')}` : ''}</h2>}</div><p>{new Date(selected.createdAt).toLocaleString('ru-RU')} · {(selected.cases || []).length} тестов</p></div><div className="run-header-actions">{historyOnly && <button className="button button-secondary" onClick={() => setHistoryDetailOpen(false)}>К списку регрессов</button>}<button className="button button-secondary finish-button" onClick={openEditRun}>Редактировать</button>{!historyOnly && selected.status === 'active' && <button className="button button-secondary finish-button" onClick={finishRun}>Завершить регресс</button>}</div></div>
        <div className="run-completion"><div className="run-completion-heading"><span>Выполнение регресса</span><b>{completionPercent}%</b></div><div className="run-completion-track" role="progressbar" aria-label="Выполнение регресса" aria-valuemin="0" aria-valuemax="100" aria-valuenow={completionPercent}><span style={{ width: `${completionPercent}%` }} /></div></div>
        <div className="run-summary">{runStatuses.map((status, index)=><div className={`run-summary-card run-summary-${index}`} key={status}><span>{status}</span><b>{counts[status] || 0}</b><small>{totalResultSlots ? Math.round((counts[status] || 0) / totalResultSlots * 100) : 0}%</small></div>)}</div>
      </div>
      <div className="run-test-panel">
        <RegressionResults groups={runGroups} results={results} selected={selected} onSave={saveResult} onSaveGroup={saveGroupResults} />
      </div>
    </div> : <div className="panel run-details-panel"><EmptyState icon="◷" title={historyOnly ? 'История пока пуста' : 'Нет активных регрессов'} text={historyOnly ? 'Завершённые прогоны появятся здесь.' : ''} /></div>}
    {error&&<div className="form-error">{error}</div>}
    {editRunOpen && selected && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setEditRunOpen(false); }}><form className="edit-modal run-edit-modal" onSubmit={saveRunEdits}><div className="modal-heading"><div><h2>Редактировать регресс</h2></div><button type="button" className="icon-button" aria-label="Закрыть" onClick={() => setEditRunOpen(false)}>×</button></div><label className="field-label">Название регресса<input autoFocus value={editRunName} onChange={event => setEditRunName(event.target.value)} /></label><div className="field-label">Платформы<div className="platform-checks">{runPlatformOptions.map(platform => <label key={platform}><input type="checkbox" checked={editRunPlatforms.includes(platform)} onChange={event => setEditRunPlatforms(current => event.target.checked ? [...current, platform] : current.filter(item => item !== platform))} />{platform}</label>)}</div></div>{error && <div className="form-error" role="alert">{error}</div>}<div className="modal-actions run-edit-actions"><button type="button" className="button button-danger" onClick={deleteRun}>Удалить регресс</button><span className="modal-actions-spacer" /><button type="button" className="button button-secondary" onClick={() => setEditRunOpen(false)}>Отмена</button><button className="button button-primary" disabled={busy || !editRunName.trim() || !editRunPlatforms.length}>{busy ? 'Сохранение…' : 'Сохранить'}</button></div></form></div>}
    {createOpen&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setCreateOpen(false);}}><form className="edit-modal" onSubmit={createRun}><div className="modal-heading"><div><h2>Новый регресс</h2></div><button type="button" className="icon-button" onClick={()=>setCreateOpen(false)}>×</button></div><label className="field-label">Каталог<select value={runCatalog} onChange={e=>{const nextCatalog=catalogs.find(catalog=>catalog.id===e.target.value);setRunCatalog(e.target.value);setRunPlatforms([]);}}>{catalogs.map(catalog=>{const count=cases.filter(testCase=>testCase.catalogType===catalog.id).length;return <option key={catalog.id} value={catalog.id} disabled={!count}>{catalog.label} · {count} тестов</option>;})}</select></label><label className="field-label">Название прогона<input autoFocus value={name} onChange={e=>setName(e.target.value)} /></label><div className="field-label">Платформы<div className="platform-checks">{runPlatformOptions.map(platform=><label key={platform}><input type="checkbox" checked={runPlatforms.includes(platform)} onChange={e=>setRunPlatforms(current=>e.target.checked?[...current,platform]:current.filter(item=>item!==platform))} />{platform}</label>)}</div></div>{error&&<div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={()=>setCreateOpen(false)}>Отмена</button><button className="button button-primary" disabled={busy||!name.trim()||!cases.some(testCase=>testCase.catalogType===runCatalog)}>{busy?'Создание…':'Создать регресс'}</button></div></form></div>}
  </div></>;
}

function RunAttachments({ attachments, comment, disabled, onAdd, onRemove, onCommentChange }) {
  const { confirm: showConfirm, alert: showAlert } = useAppDialog();
  const logTextareaRef = useRef(null);
  const logDropzoneRef = useRef(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('comments');
  const [commentValue, setCommentValue] = useState(comment || '');
  const [preview, setPreview] = useState(null);
  const [editingLog, setEditingLog] = useState(false);
  const [logName, setLogName] = useState('log.txt');
  const [logText, setLogText] = useState('');
  const [logDragOver, setLogDragOver] = useState(false);
  const [logFileError, setLogFileError] = useState('');
  const [photoDragOver, setPhotoDragOver] = useState(false);
  const photos = attachments.filter(item => item.type === 'photo' || (!item.type && item.mimeType?.startsWith('image/')));
  const logs = attachments.filter(item => item.type === 'log' || (!item.type && !item.mimeType?.startsWith('image/')));
  useEffect(() => setCommentValue(comment || ''), [comment]);
  useEffect(() => {
    if (modalOpen && activeTab === 'logs' && !editingLog && !disabled) logDropzoneRef.current?.focus();
  }, [modalOpen, activeTab, editingLog, disabled]);
  useEffect(() => {
    if (!modalOpen || activeTab !== 'photos' || disabled) return undefined;
    function handlePhotoPaste(event) {
      const imageItem = Array.from(event.clipboardData?.items || []).find(item => item.type.startsWith('image/'));
      const image = imageItem?.getAsFile();
      if (!image) return;
      event.preventDefault();
      const extension = image.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      const file = new File([image], image.name || `screenshot-${photos.length + 1}.${extension}`, { type: image.type });
      onAdd({ type: 'photo', file });
    }
    window.addEventListener('paste', handlePhotoPaste);
    return () => window.removeEventListener('paste', handlePhotoPaste);
  }, [modalOpen, activeTab, disabled, onAdd, photos.length]);
  useEffect(() => {
    if (!modalOpen || activeTab !== 'logs' || editingLog || disabled) return undefined;
    window.addEventListener('paste', handleLogClipboardPaste);
    return () => window.removeEventListener('paste', handleLogClipboardPaste);
  }, [modalOpen, activeTab, editingLog, disabled, logs.length]);
  const photoInputId = React.useId();
  const logInputId = React.useId();
  function handlePhotoDrop(event) {
    event.preventDefault();
    setPhotoDragOver(false);
    if (disabled) return;
    const file = Array.from(event.dataTransfer.files || []).find(item => item.type.startsWith('image/'));
    if (file) onAdd({ type: 'photo', file });
  }
  async function handleLogFileDrop(event) {
    event.preventDefault();
    setLogDragOver(false);
    if (disabled) return;
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await loadLogFile(file);
  }
  async function loadLogFile(file) {
    try {
      setLogName(file.name || `log-${logs.length + 1}.txt`);
      setLogText(await file.text());
      setLogFileError('');
      setPreview(null);
      setEditingLog(true);
    } catch {
      setLogFileError('Не удалось прочитать файл. Попробуйте выбрать текстовый лог.');
    }
  }
  function handleLogClipboardPaste(event) {
    const clipboardItem = Array.from(event.clipboardData?.items || [])
      .find(item => item.kind === 'file' && (item.type.startsWith('text/') || item.type === 'application/json'))
      ?.getAsFile();
    const text = event.clipboardData?.getData('text/plain');
    if (!clipboardItem && !text) return;
    event.preventDefault();
    event.stopPropagation();
    setPreview(null);
    setLogFileError('');
    if (clipboardItem) {
      setLogName(clipboardItem.name || `log-${logs.length + 1}.txt`);
      clipboardItem.text().then(setLogText).catch(() => setLogFileError('Не удалось прочитать файл из буфера обмена.'));
    } else {
      setLogName(`log-${logs.length + 1}.txt`);
      setLogText(text);
    }
    setEditingLog(true);
  }
  async function handleLogPaste(event) {
    const clipboardFile = Array.from(event.clipboardData?.items || [])
      .find(item => item.kind === 'file' && (item.type.startsWith('text/') || item.type === 'application/json'))
      ?.getAsFile();
    if (clipboardFile) {
      event.preventDefault();
      try {
        setLogName(clipboardFile.name || `log-${logs.length + 1}.txt`);
        setLogText(await clipboardFile.text());
        setLogFileError('');
      } catch {
        setLogFileError('Не удалось прочитать файл из буфера обмена.');
      }
      return;
    }
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    const textarea = logTextareaRef.current;
    const start = textarea?.selectionStart ?? logText.length;
    const end = textarea?.selectionEnd ?? logText.length;
    setLogText(current => `${current.slice(0, start)}${text}${current.slice(end)}`);
    setLogFileError('');
    window.requestAnimationFrame(() => textarea?.setSelectionRange(start + text.length, start + text.length));
  }
  function saveLog(event) {
    event.preventDefault();
    if (!logText.trim()) return;
    onAdd({ id: makeId(), type: 'log', name: logName.trim() || `log-${logs.length + 1}.txt`, content: logText, mimeType: 'text/plain', addedAt: new Date().toISOString() });
    setEditingLog(false); setLogText('');
  }
  async function confirmRemoveLog(log) {
    if (!await showConfirm(`Удалить лог «${log.name}»?`)) return;
    onRemove(log.id);
    setPreview(null);
  }
  function prettyLog(content) {
    try { return JSON.stringify(JSON.parse(content), null, 2); } catch { return content || ''; }
  }
  return <>
    <button type="button" className="run-attachment-add" aria-label="Дополнительно" disabled={disabled} title="Дополнительно" onClick={() => { setModalOpen(true); setActiveTab('comments'); setPreview(null); setEditingLog(false); }}><span aria-hidden="true">＋</span>{attachments.length > 0 && <span className="run-attachment-count">{attachments.length}</span>}</button>
    {modalOpen && <div className="modal-backdrop run-attachment-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setModalOpen(false); }}>
      <section className={`edit-modal run-attachment-modal ${activeTab === 'logs' && editingLog ? 'is-editing-log' : ''}`} role="dialog" aria-modal="true" aria-labelledby="run-attachment-title">
        <div className="modal-heading"><div><h2 id="run-attachment-title">Комментарии, скрины, логи</h2></div><button type="button" className="icon-button" aria-label="Закрыть" onClick={() => setModalOpen(false)}>×</button></div>
        <div className="run-attachment-tabs" role="tablist"><button type="button" role="tab" aria-selected={activeTab === 'comments'} className={activeTab === 'comments' ? 'active' : ''} onClick={() => { setActiveTab('comments'); setPreview(null); setEditingLog(false); }}>Комментарии</button><button type="button" role="tab" aria-selected={activeTab === 'photos'} className={activeTab === 'photos' ? 'active' : ''} onClick={() => { setActiveTab('photos'); setPreview(null); setEditingLog(false); }}>Скрины <span>{photos.length}</span></button><button type="button" role="tab" aria-selected={activeTab === 'logs'} className={activeTab === 'logs' ? 'active' : ''} onClick={() => { setActiveTab('logs'); setPreview(null); setEditingLog(false); }}>Логи <span>{logs.length}</span></button></div>
        {activeTab === 'comments' && <div className="run-attachment-panel run-comment-panel"><label className="field-label">Комментарий<textarea rows="5" value={commentValue} disabled={disabled} onChange={event => setCommentValue(event.target.value)} onBlur={() => { if (commentValue !== (comment || '')) onCommentChange(commentValue); }} placeholder="Комментарий..." /></label></div>}
        {activeTab === 'photos' && (preview ? <div className="run-photo-preview"><button type="button" className="button button-secondary" onClick={() => setPreview(null)}>← К списку фото</button><img src={preview.dataUrl} alt={preview.name} /><div><b>{preview.name}</b><button type="button" className="button button-danger" disabled={disabled} onClick={() => { onRemove(preview.id); setPreview(null); }}>Удалить</button></div></div> : <div className={`run-attachment-panel run-photo-drop-area ${photoDragOver ? 'is-drag-over' : ''}`} onDragEnter={event => { event.preventDefault(); setPhotoDragOver(true); }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setPhotoDragOver(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPhotoDragOver(false); }} onDrop={handlePhotoDrop}><div className="run-photo-dropzone"><span>Добавь, перетащи или вставь из буфера</span><label className={`button button-secondary run-photo-upload ${disabled ? 'disabled' : ''}`} htmlFor={photoInputId}>Выбрать фото<input id={photoInputId} type="file" accept="image/*" disabled={disabled} onChange={event => { const file = event.target.files?.[0]; if (file) onAdd({ type: 'photo', file }); event.target.value = ''; }} /></label></div>{photos.length > 0 && <div className="run-photo-grid">{photos.map(photo => <div className="run-photo-card" key={photo.id}><button type="button" className="run-photo-open" onClick={() => setPreview(photo)}><img src={photo.dataUrl} alt={photo.name} /><span title={photo.name}>{photo.name}</span></button><button type="button" className="run-attachment-remove" aria-label={`Удалить ${photo.name}`} disabled={disabled} onClick={() => onRemove(photo.id)}>×</button></div>)}</div>}</div>)}
        {activeTab === 'logs' && (preview ? <div className="run-log-preview"><div className="run-log-preview-heading"><button type="button" className="button button-secondary" onClick={() => setPreview(null)}>← К списку логов</button><b>{preview.name}</b><button type="button" className="button button-danger" disabled={disabled} onClick={() => confirmRemoveLog(preview)}>Удалить</button></div><pre>{prettyLog(preview.content)}</pre></div> : <div className={`run-attachment-panel ${!editingLog ? `run-log-drop-area ${logDragOver ? 'is-drag-over' : ''}` : ''}`} onDragEnter={event => { if (!editingLog) { event.preventDefault(); setLogDragOver(true); } }} onDragOver={event => { if (!editingLog) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setLogDragOver(true); } }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setLogDragOver(false); }} onDrop={!editingLog ? handleLogFileDrop : undefined}>{editingLog ? <form id="run-log-editor-form" className="run-log-editor" onSubmit={saveLog}><label className="field-label">Название файла<input value={logName} onChange={event => setLogName(event.target.value)} /></label><label className="field-label">Текст лога<textarea ref={logTextareaRef} autoFocus value={logText} onChange={event => setLogText(event.target.value)} onPaste={handleLogPaste} onDragEnter={event => { event.preventDefault(); setLogDragOver(true); }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setLogDragOver(true); }} onDragLeave={() => setLogDragOver(false)} onDrop={handleLogFileDrop} className={logDragOver ? 'is-drag-over' : ''} placeholder="Вставьте лог или перетащите файл сюда…" />{logFileError && <small className="run-log-file-error" role="alert">{logFileError}</small>}</label></form> : <><div ref={logDropzoneRef} className="run-log-dropzone" tabIndex={0} onPaste={handleLogClipboardPaste}><span>Добавь, перетащи или вставь из буфера</span><label className={`button button-secondary run-log-upload ${disabled ? 'disabled' : ''}`} htmlFor={logInputId}>Выбрать файл<input id={logInputId} type="file" accept=".txt,.log,.json,text/plain,application/json" disabled={disabled} onChange={event => { const file = event.target.files?.[0]; if (file) loadLogFile(file); event.target.value = ''; }} /></label>{logFileError && <small className="run-log-file-error" role="alert">{logFileError}</small>}</div>{logs.length > 0 && <ul className="run-log-list">{logs.map(log => <li key={log.id}><button type="button" className="run-log-open" onClick={() => setPreview(log)}><span className="run-log-file-icon">LOG</span><span><b>{log.name}</b><small>{log.content ? `${log.content.length.toLocaleString('ru-RU')} символов` : 'Файл лога'}</small></span></button><button type="button" className="run-attachment-remove" aria-label={`Удалить ${log.name}`} disabled={disabled} onClick={() => confirmRemoveLog(log)}>×</button></li>)}</ul>}</>}</div>)}
        <div className={`modal-actions run-attachment-footer ${activeTab === 'logs' && editingLog ? 'is-editing-log' : ''}`}>{activeTab === 'logs' && editingLog && <><button type="button" className="button button-secondary" onClick={() => setEditingLog(false)}>Отмена</button><button type="submit" form="run-log-editor-form" className="button button-primary" disabled={!logText.trim()}>Сохранить лог</button></>}<button type="button" className="button button-secondary" onClick={() => setModalOpen(false)}>Закрыть</button></div>
      </section>
    </div>}
  </>;
}

function RegressionResults({ groups, results, selected, onSave, onSaveGroup }) {
  const [expandedCompletedGroups, setExpandedCompletedGroups] = useState(() => new Set());
  const [manuallyCollapsedGroups, setManuallyCollapsedGroups] = useState(() => new Set());
  const [viewingComment, setViewingComment] = useState(null);
  const resultByCasePlatform = new Map(results.map(result => [`${result.caseId}:${result.platform}`, result]));
  if (!groups.length) return <div className="empty-filter">В регрессе пока нет тестов.</div>;
  const inferredPlatforms = [...new Set(groups.flatMap(group => group.steps.flatMap(step => step.platforms || [])))];
  const columns = selected.platforms?.length ? selected.platforms : inferredPlatforms.length ? inferredPlatforms : ['WEB'];
  const gridStyle = { gridTemplateColumns: `minmax(0, 1fr) repeat(${columns.length}, 150px) 80px` };
  return <><div className="run-table-wrap"><div className="run-table" style={gridStyle} role="table" aria-label="Результаты регресса">
    <div className="run-table-header" style={gridStyle} role="row"><b role="columnheader">Операции/функционал</b>{columns.map(platform => <b role="columnheader" key={platform}>{platform}</b>)}<b role="columnheader" aria-label="Дополнительно" /></div>
    <div className="run-case-list">{groups.map(group => {
      const testSteps = group.steps.filter(step => step.kind !== 'heading' && step.kind !== 'separator');
      const applicableSlots = testSteps.flatMap(step => columns.filter(platform => !step.platforms?.length || step.platforms.includes(platform)).map(platform => (resultByCasePlatform.get(`${step.id}:${platform}`)?.status || 'Не проверено').trim()));
      const isAllSuccessful = applicableSlots.length > 0 && applicableSlots.every(status => runStatusTone[status] === 'success');
      const collapsed = manuallyCollapsedGroups.has(group.id) || (isAllSuccessful && !expandedCompletedGroups.has(group.id));
      return <section className={`run-group ${collapsed ? 'run-group-collapsed' : ''}`} key={`${selected.id}-${group.id}`} role="rowgroup">
      <div className="run-group-heading"><button type="button" className="run-group-title-toggle" aria-expanded={!collapsed} onClick={() => {
        if (collapsed) {
          setManuallyCollapsedGroups(current => { const next = new Set(current); next.delete(group.id); return next; });
          if (isAllSuccessful) setExpandedCompletedGroups(current => new Set(current).add(group.id));
        } else if (isAllSuccessful) setExpandedCompletedGroups(current => { const next = new Set(current); next.delete(group.id); return next; });
        else setManuallyCollapsedGroups(current => new Set(current).add(group.id));
      }}><h3>{group.title}</h3></button>{group.note?.trim() && <button type="button" className="case-comment-indicator run-comment-indicator" aria-label={`Показать комментарий к тесту «${group.title}»`} title="Показать комментарий" onClick={() => setViewingComment(group)}>i</button>}{isAllSuccessful && <span className="run-group-complete-label">Успешно</span>}</div>
      {!collapsed && group.steps.map((step, index) => {
        if (step.kind === 'heading') return <div className="run-table-structural run-subheading" role="row" key={step.id || `${group.id}-${index}`}>{step.title}</div>;
        if (step.kind === 'separator') return <div className="run-table-structural run-divider-row" role="row" key={step.id || `${group.id}-${index}`}><hr className="catalog-divider" /></div>;
        const stepPlatforms = columns.filter(platform => !step.platforms?.length || step.platforms.includes(platform));
        const stepResults = stepPlatforms.map(platform => resultByCasePlatform.get(`${step.id}:${platform}`) || {});
        const stepStatuses = stepResults.map(result => result.status || 'Не проверено');
        const stepTone = stepStatuses.length && stepStatuses.every(status => status === stepStatuses[0]) ? runStatusTone[stepStatuses[0]] : 'mixed';
        const comment = stepResults.find(item => item.comment)?.comment || '';
        return <div className={`run-table-row run-row-${stepTone}`} style={gridStyle} role="row" key={step.id || `${group.id}-${index}`}>
          <div className="run-table-step" role="cell"><span className="catalog-step-number run-table-step-number">{group.steps.slice(0, index).filter(item => item.kind !== 'heading' && item.kind !== 'separator').length + 1}</span><b>{step.title}</b></div>
          {columns.map(platform => {
            if (!stepPlatforms.includes(platform)) return <div className="run-table-unavailable" role="cell" key={platform}>—</div>;
            const result = resultByCasePlatform.get(`${step.id}:${platform}`) || {};
            const status = result.status || 'Не проверено';
            return <div className="run-table-status" role="cell" key={platform}><StatusPicker value={status} options={runStatuses} label={`${platform}, ${step.title}`} disabled={selected.status !== 'active'} onChange={nextStatus => onSave(step, platform, { status: nextStatus })} onMarkAll={() => onSaveGroup(group.steps.filter(item => item.kind !== 'heading' && item.kind !== 'separator' && (!item.platforms?.length || item.platforms.includes(platform))), platform, { status: 'Успешно' })} /></div>;
          })}
          <div className="run-table-comment" role="cell"><RunAttachments comment={comment} onCommentChange={value => stepPlatforms.forEach(platform => onSave(step, platform, { comment: value }))} attachments={[...new Map(stepResults.flatMap(result => result.attachments || []).map(attachment => [attachment.id, attachment])).values()]} disabled={selected.status !== 'active'} onAdd={async item => {
            try {
              let attachment = item;
              if (item.type === 'photo') {
                if (item.file.size > 20 * 1024 * 1024) { await showAlert('Размер фото не должен превышать 20 МБ.'); return; }
                attachment = { id: makeId(), type: 'photo', name: item.file.name, mimeType: item.file.type || 'image/*', dataUrl: await fileAsDataUrl(item.file), addedAt: new Date().toISOString() };
              }
              await Promise.all(stepPlatforms.map(platform => { const saved = results.find(result => result.caseId === step.id && result.platform === platform); return onSave(step, platform, { attachments: [...(saved?.attachments || []), attachment] }); }));
            } catch (attachmentError) { await showAlert(`Не удалось сохранить вложение: ${attachmentError.message}`); }
          }} onRemove={async attachmentId => Promise.all(stepPlatforms.map(platform => { const saved = results.find(result => result.caseId === step.id && result.platform === platform); return onSave(step, platform, { attachments: (saved?.attachments || []).filter(attachment => attachment.id !== attachmentId) }); }))} /></div>
        </div>;
      })}
    </section>;
    })}</div>
  </div></div>{viewingComment && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setViewingComment(null); }}><div className="edit-modal comment-view-modal" role="dialog" aria-modal="true" aria-labelledby="run-case-comment-title"><div className="modal-heading"><div><h2 id="run-case-comment-title">Комментарий к тесту</h2><p>{viewingComment.title}</p></div><button type="button" className="icon-button" aria-label="Закрыть" onClick={() => setViewingComment(null)}>×</button></div><p className="comment-view-text">{viewingComment.note}</p><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setViewingComment(null)}>Закрыть</button></div></div></div>}</>;
}

function StatusPicker({ value, options, label, disabled, onChange, onMarkAll }) {
  const [open, setOpen] = useState(false);
  const pickerRef = useRef(null);
  const tone = runStatusTone[value] || 'unchecked';
  useEffect(() => {
    if (!open) return undefined;
    const closeOtherPickers = event => {
      if (event.type === 'keydown' && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' && pickerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', closeOtherPickers);
    document.addEventListener('keydown', closeOtherPickers);
    return () => {
      document.removeEventListener('pointerdown', closeOtherPickers);
      document.removeEventListener('keydown', closeOtherPickers);
    };
  }, [open]);
  return <div ref={pickerRef} className={`status-picker ${open ? 'open' : ''}`}>
    <button type="button" className={`status-picker-trigger run-status-select-${tone}`} aria-label={label} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen(current => !current)}><span>{value}</span><i aria-hidden="true" /></button>
    {open && <div className="status-picker-menu" role="listbox" aria-label={`Статус: ${label}`}>
      {options.map(option => <div className={`status-picker-option-row ${option === value ? 'selected' : ''}`} key={option}>
        <button type="button" role="option" aria-selected={option === value} className="status-picker-option" onClick={() => { onChange(option); setOpen(false); }}>{option}</button>
        {option === 'Успешно' && <button type="button" className="status-picker-all" disabled={disabled} title="Отметить все шаги этого теста как успешные" onClick={() => { onMarkAll(); setOpen(false); }}>ВСЕ</button>}
      </div>)}
    </div>}
  </div>;
}


