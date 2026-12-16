import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

export function DraftConfirmation({
	title,
	children,
	cancelLabel,
	confirmLabel,
	onCancel,
	onConfirm,
	returnFocus,
}: {
	title: string;
	children: ReactNode;
	cancelLabel: string;
	confirmLabel: string;
	onCancel: () => void;
	onConfirm: () => void;
	returnFocus?: HTMLElement | null;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const cancelButton = useRef<HTMLButtonElement>(null);
	const titleId = useId();
	const descriptionId = useId();
	useLayoutEffect(() => {
		const element = dialog.current;
		element?.showModal();
		cancelButton.current?.focus();
		return () => {
			if (element?.open) element.close();
		};
	}, []);
	function close(cancelled: boolean) {
		dialog.current?.close();
		if (cancelled) {
			returnFocus?.focus();
			onCancel();
		} else onConfirm();
	}
	return (
		<dialog
			ref={dialog}
			className="draft-confirmation"
			aria-labelledby={titleId}
			aria-describedby={descriptionId}
			onCancel={(event) => {
				event.preventDefault();
				close(true);
			}}
		>
			<h2 id={titleId}>{title}</h2>
			<div id={descriptionId}>{children}</div>
			<div className="draft-confirmation-actions">
				<button type="button" ref={cancelButton} onClick={() => close(true)}>
					{cancelLabel}
				</button>
				<button type="button" onClick={() => close(false)}>
					{confirmLabel}
				</button>
			</div>
		</dialog>
	);
}
