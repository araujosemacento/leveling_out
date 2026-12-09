<script lang="ts">
	import type { Snippet } from 'svelte';

	let { isOpen, labelledBy, onClose, children } = $props<{
		isOpen: boolean;
		labelledBy: string;
		onClose?: () => void;
		children: Snippet;
	}>();

	let dialogEl = $state<HTMLDivElement | null>(null);

	function getFocusableElements(root: HTMLElement): HTMLElement[] {
		const selector =
			'input:not([disabled]), button:not([disabled]), a[href], select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
		return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
			(el) => el.offsetParent !== null || el === document.activeElement
		);
	}

	$effect(() => {
		if (!isOpen) return;

		const previousActive = document.activeElement as HTMLElement | null;

		queueMicrotask(() => {
			if (!dialogEl) return;
			const focusables = getFocusableElements(dialogEl);
			if (focusables.length > 0) {
				focusables[0].focus();
			} else {
				dialogEl.focus();
			}
		});

		function onKeyDown(e: KeyboardEvent) {
			if (e.key === 'Escape' && onClose) {
				e.preventDefault();
				onClose();
				return;
			}
			if (e.key !== 'Tab' || !dialogEl) return;
			const focusables = getFocusableElements(dialogEl);
			if (focusables.length === 0) {
				e.preventDefault();
				dialogEl.focus();
				return;
			}
			const first = focusables[0];
			const last = focusables[focusables.length - 1];
			if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogEl)) {
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && document.activeElement === last) {
				e.preventDefault();
				first.focus();
			}
		}

		document.addEventListener('keydown', onKeyDown);

		return () => {
			document.removeEventListener('keydown', onKeyDown);
			if (previousActive?.isConnected) {
				previousActive.focus();
			}
		};
	});
</script>

{#if isOpen}
	<div
		class="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-board-overlay p-4 backdrop-blur-sm motion-reduce:backdrop-blur-none sm:backdrop-blur-md"
	>
		<div
			bind:this={dialogEl}
			role="dialog"
			aria-modal="true"
			aria-labelledby={labelledBy}
			tabindex="-1"
			class="chalkboard-frame chalkboard-surface my-auto flex w-full max-w-lg flex-col items-center gap-5 px-4 py-7 text-center focus:outline-none sm:gap-6 sm:px-10 sm:py-10"
		>
			{@render children()}
		</div>
	</div>
{/if}
