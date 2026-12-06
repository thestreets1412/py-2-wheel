import { useEffect, useState } from "react";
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
  file?: string; created?: number; modelName?: string; createdAt?: string; librarySet?: string;
};
type Account = { user: string | null; providers: string[] };
const labels = {
  th: {
    title: "ประวัติส่วนตัว",
    guest: "ล็อกอินเพื่อบันทึก source และเปิดใช้ครั้งต่อไป",
    setup: "ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย GitHub",
    github: "เข้าสู่ระบบด้วย GitHub",
    logout: "ออกจากระบบ",
    save: "บันทึกเป็นรุ่นใหม่",
    open: "เปิด",
    remove: "ลบ",
    confirm: "ลบ source รุ่นนี้จากประวัติ?",
    empty: "ยังไม่มี source ที่บันทึกไว้",
    failed: "ทำรายการไม่สำเร็จ กรุณาลองใหม่",
    loginFailed: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง",
    automatic: "ซอร์สจะถูกบันทึกเมื่อส่ง Build",
    more: "ดูรายการเก่า",
  },
  en: {
    title: "Private history",
    guest: "Sign in to save and reopen your source.",
    setup: "GitHub sign-in is not configured.",
    github: "Sign in with GitHub",
    logout: "Sign out",
    save: "Save new revision",
    open: "Open",
    remove: "Delete",
    confirm: "Delete this source revision?",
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
  language,
  mode,
  supported,
  draft,
  busy,
  buildHistoryVersion,
  open,
}: {
  language: Language;
  mode: SourceLanguage;
  supported: boolean;
  draft: HistoryDraft;
  busy: boolean;
  buildHistoryVersion: number;
  open: (d: HistoryDraft, mode: SourceLanguage) => void;
}) {
  const t = labels[language];
  const [account, setAccount] = useState<Account | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const supabase = usesSupabaseAccounts();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<"failed" | "sessionChanged" | "moduleDependencyConflict" | "revisionRate" | "revisionFull" | null>(null);
  const loginFailed =
    new URLSearchParams(location.search).get("login") === "failed";
  useEffect(() => {
    if (location.hash === "#private-history") {
      document.getElementById("private-history")?.scrollIntoView();
    }
    api("/api/account")
      .then(setAccount)
      .catch(() => setFailure("failed"));
  }, []);
  function historyPath(offset: number) {
    return supabase ? `/api/history?language=all&offset=${offset}` : "/api/history";
  }
  useEffect(() => {
    if (!account?.user) return;
    let cancelled = false;
    setLoaded(false);
    api(historyPath(0)).then((items: Entry[]) => {
      if (cancelled) return;
      setEntries(items);
      setHasMore(supabase && items.length === 50);
      setFailure(null);
      setLoaded(true);
    }).catch(() => { if (!cancelled) setFailure("failed"); });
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
      {loginFailed && <p role="alert">{t.loginFailed}</p>}
      {failure && <p role="alert">{failure === "failed" ? t.failed : copy[language].notices[failure]}</p>}
      {account &&
        (account.user ? (
          <>
            <p>
              {account.user}{" "}
              <button
                disabled={pending || busy}
                onClick={() =>
                  run(async () => {
                    await api("/api/logout", "POST", {});
                    sessionStorage.removeItem("workspace");
                    sessionStorage.removeItem("rustpy2wheel-rust-draft");
                    sessionStorage.removeItem("rustpy2wheel-mode");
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
            <ul>
              {entries.map((entry) => (
                <li key={entry.id}>
                  {entry.modelName
                    ? <strong>{entry.modelName}</strong>
                    : <><strong>{entry.file}</strong> · {entry.name}</>}
                  {" · "}{entry.language === "rust" ? "Rust" : "Python"} ·{" "}
                  {entry.librarySet === RAYON_LIBRARY_SET && <>Rayon · </>}
                  {entry.librarySet === NUMPY_LIBRARY_SET && <>NumPy · </>}
                  {entry.librarySet === CSV_LIBRARY_SET && <>CSV · </>}
                  {new Date(entry.createdAt ?? (entry.created ?? 0) * 1000).toLocaleString(language)}
                  <button
                    disabled={busy || pending}
                    onClick={() =>
                      run(async () => {
                        const r = await api("/api/history/" + entry.id);
                        open({
                          file: r.file,
                          name: r.name,
                          wheelVersion: r.wheelVersion ?? "0.1.0",
                          modelName: r.modelName ?? "",
                          source: r.source,
                          jobId: "",
                          librarySet: r.librarySet ?? entry.librarySet ?? CORE_LIBRARY_SET,
                        }, r.language ?? entry.language ?? "python");
                      })
                    }
                  >
                    {t.open}
                  </button>
                  <button
                    disabled={pending}
                    onClick={() => {
                      if (confirm(t.confirm))
                        run(async () => {
                          await api("/api/history/" + entry.id, "DELETE", {});
                          setEntries(items => items.filter(x => x.id !== entry.id));
                          if (supabase && hasMore) setHistoryVersion(version => version + 1);
                        });
                    }}
                  >
                    {t.remove}
                  </button>
                </li>
              ))}
            </ul>
            {loaded && hasMore && <button disabled={pending || busy} onClick={() => run(async () => {
              const items: Entry[] = await api(historyPath(entries.length));
              setEntries(previous => [...previous, ...items]);
              setHasMore(items.length === 50);
            })}>{t.more}</button>}
          </>
        ) : (
          <div className="history-sign-in">
            <p>{t.guest}</p>
            {/* Google sign-in is paused.
                {account.providers.includes("google") && <a href="/auth/google">Google</a>}
            */}
            {account.providers.includes("github") ? (
              <a className="history-sign-in-action" href="/auth/github">
                {t.github}<span aria-hidden="true">→</span>
              </a>
            ) : (
              <>
                <button type="button" className="history-sign-in-action" disabled>{t.github}</button>
                <small>{t.setup}</small>
              </>
            )}
          </div>
        ))}
    </section>
  );
}
