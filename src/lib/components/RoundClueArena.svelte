<script lang="ts">
	import { onDestroy } from 'svelte';
	import ChalkButton from './ChalkButton.svelte';
	import ChalkInput from './ChalkInput.svelte';
	import ChalkScale from './ChalkScale.svelte';
	import SpectrumVisualBar from './SpectrumVisualBar.svelte';
	import { teamTextClass } from './scale-geometry';
	import { sanitizeClue } from '$lib/engine/input/sanitize';
	import type { ScaleRoundProjection } from '$lib/engine/render/projections';

	interface Props {
		proj: ScaleRoundProjection;
		isHost?: boolean;
		onSubmitClue: (dica: string) => void;
		onAbortMatch?: () => void;
	}

	let { proj, isHost = false, onSubmitClue, onAbortMatch }: Props = $props();

	let rawClue = $state('');
	let hasInteracted = $state(false);
	let isSubmitting = $state(false);
	let submitTimer: ReturnType<typeof setTimeout> | null = null;
	let lastRoundKey = '';

	function clearSubmitTimer() {
		if (submitTimer) {
			clearTimeout(submitTimer);
			submitTimer = null;
		}
	}

	$effect(() => {
		const roundKey = `${proj.numeroRodada}:${proj.poloEsquerdo}:${proj.poloDireito}`;
		if (lastRoundKey && roundKey !== lastRoundKey) {
			rawClue = '';
			hasInteracted = false;
			isSubmitting = false;
			clearSubmitTimer();
		}
		lastRoundKey = roundKey;
	});

	onDestroy(clearSubmitTimer);

	let sanitizedClue = $derived(sanitizeClue(rawClue));
	let isClueValid = $derived(sanitizedClue.length > 0);
	let clueError = $derived(
		hasInteracted && !isClueValid ? 'Digite uma dica válida para continuar.' : ''
	);

	function handleInput() {
		hasInteracted = true;
	}

	function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		hasInteracted = true;
		if (!isClueValid || isSubmitting) return;
		isSubmitting = true;
		onSubmitClue(sanitizedClue);
		clearSubmitTimer();
		submitTimer = setTimeout(() => {
			submitTimer = null;
			isSubmitting = false;
		}, 1000);
	}
</script>

<section
	class="flex w-full flex-1 flex-col items-center justify-center gap-3 text-center sm:gap-4"
	aria-label="Fase de Dica"
>
	<p class="chalk-thin font-sub text-lg text-chalk-muted sm:text-xl">
		<span class={teamTextClass(proj.equipeAtiva)}>Equipe {proj.equipeAtivaNome}</span> : {proj.codificadorNome}
	</p>

	{#if proj.podeDigitarDica}
		<ChalkScale
			mode="clue"
			team={proj.equipeAtiva}
			targetLado={proj.metaLado}
			targetHeightPx={proj.metaHeightPx}
		/>

		<SpectrumVisualBar
			poloEsquerdo={proj.poloEsquerdo}
			poloDireito={proj.poloDireito}
			markerPct={proj.metaAreaPct}
		/>

		<form onsubmit={handleSubmit} class="flex w-full max-w-md flex-col items-center gap-3">
			<ChalkInput
				id="clue-input"
				label="Dica"
				placeholder="Dica"
				tipText="Digite uma pista associativa sem revelar números ou polos"
				tipLabel="Dica sobre como escrever a pista"
				bind:value={rawClue}
				maxlength={60}
				disabled={isSubmitting}
				hasError={Boolean(clueError)}
				describedBy={clueError ? 'clue-error' : undefined}
				oninput={handleInput}
			/>

			<p
				id="clue-error"
				role="alert"
				aria-live="assertive"
				class="min-h-5 font-body text-sm text-chalk-danger transition-opacity duration-150 {clueError
					? 'opacity-100'
					: 'opacity-0'}"
			>
				{clueError}
			</p>

			<ChalkButton type="submit" size="lg" class="min-w-44" disabled={!isClueValid || isSubmitting}>
				{isSubmitting ? 'Enviando...' : 'Enviar dica'}
			</ChalkButton>
		</form>
	{:else}
		<ChalkScale mode="readonly" team={proj.equipeAtiva} />

		<SpectrumVisualBar
			poloEsquerdo={proj.poloEsquerdo}
			poloDireito={proj.poloDireito}
			markerPct={null}
		/>

		<p role="status" aria-live="polite" class="font-body text-base text-chalk-muted">
			Aguardando o Codificador enviar a dica...
		</p>
	{/if}

	{#if isHost && onAbortMatch}
		<button
			type="button"
			class="min-h-11 min-w-11 cursor-pointer px-3 font-body text-xs text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
			onclick={onAbortMatch}
		>
			Voltar ao Lobby
		</button>
	{/if}
</section>
