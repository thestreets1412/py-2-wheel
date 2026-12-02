import { useEffect, useState } from "react";
import type { Language, SourceLanguage } from "./copy";

type Draft = { source: string; name: string; file: string; jobId: string };
type Entry = { id: string; created: number; name: string; file: string; language?: SourceLanguage };
type Account = { user: string | null; providers: string[] };
const labels = {
  th: {
    title: "ประวัติส่วนตัว",
    guest: "ล็อกอินเพื่อบันทึก source และเปิดใช้ครั้งต่อไป",
    setup: "ยังไม่ได้ตั้งค่า OAuth บนเครื่องนี้",
    logout: "ออกจากระบบ",
    save: "บันทึกเป็นรุ่นใหม่",
    open: "เปิด",
    remove: "ลบ",
    confirm: "ลบ source รุ่นนี้จากประวัติ?",
    empty: "ยังไม่มี source ที่บันทึกไว้",
    failed: "ทำรายการไม่สำเร็จ กรุณาลองใหม่",
    loginFailed: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง",
  },
  en: {
    title: "Private history",
    guest: "Sign in to save and reopen your source.",
    setup: "OAuth is not configured on this machine.",
    logout: "Sign out",
    save: "Save new revision",
    open: "Open",
    remove: "Delete",
    confirm: "Delete this source revision?",
    empty: "No saved revisions yet.",
    failed: "Request failed. Please try again.",
    loginFailed: "Sign-in failed. Please try again.",
  },
};
async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: method === "GET" ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}
export function History({
  language,
  mode,
  supported,
  draft,
  busy,
  open,
}: {
  language: Language;
  mode: SourceLanguage;
  supported: boolean;
  draft: Draft;
  busy: boolean;
  open: (d: Draft) => void;
}) {
  const t = labels[language];
  const [account, setAccount] = useState<Account | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const visibleEntries = entries.filter(entry => (entry.language ?? "python") === mode);
  const sourceLabel = mode === "rust" ? "Rust" : "Python";
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const loginFailed =
    new URLSearchParams(location.search).get("login") === "failed";
  useEffect(() => {
    api("/api/account")
      .then(async (a: Account) => {
        setAccount(a);
        if (a.user) setEntries(await api("/api/history"));
      })
      .catch(() => setFailed(true));
  }, []);
  async function run(action: () => Promise<void>) {
    setPending(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="history" aria-label={t.title}>
      <h2>{t.title} · {sourceLabel}</h2>
      {loginFailed && <p role="alert">{t.loginFailed}</p>}
      {failed && <p role="alert">{t.failed}</p>}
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
                  setEntries(await api("/api/history"));
                })
              }
            >
              {t.save}
            </button>
            {visibleEntries.length === 0 && <p>{t.empty}</p>}
            <ul>
              {visibleEntries.map((entry) => (
                <li key={entry.id}>
                  <strong>{entry.file}</strong> · {entry.name} ·{" "}
                  {new Date(entry.created * 1000).toLocaleString(language)}
                  <button
                    disabled={busy || pending}
                    onClick={() =>
                      run(async () => {
                        const r = await api("/api/history/" + entry.id);
                        open({
                          file: r.file,
                          name: r.name,
                          source: r.source,
                          jobId: "",
                        });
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
                          setEntries((items) =>
                            items.filter((x) => x.id !== entry.id),
                          );
                        });
                    }}
                  >
                    {t.remove}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p>{t.guest}</p>
            {["google", "github"].map((provider) =>
              account.providers.includes(provider) ? (
                <a key={provider} href={"/auth/" + provider}>
                  {provider === "google" ? "Google" : "GitHub"}
                </a>
              ) : (
                <button key={provider} disabled title={t.setup}>
                  {provider === "google" ? "Google" : "GitHub"}
                </button>
              ),
            )}
            {account.providers.length < 2 && <small>{t.setup}</small>}
          </>
        ))}
    </section>
  );
}
