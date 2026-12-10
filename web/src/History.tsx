import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { copy, type Language, type SourceLanguage } from "./copy";
import { mutationHeaders, usesSupabaseAccounts } from "./account";

export const CORE_LIBRARY_SET = "core-v1";
export const RAYON_LIBRARY_SET = "rayon-v1";
export const NUMPY_LIBRARY_SET = "numpy-v1";
export const CSV_LIBRARY_SET = "csv-v1";
export type HistoryDraft = {
  source: string; name: string; file: string; jobId: string; modelName: string; wheelVersion: string; librarySet: string;
};
type Entry = {
  id: string; name: string; language?: SourceLanguage;
  file?: string; created?: number; modelName?: string; createdAt?: string; librarySet?: string; wheelVersion?: string;
};
export type Account = { user: string | null; providers: string[]; guestDownloadOnly?: boolean };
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
    actions: "ตัวเลือกเพิ่มเติม",
    remove: "ลบ",
    confirm: (name: string, version: string, detail: string) => `ลบ ${name} เวอร์ชัน ${version}${detail ? ` (${detail})` : ""} จากประวัติ?`,
    empty: "ยังไม่มี source ที่บันทึกไว้",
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
    saveLocally: "and copy your source into a local file before closing this tab.",
    github: "Sign in with GitHub",
    logout: "Sign out",
    save: "Save new revision",
    open: "Open in editor",
    version: "Version",
    actions: "More actions",
    remove: "Delete",
    confirm: (name: string, version: string, detail: string) => `Delete ${name} version ${version}${detail ? ` (${detail})` : ""} from history?`,
    empty: "No saved revisions yet.",
    failed: "Request failed. Please try again.",
    loginFailed: "Sign-in failed. Please try again.",
    automatic: "Source is saved when you submit a build.",
    more: "Load older revisions",
  },
};
async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: method === "GET" ? {} : mutationHeaders(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw Error(body?.error ?? String(response.status));
  }
  return response.json();
}
export function History({
  account,
  language,
  mode,
  supported,
  draft,
  busy,
  buildHistoryVersion,
  open,
}: {
  account: Account;
  language: Language;
  mode: SourceLanguage;
  supported: boolean;
  draft: HistoryDraft;
  busy: boolean;
  buildHistoryVersion: number;
  open: (d: HistoryDraft, mode: SourceLanguage) => void;
}) {
  const t = labels[language];
  const [entries, setEntries] = useState<Entry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [listFailed, setListFailed] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const supabase = usesSupabaseAccounts();
  const [pending, setPending] = useState(false);
  const editorVersion = useRef(0);
  useLayoutEffect(() => () => {
    // An edit, a build, or leaving this editor supersedes a pending open.
    editorVersion.current += 1;
  }, [draft, busy]);
  const [failure, setFailure] = useState<"failed" | "sessionChanged" | "moduleDependencyConflict" | "revisionRate" | "revisionFull" | null>(null);
  const githubSignIn = account.providers.includes("github");
  const loginFailed =
    new URLSearchParams(location.search).get("login") === "failed";
  useEffect(() => {
    if (location.hash === "#private-history") {
      document.getElementById("private-history")?.scrollIntoView();
    }
  }, []);
  function historyPath(offset: number) {
    return supabase ? `/api/history?language=all&offset=${offset}` : "/api/history";
  }
  useEffect(() => {
    if (!account.user) return;
    let cancelled = false;
    setLoaded(false);
    setListFailed(false);
    api(historyPath(0)).then((items: Entry[]) => {
      if (cancelled) return;
      setEntries(items);
      setHasMore(supabase && items.length === 50);
      setLoaded(true);
    }).catch(() => { if (!cancelled) setListFailed(true); });
    return () => { cancelled = true; };
  }, [account, supabase, buildHistoryVersion, historyVersion]);
  async function run(action: () => Promise<void>) {
    setPending(true);
    setFailure(null);
    try {
      await action();
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "session_changed") setFailure("sessionChanged");
      else if (code === "module_dependency_conflict") setFailure("moduleDependencyConflict");
      else if (code === "revision_rate_limit") setFailure("revisionRate");
      else if (code === "revision_storage_full") setFailure("revisionFull");
      else setFailure("failed");
    } finally {
      setPending(false);
    }
  }
  return (
    <section id="private-history" className="history" aria-label={t.title}>
      <h2>{t.title}</h2>
      {loginFailed && (account.user || githubSignIn) && <p role="alert">{t.loginFailed}</p>}
      {failure && <p role="alert">{failure === "failed" ? t.failed : copy[language].notices[failure]}</p>}
      {listFailed && <p role="alert">{t.failed}{" "}
        <button type="button" onClick={() => setHistoryVersion(version => version + 1)}>
          {language === "th" ? "โหลดประวัติอีกครั้ง" : "Retry history"}
        </button>
      </p>}
      {account.user ? (
          <>
            <p>
              {account.user}{" "}
              <button
                disabled={pending || busy}
                onClick={() =>
                  run(async () => {
                    await api("/api/logout", "POST", {});
                    try {
                      sessionStorage.removeItem("workspace");
                      sessionStorage.removeItem("rustpy2wheel-rust-draft");
                      sessionStorage.removeItem("rustpy2wheel-mode");
                    } catch { /* The new session also checks draft ownership on startup. */ }
                    location.replace("/");
                  })
                }
              >
                {t.logout}
              </button>
            </p>
            {supabase && <p>{t.automatic}</p>}
            <button
              disabled={pending || busy || !supported || !draft.source.trim()}
              onClick={() =>
                run(async () => {
                  await api("/api/history", "POST", {
                    ...draft,
                    language: mode,
                    module: draft.name,
                    id: crypto.randomUUID().replaceAll("-", ""),
                  });
                  setHistoryVersion(version => version + 1);
                })
              }
            >
              {t.save}
            </button>
            {loaded && entries.length === 0 && <p>{t.empty}</p>}
            <ul className="history-revisions" role="list">
              {entries.map(entry => {
                const version = entry.wheelVersion ?? "0.1.0";
                const librarySet = entry.librarySet ?? CORE_LIBRARY_SET;
                const created = new Date(entry.createdAt ?? (entry.created ?? NaN) * 1000);
                const createdLabel = Number.isFinite(created.getTime())
                  ? created.toLocaleString(language, { dateStyle: "medium", timeStyle: "short" }) : "";
                const detail = entry.modelName && entry.modelName !== entry.name ? entry.modelName : entry.file;
                const titleId = "revision-" + entry.id;
                const description = [titleId, detail && titleId + "-detail", createdLabel && titleId + "-date"].filter(Boolean).join(" ");
                return (
                  <li className="history-revision" key={entry.id}>
                    <div id={titleId} className="history-revision-title">
                      <h3><bdi>{entry.name}</bdi></h3>
                      <span>{t.version} <bdi>{version}</bdi></span>
                    </div>
                    {detail && <p id={titleId + "-detail"} className="history-revision-meta"><bdi>{detail}</bdi></p>}
                    <p className="history-revision-meta">
                      {entry.language === "rust" ? "Rust" : "Python"} · {libraryNames[librarySet] ?? librarySet}
                    </p>
                    {createdLabel && <time id={titleId + "-date"} dateTime={created.toISOString()}>{createdLabel}</time>}
                    <div className="history-revision-actions">
                      <button type="button" className="history-open" aria-describedby={description} disabled={busy || pending}
                        onClick={() => run(async () => {
                          const versionAtClick = editorVersion.current;
                          const r = await api("/api/history/" + entry.id);
                          if (editorVersion.current !== versionAtClick) return;
                          open({
                            file: r.file,
                            name: r.name,
                            wheelVersion: r.wheelVersion ?? version,
                            modelName: r.modelName ?? entry.modelName ?? "",
                            source: r.source,
                            jobId: "",
                            librarySet: r.librarySet ?? librarySet,
                          }, r.language ?? entry.language ?? "python");
                        })}>
                        {t.open}
                      </button>
                      <details>
                        <summary>{t.actions}</summary>
                        <button type="button" className="history-remove" aria-describedby={description} disabled={pending}
                          onClick={() => {
                            if (confirm(t.confirm(entry.name, version, [detail, createdLabel].filter(Boolean).join(" · "))))
                              run(async () => {
                                await api("/api/history/" + entry.id, "DELETE", {});
                                setEntries(items => items.filter(x => x.id !== entry.id));
                                if (supabase && hasMore) setHistoryVersion(version => version + 1);
                              });
                          }}>
                          {t.remove}
                        </button>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ul>
            {loaded && hasMore && <button disabled={pending || busy} onClick={() => run(async () => {
              const items: Entry[] = await api(historyPath(entries.length));
              setEntries(previous => [...previous, ...items]);
              setHasMore(items.length === 50);
            })}>{t.more}</button>}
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
                  {t.github}<span aria-hidden="true">→</span>
                </a>
              </>
            ) : (
              <>
                <p><strong>{t.unavailable}</strong></p>
                <p><a href="#source-code">{t.editor}</a>{" "}{t.saveLocally}</p>
              </>
            )}
          </div>
        )}
    </section>
  );
}
