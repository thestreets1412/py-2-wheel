const WIDTH = 4;

export function indent(
  source: string,
  start: number,
  end: number,
  outdent: boolean,
) {
  const first = source.slice(0, start).lastIndexOf("\n") + 1;
  if (!outdent && start === end) {
    const spaces = " ".repeat(WIDTH - ((start - first) % WIDTH));
    return {
      from: start,
      to: end,
      text: spaces,
      start: start + spaces.length,
      end: start + spaces.length,
    };
  }
  // Exclude a trailing line if the selection ends just before its first character.
  const stop = end > start && source[end - 1] === "\n" ? end - 1 : end;
  const newline = source.indexOf("\n", stop);
  const to = newline < 0 ? source.length : newline;
  let offset = first,
    nextStart = start,
    nextEnd = end;
  const text = source
    .slice(first, to)
    .split("\n")
    .map((line) => {
      const removed = outdent
        ? (line.match(/^(?: {1,4}|\t)/)?.[0].length ?? 0)
        : 0;
      const shift = (point: number) =>
        outdent ? -Math.min(removed, Math.max(0, point - offset)) : WIDTH;
      if (start >= offset) nextStart += shift(start);
      if (end >= offset) nextEnd += shift(end);
      offset += line.length + 1;
      return outdent ? line.slice(removed) : " ".repeat(WIDTH) + line;
    })
    .join("\n");
  return { from: first, to, text, start: nextStart, end: nextEnd };
}
