import type { SourceLanguage as Mode } from "./copy";

export function SourceInk({ source, mode }: { source: string; mode: Mode }) {
  const tokens = mode === "rust"
    ? /(\/\/.*|#\[[^\]\n]+\]|"(?:[^"\\]|\\.)*"|\b(?:fn|let|mut|pub|if|else|return|for|while|in|match|use|struct|impl|Self|self)\b|\b(?:[iu](?:8|16|32|64|128|size)|f32|f64|bool|true|false|\d+)\b)/g
    :
    /(#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|@(?:classmethod|staticmethod)\b|\b(?:class|def|for|if|in|return|else|while|elif|and|or|not|from|import|self|cls|print|sum)\b|\b(?:int|float|str|list|bool|None|True|False|\d+(?:\.\d+)?)\b)/g;
  return source.split(tokens).map((part, i) => {
    if (i % 2 === 0) return part;
    const kind = (mode === "python" ? part.startsWith("#") : part.startsWith("//"))
      ? "comment"
      : /^['"]/.test(part)
        ? "string"
        : /^(?:int|float|str|list|bool|None|True|False|[iuf]\d|usize|isize|true|false|\d)/.test(part)
          ? "value"
          : "keyword";
    return (
      <span className={"token-" + kind} key={i}>
        {part}
      </span>
    );
  });
}

export function CodeSample({ children, mode = "python", className }: {
  children: string; mode?: Mode; className?: string;
}) {
  return <pre className={className}><SourceInk source={children} mode={mode} /></pre>;
}
