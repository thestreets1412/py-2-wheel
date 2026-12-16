import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { SourceLanguage as Mode } from "./copy";

export function SourceInk({ source, mode }: { source: string; mode: Mode }) {
	const tokens =
		mode === "rust"
			? /(\/\/.*|#\[[^\]\n]+\]|"(?:[^"\\]|\\.)*"|\br#[A-Za-z_]\w*|\b(?:as|async|await|break|const|continue|crate|dyn|else|enum|extern|fn|for|if|impl|in|let|loop|match|mod|move|mut|pub|ref|return|self|Self|static|struct|super|trait|type|unsafe|use|where|while|abstract|become|box|do|final|macro|override|priv|try|typeof|unsized|virtual|yield)\b|\b(?:[iu](?:8|16|32|64|128|size)|f32|f64|bool|true|false|\d+)\b)/g
			: /(#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|@(?:classmethod|staticmethod)\b|\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b|\b(?:int|float|str|list|bool|None|True|False|\d+(?:\.\d+)?)\b)/g;
	let offset = 0;
	return source.split(tokens).map((part, i) => {
		const start = offset;
		offset += part.length;
		if (i % 2 === 0 || (mode === "rust" && part.startsWith("r#"))) return part;
		const kind = (
			mode === "python"
				? part.startsWith("#")
				: part.startsWith("//")
		)
			? "comment"
			: /^['"]/.test(part)
				? "string"
				: /^(?:int|float|str|list|bool|None|True|False|[iuf]\d|usize|isize|true|false|\d)/.test(
							part,
						)
					? "value"
					: "keyword";
		return (
			<span className={"token-" + kind} key={start}>
				{part}
			</span>
		);
	});
}

export function GuideBlock({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	const ref = useRef<HTMLPreElement>(null);
	const [label, setLabel] = useState<string>();
	useLayoutEffect(() => {
		if (!ref.current) return;
		function measure() {
			const block = ref.current;
			if (!block) return;
			const overflow =
				block.scrollWidth > block.clientWidth ||
				block.scrollHeight > block.clientHeight;
			const heading = block.closest("section")?.querySelector("h2");
			setLabel(overflow ? heading?.textContent?.trim() : undefined);
		}
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(ref.current);
		document.fonts.addEventListener("loadingdone", measure);
		return () => {
			observer.disconnect();
			document.fonts.removeEventListener("loadingdone", measure);
		};
	});
	return (
		<pre
			ref={ref}
			className={className}
			tabIndex={label ? 0 : undefined}
			role={label ? "group" : undefined}
			aria-label={label}
		>
			{children}
		</pre>
	);
}

export function CodeSample({
	children,
	mode = "python",
	className,
}: {
	children: string;
	mode?: Mode;
	className?: string;
}) {
	return (
		<GuideBlock className={className}>
			<SourceInk source={children} mode={mode} />
		</GuideBlock>
	);
}
