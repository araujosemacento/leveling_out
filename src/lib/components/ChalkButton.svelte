<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		type: buttonType = 'button',
		disabled = false,
		size = 'lg',
		class: className = '',
		ariaLabel,
		onclick,
		children
	} = $props<{
		type?: 'button' | 'submit' | 'reset';
		disabled?: boolean;
		size?: 'md' | 'lg';
		class?: string;
		ariaLabel?: string;
		onclick?: (e: MouseEvent) => void;
		children: Snippet;
	}>();

	let sizeClass = $derived(size === 'md' ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl');
</script>

<button
	type={buttonType}
	class="chalk-action chalk-regular min-h-11 min-w-11 px-4 py-2 {sizeClass} disabled:cursor-not-allowed disabled:opacity-40 {className}"
	aria-label={ariaLabel}
	{disabled}
	{onclick}
>
	{@render children()}
</button>
