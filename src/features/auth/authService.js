import { SESSION_KEY, requireAdmin } from "./permissions.js";

const DB_NAME = "qa-regression-manager-auth";
const ITERATIONS = 310000;

function openAuthDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("credentials");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function credential(writeValue) {
  const db = await openAuthDatabase();
  try {
    return await new Promise((resolve, reject) => {
      if (writeValue && sessionStorage.getItem(SESSION_KEY) === "guest")
        throw new Error("Сначала выйдите из гостевого режима.");
      const tx = db.transaction(
        "credentials",
        writeValue ? "readwrite" : "readonly",
      );
      const store = tx.objectStore("credentials");
      const request = writeValue
        ? store.add(writeValue, "admin")
        : store.get("admin");
      let result;
      request.onsuccess = () => {
        result = request.result;
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Ошибка сохранения пароля."));
    });
  } finally {
    db.close();
  }
}

async function derive(password, salt, iterations) {
  if (!globalThis.isSecureContext || !globalThis.crypto?.subtle)
    throw new Error(
      "Для авторизации необходим защищённый контекст (HTTPS или localhost) и Web Crypto API.",
    );
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: new Uint8Array(salt),
        iterations,
      },
      key,
      256,
    ),
  );
}

export async function hasAdminPassword() {
  return Boolean(await credential());
}

async function verifyPassword(password, saved) {
  const actual = await derive(password, saved.salt, saved.iterations);
  if (
    actual.length !== saved.hash.length ||
    !actual.every((byte, index) => byte === saved.hash[index])
  )
    throw new Error("Неверный текущий пароль.");
}

export async function authenticateAdmin(password) {
  if (sessionStorage.getItem(SESSION_KEY) === "guest")
    throw new Error("Сначала выйдите из гостевого режима.");
  const saved = await credential();
  if (!saved) {
    if (password.length < 8)
      throw new Error("Пароль должен содержать не менее 8 символов.");
    if (!globalThis.isSecureContext || !globalThis.crypto?.subtle)
      throw new Error(
        "Для авторизации необходим защищённый контекст (HTTPS или localhost) и Web Crypto API.",
      );
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(password, salt, ITERATIONS);
    if (sessionStorage.getItem(SESSION_KEY) === "guest")
      throw new Error("Сначала выйдите из гостевого режима.");
    await credential({
      salt: Array.from(salt),
      hash: Array.from(hash),
      iterations: ITERATIONS,
    });
    return;
  }
  try {
    await verifyPassword(password, saved);
  } catch (error) {
    if (error.message === "Неверный текущий пароль.")
      throw new Error("Неверный пароль.");
    throw error;
  }
}

export async function changeAdminPassword(currentPassword, newPassword) {
  requireAdmin();
  if (newPassword.length < 8)
    throw new Error("Новый пароль должен содержать не менее 8 символов.");
  const saved = await credential();
  if (!saved) throw new Error("Пароль администратора не настроен.");
  await verifyPassword(currentPassword, saved);
  requireAdmin();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(newPassword, salt, ITERATIONS);
  const replacement = {
    salt: Array.from(salt),
    hash: Array.from(hash),
    iterations: ITERATIONS,
  };
  const db = await openAuthDatabase();
  try {
    await new Promise((resolve, reject) => {
      requireAdmin();
      const tx = db.transaction("credentials", "readwrite");
      const store = tx.objectStore("credentials");
      const request = store.get("admin");
      let failure;
      request.onsuccess = () => {
        try {
          requireAdmin();
          if (JSON.stringify(request.result) !== JSON.stringify(saved))
            throw new Error("Пароль уже изменён. Повторите попытку.");
          store.put(replacement, "admin");
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.oncomplete = resolve;
      tx.onerror = () =>
        reject(tx.error || new Error("Не удалось изменить пароль."));
      tx.onabort = () =>
        reject(failure || tx.error || new Error("Изменение пароля отменено."));
    });
  } finally {
    db.close();
  }
}
