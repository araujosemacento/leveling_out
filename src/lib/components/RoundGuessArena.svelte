<script lang="ts">
	import { onDestroy } from 'svelte';
	import ChalkButton from './ChalkButton.svelte';
	import ChalkScale from './ChalkScale.svelte';
	import SpectrumVisualBar from './SpectrumVisualBar.svelte';
	import { teamTextClass } from './scale-geometry';
	import type { ScaleRoundProjection } from '$lib/engine/render/projections';
	import type { ScalePreviewPayload } from '$lib/engine/types';

	interface Props {
		proj: ScaleRoundProjection;
		isHost?: boolean;
		onScaleChange: (payload: ScalePreviewPayload) => void;
		onConfirmGuess: () => void;
		onAbortMatch?: () => void;
	}

	let { proj, isHost = false, onScaleChange, onConfirmGuess, onAbortMatch }: Props = $props();

	let isTouchMode = $state(false);
	let isConfirming = $state(false);
	let confirmTimer: ReturnType<typeof setTimeout> | null = null;
	let lastRoundNum: number | null = null;

	function clearConfirmTimer() {
		if (confirmTimer) {
			clearTimeout(confirmTimer);
			confirmTimer = null;
		}
	}

	$effect(() => {
		const num = proj.numeroRodada;
		if (lastRoundNum !== null && num !== lastRoundNum) {
			isConfirming = false;
			clearConfirmTimer();
		}
		lastRoundNum = num;
	});

	onDestroy(clearConfirmTimer);

	function handleClearPan() {
		if (!proj.podeManipularBalanca || isConfirming) return;
		onScaleChange({
			posicao: 50,
			areaPx2: 0,
			lado: 'none',
			modo: proj.palpiteModo,
			desenho: ''
		});
	}

	function handleConfirm() {
		if (!proj.podeManipularBalanca || isConfirming) return;
		isConfirming = true;
		onConfirmGuess();
		clearConfirmTimer();
		confirmTimer = setTimeout(() => {
			confirmTimer = null;
			isConfirming = false;
		}, 1000);
	}
</script>

<section
	class="flex w-full flex-1 flex-col items-center justify-center gap-3 text-center sm:gap-4"
	aria-label="Fase de Palpite"
>
	<div class="flex flex-col items-center gap-1">
		<p class="font-sub text-sm text-chalk-muted sm:text-base">
			<span class={teamTextClass(proj.equipeAtiva)}>Equipe {proj.equipeAtivaNome}</span> : {proj.palpiteiroNome}
		</p>
		<h2 class="chalk-regular font-title text-2xl break-words text-chalk sm:text-3xl">
			Dica: "{proj.dica ?? ''}"
		</h2>
	</div>

	<div class="relative flex w-full max-w-[min(24rem,44dvh)] flex-col items-center">
		{#if proj.podeManipularBalanca}
			<button
				type="button"
				class="group absolute top-0 right-0 z-20 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80 disabled:cursor-not-allowed disabled:opacity-30"
				aria-label="Limpar prato"
				disabled={isConfirming || proj.palpiteLado === 'none'}
				onclick={handleClearPan}
			>
				<svg
					width="22"
					height="22"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="square"
					stroke-miterlimit="3.5"
					aria-hidden="true"
				>
					<path
						d="M2.524 9.464L14.74 5.018l2.736 7.518L5.26 16.982Zm1.71 4.699L16.45 9.717M15.5 19.5h.01M19 19h.01m.49-3.25h.01"
					/>
				</svg>
				<span
					role="tooltip"
					class="pointer-events-none absolute right-0 bottom-full mb-1 rounded-sm border border-chalk-line/85 bg-board-elevated px-2.5 py-1 font-body text-xs whitespace-nowrap text-chalk opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 group-disabled:hidden"
				>
					Limpar prato
				</span>
			</button>
		{/if}

		<ChalkScale
			mode={proj.podeManipularBalanca ? 'guess' : 'readonly'}
			team={proj.equipeAtiva}
			palpiteAreaPct={proj.palpiteAreaPct}
			palpiteLado={proj.palpiteLado}
			palpiteModo={proj.palpiteModo}
			palpiteDesenho={proj.palpiteDesenho}
			disabled={isConfirming}
			bind:isTouchMode
			{onScaleChange}
		/>
	</div>

	{#if proj.podeManipularBalanca}
		<p class="font-body text-xs text-chalk-muted sm:text-sm">
			{isTouchMode
				? 'Toque em um prato e arraste para cima ou para baixo'
				: 'Botão esquerdo desenha / Botão direito apaga'}
		</p>
	{/if}

	<SpectrumVisualBar
		poloEsquerdo={proj.poloEsquerdo}
		poloDireito={proj.poloDireito}
		markerPct={proj.palpiteAreaPct}
	/>

	{#if proj.podeManipularBalanca}
		<div class="flex items-center justify-center">
			<ChalkButton
				type="button"
				size="lg"
				class="min-w-52"
				disabled={isConfirming}
				onclick={handleConfirm}
			>
				{isConfirming ? 'Confirmando...' : 'Confirmar palpite'}
			</ChalkButton>
		</div>
	{:else}
		<p role="status" aria-live="polite" class="font-body text-base text-chalk-muted">
			{proj.palpiteiroNome} está calibrando a balança...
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
