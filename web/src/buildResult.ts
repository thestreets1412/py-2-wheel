import { draftStorageAvailable } from "./account";
import type { SourceLanguage } from "./copy";

export type CompletedBuild = {
	id: string;
	module: string;
	filename: string;
	librarySet: string;
	exampleFile?: string;
	target?: string;
	expires?: number;
	sha256?: string;
	usage?: string;
};

function key(mode: SourceLanguage) {
	return `py2wheel-${mode}-last-build`;
}

export function readCompletedBuild(
	mode: SourceLanguage,
): CompletedBuild | null {
	if (!draftStorageAvailable) return null;
	try {
		const build = JSON.parse(sessionStorage.getItem(key(mode)) ?? "null");
		if (
			build &&
			typeof build.id === "string" &&
			typeof build.filename === "string" &&
			typeof build.module === "string" &&
			typeof build.expires === "number" &&
			build.expires * 1000 > Date.now()
		)
			return build;
	} catch {
		/* A missing or invalid result leaves the editor usable. */
	}
	return null;
}

export function storeCompletedBuild(
	mode: SourceLanguage,
	build: CompletedBuild | null,
) {
	if (!draftStorageAvailable) return;
	try {
		if (build?.expires)
			sessionStorage.setItem(key(mode), JSON.stringify(build));
		else sessionStorage.removeItem(key(mode));
	} catch {
		/* The current editor still holds the result in memory. */
	}
}
