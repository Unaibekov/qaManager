export const SESSION_KEY = "qa-manager-role-v1";

export function requireAdmin() {
  if (sessionStorage.getItem(SESSION_KEY) !== "admin") {
    throw new Error("Операция доступна только администратору.");
  }
}
