import { useLayoutEffect, useState } from "react";
import type { Language } from "./copy";

export function ThemeSwitch({ language }: { language: Language }) {
	const [dark, setDark] = useState(
		() => document.documentElement.dataset.theme !== "light",
	);
	const label = language === "th" ? "ธีมมืด" : "Dark theme";

	useLayoutEffect(() => {
		const root = document.documentElement;
		root.dataset.theme = dark ? "dark" : "light";
		document
			.querySelector('meta[name="theme-color"]')
			?.setAttribute(
				"content",
				getComputedStyle(root).getPropertyValue("--canvas").trim(),
			);
	}, [dark]);

	function toggle() {
		const next = !dark;
		setDark(next);
		try {
			localStorage.setItem("rustpy2wheel-theme", next ? "dark" : "light");
		} catch {
			/* The switch still works for this visit. */
		}
	}

	return (
		<button
			type="button"
			className="theme-switch"
			role="switch"
			aria-label={label}
			aria-checked={dark}
			title={label}
			onClick={toggle}
		>
			<span className="theme-track" aria-hidden="true">
				<svg
					aria-hidden="true"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.7"
					strokeLinecap="round"
				>
					<circle cx="12" cy="12" r="4" />
					<path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
				</svg>
				<svg
					aria-hidden="true"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.7"
					strokeLinejoin="round"
				>
					<path d="M20.5 14.1A9 9 0 0 1 9.9 3.5 9 9 0 1 0 20.5 14.1Z" />
				</svg>
			</span>
		</button>
	);
}
