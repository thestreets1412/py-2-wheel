// Older runners return only "Bad Request". The input pattern checks syntax,
// so only the reserved names from py2wheel.config.module_name need a fallback.
const reservedNames = new Set([
	"and",
	"as",
	"assert",
	"async",
	"await",
	"break",
	"class",
	"continue",
	"def",
	"del",
	"elif",
	"else",
	"except",
	"finally",
	"for",
	"from",
	"global",
	"if",
	"import",
	"in",
	"is",
	"lambda",
	"nonlocal",
	"not",
	"or",
	"pass",
	"raise",
	"return",
	"try",
	"while",
	"with",
	"yield",
	"con",
	"prn",
	"aux",
	"nul",
	"deps",
	"examples",
	"build",
	"incremental",
]);

export function draftErrorCode(
	status: number,
	response: { error?: string; field?: string } | null,
	name: unknown,
) {
	if (status === 400) {
		if (response?.field === "module") return "invalid_module";
		if (
			response?.error === "Bad Request" &&
			response.field === undefined &&
			typeof name === "string" &&
			(reservedNames.has(name) || /^(com|lpt)[0-9]$/.test(name))
		)
			return "invalid_module";
	}
	return response?.error ?? String(status);
}
