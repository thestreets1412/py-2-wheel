let draftScope: string | undefined;

export function usesSupabaseAccounts() {
  return draftScope !== undefined;
}

export function setDraftScope(scope: string | undefined) {
  draftScope = scope;
  try {
    const previous = sessionStorage.getItem("py2wheel-draft-scope");
    if (previous !== (scope ?? null)) {
      for (const key of ["workspace", "rustpy2wheel-rust-draft", "rustpy2wheel-mode"]) {
        sessionStorage.removeItem(key);
      }
    }
    if (scope) sessionStorage.setItem("py2wheel-draft-scope", scope);
    else sessionStorage.removeItem("py2wheel-draft-scope");
  } catch {
    // The editor also works without sessionStorage.
  }
}

export function mutationHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (draftScope) headers["X-Py2wheel-Draft-Scope"] = draftScope;
  return headers;
}
