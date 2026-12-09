<script lang="ts">
	let {
		text,
		label,
		align = 'right'
	} = $props<{
		text: string;
		label: string;
		align?: 'right' | 'center';
	}>();

	const rawId = $props.id();
	const tipId = `action-tip-${rawId}`;
	let containerEl = $state<HTMLDivElement | null>(null);
	let isHovered = $state(false);
	let isKeyboardFocused = $state(false);
	let isPinned = $state(false);
	let isOpen = $derived(isPinned || isHovered || isKeyboardFocused);

	function closeAll() {
		isPinned = false;
		isHovered = false;
		isKeyboardFocused = false;
	}

	function handlePointerEnter(e: PointerEvent) {
		if (e.pointerType === 'mouse') {
			isHovered = true;
		}
	}

	function handlePointerLeave(e: PointerEvent) {
		if (e.pointerType === 'mouse') {
			isHovered = false;
		}
	}

	function handleFocus(e: FocusEvent) {
		const target = e.currentTarget as HTMLElement | null;
		if (target?.matches(':focus-visible')) {
			isKeyboardFocused = true;
		}
	}

	function handleBlur() {
		isKeyboardFocused = false;
	}

	function handleToggle() {
		if (isPinned) {
			closeAll();
		} else {
			isPinned = true;
		}
	}

	$effect(() => {
		if (!isOpen) return;

		function onKeyDown(e: KeyboardEvent) {
			if (e.key === 'Escape') {
				e.stopPropagation();
				closeAll();
			}
		}

		function onPointerDown(e: PointerEvent) {
			const target = e.target as Node | null;
			if (containerEl && target && !containerEl.contains(target)) {
				closeAll();
			}
		}

		document.addEventListener('keydown', onKeyDown);
		document.addEventListener('pointerdown', onPointerDown);

		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.removeEventListener('pointerdown', onPointerDown);
		};
	});
</script>

<div
	bind:this={containerEl}
	role="group"
	class="relative inline-flex"
	onpointerenter={handlePointerEnter}
	onpointerleave={handlePointerLeave}
>
	<button
		type="button"
		class="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center text-chalk/85 transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
		aria-label={label}
		aria-expanded={isOpen}
		aria-describedby={isOpen ? tipId : undefined}
		onclick={handleToggle}
		onfocus={handleFocus}
		onblur={handleBlur}
	>
		<svg
			width="22"
			height="22"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.9"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="9.5" />
			<path d="M9.6 9.3a2.6 2.6 0 0 1 4.9.9c0 1.7-2.5 2.2-2.5 3.8" />
			<path d="M12 17.2v.2" />
		</svg>
	</button>

	{#if isOpen}
		<div
			class="absolute bottom-full z-30 w-64 max-w-[calc(100vw-3rem)] pb-2 {align === 'center'
				? 'left-1/2 -translate-x-1/2'
				: 'right-0'}"
		>
			<div
				id={tipId}
				role="tooltip"
				class="rounded-sm border border-chalk-line/85 bg-board-elevated px-3 py-2 text-left font-body text-sm leading-snug text-chalk shadow-lg"
			>
				{text}
			</div>
		</div>
	{/if}
</div>
