import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type RefObject } from "react";
import { createRoot } from "react-dom/client";
import { copy, type Language, type Notice, type SourceLanguage as Mode } from "./copy";
import { indent } from "./indent";
import { CORE_LIBRARY_SET, CSV_LIBRARY_SET, History, NUMPY_LIBRARY_SET, RAYON_LIBRARY_SET, type Account, type HistoryDraft } from "./History";
import { draftStorageAvailable, mutationHeaders, setDraftScope, usesSupabaseAccounts } from "./account";
import { ThemeSwitch } from "./ThemeSwitch";
import { SourceInk } from "./SourceInk";
import { CopyCommand } from "./CopyCommand";
import { GuideReference } from "./GuideReference";
import { GuideLessons } from "./GuideLessons";

import rustSource from "../../examples/rust2wheel/add.rs?raw";
import pythonClassSource from "../../examples/inspector.py?raw";
import rustClassSource from "../../examples/rust2wheel/inspector.rs?raw";
import rayonSource from "../../examples/rust2wheel/rayon_count_lines.rs?raw";
import numpySource from "../../examples/rust2wheel/numpy_array_sum.rs?raw";
import csvSource from "../../examples/rust2wheel/csv_category_totals.rs?raw";

const repositoryUrl = "https://github.com/thestreets1412/py-2-wheel";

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

function comparableSource(source: string) {
  return source.replace(/\r\n/g, "\n").trim();
}

function draftKey(mode: Mode) {
  return mode === "rust" ? "rustpy2wheel-rust-draft" : "workspace";
}

function readDraft(key: string): SavedDraft {
  try {
    const cached = unsavedDrafts.get(key);
    const saved = cached ?? (draftStorageAvailable ? JSON.parse(sessionStorage.getItem(key) || "{}") : {}) ?? {};
    return saved.until && saved.until <= Date.now() ? {} : saved;
  } catch {
    return {};
  }
}
function restore(saved: Partial<typeof initial>, seed: typeof initial) {
  const draft = { ...seed };
  for (const key of Object.keys(seed) as (keyof typeof seed)[]) {
    const value = saved[key];
    if (typeof value === "string") draft[key] = value;
  }
  return draft;
}
type Job = {
  id: string;
  target?: string;
  module: string;
  librarySet?: string;
  status: "queued" | "checking" | "building" | "ready" | "failed";
  filename?: string;
  error?: string;
  errorCode?: "worker_unavailable";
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
  const contentsLabel = th ? "สารบัญ" : "Contents";
  const [contentsExpanded, setContentsExpanded] = useState(false);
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
      <nav className="guide-contents" aria-label={contentsLabel}>
        <h2>{contentsLabel}</h2>
        <button className="guide-contents-toggle" type="button" aria-controls="guide-chapters"
          aria-expanded={contentsExpanded} onClick={() => setContentsExpanded(expanded => !expanded)}>
          {contentsLabel} · {topics.length} {th ? "หัวข้อ" : "topics"}
        </button>
        <div id="guide-chapters" data-expanded={contentsExpanded}>
          {topics.map(([id, label]) => <a className="chapter-link" key={id} href={"#" + id} aria-current={currentTopic === id ? "location" : undefined}>{label}</a>)}
          <a className="builder-link" href="/#workspace">{th ? "← เปิดพื้นที่ทำงาน" : "← Open workspace"}</a>
        </div>
      </nav>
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

type TermsStatus = { version: string; acceptedAt: number | null; required?: boolean };

function App({ account = { user: null, providers: [] }, accountUnavailable = false }: {
  account?: Account; accountUnavailable?: boolean;
}) {
  const guidePage = new URLSearchParams(location.search).get("page") === "guide";
  const downloadOnly = accountUnavailable || (account.guestDownloadOnly && !account.user);
  const [language, setLanguage] = useState(preferredLanguage);
  const [terms, setTerms] = useState<TermsStatus | null>();
  const [termsRefresh, setTermsRefresh] = useState(0);
  const [confirmingTerms, setConfirmingTerms] = useState(false);
  const [termsError, setTermsError] = useState<"termsSaveFailed" | "sessionChanged" | "termsRequired" | null>(null);
  function refreshTerms(reason?: "termsRequired") {
    setTerms(undefined);
    setTermsError(reason ?? null);
    setTermsRefresh(current => current + 1);
  }
  useEffect(() => {
    if (guidePage || downloadOnly) return;
    const controller = new AbortController();
    fetch("/api/terms/acceptance", { signal: controller.signal, headers: mutationHeaders() })
      .then(async response => {
        if (response.status === 409 && !controller.signal.aborted) setTermsError("sessionChanged");
        if (!response.ok) throw Error(String(response.status));
        const status: TermsStatus = await response.json();
        if (!controller.signal.aborted) setTerms(status);
      })
      .catch(() => { if (!controller.signal.aborted) setTerms(null); });
    return () => controller.abort();
  }, [guidePage, downloadOnly, termsRefresh]);
  async function confirmTerms() {
    if (!terms || terms.required === false || terms.acceptedAt !== null || confirmingTerms) return;
    setConfirmingTerms(true);
    setTermsError(null);
    try {
      const response = await fetch("/api/terms/acceptance", {
        method: "POST", headers: mutationHeaders(), body: JSON.stringify({ version: terms.version }),
      });
      if (response.status === 409) {
        const { error } = await response.json();
        if (error === "terms_not_active") {
          refreshTerms();
        } else if (error === "terms_required") {
          refreshTerms("termsRequired");
        }
        else {
          setTerms(null);
          setTermsError("sessionChanged");
        }
      } else if (response.ok) {
        setTerms(await response.json());
      } else throw Error(String(response.status));
    } catch {
      setTermsError("termsSaveFailed");
    } finally {
      setConfirmingTerms(false);
    }
  }
  const [sending, setSending] = useState(false);
  const [editorHeight, setEditorHeight] = useState(320);
  const navbar = useRef<HTMLElement>(null);
  const landingTitle = useRef<HTMLHeadingElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const focusReopenedDraft = useRef(false);
  useLayoutEffect(() => {
    const header = navbar.current;
    if (!header) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--navbar-height", header.offsetHeight + "px");
    measure();
    const entry = location.hash.slice(1);
    if (!guidePage && (entry === "workspace" || entry === "build-example")) {
      const destination = document.getElementById(entry);
      destination?.scrollIntoView();
      if (entry === "build-example") destination?.focus({ preventScroll: true });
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
  useLayoutEffect(() => {
    if (!focusReopenedDraft.current) return;
    focusReopenedDraft.current = false;
    editor.current?.focus();
  }, [mode]);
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
          <a className="brand" href="/" aria-label={language === "th" ? "rustpy2wheel – หน้าแรก" : "rustpy2wheel – Home"}
            onClick={event => {
              if (!landingTitle.current || downloadOnly || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (location.href !== event.currentTarget.href) history.pushState(null, "", event.currentTarget.href);
              landingTitle.current.focus({ preventScroll: true });
              window.scrollTo(0, 0);
            }}>
            <span className="wheel-mark" aria-hidden="true" /> rustpy2wheel
          </a>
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
            <h1 ref={landingTitle} tabIndex={-1}>{text.introTitle} <em>Windows x64</em></h1>
            <p>{downloadOnly
              ? (language === "th" ? "ดาวน์โหลด wheel ตัวอย่างแล้วลองใช้กับ Python บนเครื่องของคุณ" : "Download a sample wheel and run it with Python on your own machine.")
              : text.tagline}</p>
            <a className="primary intro-action" href="#build-example" onClick={() => {
              document.getElementById("build-example")?.focus({ preventScroll: true });
            }}>{downloadOnly ? (language === "th" ? "ดูตัวอย่างดาวน์โหลด" : "Get a sample wheel") : text.tryExample}</a>
            <a className="intro-guide" href="/guides/typed-python-to-windows-wheel/">{text.typedPythonTutorial}</a>
          </div>
          <div className="disc-art" aria-hidden="true" />
        </section>}
        {accountUnavailable && <div role="alert">
          <p>{language === "th" ? "ตรวจสอบบัญชีไม่สำเร็จ คุณยังดาวน์โหลดตัวอย่างได้" : "Unable to check your account. You can still download the samples."}</p>
          <button onClick={() => location.reload()}>{language === "th" ? "ลองใหม่" : "Retry"}</button>
        </div>}
        {downloadOnly ? <SampleWheel language={language} githubSignIn={account.providers.includes("github")} /> : <>
        <div id="workspace" className="mode-bar" role="group" aria-label={text.modeLabel}>
          {(["python", "rust"] as const).map(value => (
            <button key={value} disabled={sending} aria-pressed={mode === value} onClick={() => selectMode(value)}>
                <span>{value === "python" ? "Python" : "Rust"} <span aria-hidden="true">→</span> Wheel</span>
            </button>
          ))}
        </div>
        {guidePage ? <Guide mode={mode} language={language} /> :
          <Workspace account={account} key={mode} mode={mode} language={language} sending={sending} setSending={setSending}
            terms={terms} confirmTerms={confirmTerms} confirmingTerms={confirmingTerms}
            termsError={termsError} refreshTerms={refreshTerms}
            editor={editor} editorHeight={editorHeight} setEditorHeight={setEditorHeight}
            openInMode={(draft, value) => {
              unsavedDrafts.set(draftKey(value), { ...draft, until: Date.now() + 86400000 });
              focusReopenedDraft.current = true;
              selectMode(value);
            }} />}
        </>}
      </main>
      <footer className="site-footer" lang="en">
        <div className="footer-credit">
          <h2>Built by <span>Minotaur</span></h2>
          <p>Systems engineer interested in computer vision, machine learning, and deep learning.</p>
          <p>I built rustpy2wheel to make wheels for Windows PCs where users lack permission to install Rust.</p>
        </div>
        <div className="footer-links">
          <a href={language === "th" ? "/terms/th/" : "/terms/"} lang={language}>
            {language === "th" ? "ข้อกำหนดการใช้งาน" : "Terms of Use"}
          </a>
          <a className="repository-link" href={repositoryUrl}>
            GitHub repository <span aria-hidden="true">↗</span>
          </a>
        </div>
      </footer>
  </>);
}

function SampleWheel({ language, githubSignIn }: { language: Language; githubSignIn: boolean }) {
  const th = language === "th";
  const filename = "csv_preflight-0.1.1-cp310-abi3-win_amd64.whl";
  const inventory = new URL("../../examples/rust2wheel/inventory_sample.csv?no-inline", import.meta.url).href;
  const script = new URL("../../examples/rust2wheel/check_csv.py?no-inline", import.meta.url).href;
  const source = new URL("../../examples/rust2wheel/csv_preflight.rs?no-inline", import.meta.url).href;
  const totals = "csv_category_totals-0.1.0-cp310-abi3-win_amd64.whl";
  return (
    <section id="workspace" className="workspace-panel sample-wheel" aria-labelledby="sample-wheel-title">
      <h2 id="sample-wheel-title">{th ? "ตรวจ CSV ก่อนนำเข้าระบบ" : "Check a CSV before importing it"}</h2>
      <p>{th
        ? "หา SKU ซ้ำ ชื่อสินค้าที่ขาด และแถวที่มีจำนวนคอลัมน์ผิด ก่อนนำไฟล์เข้าระบบสต๊อก ตรวจบนเครื่องของคุณได้โดยไม่ต้องอัปโหลดข้อมูล"
        : "Find duplicate SKUs, missing product names, and rows with the wrong number of columns before importing inventory. Your CSV stays on your computer."}</p>
      <p>{th ? "สำหรับ Windows x64 และ CPython 3.10 ขึ้นไป (รุ่นมาตรฐานที่เปิด GIL)" : "For Windows x64 and standard CPython 3.10 or newer (with the GIL enabled)."}</p>
      <a id="build-example" className="primary intro-action" href={"/sample-wheels/" + filename} download={filename}>
        {th ? "ดาวน์โหลด wheel ตัวอย่าง" : "Download sample wheel"}
      </a>
      <h3>{th ? "ติดตั้งและลองใช้บน Windows" : "Install and try it on Windows"}</h3>
      <p>{th ? "เก็บ wheel กับไฟล์สองรายการแรกด้านล่างไว้ในโฟลเดอร์เดียวกัน แล้วเปิด PowerShell ที่โฟลเดอร์นั้น" : "Save the wheel and the first two files below in the same folder, then open PowerShell there."}</p>
      <ul>
        <li><a href={inventory} download="inventory_sample.csv">{th ? "ไฟล์สต๊อกทดลอง" : "Sample inventory CSV"}</a></li>
        <li><a href={script} download="check_csv.py">{th ? "สคริปต์ Python สำหรับตรวจ CSV" : "Python CSV checker script"}</a></li>
        <li><a href={source} download="csv_preflight.rs">{th ? "ซอร์ส Rust ของ wheel" : "Rust source for the wheel"}</a></li>
      </ul>
      <CopyCommand language={language} label={th ? "คัดลอกคำสั่งติดตั้งและลองใช้" : "Copy install and example commands"}
        command={["python -m venv .csv-demo",
          ".\\.csv-demo\\Scripts\\python.exe -m pip install --no-index --no-deps .\\" + filename,
          ".\\.csv-demo\\Scripts\\python.exe .\\check_csv.py .\\inventory_sample.csv",
        ].join("\n")} />
      <p>{th
        ? "ไฟล์ทดลองมี 4 จุดให้แก้ สคริปต์จะแสดงเลขเรคอร์ดโดยนับหัวตารางเป็นเรคอร์ด 1"
        : "The sample reports four issues. Record numbers count the header as record 1."}</p>
      <pre><code>{[
        "Record 3: sku needs a value",
        "Record 4: sku duplicates record 2",
        "Record 5: name needs a value",
        "Record 6: column count differs from the header",
        "4 issue(s) found.",
      ].join("\n")}</code></pre>
      <h3>{th ? "ลองกับไฟล์ของคุณ" : "Use it on your own file"}</h3>
      <p>{th
        ? "ใช้ CSV คั่นด้วยจุลภาคที่บันทึกเป็น UTF-8 ตัวอย่างนี้กำหนดให้ order_id และ customer_name ต้องมีค่า และ order_id ต้องไม่ซ้ำ ระบุชื่อคอลัมน์ให้ตรงกับหัวตาราง"
        : "Use a comma-delimited UTF-8 CSV. This example requires order_id and customer_name, and checks that order_id is unique. Match the column names in your header."}</p>
      <CopyCommand language={language} label={th ? "คัดลอกคำสั่งตรวจไฟล์ของคุณ" : "Copy command for your own CSV"}
        command={".\\.csv-demo\\Scripts\\python.exe .\\check_csv.py .\\orders.csv --required order_id --required customer_name --unique order_id"} />
      <details>
        <summary>{th ? "อีกตัวอย่าง · รวมยอดตามหมวดจาก CSV" : "Another sample · Total amounts by category from a CSV"}</summary>
        <p><a href={"/sample-wheels/" + totals} download={totals}>{th ? "ดาวน์โหลด wheel รวมยอด" : "Download the category totals wheel"}</a></p>
        <CopyCommand language={language} label={th ? "คัดลอกคำสั่งลองรวมยอด" : "Copy category totals commands"}
          command={["python -m venv .csv-demo",
            ".\\.csv-demo\\Scripts\\python.exe -m pip install --no-index --no-deps .\\" + totals,
            ".\\.csv-demo\\Scripts\\python.exe -c \"from csv_category_totals import totals_by_category; print(totals_by_category('category,amount\\nParts,5\\nParts,7\\n'))\"",
          ].join("\n")} />
        <p>{th ? "ผลที่ควรได้" : "Expected output"} <code>{"{'Parts': 12}"}</code></p>
      </details>
      <SampleCommunity language={language} />
      {githubSignIn && new URLSearchParams(location.search).get("login") === "failed" &&
        <p role="alert">{th ? "เข้าสู่ระบบด้วย GitHub ไม่สำเร็จ กรุณาลองอีกครั้ง" : "Could not sign in with GitHub. Please try again."}</p>}
      {githubSignIn && <p><a className="history-sign-in-action" href="/auth/github">
        {th ? "เข้าสู่ระบบด้วย GitHub เพื่อเปิดพื้นที่ Build" : "Sign in with GitHub to open the build workspace"}
      </a></p>}
    </section>
  );
}

function SampleCommunity({ language }: { language: Language }) {
  const th = language === "th";
  const issueUrl = (title: string, body: string[]) =>
    repositoryUrl + "/issues/new?" + new URLSearchParams({ title, body: body.join("\n\n") });
  const ruleUrl = issueUrl(
    th ? "[CSV rule] กฎที่อยากเพิ่ม" : "[CSV rule] Describe the rule",
    th ? [
      "ตัวอย่างที่ลอง: CSV Preflight",
      "### คุณกำลังเตรียม CSV เพื่อนำเข้าอะไร?",
      "### อยากตรวจคอลัมน์ไหน และควรแจ้งเมื่อเจออะไร?",
      "### ตัวอย่างข้อมูลสมมติ (ถ้ามี)",
    ] : [
      "Sample tried: CSV Preflight",
      "### What are you preparing this CSV for?",
      "### Which columns should be checked, and what should the checker report?",
      "### Made-up example (optional)",
    ],
  );
  const betaUrl = issueUrl(
    th ? "[Beta request] เครื่องมือที่อยาก Build" : "[Beta request] What I'd like to build",
    th ? [
      "มาจากตัวอย่าง: CSV Preflight",
      "### อยาก Build wheel เพื่อใช้กับงานอะไร?",
      "### ต้องการปรับตัวอย่างหรือเพิ่มความสามารถอะไร?",
    ] : [
      "From the CSV Preflight sample",
      "### What task would you build a wheel for?",
      "### What would you change in the sample or add to the tool?",
    ],
  );
  return (
    <section className="sample-community" aria-labelledby="sample-community-title">
      <h3 id="sample-community-title">{th ? "อยากให้ตัวตรวจ CSV จับอะไรเพิ่ม?" : "What else should the CSV checker catch?"}</h3>
      <p>{th
        ? "เสนอกฎ เช่น ให้ตรวจเลขใบสั่งซื้อกับรหัสสินค้าร่วมกัน หรือขอเข้าเบตาถ้าคุณอยาก Build wheel สำหรับงานของตัวเอง"
        : "Suggest a rule, such as checking order numbers and product codes together, or request beta access to build a wheel for your own workflow."}</p>
      <div className="sample-community-actions">
        <a href={ruleUrl} rel="noreferrer" aria-describedby="community-note">
          {th ? "เสนอกฎใหม่บน GitHub" : "Suggest a rule on GitHub"}
        </a>
        <a href={betaUrl} rel="noreferrer" aria-describedby="community-note">
          {th ? "ขอเข้าเบตาบน GitHub" : "Request beta access on GitHub"}
        </a>
      </div>
      <p id="community-note">{th
        ? "Issue บน GitHub เป็นสาธารณะ ใช้ข้อมูลสมมติแทนไฟล์จริง สิทธิ์ Build โค้ดของตัวเองในเบตาต้องรออนุมัติ"
        : "GitHub issues are public. Use made-up data in your post. Custom Build access requires beta approval."}</p>
    </section>
  );
}

function Workspace({ account, mode, language, sending, setSending, terms, confirmTerms, confirmingTerms, termsError, refreshTerms, editor, editorHeight, setEditorHeight, openInMode }: {
  account: Account; mode: Mode; language: Language; sending: boolean; setSending: (value: boolean) => void;
  terms: TermsStatus | null | undefined; confirmTerms: () => void; confirmingTerms: boolean;
  termsError: "termsSaveFailed" | "sessionChanged" | "termsRequired" | null; refreshTerms: (reason?: "termsRequired") => void;
  editor: RefObject<HTMLTextAreaElement | null>;
  editorHeight: number; setEditorHeight: (value: number) => void;
  openInMode: (draft: HistoryDraft, mode: Mode) => void;
}) {
  const resizeDrag = useRef<{ pointer: number; y: number; height: number } | null>(null);
  function resizeEditor(height: number) {
    setEditorHeight(Math.min(MAX_EDITOR_HEIGHT, Math.max(MIN_EDITOR_HEIGHT, height)));
  }
  const rust = mode === "rust";
  const guest = !account.user;
  const base = copy[language];
  const text = rust ? {
    ...base, ...base.rust,
    status: { ...base.status, checking: base.rust.checking },
    notices: { ...base.notices, invalidFile: base.rust.invalidFile, emptySource: base.rust.emptySource },
  } : base;
  const seed = rust ? rustInitial : initial;
  const classSeed = classExample(mode);
  const th = language === "th";
  const examples: [label: string, draft: typeof initial, description: string, statements: string[]][] = [
    [text.functionExample, seed, rust
      ? (th ? "รับจำนวนเต็มสองตัวและคืนผลบวก" : "Takes two integers and returns their sum.")
      : (th ? "รับรายการคะแนนและเกณฑ์ แล้วคืนจำนวนคะแนนที่ถึงเกณฑ์" : "Takes a list of scores and a cutoff, and returns the number of scores that meet it."),
    rust ? ["print(native.add(2, 3))"] : [
      "scores = [0.1, 0.85, 0.9]",
      "cutoff = 0.8",
      "count = native.count_defects",
      "print(count(scores, cutoff))",
    ]],
    [text.classExample, classSeed,
      th ? "สร้าง Inspector พร้อมเกณฑ์ แล้วใช้ตรวจว่าคะแนนถึงเกณฑ์หรือไม่" : "Creates an Inspector with a cutoff and returns whether a score meets it.",
      ["print(native.Inspector(0.8).is_defect(0.9))"]],
  ];
  if (rust) examples.push(
    [base.rust.rayonExample, rayonExample,
      th ? "รับข้อความและคำค้น แล้วคืนจำนวนบรรทัดที่มีคำค้น โดยใช้ Rayon" : "Takes text and a search string, then counts matching lines in parallel with Rayon.",
      ["print(native.count_matching_lines('ok\\nerror\\nerror', 'error'))"]],
    [base.rust.numpyExample, numpyExample,
      th ? "รับอาร์เรย์ NumPy ชนิด float64 หนึ่งมิติและคืนผลรวม" : "Takes a one-dimensional NumPy float64 array and returns its sum.",
      ["import numpy as np", "print(native.sum_array(np.array([1.0, 2.0, 3.0])))"]],
    [base.rust.csvExample, csvExample,
      th ? "รับข้อความ CSV ที่มีคอลัมน์ category และ amount แล้วคืนยอดจำนวนเต็มแยกตามหมวดหมู่" : "Takes CSV text with category and amount columns, then returns integer totals by category.",
      ["print(native.totals_by_category('category,amount\\nParts,5\\nParts,7'))"]],
  );
  const storageKey = draftKey(mode);
  const [draft, setDraft] = useState(() => restore(readDraft(storageKey), seed));
  const [beforeSample, setBeforeSample] = useState(() => {
    const backup = readDraft(storageKey).beforeSample;
    return backup && typeof backup.source === "string" ? restore(backup, seed) : null;
  });
  const [target, setTarget] = useState<Target | null>();
  const [targetAttempt, setTargetAttempt] = useState(0);
  const source = comparableSource(draft.source);
  const sourceExample = examples.find(([, example]) => source === comparableSource(example.source));
  const selectedExample = examples.findIndex(([, example]) => source === comparableSource(example.source)
    && draft.librarySet === example.librarySet);
  const exampleRequired = !!target?.trialExamplesOnly && !sourceExample;
  const trialUnavailable = guest && target?.guestBuildAvailable === false;
  const libraryLabels: Record<string, string> = {
    [CORE_LIBRARY_SET]: base.rust.coreSet,
    [RAYON_LIBRARY_SET]: base.rust.rayonSet,
    [NUMPY_LIBRARY_SET]: base.rust.numpySet,
    [CSV_LIBRARY_SET]: base.rust.csvSet,
  };
  // Runners that predate language negotiation accept Python only.
  const supported = !!target && (target.languages ?? ["python"]).includes(mode);
  const [job, setJob] = useState<Job | null>(null);
  const resultModule = job?.module ?? draft.name;
  const error = job?.error ?? "";
  const workerUnavailable = job?.errorCode === "worker_unavailable";
  const missingLibrary = rust && [
    [RAYON_LIBRARY_SET, "rayon", base.rust.rayonRequired],
    [NUMPY_LIBRARY_SET, "numpy", base.rust.numpyRequired],
    [CSV_LIBRARY_SET, "csv", base.rust.csvRequired],
  ].find(([library, crate]) => draft.librarySet !== library && new RegExp(
    `(?:unresolved import|cannot find (?:module|crate)|undeclared crate or module|failed to resolve).*\\b${crate}\\b`,
  ).test(error))?.[2];
  const hasComprehensionError = !rust && /GeneratorExp|ListComp|SetComp|DictComp/.test(error);
  const [notice, setNotice] = useState<Notice | null>(null);
  const fileNotice = notice === "invalidFile" || notice === "unreadableFile" ? notice : null;
  const termsLocked = confirmingTerms || terms?.acceptedAt != null;
  const [unacceptedTermsVersion, setUnacceptedTermsVersion] = useState<string | null>(null);
  const termsFeedback = terms?.acceptedAt === null && !confirmingTerms
    ? unacceptedTermsVersion === terms.version ? "termsRequired" : termsError
    : null;
  const [buildHistoryVersion, setBuildHistoryVersion] = useState(0);
  const buildButton = useRef<HTMLButtonElement>(null);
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
  const pendingFile = useRef<File | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  function trackFileRead(file: File | null) {
    pendingFile.current = file;
    setReadingFile(file !== null);
  }
  const busy =
    sending ||
    (!!draft.jobId && (!job || !["failed", "ready"].includes(job.status)));
  useEffect(() => {
    const previous = readDraft(storageKey);
    const now = Date.now();
    const until = previous.source === draft.source && previous.until && previous.until > now
      ? previous.until : now + 86400000;
    const saved = { ...draft, until, beforeSample };
    unsavedDrafts.set(storageKey, saved);
    if (draftStorageAvailable) {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(saved));
        unsavedDrafts.delete(storageKey);
      } catch { /* Keep the in-memory draft when storage is full or blocked. */ }
    }
    const timer = setTimeout(
      () => {
        unsavedDrafts.delete(storageKey);
        if (draftStorageAvailable) {
          try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
        }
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
  }, [targetAttempt]);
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
    // An unfinished file read must not overwrite a newer edit.
    trackFileRead(null);
    setDraft((d) => ({ ...d, ...fields, jobId: "", retryId: "" }));
    setJob(null);
    setNotice(null);
  }
  function replaceDraft(fields: Partial<typeof initial>, reason: "example" | "file") {
    const isExample = examples.some(([, item]) =>
      item.source === draft.source && item.file === draft.file && item.name === draft.name
      && item.librarySet === draft.librarySet && item.wheelVersion === draft.wheelVersion && item.modelName === draft.modelName);
    // Keep the user's draft when the intervening example was left as-is.
    if (!isExample || (reason === "file" && !beforeSample)) setBeforeSample(draft);
    edit(fields);
  }

  function useExample(next: typeof initial) {
    if (draft.source === next.source && draft.file === next.file && draft.name === next.name
        && draft.librarySet === next.librarySet) return;
    replaceDraft(next, "example");
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || busy) return;
    if (file.size > 192 * 1024 || !file.name.toLowerCase().endsWith(rust ? ".rs" : ".py")) {
      trackFileRead(null);
      setNotice("invalidFile");
      return;
    }
    trackFileRead(file);
    if (fileNotice) setNotice(null);
    try {
      const source = await file.text();
      if (pendingFile.current !== file) return;
      if (source === draft.source && file.name === draft.file) {
        trackFileRead(null);
        return;
      }
      replaceDraft({ source, file: file.name }, "file");
    } catch {
      if (pendingFile.current === file) {
        trackFileRead(null);
        setNotice("unreadableFile");
      }
    }
  }
  async function submit(fromSettings: boolean) {
    if (busy || pendingFile.current || !supported || exampleRequired || trialUnavailable || !terms
        || (terms.required !== false && terms.acceptedAt === null)) return;
    if (!draft.source.trim()) {
      setNotice("emptySource");
      return;
    }
    if (fromSettings) buildButton.current?.focus();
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
          source: draft.source, language: mode, librarySet: draft.librarySet ?? CORE_LIBRARY_SET,
          termsVersion: terms.required === false ? undefined : terms.version }),
      });
      if (!r.ok) {
        const error = (await r.json().catch(() => null))?.error;
        const retry = r.status === 429 || error === "source_save_failed" || error === "runner_busy_source_saved";
        if ((r.status === 429 && error === "Too Many Requests") || error === "runner_busy_source_saved") setBuildHistoryVersion(version => version + 1);
        if (r.status >= 500 && !retry && error !== "guest_unavailable") throw Error();
        setDraft((d) => ({ ...d, jobId: "", retryId: retry ? id : "" }));
        if (error === "terms_required") {
          refreshTerms("termsRequired");
          return;
        }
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
    <select id="build-example" aria-label={th ? "โหลดตัวอย่าง" : "Load example"}
      value={selectedExample < 0 ? "" : selectedExample} disabled={busy}
      aria-describedby={target?.trialExamplesOnly ? "example-restriction" : undefined}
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
                      editor.current?.focus();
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
                    {Object.entries(libraryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                {exampleMenu}
              </div>
            )}
            {target?.trialExamplesOnly && <p id="example-restriction" className="example-restriction" aria-live="polite">
              {exampleRequired
                ? (th ? "ร่างนี้ยัง Build บนเว็บไม่ได้ เลือกตัวอย่างด้านบนเพื่อ Build แล้วกดคืนร่างเดิมเพื่อกลับมาแก้ต่อ" : "This draft cannot build on this host. Load an example above to build, then use Restore draft to return to your edits.")
                : (th ? "ตอนนี้เว็บเปิดให้ Build เฉพาะซอร์สตัวอย่าง" : "This host builds built-in examples only.")}
            </p>}
            <a className="review-source" href="#source-code">
              {th ? "ตรวจโค้ดและตั้งค่า" : "Review code and settings"}
            </a>
            {fileNotice && <p role="alert">{text.notices[fileNotice]}</p>}
            <div className="editor">
              <div className="toolbar">
                <strong role="status">
                  <i>{rust ? "rs" : "py"}</i> {readingFile ? (th ? "กำลังอ่านไฟล์…" : "Reading file…") : draft.file}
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
                onChange={openFile}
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
                    id="source-code"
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
                      if (leaveEditor.current && e.key === "Shift") return;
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
                    ? "Tab ย่อหน้า · Shift+Tab ลด · Esc แล้ว Tab หรือ Shift+Tab เพื่อออก"
                    : "Tab indent · Shift+Tab outdent · Esc then Tab or Shift+Tab to leave"}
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
            <form id="build-settings"
              onSubmit={(e) => {
                e.preventDefault();
                submit(e.currentTarget.contains(document.activeElement));
              }}
            >
              <div className="build-setting">
                <label htmlFor="build-module-name">{text.moduleName}</label>
                <input
                  id="build-module-name"
                  required
                  pattern="[a-z]([a-z0-9_]{0,62}[a-z0-9])?"
                  title={text.notices.invalidModule}
                  disabled={busy}
                  value={draft.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </div>
              <div className="build-setting">
                <label htmlFor="build-model-name">{text.modelName}</label>
                <input id="build-model-name" aria-describedby="build-model-name-hint"
                  maxLength={256} disabled={busy} value={draft.modelName} placeholder={draft.name}
                  onChange={(e) => edit({ modelName: e.target.value })} />
                <p id="build-model-name-hint">{text.modelNameHint}</p>
              </div>
              <div className="build-setting">
                <label htmlFor="build-wheel-version">{th ? "เวอร์ชัน wheel" : "Wheel version"}</label>
                <input id="build-wheel-version" required maxLength={64} disabled={busy} value={draft.wheelVersion} placeholder="1.2.0"
                  onChange={event => edit({ wheelVersion: event.target.value })} />
              </div>
            </form>
            <div className="build-action">
              <strong>{rust ? "Rust" : "Python"} · {sourceExample?.[0] ?? (th ? "ร่างของคุณ" : "Your draft")}{rust && ` · ${libraryLabels[draft.librarySet] ?? draft.librarySet}`}</strong>
              <div className="build-target" role="status" aria-label={text.target}>
                {target?.target.replace(/win[-_]amd64/i, "Windows x64")
                  ?? (target === null ? text.notices.runnerUnavailable : text.loadingTarget)}
                {target?.runner && <small> · {target.runner}</small>}
              </div>
              {target === null && <button type="button" onClick={() => {
                setTarget(undefined);
                setTargetAttempt(attempt => attempt + 1);
              }}>{th ? "ลองโหลดข้อมูลเครื่อง Build อีกครั้ง" : "Retry build target"}</button>}
              {job && <p><a href="#build-result">{text.status[job.status]}</a></p>}
              <div className="build-terms">
                <p id="build-terms-note">{th
                  ? "Build สำเร็จหมายถึงสร้างไฟล์ wheel ได้ ผลคำนวณอาจคลาดเคลื่อน ให้ทดสอบไฟล์ด้วยข้อมูลที่ทราบคำตอบก่อนใช้งานจริง"
                  : "A successful build creates a wheel. Calculations can still be wrong. Test the downloaded wheel with known inputs and expected results before use."}</p>
                <a href={`${terms ? `/terms/${terms.version}/` : "/terms/"}${th ? "th/" : ""}`} target="_blank" rel="noopener">
                  {terms?.required === false
                    ? (th ? "อ่านร่างข้อกำหนดการใช้งาน (เปิดแท็บใหม่)" : "Read the draft Terms of Use (opens in a new tab)")
                    : (th ? "อ่านข้อกำหนดการใช้งาน (เปิดแท็บใหม่)" : "Read the Terms of Use (opens in a new tab)")}
                </a>
                {terms?.required === false ? null : terms ? <>
                  <label className="terms-confirmation">
                    <input type="checkbox" form="build-settings" required checked={termsLocked}
                      aria-disabled={termsLocked || undefined} tabIndex={termsLocked ? -1 : undefined}
                      aria-invalid={termsFeedback === "termsRequired" || undefined}
                      aria-describedby={termsFeedback ? "build-terms-note build-terms-error" : "build-terms-note"}
                      onClick={event => { if (termsLocked) event.preventDefault(); }}
                      onInvalid={event => {
                        event.preventDefault();
                        if (event.currentTarget.form?.querySelector(":invalid")) return;
                        setUnacceptedTermsVersion(terms.version);
                        event.currentTarget.focus();
                      }}
                      onChange={() => {
                        setUnacceptedTermsVersion(null);
                        confirmTerms();
                      }} />
                    {th ? "ฉันยอมรับข้อกำหนดการใช้งาน" : "I accept the Terms of Use"}
                  </label>
                  {terms.acceptedAt !== null && <p role="status">{th ? `บันทึกการยอมรับฉบับ ${terms.version} แล้ว` : `Acceptance recorded for ${terms.version}.`}</p>}
                  {confirmingTerms && <p role="status">{th ? "กำลังบันทึกการยอมรับ…" : "Recording acceptance…"}</p>}
                  {termsFeedback && <p id="build-terms-error" role="alert">{text.notices[termsFeedback]}</p>}
                </> : terms === null && termsError === "sessionChanged" ? <p role="alert">{text.notices.sessionChanged}</p>
                : terms === null ? <>
                  <p role="alert">{th ? "ตรวจสถานะข้อกำหนดการใช้งานไม่สำเร็จ" : "Could not check your Terms of Use status."}</p>
                  <button type="button" onClick={() => refreshTerms()}>{th ? "ลองใหม่" : "Retry"}</button>
                </> : <p role="status">{th ? "กำลังตรวจสถานะข้อกำหนด…" : "Checking your terms status…"}</p>}
              </div>
              {target && !supported && <p role="alert">{text.unsupported(rust ? "Rust" : "Python")}</p>}
              {notice && !fileNotice &&
                <p role="alert">{text.notices[notice]}</p>}
              <div className="build-submit">
                {guest && <p id="guest-build-note">
                  {trialUnavailable ? text.notices.guestUnavailable : th
                    ? "ทดลอง Build ได้ 1 ครั้งต่อเบราว์เซอร์และเครือข่าย รวมงานที่เข้าคิวแล้วคอมไพล์ไม่ผ่าน"
                    : "One trial build per browser and network. Queued builds count even if compilation fails."}
                  {" "}<a href="#private-history">{th ? "บัญชีและประวัติ" : "Account and history"}</a>
                </p>}
                <button ref={buildButton} className="primary" type="submit" form="build-settings"
                  aria-describedby={["build-terms-note", guest && "guest-build-note", target?.trialExamplesOnly && "example-restriction"].filter(Boolean).join(" ")}
                  aria-disabled={busy || undefined}
                  disabled={readingFile || !supported || exampleRequired || trialUnavailable || !terms || confirmingTerms}>
                  {busy ? text.busy : `${text.build} →`}
                </button>
              </div>
            </div>
            {job && (
              <section id="build-result" className="result" aria-live="polite">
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
                {job.status === "failed" && (
                  workerUnavailable ? <>
                    <p className="error-summary">{text.notices.runnerUnavailable}</p>
                    <p>{th
                      ? "ร่างยังอยู่ในตัวแก้ไข ลอง Build อีกครั้งเมื่อเครื่องกลับมาออนไลน์"
                      : "Your draft is still in the editor. Try again when the runner is back online."}</p>
                  </> : <>
                    {missingLibrary ? <p>{missingLibrary}</p> : error && <p lang="en" className="error-summary">{error.trim().split(/\r?\n/, 1)[0]}</p>}
                    <p>{th ? "ร่างยังอยู่ในตัวแก้ไข ตรวจสาเหตุแล้วกลับไปแก้ก่อนลอง Build อีกครั้ง" : "Your draft is still in the editor. Review the cause, then edit the source before trying again."}</p>
                    <button onClick={() => job.line ? locate(job.line, job.column || 1) : editor.current?.focus()}>
                      {job.line ? text.position(job.line, job.column || 1) : th ? "กลับไปแก้ซอร์ส" : "Edit source"}
                    </button>
                    {hasComprehensionError ? (
                      <p>
                        {text.comprehension}{" "}
                        <a href="?page=guide&mode=python#loops">{text.loopExample}</a>
                      </p>
                    ) : (
                      <p><a href={"?page=guide&mode=" + mode + "#errors"}>{text.guideHelp} →</a></p>
                    )}
                    {error && <details>
                      <summary>{th ? "รายละเอียดจากคอมไพเลอร์" : "Compiler details"}</summary>
                      <pre lang="en">{error}</pre>
                    </details>}
                  </>
                )}
                {job.status === "ready" && job.filename && (
                  <ol className="build-steps">
                    <li>
                      <h3>{th ? "ดาวน์โหลด wheel" : "Download the wheel"}</h3>
                      <a
                        className="download"
                        download={job.filename}
                        href={"/api/jobs/" + job.id + "/wheel"}
                      >
                        ↓ {job.filename}
                      </a>
                      {job.target && <p>{job.target}</p>}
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
                    </li>
                    <li>
                      <h3>{th ? "ติดตั้งด้วย pip" : "Install with pip"}</h3>
                      <p>{text.install}</p>
                      <CopyCommand language={language} label={th ? "คัดลอกคำสั่งติดตั้ง" : "Copy install command"}
                        command={`python -m pip install --force-reinstall "./${job.filename}"`} />
                      {(job.librarySet ?? draft.librarySet) === NUMPY_LIBRARY_SET && (
                        <details open>
                          <summary>{base.rust.numpyOffline}</summary>
                          <p>{base.rust.numpyPrepare}</p>
                          <CopyCommand language={language} label={th ? "คัดลอกคำสั่งเตรียม wheelhouse" : "Copy wheelhouse download command"}
                            command={`py -3.14 -m pip download --only-binary=:all: --dest wheelhouse "./${job.filename}"`} />
                          <p>{base.rust.numpyInstall}</p>
                          <CopyCommand language={language} label={th ? "คัดลอกคำสั่งติดตั้งออฟไลน์" : "Copy offline install command"}
                            command={`py -3.14 -m pip install --force-reinstall --no-index --find-links=wheelhouse "./wheelhouse/${job.filename}"`} />
                        </details>
                      )}
                    </li>
                    <li>
                      <h3>{th ? "ลอง import จาก Python" : "Try importing from Python"}</h3>
                      <CopyCommand language={language} label={th ? "คัดลอกคำสั่ง import" : "Copy import command"}
                        command={`python -c "import ${resultModule} as native; ${sourceExample?.[3].join("; ") ?? "print(native.__file__)"}"`} />
                      <p>{th
                        ? "ลองเรียกฟังก์ชันด้วยข้อมูลที่ทราบคำตอบ แล้วเทียบผลก่อนนำ wheel ไปใช้กับข้อมูลจริง"
                        : "Call the function with inputs you know the answers for, then compare the results before using the wheel with real data."}</p>
                      {job.usage && !rust && !sourceExample && <details>
                        <summary>{th ? "ตัวอย่างเรียกใช้ใน Python" : "Python usage example"}</summary>
                        <p>{th ? "เปลี่ยนค่าอาร์กิวเมนต์ตัวอย่างให้เหมาะกับโค้ดของคุณ" : "Replace the sample arguments with values appropriate for your code."}</p>
                        <CopyCommand language={language} label={th ? "คัดลอกตัวอย่าง Python" : "Copy Python example"} command={job.usage} />
                      </details>}
                      {rust && sourceExample?.[1] === classSeed && <details>
                        <summary>{th ? "ตัวอย่าง Inspector เพิ่มเติม" : "More Inspector examples"}</summary>
                        <CopyCommand language={language} label={th ? "คัดลอกตัวอย่าง Inspector" : "Copy Inspector example"}
                          command={`from ${resultModule} import Inspector\n\ninspector = Inspector.from_percent(80.0)\nprint(inspector.is_defect(0.9))\ninspector.set_threshold(0.95)\nprint(inspector.is_defect(0.9))\nprint(Inspector.valid_score(0.9))`} />
                      </details>}
                    </li>
                  </ol>
                )}
              </section>
            )}
          </section>
          <div>
            <aside id="guide" className="guide-preview">
              <h2>{text.guideTitle}</h2>
              {sourceExample ? <>
                <h3>{sourceExample[0]}</h3>
                <p>{sourceExample[2]}</p>
                <figure className="source-preview">
                  <figcaption>{th ? "เรียกใช้หลังติดตั้ง wheel" : "Use after installing the wheel"}</figcaption>
                  <pre><code>{`import ${draft.name || sourceExample[1].name} as native\n${sourceExample[3].join("\n")}`}</code></pre>
                </figure>
              </> : <p>{th ? "ดูคู่มือสำหรับไวยากรณ์และไลบรารีที่รองรับ" : "See the guide for supported syntax and libraries."}</p>}
              <p><a href={"?page=guide&mode=" + mode}>{language === "th" ? "อ่านคู่มือฉบับเต็ม" : "Read the full guide"} →</a></p>
            </aside>
            <History
              account={account}
              language={language}
              mode={mode}
              supported={supported}
              draft={draft}
              busy={busy || readingFile}
              buildHistoryVersion={buildHistoryVersion}
              open={(d, value) => {
                if (location.hash === "#private-history") {
                  history.replaceState(null, "", "#source-editor");
                }
                if (value !== mode) {
                  openInMode(d, value);
                  return;
                }
                setBeforeSample(null);
                edit(d);
                editor.current?.focus();
              }}
            />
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
      setDraftScope(account.draftScope, account.sessionScope);
      root.render(<App account={account} />);
    })
    .catch(() => root.render(<App accountUnavailable />));
}
