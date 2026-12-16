import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { copy, type Language, type SourceLanguage } from "./copy";
import {
	forgetDraftSession,
	mutationHeaders,
	usesSupabaseAccounts,
} from "./account";
import { DraftConfirmation } from "./DraftConfirmation";
import { draftErrorCode } from "./draftValidation";
import {
	downloadDrafts,
	forgetInMemoryDrafts,
	type DraftExport,
	type DraftSnapshot,
} from "./draftRecovery";

export const CORE_LIBRARY_SET = "core-v1";
export const RAYON_LIBRARY_SET = "rayon-v1";
export const NUMPY_LIBRARY_SET = "numpy-v1";
export const CSV_LIBRARY_SET = "csv-v1";
export type HistoryDraft = DraftSnapshot & { jobId: string };
type Entry = {
	id: string;
	name: string;
	language?: SourceLanguage;
	file?: string;
	created?: number;
	modelName?: string;
	createdAt?: string;
	librarySet?: string;
	wheelVersion?: string;
};
export type Account = {
	user: string | null;
	providers: string[];
	guestDownloadOnly?: boolean;
};
const libraryNames: Record<string, string> = {
	[CORE_LIBRARY_SET]: "Core · PyO3",
	[RAYON_LIBRARY_SET]: "Rayon",
	[NUMPY_LIBRARY_SET]: "NumPy",
	[CSV_LIBRARY_SET]: "CSV",
};
const labels = {
	th: {
		title: "ประวัติส่วนตัว",
		guest: "ล็อกอินเพื่อบันทึก source และเปิดใช้ครั้งต่อไป",
		unavailable: "ประวัติบัญชียังใช้ไม่ได้บนเครื่องนี้",
		editor: "เปิดตัวแก้ไขโค้ด",
		saveLocally: "แล้วคัดลอกโค้ดไปบันทึกเป็นไฟล์ในเครื่องก่อนปิดแท็บ",
		github: "เข้าสู่ระบบด้วย GitHub",
		logout: "ออกจากระบบ",
		save: "บันทึกเป็นรุ่นใหม่",
		open: "เปิดในตัวแก้ไข",
		version: "เวอร์ชัน",
		revisionId: "รหัสรุ่น",
		actions: "ตัวเลือกเพิ่มเติม",
		remove: "ลบ",
		confirm: (name: string, version: string, detail: string) =>
			`ลบ ${name} เวอร์ชัน ${version}${detail ? ` (${detail})` : ""} จากประวัติ?`,
		empty: "ยังไม่มี source ที่บันทึกไว้",
		loading: "กำลังโหลดประวัติ…",
		refreshing: "กำลังอัปเดตประวัติ…",
		loadingMore: "กำลังโหลดประวัติเพิ่มเติม…",
		listFailed: "โหลดประวัติไม่สำเร็จ",
		retry: "โหลดประวัติอีกครั้ง",
		failed: "ทำรายการไม่สำเร็จ กรุณาลองใหม่",
		loginFailed: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง",
		automatic: "ซอร์สจะถูกบันทึกเมื่อส่ง Build",
		more: "ดูรายการเก่า",
	},
	en: {
		title: "Private history",
		guest: "Sign in to save and reopen your source.",
		unavailable: "Account history is unavailable on this machine.",
		editor: "Open the editor",
		saveLocally:
			"and copy your source into a local file before closing this tab.",
		github: "Sign in with GitHub",
		logout: "Sign out",
		save: "Save new revision",
		open: "Open in editor",
		version: "Version",
		revisionId: "Revision ID",
		actions: "More actions",
		remove: "Delete",
		confirm: (name: string, version: string, detail: string) =>
			`Delete ${name} version ${version}${detail ? ` (${detail})` : ""} from history?`,
		empty: "No saved revisions yet.",
		loading: "Loading history…",
		refreshing: "Refreshing history…",
		loadingMore: "Loading older revisions…",
		listFailed: "Could not load your history.",
		retry: "Retry history",
		failed: "Request failed. Please try again.",
		loginFailed: "Sign-in failed. Please try again.",
		automatic: "Source is saved when you submit a build.",
		more: "Load older revisions",
	},
};
async function api(
	path: string,
	method = "GET",
	body?: Record<string, unknown>,
) {
	const response = await fetch(path, {
		method,
		headers: method === "GET" ? {} : mutationHeaders(),
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	if (!response.ok) {
		const failure = await response.json().catch(() => null);
		throw Error(draftErrorCode(response.status, failure, body?.module));
	}
	return response.json();
}
function historyPath(supabase: boolean, offset: number) {
	return supabase
		? `/api/history?language=all&offset=${offset}`
		: "/api/history";
}

export function History({
	account,
	language,
	mode,
	supported,
	draft,
	busy,
	buildHistoryVersion,
	validateSettings,
	onDraftError,
	onDraftSaved,
	getUnsavedDrafts,
	open,
}: {
	account: Account;
	language: Language;
	mode: SourceLanguage;
	supported: boolean;
	draft: HistoryDraft;
	busy: boolean;
	buildHistoryVersion: number;
	validateSettings: () => boolean;
	onDraftError: (code: string, submitted: HistoryDraft) => boolean;
	onDraftSaved: (draft: HistoryDraft) => void;
	getUnsavedDrafts: () => DraftExport[];
	open: (
		d: HistoryDraft,
		mode: SourceLanguage,
		button: HTMLButtonElement,
	) => void;
}) {
	const t = labels[language];
	const [entries, setEntries] = useState<Entry[]>([]);
	const revisionPrefixCounts = new Map<string, number>();
	for (const { id } of entries) {
		const prefix = id.slice(0, 8);
		revisionPrefixCounts.set(
			prefix,
			(revisionPrefixCounts.get(prefix) ?? 0) + 1,
		);
	}
	const [hasMore, setHasMore] = useState(false);
	const [listStatus, setListStatus] = useState<
		"loading" | "refreshing" | "ready" | "error"
	>("loading");
	const [loadingMore, setLoadingMore] = useState(false);
	const [historyVersion, setHistoryVersion] = useState(0);
	const listRequestVersion = useRef("");
	const supabase = usesSupabaseAccounts();
	const [pending, setPending] = useState(false);
	const [logoutDrafts, setLogoutDrafts] = useState<DraftExport[] | null>(null);
	const logoutButton = useRef<HTMLButtonElement>(null);
	const pendingOpen = useRef<HistoryDraft | null>(null);
	useLayoutEffect(() => {
		if (busy) return;
		// An edit, a build, or leaving this editor supersedes a pending open.
		return () => {
			if (pendingOpen.current === draft) pendingOpen.current = null;
		};
	}, [draft, busy]);
	const [failure, setFailure] = useState<
		| "failed"
		| "sessionChanged"
		| "moduleDependencyConflict"
		| "revisionRate"
		| "revisionFull"
		| null
	>(null);
	const githubSignIn = account.providers.includes("github");
	const loginFailed =
		new URLSearchParams(location.search).get("login") === "failed";
	useEffect(() => {
		if (location.hash === "#private-history") {
			document.getElementById("private-history")?.scrollIntoView();
		}
	}, []);
	useEffect(() => {
		if (!account.user) return;
		listRequestVersion.current = `${account.user}:${supabase}:${buildHistoryVersion}:${historyVersion}`;
		let cancelled = false;
		setListStatus((previous) =>
			previous === "ready" || previous === "refreshing"
				? "refreshing"
				: "loading",
		);
		api(historyPath(supabase, 0))
			.then((items: Entry[]) => {
				if (cancelled) return;
				setEntries(items);
				setHasMore(supabase && items.length === 50);
				setListStatus("ready");
			})
			.catch(() => {
				if (!cancelled) setListStatus("error");
			});
		return () => {
			cancelled = true;
		};
	}, [account, supabase, buildHistoryVersion, historyVersion]);
	async function run(action: () => Promise<void>) {
		setPending(true);
		setFailure(null);
		try {
			await action();
		} catch (error) {
			const code = error instanceof Error ? error.message : "";
			if (code === "session_changed") setFailure("sessionChanged");
			else if (code === "module_dependency_conflict")
				setFailure("moduleDependencyConflict");
			else if (code === "revision_rate_limit") setFailure("revisionRate");
			else if (code === "revision_storage_full") setFailure("revisionFull");
			else setFailure("failed");
		} finally {
			setPending(false);
		}
	}
	function signOut() {
		run(async () => {
			await api("/api/logout", "POST", {});
			forgetInMemoryDrafts();
			forgetDraftSession();
			location.replace("/");
		});
	}
	const th = language === "th";
	const listBusy =
		listStatus === "loading" || listStatus === "refreshing" || loadingMore;
	const listMessage =
		listStatus === "loading"
			? t.loading
			: listStatus === "refreshing"
				? t.refreshing
				: loadingMore
					? t.loadingMore
					: listStatus === "ready" && !entries.length
						? t.empty
						: undefined;
	return (
		<section id="private-history" className="history" aria-label={t.title}>
			<h2>{t.title}</h2>
			{loginFailed && (account.user || githubSignIn) && (
				<p role="alert">{t.loginFailed}</p>
			)}
			{failure && (
				<p role="alert">
					{failure === "failed" ? t.failed : copy[language].notices[failure]}
				</p>
			)}
			{account.user ? (
				<>
					<p>
						{account.user}{" "}
						<button
							type="button"
							ref={logoutButton}
							disabled={pending || busy}
							onClick={() => {
								const drafts = getUnsavedDrafts();
								if (drafts.length) setLogoutDrafts(drafts);
								else signOut();
							}}
						>
							{t.logout}
						</button>
					</p>
					{logoutDrafts && (
						<DraftConfirmation
							title={th ? "ออกจากระบบและล้างร่าง?" : "Sign out and clear drafts?"}
							cancelLabel={th ? "ยกเลิก" : "Cancel"}
							confirmLabel={
								th ? "ออกจากระบบและทิ้งร่าง" : "Sign out and discard drafts"
							}
							returnFocus={logoutButton.current}
							onCancel={() => setLogoutDrafts(null)}
							onConfirm={() => {
								setLogoutDrafts(null);
								signOut();
							}}
						>
							<p>
								{th
									? "ร่างที่ยังไม่ได้บันทึกและร่างที่กู้คืนได้จะถูกล้างจากแท็บนี้เมื่อออกจากระบบ ดาวน์โหลดโค้ดและค่าตั้งค่าเก็บไว้ก่อนได้"
									: "Signing out clears unsaved and recoverable drafts from this tab. You can download the source and settings first."}
							</p>
							<button
								type="button"
								onClick={() => downloadDrafts(logoutDrafts)}
							>
								{th ? "ดาวน์โหลดร่าง (.json)" : "Download drafts (.json)"}
							</button>
						</DraftConfirmation>
					)}
					{supabase && <p>{t.automatic}</p>}
					<button
						type="button"
						disabled={pending || busy || !supported || !draft.source.trim()}
						onClick={() => {
							if (!validateSettings()) return;
							run(async () => {
								try {
									await api("/api/history", "POST", {
										...draft,
										language: mode,
										module: draft.name,
										id: crypto.randomUUID().replaceAll("-", ""),
									});
								} catch (error) {
									if (
										error instanceof Error &&
										onDraftError(error.message, draft)
									)
										return;
									throw error;
								}
								onDraftSaved(draft);
								setHistoryVersion((version) => version + 1);
							});
						}}
					>
						{t.save}
					</button>
					<div role="status">{listMessage && <p>{listMessage}</p>}</div>
					{listStatus === "error" && (
						<>
							<p role="alert">{t.listFailed}</p>
							<button
								type="button"
								onClick={() => setHistoryVersion((version) => version + 1)}
							>
								{t.retry}
							</button>
						</>
					)}
					<ul className="history-revisions" role="list" aria-busy={listBusy}>
						{entries.map((entry) => {
							const version = entry.wheelVersion ?? "0.1.0";
							const librarySet = entry.librarySet ?? CORE_LIBRARY_SET;
							const created = new Date(
								entry.createdAt ?? (entry.created ?? NaN) * 1000,
							);
							const createdLabel = Number.isFinite(created.getTime())
								? created.toLocaleString(language, {
										dateStyle: "medium",
										timeStyle: "medium",
									})
								: "";
							const prefix = entry.id.slice(0, 8);
							const revisionId =
								revisionPrefixCounts.get(prefix) === 1 ? prefix : entry.id;
							const revisionLabel = `${t.revisionId} ${revisionId}`;
							const detail =
								entry.modelName && entry.modelName !== entry.name
									? entry.modelName
									: entry.file;
							const titleId = "revision-" + entry.id;
							const identityId = titleId + "-identity";
							const description = [
								titleId,
								detail && titleId + "-detail",
								identityId,
							]
								.filter(Boolean)
								.join(" ");
							return (
								<li className="history-revision" key={entry.id}>
									<div id={titleId} className="history-revision-title">
										<h3>
											<bdi>{entry.name}</bdi>
										</h3>
										<span>
											{t.version} <bdi>{version}</bdi>
										</span>
									</div>
									{detail && (
										<p
											id={titleId + "-detail"}
											className="history-revision-meta"
										>
											<bdi>{detail}</bdi>
										</p>
									)}
									<p className="history-revision-meta">
										{entry.language === "rust" ? "Rust" : "Python"}
										{" · "}
										{libraryNames[librarySet] ?? librarySet}
									</p>
									<p
										id={identityId}
										className="history-revision-meta history-revision-identity"
									>
										{createdLabel && (
											<time dateTime={created.toISOString()}>
												{createdLabel}
											</time>
										)}
										<span>
											{t.revisionId} <bdi>{revisionId}</bdi>
										</span>
									</p>
									<div className="history-revision-actions">
										<button
											type="button"
											className="history-open"
											aria-describedby={description}
											disabled={busy || pending || listBusy}
											onClick={(event) => {
												const button = event.currentTarget;
												run(async () => {
													pendingOpen.current = draft;
													const r = await api("/api/history/" + entry.id);
													if (pendingOpen.current !== draft) return;
													pendingOpen.current = null;
													open(
														{
															file: r.file,
															name: r.name,
															wheelVersion: r.wheelVersion ?? version,
															modelName: r.modelName ?? entry.modelName ?? "",
															source: r.source,
															jobId: "",
															librarySet: r.librarySet ?? librarySet,
														},
														r.language ?? entry.language ?? "python",
														button,
													);
												});
											}}
										>
											{t.open}
										</button>
										<details>
											<summary>{t.actions}</summary>
											<button
												type="button"
												className="history-remove"
												aria-describedby={description}
												disabled={pending || listBusy}
												onClick={() => {
													if (
														confirm(
															t.confirm(
																entry.name,
																version,
																[detail, createdLabel, revisionLabel]
																	.filter(Boolean)
																	.join(" · "),
															),
														)
													)
														run(async () => {
															await api(
																"/api/history/" + entry.id,
																"DELETE",
																{},
															);
															setEntries((items) =>
																items.filter((x) => x.id !== entry.id),
															);
															if (supabase && hasMore)
																setHistoryVersion((version) => version + 1);
														});
												}}
											>
												{t.remove}
											</button>
										</details>
									</div>
								</li>
							);
						})}
					</ul>
					{hasMore && (
						<button
							type="button"
							disabled={pending || busy || listStatus !== "ready"}
							onClick={() =>
								run(async () => {
									const version = listRequestVersion.current;
									setLoadingMore(true);
									try {
										const items: Entry[] = await api(
											historyPath(supabase, entries.length),
										);
										if (version !== listRequestVersion.current) return;
										setEntries((previous) => [...previous, ...items]);
										setHasMore(items.length === 50);
									} finally {
										setLoadingMore(false);
									}
								})
							}
						>
							{t.more}
						</button>
					)}
				</>
			) : (
				<div className="history-sign-in">
					{/* Google sign-in is paused.
                {account.providers.includes("google") && <a href="/auth/google">Google</a>}
            */}
					{githubSignIn ? (
						<>
							<p>{t.guest}</p>
							<a className="history-sign-in-action" href="/auth/github">
								{t.github}
								<span aria-hidden="true">→</span>
							</a>
						</>
					) : (
						<>
							<p>
								<strong>{t.unavailable}</strong>
							</p>
							<p>
								<a href="#source-code">{t.editor}</a> {t.saveLocally}
							</p>
						</>
					)}
				</div>
			)}
		</section>
	);
}
