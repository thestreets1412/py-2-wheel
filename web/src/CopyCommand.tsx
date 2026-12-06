import { useState } from "react";
import type { Language } from "./copy";

export function CopyCommand({ command, language, label }: {
  command: string;
  language: Language;
  label: string;
}) {
  const [feedback, setFeedback] = useState<{ command: string; copied: boolean } | null>(null);
  const th = language === "th";

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setFeedback({ command, copied: true });
    } catch {
      setFeedback({ command, copied: false });
    }
  }

  return (
    <div className="copy-command">
      <pre><code>{command}</code></pre>
      <button type="button" aria-label={label} onClick={copy}>{th ? "คัดลอก" : "Copy"}</button>
      <span role="status">{feedback?.command === command && (feedback.copied
        ? (th ? "คัดลอกแล้ว" : "Copied")
        : (th ? "คัดลอกอัตโนมัติไม่ได้ เลือกข้อความแล้วคัดลอกได้เลย" : "Clipboard unavailable. Select the text to copy it."))}</span>
    </div>
  );
}
