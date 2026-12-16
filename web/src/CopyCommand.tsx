import { useId, useState } from "react";
import type { Language } from "./copy";

export function CopyCommand({
	command,
	language,
	label,
}: {
	command: string;
	language: Language;
	label: string;
}) {
	const [feedback, setFeedback] = useState<{
		command: string;
		copied: boolean;
	} | null>(null);
	const [wrap, setWrap] = useState(false);
	const commandId = useId();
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
			<div className="copy-command-actions">
				<button type="button" onClick={copy}>
					{label}
				</button>
				<button
					type="button"
					aria-controls={commandId}
					aria-pressed={wrap}
					onClick={() => setWrap((current) => !current)}
				>
					{th ? "ตัดบรรทัด" : "Wrap lines"}
				</button>
			</div>
			<pre
				id={commandId}
				role="group"
				aria-label={th ? "คำสั่ง" : "Commands"}
				className={wrap ? "command-wrapped" : undefined}
				tabIndex={wrap ? undefined : 0}
			>
				<code>{command}</code>
			</pre>
			<span role="status">
				{feedback?.command === command &&
					(feedback.copied
						? th
							? "คัดลอกแล้ว"
							: "Copied"
						: th
							? "คัดลอกอัตโนมัติไม่ได้ เลือกข้อความแล้วคัดลอกได้เลย"
							: "Clipboard unavailable. Select the text to copy it.")}
			</span>
		</div>
	);
}
