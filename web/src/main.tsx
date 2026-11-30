import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { copy, type Copy, type Language, type Notice } from "./copy";
import "./style.css";
import { indent } from "./indent";
import { History } from "./History";

function PythonInk({ source }: { source: string }) {
  const tokens =
    /(#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:def|for|if|in|return|else|while|elif|and|or|not)\b|\b(?:int|float|str|list|bool|None|True|False|\d+(?:\.\d+)?)\b)/g;
  return source.split(tokens).map((part, i) => {
    if (i % 2 === 0) return part;
    const kind = part.startsWith("#")
      ? "comment"
      : /^['"]/.test(part)
        ? "string"
        : /^(?:int|float|str|list|bool|None|True|False|\d)/.test(part)
          ? "value"
          : "keyword";
    return (
      <span className={"token-" + kind} key={i}>
        {part}
      </span>
    );
  });
}

const example = `def count_defects(scores: list[float], threshold: float) -> int:
    count: int = 0
    for score in scores:
        if score >= threshold:
            count += 1
    return count`;
const initial = {
  source: example,
  name: "inspection_native",
  file: "inspection.py",
  jobId: "",
};
function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("workspace") || "{}");
    if (saved.until && saved.until <= Date.now()) return initial;
    return {
      source: saved.source ?? initial.source,
      file: saved.file ?? initial.file,
      name: saved.name ?? initial.name,
      jobId: saved.jobId ?? "",
    } as typeof initial;
  } catch {
    return initial;
  }
}
type Job = {
  id: string;
  target?: string;
  module: string;
  status: "queued" | "checking" | "building" | "ready" | "failed";
  filename?: string;
  error?: string;
  line?: number;
  column?: number;
  expires?: number;
  sha256?: string;
  stage?: "cargo" | "package" | "export";
  usage?: string;
};
const requestNotices: Partial<Record<number, Notice>> = {
  400: "invalidModule",
  409: "runnerBusy",
  413: "requestTooLarge",
};

function preferredLanguage(): Language {
  try {
    return localStorage.getItem("py2wheel-language") === "en" ? "en" : "th";
  } catch {
    return "th";
  }
}

function Guide({ text }: { text: Copy }) {
  return (
    <aside id="guide">
      <div className="section-title">
        <span aria-hidden="true">≡</span>
        <h2>{text.guideTitle}</h2>
      </div>
      {text.guide.map(([title, description], index) => (
        <div key={index}>
          <h3 id={index === 2 ? "loops" : undefined}>{title}</h3>
          <p>
            {description
              .split("`")
              .map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}
          </p>
          {index === 2 && (
            <pre className="loop-example">{`# Python
sum(x for x in xs if x > 0)

# Py2Wheel
total: int = 0
for x in xs:
    if x > 0:
        total += x`}</pre>
          )}
        </div>
      ))}
    </aside>
  );
}

function App() {
  const [language, setLanguage] = useState(preferredLanguage);
  const text = copy[language];
  const [draft, setDraft] = useState(restore);
  const [beforeSample, setBeforeSample] = useState<typeof initial | null>(null);
  const [target, setTarget] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const leaveEditor = useRef(false);
  const numbers = useRef<HTMLPreElement>(null);
  const ink = useRef<HTMLPreElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const busy =
    sending ||
    (!!draft.jobId && (!job || !["failed", "ready"].includes(job.status)));
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem("py2wheel-language", language);
    } catch {
      // The current selection still works if browser storage is unavailable.
    }
  }, [language]);
  useEffect(() => {
    let until = Date.now() + 86400000;
    try {
      const previous = JSON.parse(sessionStorage.getItem("workspace") || "{}");
      if (previous.source === draft.source && previous.until > Date.now()) {
        until = previous.until;
      }
    } catch {
      /* A fresh draft replaces unreadable browser data. */
    }
    try {
      sessionStorage.setItem("workspace", JSON.stringify({ ...draft, until }));
    } catch {
      return;
    }
    const timer = setTimeout(
      () => sessionStorage.removeItem("workspace"),
      Math.max(0, until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [draft]);
  useEffect(() => {
    fetch("/api/target")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((x) => setTarget(x.target))
      .catch(() => setNotice("runnerUnavailable"));
  }, []);
  useEffect(() => {
    if (!draft.jobId || sending) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const r = await fetch("/api/jobs/" + draft.jobId);
        if (cancelled) return;
        if (r.status === 404) {
          setDraft((d) => ({ ...d, jobId: "" }));
          setJob(null);
          setNotice("expired");
          return;
        }
        if (!r.ok) throw Error();
        const item: Job = await r.json();
        if (cancelled) return;
        setJob(item);
        setNotice(null);
        if (!["failed", "ready"].includes(item.status))
          timer = setTimeout(poll, 700);
      } catch {
        if (!cancelled) {
          setNotice("reconnecting");
          timer = setTimeout(poll, 2000);
        }
      }
    }
    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [draft.jobId, sending]);
  useEffect(() => {
    if (job?.status !== "ready" || !job.expires) return;
    const timer = setTimeout(
      () => {
        setDraft((d) => ({ ...d, jobId: "" }));
        setJob(null);
        setNotice("expired");
      },
      Math.max(0, job.expires * 1000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [job]);
  function edit(fields: Partial<typeof initial>) {
    setDraft((d) => ({ ...d, ...fields, jobId: "" }));
    setJob(null);
    setNotice(null);
  }
  async function submit() {
    if (busy) return;
    if (!draft.source.trim()) {
      setNotice("emptySource");
      return;
    }
    setSending(true);
    setNotice(null);
    const id = crypto.randomUUID().replaceAll("-", "");
    setJob(null);
    setDraft((d) => ({ ...d, jobId: id }));
    try {
      const r = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, module: draft.name, source: draft.source }),
      });
      if (!r.ok) {
        if (r.status >= 500) throw Error();
        setDraft((d) => ({ ...d, jobId: "" }));
        setNotice(requestNotices[r.status] ?? "submitFailed");
        return;
      }
      const item: Job = await r.json();
      setJob(item);
    } catch {
      // The runner may already have accepted the job. Poll its original ID.
      setNotice("reconnecting");
    } finally {
      setSending(false);
    }
  }
  function locate(line: number, column: number) {
    const field = editor.current;
    if (!field) return;
    const lines = field.value.split("\n");
    const chars = Array.from(lines[line - 1] ?? "");
    const start = lines.slice(0, line - 1).reduce((n, s) => n + s.length + 1, 0)
      + chars.slice(0, column - 1).join("").length;
    field.focus();
    field.setSelectionRange(start, start + (chars[column - 1]?.length ?? 0));
  }
  return (
    <>
      <header>
        <div className="top">
          <strong className="brand">
            <span className="wheel-mark" aria-hidden="true" /> Py2Wheel
          </strong>
          <nav aria-label={text.navigation}>
            <a href="#workspace">{text.workspace}</a>
            <a href="#guide">{text.guideTitle} ↗</a>
            <select
              className="language"
              aria-label={text.language}
              value={language}
              onChange={(e) =>
                setLanguage(e.target.value === "en" ? "en" : "th")
              }
            >
              <option value="th" lang="th">
                ไทย
              </option>
              <option value="en" lang="en">
                English
              </option>
            </select>
          </nav>
        </div>
      </header>
      <main>
        <div className="intro">
          <div className="intro-copy">
            <h1 lang="en">
              Python{" "}
              <span className="convert" aria-label="to">
                →
              </span>{" "}
              Wheel
            </h1>
            <p>{text.tagline}</p>
          </div>
          <div className="disc-art" aria-hidden="true" />
        </div>
        <div className="layout">
          <section id="workspace" aria-label={text.builder}>
            <div className="source-head">
              <h2>{text.editor}</h2>
              <div>
                {beforeSample && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      edit(beforeSample);
                      setBeforeSample(null);
                    }}
                  >
                    {language === "th" ? "คืนร่างเดิม" : "Restore draft"}
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      draft.source !== example ||
                      draft.file !== initial.file ||
                      draft.name !== initial.name
                    )
                      setBeforeSample(draft);
                    edit(initial);
                  }}
                >
                  {text.restoreExample}
                </button>
              </div>
            </div>
            <div className="editor">
              <div className="toolbar">
                <strong>
                  <i>py</i> {draft.file}
                </strong>
                <button disabled={busy} onClick={() => upload.current?.click()}>
                  ↑ {text.openFile}
                </button>
              </div>
              <input
                type="file"
                accept=".py"
                hidden
                ref={upload}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (
                    f.size > 192 * 1024 ||
                    !f.name.toLowerCase().endsWith(".py")
                  ) {
                    setNotice("invalidFile");
                    return;
                  }
                  try {
                    edit({ source: await f.text(), file: f.name });
                  } catch {
                    setNotice("unreadableFile");
                  }
                }}
              />
              <div className="code">
                <pre aria-hidden="true" ref={numbers}>
                  {draft.source
                    .split("\n")
                    .map((_, i) => i + 1)
                    .join("\n")}
                </pre>
                <div className="editing">
                  <pre className="ink" aria-hidden="true" ref={ink}>
                    <PythonInk source={draft.source} />
                    {"\n"}
                  </pre>
                  <textarea
                    aria-label={text.source}
                    aria-describedby="indent-help"
                    ref={editor}
                    readOnly={busy}
                    spellCheck={false}
                    wrap="off"
                    value={draft.source}
                    onBlur={() => {
                      leaveEditor.current = false;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        leaveEditor.current = true;
                        return;
                      }
                      if (
                        e.key !== "Tab" ||
                        leaveEditor.current ||
                        busy ||
                        e.altKey ||
                        e.ctrlKey ||
                        e.metaKey
                      ) {
                        leaveEditor.current = false;
                        return;
                      }
                      e.preventDefault();
                      const field = e.currentTarget;
                      const selection = indent(
                        field.value,
                        field.selectionStart,
                        field.selectionEnd,
                        e.shiftKey,
                      );
                      const direction = field.selectionDirection;
                      field.setSelectionRange(selection.from, selection.to);
                      if (
                        !document.execCommand(
                          "insertText",
                          false,
                          selection.text,
                        )
                      ) {
                        field.setRangeText(
                          selection.text,
                          selection.from,
                          selection.to,
                        );
                        edit({ source: field.value });
                      }
                      field.setSelectionRange(
                        selection.start,
                        selection.end,
                        direction,
                      );
                    }}
                    onChange={(e) => edit({ source: e.target.value })}
                    onScroll={(e) => {
                      if (numbers.current)
                        numbers.current.scrollTop = e.currentTarget.scrollTop;
                      if (ink.current) {
                        ink.current.scrollTop = e.currentTarget.scrollTop;
                        ink.current.scrollLeft = e.currentTarget.scrollLeft;
                      }
                    }}
                  />
                </div>
              </div>
              <div className="foot">
                <span id="indent-help">
                  {language === "th"
                    ? "Tab ย่อหน้า · Shift+Tab ลด · Esc แล้ว Tab ออกจาก editor"
                    : "Tab indent · Shift+Tab outdent · Esc then Tab to leave"}
                </span>
                <span>Python</span>
                <span>UTF-8</span>
              </div>
            </div>
            {draft.source === example && (
              <p className="sample">
                {text.example} <code>count_defects([0.1, 0.85, 0.9], 0.8)</code>{" "}
                → <b>2</b>
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <label>
                {text.moduleName}
                <input
                  required
                  disabled={busy}
                  value={draft.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </label>
              <label>
                {text.target}
                <output>{target || text.loadingTarget}</output>
              </label>
              <button className="primary" disabled={busy || !target}>
                {busy ? text.busy : `${text.build} →`}
              </button>
            </form>
            {notice && <p role="alert">{text.notices[notice]}</p>}
            {job && (
              <section className="result" aria-live="polite">
                <h2>{text.status[job.status]}</h2>
                {!["failed", "ready"].includes(job.status) && (
                  <div className="build-progress">
                    <label htmlFor="build-progress">
                      {job.status === "building"
                        ? {
                            cargo: "Cargo check",
                            package: "Maturin build",
                            export:
                              language === "th"
                                ? "กำลังจัดเก็บ wheel"
                                : "Saving wheel",
                          }[job.stage || "cargo"]
                        : text.status[job.status]}
                    </label>
                    <progress
                      id="build-progress"
                      max={4}
                      value={
                        job.status === "checking" || job.status === "queued"
                          ? 0
                          : { cargo: 1, package: 2, export: 3 }[
                              job.stage || "cargo"
                            ]
                      }
                    />
                  </div>
                )}
                {job.error && (
                  <>
                    <p>
                      {job.line && (
                        <button
                          onClick={() => locate(job.line!, job.column || 1)}
                        >
                          {text.position(job.line, job.column || 1)}
                        </button>
                      )}
                    </p>
                    <pre lang="en">{job.error}</pre>
                    {/GeneratorExp|ListComp|SetComp|DictComp/.test(
                      job.error,
                    ) ? (
                      <p>
                        {text.comprehension}{" "}
                        <a href="#loops">{text.loopExample}</a>
                      </p>
                    ) : (
                      <a href="#guide">{text.guideHelp} ↑</a>
                    )}
                  </>
                )}
                {job.status === "ready" && (
                  <>
                    <a
                      className="download"
                      download
                      href={"/api/jobs/" + job.id + "/wheel"}
                    >
                      ↓ {job.filename}
                    </a>
                    <p>{job.target && <strong>{job.target} · </strong>}{text.install}</p>
                    {job.expires && (
                      <p>
                        {language === "th" ? "ดาวน์โหลดได้ถึง" : "Download until"}{" "}
                        {new Date(job.expires * 1000).toLocaleString(language)}
                      </p>
                    )}
                    {job.sha256 && (
                      <details>
                        <summary>SHA-256</summary>
                        <pre>{job.sha256}</pre>
                      </details>
                    )}
                    <pre>
                      {'python -m pip install --force-reinstall "./' +
                        job.filename +
                        '"\npython -c "import ' +
                        job.module +
                        "; print(" +
                        job.module +
                        '.__file__)"'}
                    </pre>
                    {job.usage && (
                      <div className="usage">
                        <h3>
                          {language === "th"
                            ? "เรียกใช้ใน Python"
                            : "Use in Python"}
                        </h3>
                        <p>
                          {language === "th"
                            ? "เปลี่ยนค่าอาร์กิวเมนต์ตัวอย่างให้เหมาะกับแต่ละฟังก์ชัน"
                            : "Replace the sample arguments with values appropriate for each function."}
                        </p>
                        <pre>{job.usage}</pre>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </section>
          <div>
            <Guide text={text} />
            <History
              language={language}
              draft={draft}
              busy={busy}
              open={(d) => {
                setBeforeSample(null);
                edit(d);
                editor.current?.focus();
              }}
            />
          </div>
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
