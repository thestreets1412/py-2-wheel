import { draftStorageAvailable } from "./account";
import type { SourceLanguage } from "./copy";

export type DraftSnapshot = {
	source: string;
	name: string;
	file: string;
	modelName: string;
	wheelVersion: string;
	librarySet: string;
};
type Recovery = { id: string; draft: DraftSnapshot };
export type Draft = DraftSnapshot & { retryId: string; jobId: string };
type SavedDraft = Partial<Draft> & {
	until?: number;
	beforeSample?: Partial<Draft> | null;
	checkpoint?: DraftSnapshot | null;
	recoveries?: Recovery[];
};
export type DraftExport = { language: SourceLanguage; draft: DraftSnapshot };

const lifetime = 86400000;
const inMemory = new Map<string, SavedDraft>();

export function draftKey(mode: SourceLanguage) {
	return mode === "rust" ? "rustpy2wheel-rust-draft" : "workspace";
}

export function readDraft(key: string): SavedDraft {
	try {
		const saved =
			inMemory.get(key) ??
			(draftStorageAvailable
				? JSON.parse(sessionStorage.getItem(key) || "{}")
				: {}) ??
			{};
		return saved.until && saved.until <= Date.now() ? {} : saved;
	} catch {
		return {};
	}
}

export function restore(saved: Partial<Draft>, seed: Draft) {
	const draft = { ...seed };
	for (const key of Object.keys(seed) as (keyof Draft)[]) {
		const value = saved[key];
		if (typeof value === "string") draft[key] = value;
	}
	return draft;
}

export function snapshot({
	source,
	name,
	file,
	modelName,
	wheelVersion,
	librarySet,
}: DraftSnapshot): DraftSnapshot {
	return { source, name, file, modelName, wheelVersion, librarySet };
}

export function sameDraft(a: DraftSnapshot, b: DraftSnapshot) {
	return (
		a.source === b.source &&
		a.file === b.file &&
		a.name === b.name &&
		a.librarySet === b.librarySet &&
		a.wheelVersion === b.wheelVersion &&
		a.modelName === b.modelName
	);
}

export function recoveriesFrom(saved: SavedDraft, seed: Draft) {
	return Array.isArray(saved.recoveries)
		? saved.recoveries.flatMap((item) =>
				typeof item?.id === "string" && typeof item.draft?.source === "string"
					? [{ id: item.id, draft: snapshot(restore(item.draft, seed)) }]
					: [],
			)
		: [];
}

export function remember(
	recoveries: Recovery[],
	draft: DraftSnapshot,
): Recovery[] {
	if (recoveries.some((item) => sameDraft(item.draft, draft)))
		return recoveries;
	return [{ id: crypto.randomUUID(), draft: snapshot(draft) }, ...recoveries];
}

export function persistDraft(key: string, draft: SavedDraft) {
	const previous = readDraft(key);
	const until =
		previous.source === draft.source && previous.until
			? previous.until
			: Date.now() + lifetime;
	const saved = { ...draft, until };
	inMemory.set(key, saved);
	if (draftStorageAvailable) {
		try {
			sessionStorage.setItem(key, JSON.stringify(saved));
			inMemory.delete(key);
			return { until, persistent: true };
		} catch {
			/* Keep the draft in memory when storage is blocked or full. */
		}
	}
	return { until, persistent: false };
}

export function expireDraft(key: string) {
	inMemory.delete(key);
	if (draftStorageAvailable) {
		try {
			sessionStorage.removeItem(key);
		} catch {
			/* The expiration is checked on read as well. */
		}
	}
}

export function forgetInMemoryDrafts() {
	inMemory.clear();
}

export function downloadDrafts(drafts: DraftExport[]) {
	const contents = drafts.map(({ language, draft }) => ({
		language,
		...snapshot(draft),
	}));
	const url = URL.createObjectURL(
		new Blob([JSON.stringify(contents, null, 2)], { type: "application/json" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = "rustpy2wheel-drafts.json";
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
