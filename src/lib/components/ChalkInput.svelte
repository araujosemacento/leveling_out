<script lang="ts">
	import ActionTip from './ActionTip.svelte';

	let {
		id,
		label,
		placeholder,
		tipText,
		tipLabel,
		value = $bindable(''),
		maxlength,
		disabled = false,
		hasError = false,
		describedBy,
		oninput
	} = $props<{
		id: string;
		label: string;
		placeholder: string;
		tipText: string;
		tipLabel: string;
		value: string;
		maxlength?: number;
		disabled?: boolean;
		hasError?: boolean;
		describedBy?: string;
		oninput?: (e: Event) => void;
	}>();

	let isFocused = $state(false);
	let dustKey = $state(0);

	function handleInputEvent(e: Event) {
		dustKey += 1;
		oninput?.(e);
	}
</script>

<div
	class="relative flex w-full items-center border-b-2 transition-colors focus-within:border-chalk {hasError
		? 'border-chalk-danger'
		: 'border-chalk-line'}"
>
	{#if dustKey > 0}
		{#key dustKey}
			<span class="chalk-input-dust pointer-events-none absolute inset-0" aria-hidden="true"></span>
		{/key}
	{/if}
	<label for={id} class="sr-only">{label}</label>

	<input
		{id}
		type="text"
		bind:value
		{maxlength}
		{disabled}
		autocomplete="off"
		spellcheck="false"
		placeholder=""
		aria-invalid={hasError ? 'true' : undefined}
		aria-describedby={describedBy || undefined}
		onfocus={() => (isFocused = true)}
		onblur={() => (isFocused = false)}
		oninput={handleInputEvent}
		class="min-h-12 w-full bg-transparent px-9 py-2 text-center font-body text-xl tracking-wide text-chalk focus:outline-none disabled:opacity-50 sm:px-12 sm:text-3xl {value
			? 'caret-chalk'
			: 'caret-transparent'}"
	/>

	{#if !value}
		<span
			aria-hidden="true"
			class="pointer-events-none absolute inset-0 flex items-center justify-center px-9 sm:px-12"
		>
			<span
				class="inline-flex items-center gap-0.5 font-body text-xl tracking-wide text-chalk-faint sm:text-3xl"
			>
				<span>{placeholder}</span>
				<span
					class="inline-block h-6 w-0.5 bg-chalk sm:h-8 {isFocused ? 'chalk-caret' : 'opacity-45'}"
				></span>
			</span>
		</span>
	{/if}

	<div class="absolute right-0 flex items-center">
		<ActionTip text={tipText} label={tipLabel} />
	</div>
</div>
