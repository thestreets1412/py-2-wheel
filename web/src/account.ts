let draftScope: string | undefined;
let sessionScope: string | undefined;
export let draftStorageAvailable = false;

const draftSessionKeys = [
	"workspace",
	"rustpy2wheel-rust-draft",
	"rustpy2wheel-mode",
	"py2wheel-python-last-build",
	"py2wheel-rust-last-build",
];

export function clearDraftStorage() {
	for (const key of draftSessionKeys) sessionStorage.removeItem(key);
}

export function forgetDraftSession() {
	draftStorageAvailable = false;
	// Invalidate the previous marker independently of being able to remove items.
	try {
		sessionStorage.setItem("py2wheel-draft-scope", "");
	} catch {
		/* Storage is optional. */
	}
	try {
		clearDraftStorage();
	} catch {
		/* A changed session also rejects the old storage. */
	}
}

export function usesSupabaseAccounts() {
	return draftScope !== undefined;
}

export function setDraftScope(
	scope: string | undefined,
	localSessionScope?: string,
) {
	draftScope = scope;
	sessionScope = scope ?? localSessionScope;
	draftStorageAvailable = false;
	try {
		const previous = sessionStorage.getItem("py2wheel-draft-scope");
		if (previous !== (sessionScope ?? null)) {
			// An unscoped local draft may predate session scopes on the local runner.
			if (previous !== null || scope !== undefined) {
				clearDraftStorage();
			}
			if (sessionScope)
				sessionStorage.setItem("py2wheel-draft-scope", sessionScope);
			else sessionStorage.removeItem("py2wheel-draft-scope");
		}
		draftStorageAvailable = true;
	} catch {
		// The editor also works without sessionStorage.
	}
}

export function mutationHeaders(): Record<string, string> {
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
	};
	if (sessionScope) headers["X-Py2wheel-Draft-Scope"] = sessionScope;
	return headers;
}
