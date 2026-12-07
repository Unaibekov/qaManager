import {
  CATALOGS,
  catalogTypeFromPlatforms,
  groupCaseRecords,
} from "./caseModel.js";
import { requireAdmin, SESSION_KEY } from "../features/auth/permissions.js";

const DB_NAME = "qa-regression-manager";
const DB_VERSION = 3;
const STORES = {
  cases: "cases",
  regressions: "regressions",
  results: "results",
  settings: "settings",
  assets: "assets",
  catalogs: "catalogs",
};
const cleanStep = (step) => {
  const {
    platforms,
    legacyResults,
    sourceNumber,
    sourceRow,
    sheet,
    sourceId,
    importReview,
    ...record
  } = step;
  return record;
};
const cleanRunStep = (step) => {
  const {
    platforms,
    legacyResults,
    sourceNumber,
    sourceRow,
    sheet,
    sourceId,
    importReview,
    ...record
  } = step;
  return record;
};
const cleanTestCase = (testCase) => {
  const {
    platforms,
    catalogPlatforms,
    sourceFile,
    sourceId,
    sourceNumber,
    sourceRow,
    sheet,
    imported,
    importReview,
    legacyResults,
    section,
    ...record
  } = testCase;
  return { ...record, steps: (testCase.steps || []).map(cleanStep) };
};
const cleanRunCase = (testCase) => {
  const {
    platforms,
    catalogPlatforms,
    sourceFile,
    sourceId,
    sourceNumber,
    sourceRow,
    sheet,
    imported,
    importReview,
    legacyResults,
    section,
    ...record
  } = testCase;
  return { ...record, steps: (testCase.steps || []).map(cleanRunStep) };
};
const cleanRegression = (run) => {
  const { catalogPlatforms, ...record } = run;
  return { ...record, cases: (run.cases || []).map(cleanRunCase) };
};

let dbPromise;
function database() {
  if (!("indexedDB" in window))
    return Promise.reject(new Error("IndexedDB недоступна в этом браузере."));
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORES.cases)) {
          const store = db.createObjectStore(STORES.cases, { keyPath: "id" });
          store.createIndex("section", "section");
        }
        if (!db.objectStoreNames.contains(STORES.regressions))
          db.createObjectStore(STORES.regressions, { keyPath: "id" });
        if (!db.objectStoreNames.contains(STORES.results)) {
          const store = db.createObjectStore(STORES.results, { keyPath: "id" });
          store.createIndex("regressionId", "regressionId");
        }
        if (!db.objectStoreNames.contains(STORES.settings))
          db.createObjectStore(STORES.settings, { keyPath: "id" });
        if (!db.objectStoreNames.contains(STORES.assets))
          db.createObjectStore(STORES.assets, { keyPath: "id" });
        if (!db.objectStoreNames.contains(STORES.catalogs))
          db.createObjectStore(STORES.catalogs, { keyPath: "id" });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = undefined;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = undefined;
        reject(request.error);
      };
    });
  return dbPromise;
}

function run(store, mode, operation) {
  return database().then(
    (db) =>
      new Promise((resolve, reject) => {
        if (mode === "readwrite") requireAdmin();
        const tx = db.transaction(store, mode);
        const request = operation(tx.objectStore(store));
        let result;
        request.onsuccess = () => {
          result = request.result;
        };
        request.onerror = () => reject(request.error);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || new Error("Ошибка транзакции."));
        tx.onabort = () =>
          reject(tx.error || new Error("Транзакция отменена."));
      }),
  );
}
const all = (store) => run(store, "readonly", (s) => s.getAll());
const put = (store, record) => run(store, "readwrite", (s) => s.put(record));
async function writableDatabase() {
  requireAdmin();
  const db = await database();
  requireAdmin();
  return db;
}

export const repository = {
  async getCases() {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.cases, STORES.settings], "readwrite");
      const store = tx.objectStore(STORES.cases);
      const request = store.getAll();
      let cleaned;
      let migrationError;
      request.onsuccess = () => {
        try {
          const items = request.result;
          const grouped = items.some(
            (item) => !Array.isArray(item.steps) || !item.catalogType,
          )
            ? groupCaseRecords(items)
            : items;
          cleaned = grouped.map(cleanTestCase);
          if (JSON.stringify(cleaned) !== JSON.stringify(items)) {
            const archive = tx.objectStore(STORES.settings);
            archive.put({ id: `case-migration-${makeId()}`, value: items });
            store.clear();
            cleaned.forEach((item) => store.put(item));
          }
        } catch (error) {
          migrationError = error;
          tx.abort();
        }
      };
      tx.oncomplete = () =>
        resolve(cleaned.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      tx.onerror = () =>
        reject(tx.error || new Error("Не удалось загрузить тесты."));
      tx.onabort = () =>
        reject(
          migrationError ||
            tx.error ||
            new Error("Обновление тестов отменено."),
        );
    });
  },
  saveCase(testCase) {
    return put(STORES.cases, cleanTestCase(testCase));
  },
  deleteCase(id) {
    return run(STORES.cases, "readwrite", (s) => s.delete(id));
  },
  async reorderCases(items) {
    const db = await writableDatabase();
    return new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction(STORES.cases, "readwrite");
      const store = tx.objectStore(STORES.cases);
      items.forEach((item, index) => store.put({ ...item, order: index }));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Не удалось сохранить порядок тестов."));
    });
  },
  async getRegressions() {
    const runs = await all(STORES.regressions);
    const visible =
      sessionStorage.getItem(SESSION_KEY) === "admin"
        ? runs
        : runs.filter(
            (run) => run.status === "completed" && run.isPublished === true,
          );
    const cleaned = visible.map((run) => {
      const cases = run.cases || [];
      const platforms = cases.flatMap(
        (item) =>
          item.platforms ||
          item.steps?.flatMap((step) => step.platforms || []) ||
          [],
      );
      return {
        ...run,
        cases: cases.map(cleanRunCase),
        catalogType:
          run.catalogType ||
          cases.find((item) => item.catalogType)?.catalogType ||
          catalogTypeFromPlatforms(platforms),
      };
    });
    return cleaned.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  saveRegression(regression) {
    return put(STORES.regressions, regression);
  },
  async deleteRegression(id) {
    const db = await writableDatabase();
    return new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction(
        [STORES.regressions, STORES.results],
        "readwrite",
      );
      tx.objectStore(STORES.regressions).delete(id);
      const cursorRequest = tx.objectStore(STORES.results).openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        if (cursor.value.regressionId === id) cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Не удалось удалить регресс."));
    });
  },
  async getResults(regressionId) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(
        [STORES.results, STORES.regressions],
        "readonly",
      );
      const runRequest = tx.objectStore(STORES.regressions).get(regressionId);
      let results;
      let error;
      runRequest.onsuccess = () => {
        const run = runRequest.result;
        if (
          sessionStorage.getItem(SESSION_KEY) !== "admin" &&
          (!run || run.status !== "completed" || run.isPublished !== true)
        ) {
          error = new Error("Результаты регресса недоступны.");
          tx.abort();
          return;
        }
        const request = tx
          .objectStore(STORES.results)
          .index("regressionId")
          .getAll(regressionId);
        request.onsuccess = () => {
          results = request.result;
        };
      };
      tx.oncomplete = () => resolve(results);
      tx.onerror = () =>
        reject(
          tx.error || new Error("Не удалось загрузить результаты регресса."),
        );
      tx.onabort = () =>
        reject(
          error ||
            tx.error ||
            new Error("Не удалось загрузить результаты регресса."),
        );
    });
  },
  saveResult(result) {
    return put(STORES.results, result);
  },
  async patchResults(updates, attachmentChange = null) {
    requireAdmin();
    if (!updates.length) return [];
    const db = await writableDatabase();
    return new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction(STORES.results, "readwrite");
      const store = tx.objectStore(STORES.results);
      const saved = [];
      updates.forEach((update) => {
        const request = store.get(update.id);
        request.onsuccess = () => {
          const result = { ...request.result, ...update };
          if (attachmentChange?.add) {
            const attachments = result.attachments || [];
            result.attachments = [
              ...attachments.filter(
                (item) => item.id !== attachmentChange.add.id,
              ),
              attachmentChange.add,
            ];
          } else if (attachmentChange?.removeId) {
            result.attachments = (result.attachments || []).filter(
              (item) => item.id !== attachmentChange.removeId,
            );
          }
          saved.push(result);
          store.put(result);
        };
      });
      tx.oncomplete = () => resolve(saved);
      tx.onerror = () =>
        reject(tx.error || new Error("Не удалось сохранить результаты."));
      tx.onabort = () =>
        reject(tx.error || new Error("Сохранение результатов отменено."));
    });
  },
  async saveResults(results) {
    requireAdmin();
    if (!results.length) return;
    const db = await writableDatabase();
    return new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction(STORES.results, "readwrite");
      const store = tx.objectStore(STORES.results);
      results.forEach((result) => store.put(result));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Не удалось сохранить результаты."));
    });
  },
  deleteResult(id) {
    return run(STORES.results, "readwrite", (store) => store.delete(id));
  },
  async getAssets() {
    const assets = await all(STORES.assets);
    return assets.filter(
      (asset) => asset.source === "user" || asset.source === "catalog",
    );
  },
  saveAsset(asset) {
    return put(STORES.assets, asset);
  },
  deleteAsset(id) {
    return run(STORES.assets, "readwrite", (store) => store.delete(id));
  },
  async getCatalogs() {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.catalogs, "readwrite");
      const store = tx.objectStore(STORES.catalogs);
      const request = store.getAll();
      let catalogs;
      request.onsuccess = () => {
        const records = request.result;
        catalogs =
          records.length || window.location.protocol === "bughunters:"
            ? records
            : CATALOGS.map((catalog, order) => ({ ...catalog, order }));
        catalogs = catalogs.map((catalog) =>
          catalog.id === "web" && catalog.label === "Веб и мобильный Safari"
            ? {
                ...catalog,
                label: "Веб и мобильные версии",
                shortLabel: "Веб / mobile",
              }
            : catalog,
        );
        if (JSON.stringify(catalogs) !== JSON.stringify(records))
          catalogs.forEach((catalog) => store.put(catalog));
      };
      tx.oncomplete = () =>
        resolve(catalogs.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      tx.onerror = () =>
        reject(tx.error || new Error("Не удалось загрузить каталоги."));
      tx.onabort = () =>
        reject(tx.error || new Error("Обновление каталогов отменено."));
    });
  },
  saveCatalog(catalog) {
    const { platforms, ...record } = catalog;
    return put(STORES.catalogs, record);
  },
  async importCatalogArchive(data) {
    const db = await writableDatabase();
    return new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction(
        [STORES.catalogs, STORES.cases, STORES.assets],
        "readwrite",
      );
      data.catalogs.forEach((catalog, index) =>
        tx
          .objectStore(STORES.catalogs)
          .put({ ...catalog, order: catalog.order ?? index }),
      );
      data.cases.forEach((testCase) =>
        tx.objectStore(STORES.cases).put(cleanTestCase(testCase)),
      );
      (data.assets || [])
        .filter(
          (asset) => asset.source === "user" || asset.source === "catalog",
        )
        .forEach((asset) => tx.objectStore(STORES.assets).put(asset));
      tx.oncomplete = () =>
        resolve({
          catalogs: data.catalogs.length,
          cases: data.cases.length,
          assets: (data.assets || []).length,
        });
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Импорт архива отменён."));
    });
  },
  async deleteCatalog(id) {
    const db = await writableDatabase();
    return new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction(
        [STORES.catalogs, STORES.cases, STORES.regressions],
        "readwrite",
      );
      const catalogStore = tx.objectStore(STORES.catalogs);
      const catalogRequest = catalogStore.get(id);
      let catalog;
      catalogRequest.onsuccess = () => {
        catalog = catalogRequest.result;
        catalogStore.delete(id);
      };
      const cursorRequest = tx.objectStore(STORES.cases).openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        if (cursor.value.catalogType === id) cursor.delete();
        cursor.continue();
      };
      const runCursor = tx.objectStore(STORES.regressions).openCursor();
      runCursor.onsuccess = () => {
        const cursor = runCursor.result;
        if (!cursor) return;
        if (cursor.value.catalogType === id && !cursor.value.catalogTitle)
          cursor.update({
            ...cursor.value,
            catalogTitle: catalog?.label || id,
          });
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Не удалось удалить каталог."));
    });
  },
  async getSetting(id) {
    return run(STORES.settings, "readonly", (store) => store.get(id));
  },
  async setSetting(id, value) {
    return put(STORES.settings, { id, value });
  },
  async saveBackup(data) {
    requireAdmin();
    const invalid = (context) => {
      throw new Error(`Некорректные данные резервной копии: ${context}.`);
    };
    const isRecord = (value) =>
      value !== null && typeof value === "object" && !Array.isArray(value);
    const hasId = (value) =>
      isRecord(value) &&
      ((typeof value.id === "string" && value.id.length > 0) ||
        (typeof value.id === "number" && Number.isFinite(value.id)));
    const checkUnique = (items, context) => {
      const ids = items.map((item) => item.id);
      if (new Set(ids).size !== ids.length) invalid(context);
    };
    const checkFiles = (files, context) => {
      if (!Array.isArray(files)) invalid(context);
      files.forEach((file) => {
        if (
          !hasId(file) ||
          typeof file.name !== "string" ||
          (file.type !== undefined && !["photo", "log"].includes(file.type)) ||
          (file.mimeType !== undefined && typeof file.mimeType !== "string") ||
          (file.dataUrl !== undefined && typeof file.dataUrl !== "string") ||
          (file.content !== undefined && typeof file.content !== "string")
        )
          invalid(context);
      });
      checkUnique(files, context);
    };
    const checkCase = (item, context) => {
      if (!hasId(item)) invalid(context);
      if (item.steps !== undefined) {
        if (!Array.isArray(item.steps)) invalid(`${context}.steps`);
        item.steps.forEach((step) => {
          if (!isRecord(step)) invalid(`${context}.steps`);
          if (
            (step.id !== undefined && typeof step.id !== "string") ||
            (step.title !== undefined && typeof step.title !== "string")
          )
            invalid(`${context}.steps`);
          if (
            step.platforms !== undefined &&
            (!Array.isArray(step.platforms) ||
              step.platforms.some((platform) => typeof platform !== "string"))
          )
            invalid(`${context}.steps`);
        });
      }
      if (
        item.platforms !== undefined &&
        (!Array.isArray(item.platforms) ||
          item.platforms.some((platform) => typeof platform !== "string"))
      )
        invalid(`${context}.platforms`);
      if (
        (item.title !== undefined && typeof item.title !== "string") ||
        (item.note !== undefined && typeof item.note !== "string")
      )
        invalid(context);
    };
    const collections = [
      "cases",
      "regressions",
      "results",
      "assets",
      "catalogs",
      "settingRecords",
    ];
    for (const name of collections) {
      const records = data[name];
      if (
        records !== undefined &&
        (!Array.isArray(records) ||
          records.some(
            (item) =>
              !item ||
              typeof item !== "object" ||
              !(
                (typeof item.id === "string" && item.id) ||
                (typeof item.id === "number" && Number.isFinite(item.id))
              ),
          ))
      ) {
        throw new Error(`Некорректные данные в разделе ${name}.`);
      }
      if (records) checkUnique(records, name);
    }
    if (
      !Array.isArray(data.cases) ||
      !Array.isArray(data.regressions) ||
      !Array.isArray(data.results)
    )
      throw new Error("Неполная резервная копия.");
    data.cases.forEach((item, index) => checkCase(item, `cases[${index}]`));
    data.regressions.forEach((item, index) => {
      if (!hasId(item) || !Array.isArray(item.cases))
        invalid(`regressions[${index}]`);
      if (
        item.platforms !== undefined &&
        (!Array.isArray(item.platforms) ||
          item.platforms.some(
            (platform) => typeof platform !== "string" || !platform.trim(),
          ) ||
          new Set(item.platforms).size !== item.platforms.length)
      )
        invalid(`regressions[${index}].platforms`);
      checkUnique(item.cases, `regressions[${index}].cases`);
      item.cases.forEach((runCase, caseIndex) =>
        checkCase(runCase, `regressions[${index}].cases[${caseIndex}]`),
      );
    });
    data.results.forEach((item, index) => {
      const context = `results[${index}]`;
      if (
        !hasId(item) ||
        typeof item.regressionId !== "string" ||
        typeof item.caseId !== "string" ||
        (item.comment !== undefined && typeof item.comment !== "string") ||
        (item.status !== undefined && typeof item.status !== "string")
      )
        invalid(context);
      if (!data.regressions.some((run) => run.id === item.regressionId))
        invalid(`${context}.regressionId`);
      if (
        item.platform !== undefined &&
        (typeof item.platform !== "string" || !item.platform.trim())
      )
        invalid(`${context}.platform`);
      if (item.attachments !== undefined)
        checkFiles(item.attachments, `${context}.attachments`);
      if (
        item.attachments !== undefined &&
        (!Array.isArray(item.attachments) ||
          item.attachments.some(
            (attachment) =>
              !hasId(attachment) ||
              typeof attachment.name !== "string" ||
              (attachment.dataUrl !== undefined &&
                typeof attachment.dataUrl !== "string") ||
              (attachment.content !== undefined &&
                typeof attachment.content !== "string"),
          ))
      )
        invalid(`${context}.attachments`);
    });
    (data.assets || []).forEach((item, index) => {
      if (!hasId(item)) invalid(`assets[${index}]`);
    });
    (data.catalogs || []).forEach((item, index) => {
      if (!hasId(item) || typeof item.label !== "string")
        invalid(`catalogs[${index}]`);
    });
    const settings = data.settingRecords || [
      { id: "backup", value: data.settings || {} },
    ];
    settings.forEach((setting, index) => {
      if (!hasId(setting)) invalid(`settingRecords[${index}]`);
      const knowledge =
        setting.id === "knowledge-base"
          ? setting.value
          : setting.id === "backup"
            ? setting.value?.["knowledge-base"]
            : undefined;
      if (knowledge !== undefined) {
        if (
          !isRecord(knowledge) ||
          (knowledge.tabs !== undefined &&
            (!Array.isArray(knowledge.tabs) ||
              knowledge.tabs.some(
                (tab) => !hasId(tab) || typeof tab.label !== "string",
              ))) ||
          (knowledge.entries !== undefined && !Array.isArray(knowledge.entries))
        )
          invalid("knowledge-base");
        (knowledge.entries || []).forEach((entry, entryIndex) => {
          if (
            (entry.content !== undefined &&
              typeof entry.content !== "string") ||
            (entry.tabId !== undefined && typeof entry.tabId !== "string")
          )
            invalid(`knowledge-base.entries[${entryIndex}]`);
          if (
            entry.tabId &&
            knowledge.tabs?.length &&
            !knowledge.tabs.some((tab) => tab.id === entry.tabId)
          )
            invalid(`knowledge-base.entries[${entryIndex}].tabId`);
          if (entry.attachments !== undefined)
            checkFiles(
              entry.attachments,
              `knowledge-base.entries[${entryIndex}].attachments`,
            );
          if (
            !hasId(entry) ||
            typeof entry.title !== "string" ||
            (entry.attachments !== undefined &&
              (!Array.isArray(entry.attachments) ||
                entry.attachments.some(
                  (file) =>
                    !hasId(file) ||
                    typeof file.name !== "string" ||
                    (file.dataUrl !== undefined &&
                      typeof file.dataUrl !== "string") ||
                    (file.content !== undefined &&
                      typeof file.content !== "string"),
                )))
          )
            invalid(`knowledge-base.entries[${entryIndex}]`);
        });
        if (knowledge.tabs) checkUnique(knowledge.tabs, "knowledge-base.tabs");
        if (knowledge.entries)
          checkUnique(knowledge.entries, "knowledge-base.entries");
      }
    });
    const db = await writableDatabase();
    return new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction(Object.values(STORES), "readwrite");
      let restoreError;
      try {
        Object.values(STORES)
          .filter((name) => name !== STORES.settings)
          .forEach((name) => tx.objectStore(name).clear());
        data.cases.forEach((item) => tx.objectStore(STORES.cases).put(item));
        data.regressions.forEach((item) =>
          tx.objectStore(STORES.regressions).put(item),
        );
        data.results.forEach((item) =>
          tx.objectStore(STORES.results).put(item),
        );
        (data.assets || []).forEach((item) =>
          tx.objectStore(STORES.assets).put(item),
        );
        (data.catalogs?.length ? data.catalogs : CATALOGS).forEach(
          (item, index) =>
            tx
              .objectStore(STORES.catalogs)
              .put({ ...item, order: item.order ?? index }),
        );
        if (Array.isArray(data.settingRecords)) {
          const settings = tx.objectStore(STORES.settings);
          settings.clear();
          data.settingRecords.forEach((item) => settings.put(item));
        } else {
          tx.objectStore(STORES.settings).put({
            id: "backup",
            value: data.settings || {},
          });
        }
      } catch (error) {
        restoreError = error;
        tx.abort();
      }
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(
          restoreError ||
            tx.error ||
            new Error("Восстановление копии отменено."),
        );
    });
  },
  async getBackup() {
    requireAdmin();
    const db = await database();
    const snapshot = await new Promise((resolve, reject) => {
      const tx = db.transaction(Object.values(STORES), "readonly");
      const data = {};
      Object.entries(STORES).forEach(([key, name]) => {
        const request = tx.objectStore(name).getAll();
        request.onsuccess = () => {
          data[key] = request.result;
        };
      });
      tx.oncomplete = () => resolve(data);
      tx.onerror = () =>
        reject(tx.error || new Error("Не удалось прочитать резервную копию."));
      tx.onabort = () =>
        reject(tx.error || new Error("Чтение резервной копии отменено."));
    });
    const { cases, regressions, results, settings, assets, catalogs } =
      snapshot;
    const savedSettings = settings.find((s) => s.id === "backup")?.value || {};
    return {
      format: "qa-regression-manager-backup",
      version: 3,
      exportedAt: new Date().toISOString(),
      cases,
      regressions,
      results,
      assets,
      catalogs,
      settings: savedSettings,
      settingRecords: settings,
    };
  },
};

export const makeId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(16).slice(2)}`;
