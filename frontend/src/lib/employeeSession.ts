/**
 * Employee session helpers.
 * Uses localStorage (remember=true) or sessionStorage (remember=false).
 * Both are checked on read so switching between them is seamless.
 */

const isBrowser = typeof window !== "undefined";

export function saveEmployeeSession(emp: object, remember: boolean) {
  if (!isBrowser) return;
  const data = JSON.stringify(emp);
  if (remember) {
    localStorage.setItem("employeeSession", data);
    sessionStorage.removeItem("employeeSession");
  } else {
    sessionStorage.setItem("employeeSession", data);
    localStorage.removeItem("employeeSession");
  }
}

export function getEmployeeSession(): any | null {
  if (!isBrowser) return null;
  try {
    const raw = localStorage.getItem("employeeSession") ?? sessionStorage.getItem("employeeSession");
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function clearEmployeeSession() {
  if (!isBrowser) return;
  localStorage.removeItem("employeeSession");
  sessionStorage.removeItem("employeeSession");
}

export function redirectByRole(roles: string[], push: (path: string) => void) {
  if (roles.includes("sales") && !roles.includes("designer") && !roles.includes("project_manager")) {
    push("/employee-dashboard/sales");
  } else if (roles.includes("designer")) {
    push("/employee-dashboard/designer");
  } else if (roles.includes("site_supervisor")) {
    push("/employee-dashboard/supervisor");
  } else if (roles.includes("project_manager") || roles.includes("manager")) {
    push("/employee-dashboard/project-manager");
  } else if (roles.includes("accountant")) {
    push("/employee-dashboard/accountant");
  } else {
    push("/employee-dashboard");
  }
}
