import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { copy, type Language, type Notice, type SourceLanguage as Mode } from "./copy";
import { indent } from "./indent";
import { CORE_LIBRARY_SET, CSV_LIBRARY_SET, History, NUMPY_LIBRARY_SET, RAYON_LIBRARY_SET, type HistoryDraft } from "./History";
import { mutationHeaders, setDraftScope, usesSupabaseAccounts } from "./account";
import { ThemeSwitch } from "./ThemeSwitch";
import { SourceInk, CodeSample } from "./SourceInk";
import { GuideReference } from "./GuideReference";
import { GuideLessons } from "./GuideLessons";

import rustSource from "../../examples/rust2wheel/add.rs?raw";
import pythonClassSource from "../../examples/inspector.py?raw";
import rustClassSource from "../../examples/rust2wheel/inspector.rs?raw";
import rayonSource from "../../examples/rust2wheel/rayon_count_lines.rs?raw";
import numpySource from "../../examples/rust2wheel/numpy_array_sum.rs?raw";
import csvSource from "../../examples/rust2wheel/csv_category_totals.rs?raw";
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
  modelName: "",
  wheelVersion: "0.1.0",
  librarySet: CORE_LIBRARY_SET,
  retryId: "",
  jobId: "",
};
const rustInitial = { ...initial, source: rustSource.trimEnd(), name: "demo", file: "add.rs" };
const rayonExample = { ...rustInitial, source: rayonSource.trimEnd(), name: "rayon_count_lines",
  file: "rayon_count_lines.rs", librarySet: RAYON_LIBRARY_SET };
const numpyExample = { ...rustInitial, source: numpySource.trimEnd(), name: "numpy_array_sum",
  file: "numpy_array_sum.rs", librarySet: NUMPY_LIBRARY_SET };
const csvExample = { ...rustInitial, source: csvSource.trimEnd(), name: "csv_category_totals",
  file: "csv_category_totals.rs", librarySet: CSV_LIBRARY_SET };
type SavedDraft = Partial<typeof initial> & { until?: number; beforeSample?: Partial<typeof initial> | null };
const unsavedDrafts = new Map<string, SavedDraft>();

function draftKey(mode: Mode) {
  return mode === "rust" ? "rustpy2wheel-rust-draft" : "workspace";
}

function readDraft(key: string): SavedDraft {
  try {
    const saved = unsavedDrafts.get(key) ?? JSON.parse(sessionStorage.getItem(key) || "{}") ?? {};
    return saved.until && saved.until <= Date.now() ? {} : saved;
  } catch {
    return {};
  }
}
function restore(saved: Partial<typeof initial>, initial: typeof rustInitial) {
  return {
    source: saved.source ?? initial.source,
    file: saved.file ?? initial.file,
    name: saved.name ?? initial.name,
    wheelVersion: saved.wheelVersion ?? "0.1.0",
    modelName: saved.modelName ?? "",
    librarySet: saved.librarySet ?? CORE_LIBRARY_SET,
    retryId: saved.retryId ?? "",
    jobId: saved.jobId ?? "",
  };
}
type Job = {
  id: string;
  target?: string;
  module: string;
  librarySet?: string;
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
type Target = { guestBuildAvailable?: boolean; trialExamplesOnly?: boolean; target: string; languages?: Mode[]; runner?: string | null };
const requestNotices: Partial<Record<number, Notice>> = {
  400: "invalidModule",
  409: "runnerBusy",
  413: "requestTooLarge",
  429: "dailyLimit",
};

function preferredLanguage(): Language {
  try {
    return localStorage.getItem("py2wheel-language") === "th" ? "th" : "en";
  } catch {
    return "en";
  }
}

const MIN_EDITOR_HEIGHT = 176;
const MAX_EDITOR_HEIGHT = 1200;

function classExample(mode: Mode) {
  const rust = mode === "rust";
  return {
    ...initial,
    source: (rust ? rustClassSource : pythonClassSource).replace(/\r\n?/g, "\n").trimEnd(),
    file: rust ? "inspector.rs" : "inspector.py", name: "inspector_native",
  };
}

function Guide({ mode, language }: { mode: Mode; language: Language }) {
  const th = language === "th";
  const referenceLabel = th ? "ข้อกำหนดของโค้ด" : "Code reference";
  const topics = [
    ["workspace-tools", th ? "เตรียมซอร์สและเก็บร่าง" : "Prepare and save source"],
    ["functions", th ? "ฟังก์ชัน" : "Functions"], ["classes", th ? "คลาสและไฟล์ OOP" : "Classes and OOP files"],
    ["count-rows", th ? "นับข้อความที่ซ้ำกัน" : "Count repeated rows"],
    ["reading", th ? "อ่านค่าที่อาจผิดรูป" : "Parse a reading"],
    ["guide-install", th ? "สร้างและติดตั้ง" : "Build and install"], ["errors", th ? "แก้ปัญหา" : "Troubleshooting"],
    ...(mode === "rust" ? [["rust-libraries", th ? "เลือกชุดไลบรารี" : "Choosing a library set"]] : []),
    ["reference", referenceLabel],
  ];
  const [currentTopic, setCurrentTopic] = useState("workspace-tools");
  useEffect(() => {
    const chapters = document.querySelectorAll<HTMLElement>(".guide-article .lesson, #reference");
    function trackReading() {
      const anchorTop = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)
        + parseFloat(getComputedStyle(chapters[0]).scrollMarginTop);
      const readingLine = Math.max(window.innerHeight * 0.25, anchorTop + 1);
      let current = "workspace-tools";
      for (const chapter of chapters) {
        if (chapter.getBoundingClientRect().top > readingLine) break;
        current = chapter.id;
      }
      setCurrentTopic(current);
    }
    trackReading();
    window.addEventListener("scroll", trackReading, { passive: true });
    window.addEventListener("resize", trackReading);
    return () => {
      window.removeEventListener("scroll", trackReading);
      window.removeEventListener("resize", trackReading);
    };
  }, [mode, language]);
  return (
    <div className="guide-layout">
      <aside className="guide-contents">
        <h2>{th ? "สารบัญ" : "Contents"}</h2>
        {topics.map(([id, label]) => <a className="chapter-link" key={id} href={"#" + id} aria-current={currentTopic === id ? "location" : undefined}>{label}</a>)}
        <a className="builder-link" href="/#workspace">{th ? "← เปิดพื้นที่ทำงาน" : "← Open workspace"}</a>
      </aside>
      <article className="guide-article">
      <GuideLessons language={language} mode={mode} fn={mode === "rust" ? rustInitial : initial} cls={classExample(mode)} />
      {mode === "rust" && <section id="rust-libraries" className="lesson">
        <h2>{th ? "เลือกชุดไลบรารี Rust" : "Choosing a Rust library set"}</h2>
        <p>{th ? "เลือกจากเมนูโหลดตัวอย่างเพื่อเปิดโค้ดพร้อมชุดไลบรารีที่ตรงกัน หากวางซอร์สเอง ให้เลือกชุดก่อน Build" : "Load an example to select its matching library set, or choose a set before building your own source."}</p>
        <dl>
          <dt>Core · PyO3</dt><dd>{th ? "สำหรับฟังก์ชันและคลาสทั่วไป เช่น add(2, 3)" : "For ordinary functions and classes, such as add(2, 3)."}</dd>
          <dt>Rayon</dt><dd>{th ? "ใช้ par_lines() แบ่งการนับบรรทัดระหว่างคอร์ เหมาะกับข้อความขนาดใหญ่" : "Use par_lines() to count matching lines across cores in large texts."}</dd>
          <dt>NumPy</dt><dd>{th ? "sum_array รับอาร์เรย์ float64 หนึ่งมิติ รวมถึง slice แบบ a[::2] สำหรับเครื่องออฟไลน์ ให้เตรียม NumPy wheel ให้ตรงรุ่น Python ตามคำสั่งหลัง Build" : "sum_array accepts a one-dimensional float64 array, including slices like a[::2]. For offline installation, collect the NumPy wheel for the destination Python using the commands shown after building."}</dd>
          <dt>CSV</dt><dd>{th ? "totals_by_category รับข้อความ CSV ที่มีหัวตาราง category,amount แล้วรวมจำนวนเต็มตามกลุ่ม ติดตั้งได้โดยไม่ต้องเพิ่มแพ็กเกจ Python" : "totals_by_category reads CSV text with a category,amount header and totals integer amounts by category. No extra Python package is required."}</dd>
        </dl>
      </section>}
      <GuideReference language={language} mode={mode} />
      </article>
    </div>
  );
}

function App({ guest = false }: { guest?: boolean }) {
  const guidePage = new URLSearchParams(location.search).get("page") === "guide";
  const [language, setLanguage] = useState(preferredLanguage);
  const [sending, setSending] = useState(false);
  const [editorHeight, setEditorHeight] = useState(320);
  const navbar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = navbar.current;
    if (!header) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--navbar-height", header.offsetHeight + "px");
    measure();
    if (!guidePage && location.hash === "#workspace") {
      document.getElementById("workspace")?.scrollIntoView();
    }
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--navbar-height");
    };
  }, [guidePage]);
  const text = copy[language];
  const [mode, setMode] = useState<Mode>(() => {
    const requested = new URLSearchParams(location.search).get("mode");
    if (guidePage && (requested === "python" || requested === "rust")) return requested;
    try { return sessionStorage.getItem("rustpy2wheel-mode") === "rust" ? "rust" : "python"; }
    catch { return "python"; }
  });
  function selectMode(value: Mode) {
    setMode(value);
    if (guidePage) history.replaceState(null, "", "?page=guide&mode=" + value);
    try { sessionStorage.setItem("rustpy2wheel-mode", value); } catch { /* Storage is optional. */ }
  }
  useEffect(() => {
    if (guidePage) {
      document.title = text.guideTitle + " · rustpy2wheel";
      try { sessionStorage.setItem("rustpy2wheel-mode", mode); } catch { /* optional */ }
    }
  }, [guidePage, mode, text.guideTitle]);
  useEffect(() => {
    if (!guidePage && ["#guide-install", "#loops"].includes(location.hash)) {
      location.replace("?page=guide&mode=" + mode + location.hash);
    } else if (guidePage && location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  }, [guidePage, mode]);
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem("py2wheel-language", language);
    } catch {
      // The current selection still works if browser storage is unavailable.
    }
  }, [language]);
  return (<>
      <header ref={navbar}>
        <div className="top">
          <strong className="brand">
            <span className="wheel-mark" aria-hidden="true" /> rustpy2wheel
          </strong>
          <nav aria-label={text.navigation}>
            <a href="/#workspace" aria-current={guidePage ? undefined : "page"}>{text.workspace}</a>
            <a href={"?page=guide&mode=" + mode} aria-current={guidePage ? "page" : undefined}>{text.guideTitle}</a>
          </nav>
          <div className="preferences">
            <ThemeSwitch language={language} />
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
          </div>
        </div>
      </header>
      <main>
        {guidePage ? <h1 className="guide-heading">{text.guideTitle}</h1> : <section className="intro">
          <div className="intro-copy">
            <h1>{text.introTitle} <em>Windows x64</em></h1>
            <p>{text.tagline}</p>
            <a className="primary intro-action" href="#workspace">{text.tryExample}</a>
            <a className="intro-guide" href="/guides/typed-python-to-windows-wheel/">{text.typedPythonTutorial}</a>
          </div>
          <div className="disc-art" aria-hidden="true" />
        </section>}
        <div id="workspace" className="mode-bar" role="group" aria-label={text.modeLabel}>
          {(["python", "rust"] as const).map(value => (
            <button key={value} disabled={sending} aria-pressed={mode === value} onClick={() => selectMode(value)}>
                <span>{value === "python" ? "Python" : "Rust"} <span aria-hidden="true">→</span> Wheel</span>
            </button>
          ))}
        </div>
        {guidePage ? <Guide mode={mode} language={language} /> :
          <Workspace guest={guest} key={mode} mode={mode} language={language} sending={sending} setSending={setSending}
            editorHeight={editorHeight} setEditorHeight={setEditorHeight}
            openInMode={(draft, value) => {
              unsavedDrafts.set(draftKey(value), { ...draft, until: Date.now() + 86400000 });
              selectMode(value);
            }} />}
      </main>
      <footer className="site-footer" lang="en">
        <div className="footer-credit">
          <h2>Built by <span>Minotaur</span></h2>
          <p>Systems engineer interested in computer vision, machine learning, and deep learning.</p>
          <p>I built rustpy2wheel to make wheels for Windows PCs where users lack permission to install Rust.</p>
        </div>
        <a className="repository-link" href="https://github.com/thestreets1412/py-2-wheel">
          GitHub repository <span aria-hidden="true">↗</span>
        </a>
      </footer>
  </>);
}

function Workspace({ guest, mode, language, sending, setSending, editorHeight, setEditorHeight, openInMode }: {
  guest: boolean; mode: Mode; language: Language; sending: boolean; setSending: (value: boolean) => void;
  editorHeight: number; setEditorHeight: (value: number) => void;
  openInMode: (draft: HistoryDraft, mode: Mode) => void;
}) {
  const resizeDrag = useRef<{ pointer: number; y: number; height: number } | null>(null);
  function resizeEditor(height: number) {
    setEditorHeight(Math.min(MAX_EDITOR_HEIGHT, Math.max(MIN_EDITOR_HEIGHT, height)));
  }
  const rust = mode === "rust";
  const base = copy[language];
  const text = rust ? {
    ...base, ...base.rust,
    status: { ...base.status, checking: base.rust.checking },
    notices: { ...base.notices, invalidFile: base.rust.invalidFile, emptySource: base.rust.emptySource },
  } : base;
  const seed = rust ? rustInitial : initial;
  const classSeed = classExample(mode);
  const examples: [string, typeof initial][] = [[text.functionExample, seed], [text.classExample, classSeed]];
  if (rust) examples.push([base.rust.rayonExample, rayonExample], [base.rust.numpyExample, numpyExample], [base.rust.csvExample, csvExample]);
  const [previewClass, setPreviewClass] = useState(false);
  const preview = previewClass ? classSeed : seed;
  const storageKey = draftKey(mode);
  const [draft, setDraft] = useState(() => restore(readDraft(storageKey), seed));
  const [beforeSample, setBeforeSample] = useState(() => {
    const backup = readDraft(storageKey).beforeSample;
    return backup ? restore(backup, seed) : null;
  });
  const [target, setTarget] = useState<Target | null>();
  // Runners that predate language negotiation accept Python only.
  const supported = !!target && (target.languages ?? ["python"]).includes(mode);
  const [job, setJob] = useState<Job | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [buildHistoryVersion, setBuildHistoryVersion] = useState(0);
  const editor = useRef<HTMLTextAreaElement>(null);
  const leaveEditor = useRef(false);
  const numbers = useRef<HTMLPreElement>(null);
  const ink = useRef<HTMLPreElement>(null);
  useLayoutEffect(() => {
    const field = editor.current;
    const gutter = numbers.current;
    const highlight = ink.current;
    if (!field || !gutter || !highlight) return;
    // Match the text viewport when native scrollbars take up space.
    const syncScroll = () => {
      gutter.scrollTop = field.scrollTop;
      highlight.scrollTop = field.scrollTop;
      highlight.scrollLeft = field.scrollLeft;
    };
    const resize = () => {
      highlight.style.width = field.clientWidth + "px";
      const height = field.clientHeight + "px";
      highlight.style.height = height;
      gutter.style.height = height;
      syncScroll();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(field);
    field.addEventListener("scroll", syncScroll);
    return () => {
      observer.disconnect();
      field.removeEventListener("scroll", syncScroll);
    };
  }, []);
  const upload = useRef<HTMLInputElement>(null);
  const busy =
    sending ||
    (!!draft.jobId && (!job || !["failed", "ready"].includes(job.status)));
  useEffect(() => {
    const previous = readDraft(storageKey);
    const now = Date.now();
    const until = previous.source === draft.source && previous.until && previous.until > now
      ? previous.until : now + 86400000;
    const saved = { ...draft, until, beforeSample };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(saved));
      unsavedDrafts.delete(storageKey);
    } catch {
      unsavedDrafts.set(storageKey, saved);
    }
    const timer = setTimeout(
      () => {
        unsavedDrafts.delete(storageKey);
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
      },
      Math.max(0, until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [draft, beforeSample, storageKey]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/target", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((item: Target) => setTarget(item))
      .catch(() => { if (!controller.signal.aborted) setTarget(null); });
    return () => controller.abort();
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
          setNotice(draft.retryId ? "retryBuild" : "expired");
          return;
        }
        if (!r.ok) throw Error();
        const item: Job = await r.json();
        if (cancelled) return;
        setJob(item);
        if (draft.retryId) setBuildHistoryVersion(version => version + 1);
        setDraft((d) => d.retryId ? { ...d, retryId: "" } : d);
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
  }, [draft.jobId, draft.retryId, sending]);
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
    setDraft((d) => ({ ...d, ...fields, jobId: "", retryId: "" }));
    setJob(null);
    setNotice(null);
  }
  function useExample(next: typeof initial) {
    if (draft.source === next.source && draft.file === next.file && draft.name === next.name
        && draft.librarySet === next.librarySet) return;
    const isExample = (rust ? [seed, classSeed, rayonExample, numpyExample, csvExample] : [seed, classSeed]).some(item =>
      item.source === draft.source && item.file === draft.file && item.name === draft.name
      && item.librarySet === draft.librarySet && item.wheelVersion === draft.wheelVersion && item.modelName === draft.modelName);
    if (!isExample) setBeforeSample(draft);
    edit(next);
  }
  async function submit() {
    if (busy || !supported) return;
    if (!draft.source.trim()) {
      setNotice("emptySource");
      return;
    }
    setSending(true);
    setNotice(null);
    const id = draft.retryId || crypto.randomUUID().replaceAll("-", "");
    setJob(null);
    setDraft((d) => ({ ...d, jobId: id, retryId: usesSupabaseAccounts() ? id : "" }));
    try {
      const r = await fetch("/api/jobs", {
        method: "POST",
        headers: mutationHeaders(),
        body: JSON.stringify({ id, module: draft.name, wheelVersion: draft.wheelVersion, modelName: draft.modelName,
          source: draft.source, language: mode, librarySet: draft.librarySet ?? CORE_LIBRARY_SET }),
      });
      if (!r.ok) {
        const error = (await r.json().catch(() => null))?.error;
        const retry = r.status === 429 || error === "source_save_failed" || error === "runner_busy_source_saved";
        if ((r.status === 429 && error === "Too Many Requests") || error === "runner_busy_source_saved") setBuildHistoryVersion(version => version + 1);
        if (r.status >= 500 && !retry && error !== "guest_unavailable") throw Error();
        setDraft((d) => ({ ...d, jobId: "", retryId: retry ? id : "" }));
        const notice = ({
          source_save_failed: "sourceSaveFailed",
          runner_busy_source_saved: "runnerBusySourceSaved",
          revision_rate_limit: "revisionRate",
          revision_storage_full: "revisionFull",
          source_conflict: "sourceConflict",
          sign_in_required: "signInRequired",
          session_changed: "sessionChanged",
          invalid_version: "invalidVersion",
          guest_unavailable: "guestUnavailable",
          sandbox_required: "sandboxRequired",
          guest_example_required: "guestExample",
          guest_limit: "guestLimit",
          invalid_source: "invalidSource",
          module_dependency_conflict: "moduleDependencyConflict",
        } as Partial<Record<string, Notice>>)[error];
        setNotice(notice ?? requestNotices[r.status] ?? "submitFailed");
        return;
      }
      const item: Job = await r.json();
      setJob(item);
      if (usesSupabaseAccounts()) setBuildHistoryVersion(version => version + 1);
      setDraft((d) => ({ ...d, retryId: "" }));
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
  const exampleMenu = (
    <select aria-label={language === "th" ? "โหลดตัวอย่าง" : "Load example"} value="" disabled={busy}
      onChange={event => useExample(examples[Number(event.target.value)][1])}>
      <option value="" disabled>{language === "th" ? "โหลดตัวอย่าง…" : "Load example…"}</option>
      {examples.map(([label], index) => <option key={label} value={index}>{label}</option>)}
    </select>
  );
  return (
        <div className="layout">
          <section className="workspace-panel" aria-label={text.builder}>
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
                {!rust && exampleMenu}
              </div>
            </div>
            {rust && (
              <div className="library-controls">
                <label>
                  {base.rust.librarySet}
                  <select value={draft.librarySet ?? CORE_LIBRARY_SET} disabled={busy}
                    onChange={event => edit({ librarySet: event.target.value })}>
                    <option value={CORE_LIBRARY_SET}>{base.rust.coreSet}</option>
                    <option value={RAYON_LIBRARY_SET}>{base.rust.rayonSet}</option>
                    <option value={NUMPY_LIBRARY_SET}>{base.rust.numpySet}</option>
                    <option value={CSV_LIBRARY_SET}>{base.rust.csvSet}</option>
                  </select>
                </label>
                {exampleMenu}
              </div>
            )}
            <div className="editor">
              <div className="toolbar">
                <strong>
                  <i>{rust ? "rs" : "py"}</i> {draft.file}
                </strong>
                <button disabled={busy} onClick={() => upload.current?.click()}>
                  ↑ {text.openFile}
                </button>
              </div>
              <input
                type="file"
                accept={rust ? ".rs" : ".py"}
                hidden
                ref={upload}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (
                    f.size > 192 * 1024 ||
                    !f.name.toLowerCase().endsWith(rust ? ".rs" : ".py")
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
              <div className="code" id="source-editor" style={{ height: editorHeight }}>
                <pre aria-hidden="true" ref={numbers}>
                  {draft.source
                    .split("\n")
                    .map((_, i) => i + 1)
                    .join("\n")}
                </pre>
                <div className="editing">
                  <pre className="ink" aria-hidden="true" ref={ink}>
                    <SourceInk source={draft.source} mode={mode} />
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
                  />
                </div>
              </div>
              <div
                className="editor-resize"
                role="separator"
                tabIndex={0}
                aria-orientation="horizontal"
                aria-label={language === "th" ? "ปรับความสูงตัวแก้ไขโค้ด" : "Resize source editor"}
                aria-controls="source-editor"
                aria-valuemin={MIN_EDITOR_HEIGHT}
                aria-valuemax={MAX_EDITOR_HEIGHT}
                aria-valuenow={editorHeight}
                onPointerDown={(event) => {
                  if (!event.isPrimary || event.button !== 0) return;
                  event.preventDefault();
                  event.currentTarget.focus({ preventScroll: true });
                  event.currentTarget.setPointerCapture(event.pointerId);
                  resizeDrag.current = { pointer: event.pointerId, y: event.clientY, height: editorHeight };
                }}
                onPointerMove={(event) => {
                  const drag = resizeDrag.current;
                  if (drag?.pointer === event.pointerId) resizeEditor(drag.height + event.clientY - drag.y);
                }}
                onLostPointerCapture={() => { resizeDrag.current = null; }}
                onKeyDown={(event) => {
                  const heights: Record<string, number> = {
                    ArrowUp: editorHeight - 24,
                    ArrowDown: editorHeight + 24,
                    Home: MIN_EDITOR_HEIGHT,
                    End: MAX_EDITOR_HEIGHT,
                  };
                  const height = heights[event.key];
                  if (typeof height !== "number") return;
                  event.preventDefault();
                  resizeEditor(height);
                }}
              />
              <div className="foot">
                <span id="indent-help">
                  {language === "th"
                    ? "Tab ย่อหน้า · Shift+Tab ลด · Esc แล้ว Tab ออกจาก editor"
                    : "Tab indent · Shift+Tab outdent · Esc then Tab to leave"}
                </span>
                <span>{rust ? "Rust" : "Python"}</span>
                <span>UTF-8</span>
              </div>
            </div>
            {draft.source === seed.source && (
              <p className="sample">
                {text.example} <code>{rust ? "add(2, 3)" : "count_defects([0.1, 0.85, 0.9], 0.8)"}</code>{" "}
                → <b>{rust ? 5 : 2}</b>
              </p>
            )}
            {draft.source === classSeed.source && (
              <p className="sample">{text.example} <code>Inspector(0.8).is_defect(0.9)</code> → <b>True</b></p>
            )}
            {rust && draft.source === rayonExample.source && (
              <p className="sample">{text.example} <code>{'count_matching_lines("ok\\nerror\\nerror", "error")'}</code> → <b>2</b></p>
            )}
            {rust && draft.source === numpyExample.source && (
              <p className="sample">{text.example} <code>sum_array(np.arange(6.0)[::2])</code> → <b>6.0</b></p>
            )}
            {rust && draft.source === csvExample.source && (
              <p className="sample">{text.example} <code>{'totals_by_category("category,amount\\nParts,5\\nParts,7")'}</code>{" "}
                → <b>{'{"Parts": 12}'}</b></p>
            )}
            {guest && <p className="sample">{target?.guestBuildAvailable === false ? text.notices.guestUnavailable : language === "th"
              ? "ทดลอง Build ได้ 1 ครั้งต่อเบราว์เซอร์และเครือข่าย รวมงานที่คอมไพล์ไม่ผ่าน"
              : "One trial build per browser and network, including builds that fail to compile."}
              {" "}<a href="#private-history">{language === "th" ? "บัญชีและประวัติ" : "Account and history"}</a>
            </p>}
            {target?.trialExamplesOnly && <p>{language === "th" ? "เครื่องนี้เปิดให้ Build จากเมนูโหลดตัวอย่างเท่านั้น" : "This runner accepts built-in examples only."}</p>}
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
                  pattern={rust ? "[a-z]([a-z0-9_]{0,62}[a-z0-9])?" : undefined}
                  title={rust ? text.notices.invalidModule : undefined}
                  disabled={busy}
                  value={draft.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </label>
              <label>
                {text.modelName}
                <input maxLength={256} disabled={busy} value={draft.modelName} placeholder={draft.name}
                  onChange={(e) => edit({ modelName: e.target.value })} />
              </label>
              <label>{language === "th" ? "เวอร์ชัน wheel" : "Wheel version"}
                <input required maxLength={64} disabled={busy} value={draft.wheelVersion} placeholder="1.2.0"
                  onChange={event => edit({ wheelVersion: event.target.value })} />
              </label>
              <label>
                {text.target}
                <output>{target?.target ?? (target === null ? text.notices.runnerUnavailable : text.loadingTarget)}</output>
                {target?.runner && <small>{target.runner}</small>}
              </label>
              <button className="primary" disabled={busy || !supported || (guest && target?.guestBuildAvailable === false)}>
                {busy ? text.busy : `${text.build} →`}
              </button>
            </form>
            {target && !supported && <p role="alert">{text.unsupported(rust ? "Rust" : "Python")}</p>}
            {notice && <p role="alert">{text.notices[notice]}</p>}
            {job && (
              <section className="result" aria-live="polite">
                <h2>{text.status[job.status]}</h2>
                {!["failed", "ready"].includes(job.status) && (
                  <div className="build-progress">
                    <label htmlFor="build-progress">
                      {job.status === "building"
                        ? {
                            cargo: rust ? "Cargo build" : "Cargo check",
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
                    {rust && draft.librarySet !== RAYON_LIBRARY_SET
                      && /(?:unresolved import|cannot find (?:module|crate)|undeclared crate or module|failed to resolve).*\brayon\b/.test(job.error)
                      && <p>{base.rust.rayonRequired}</p>}
                    {rust && draft.librarySet !== NUMPY_LIBRARY_SET
                      && /(?:unresolved import|cannot find (?:module|crate)|undeclared crate or module|failed to resolve).*\bnumpy\b/.test(job.error)
                      && <p>{base.rust.numpyRequired}</p>}
                    {rust && draft.librarySet !== CSV_LIBRARY_SET
                      && /(?:unresolved import|cannot find (?:module|crate)|undeclared crate or module|failed to resolve).*\bcsv\b/.test(job.error)
                      && <p>{base.rust.csvRequired}</p>}
                    {!rust && /GeneratorExp|ListComp|SetComp|DictComp/.test(
                      job.error,
                    ) ? (
                      <p>
                        {text.comprehension}{" "}
                        <a href="?page=guide&mode=python#loops">{text.loopExample}</a>
                      </p>
                    ) : (
                      <a href={"?page=guide&mode=" + mode + "#errors"}>{text.guideHelp} →</a>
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
                    {(job.librarySet ?? draft.librarySet) === NUMPY_LIBRARY_SET && (
                      <details open>
                        <summary>{base.rust.numpyOffline}</summary>
                        <p>{base.rust.numpyPrepare}</p>
                        <pre>{`py -3.14 -m pip download --only-binary=:all: --dest wheelhouse "./${job.filename}"`}</pre>
                        <p>{base.rust.numpyInstall}</p>
                        <pre>{`py -3.14 -m pip install --force-reinstall --no-index --find-links=wheelhouse "./wheelhouse/${job.filename}"`}</pre>
                      </details>
                    )}
                    {job.usage && (
                      <div className="usage">
                        <h3>
                          {language === "th"
                            ? "เรียกใช้ใน Python"
                            : "Use in Python"}
                        </h3>
                        {!rust && <p>
                          {language === "th"
                            ? "เปลี่ยนค่าอาร์กิวเมนต์ตัวอย่างให้เหมาะกับโค้ดของคุณ"
                            : "Replace the sample arguments with values appropriate for your code."}
                        </p>}
                        <pre>{rust && draft.source.trim() === rustInitial.source
                          ? `from ${job.module} import add\nprint(add(2, 3))`
                          : rust && draft.source.trim() === classSeed.source
                          ? `from ${job.module} import Inspector\n\ninspector = Inspector.from_percent(80.0)\nprint(inspector.is_defect(0.9))\ninspector.set_threshold(0.95)\nprint(inspector.is_defect(0.9))\nprint(Inspector.valid_score(0.9))`
                          : job.usage}</pre>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </section>
          <div>
            <aside id="guide" className="guide-preview">
              <h2>{text.guideTitle}</h2>
              <div className="preview-picker" role="group" aria-label={text.example}>
                <button type="button" aria-pressed={!previewClass} onClick={() => setPreviewClass(false)}>{text.functionExample}</button>
                <button type="button" aria-pressed={previewClass} onClick={() => setPreviewClass(true)}>{text.classExample} · OOP</button>
              </div>
              <p>{previewClass
                ? (language === "th" ? "Inspector จำเกณฑ์ของแต่ละตัว แล้วใช้ is_defect ตรวจคะแนน" : "Each Inspector keeps its own cutoff and checks scores with is_defect.")
                : rust ? (language === "th" ? "add รับจำนวนเต็มสองตัวแล้วคืนผลบวกให้ Python" : "add returns the sum of two integers to Python.")
                : (language === "th" ? "count_defects นับคะแนนที่มากกว่าหรือเท่ากับเกณฑ์" : "count_defects counts scores at or above the cutoff.")}</p>
              <figure className="source-preview">
                <figcaption>{preview.file}</figcaption>
                <CodeSample mode={mode}>{preview.source}</CodeSample>
              </figure>
              <p><a href={"?page=guide&mode=" + mode}>{language === "th" ? "อ่านคู่มือฉบับเต็ม" : "Read the full guide"} →</a></p>
            </aside>
            {target && <History
              language={language}
              mode={mode}
              supported={supported}
              draft={draft}
              busy={busy}
              buildHistoryVersion={buildHistoryVersion}
              open={(d, value) => {
                if (value !== mode) {
                  openInMode(d, value);
                  return;
                }
                setBeforeSample(null);
                edit(d);
                editor.current?.focus();
              }}
            />}
          </div>
        </div>
  );
}

const root = createRoot(document.getElementById("root")!);
if (new URLSearchParams(location.search).get("page") === "guide") {
  root.render(<App />);
} else {
  fetch("/api/account")
    .then(async (response) => {
      if (!response.ok) throw Error(String(response.status));
      const account = await response.json();
      setDraftScope(account.draftScope);
      root.render(<App guest={!account.user} />);
    })
    .catch(() => {
      const th = navigator.language.toLowerCase().startsWith("th");
      root.render(<main>
        <p role="alert">{th ? "ตรวจสอบบัญชีไม่สำเร็จ" : "Unable to check your account."}</p>
        <button onClick={() => location.reload()}>{th ? "ลองใหม่" : "Retry"}</button>
      </main>);
    });
}
