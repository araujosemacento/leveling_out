<script lang="ts">
	import ActionTip from './ActionTip.svelte';
	import ChalkButton from './ChalkButton.svelte';
	import PptHandIcon from './PptHandIcon.svelte';
	import { teamBgClass, teamTextClass } from './scale-geometry';
	import type { SpectrumPickerProjection } from '$lib/engine/render/projections';
	import type { SpectrumCard } from '$lib/engine/types';

	interface Props {
		picker: SpectrumPickerProjection | null;
		partnerName?: string;
		isHost?: boolean;
		onPreSelect: (cartaId: string) => void;
		onVote: (cartaId: string) => void;
		onConfirm: (cartaId: string) => void;
		onAbortMatch?: () => void;
	}

	let {
		picker,
		partnerName = 'Parceiro',
		isHost = false,
		onPreSelect,
		onVote,
		onConfirm,
		onAbortMatch
	}: Props = $props();

	let isConfirming = $state(false);
	let cartas = $derived(picker?.cartas ?? []);
	let cartaAtivaId = $derived(
		picker?.cartaSelecionadaId ?? picker?.votoParceiroCartaId ?? cartas[0]?.id ?? null
	);
	let isInteractive = $derived(Boolean(picker?.souLider || picker?.souParceiroVotante));
	let activeTeamText = $derived(teamTextClass(picker?.equipeAtiva));
	let activeTeamBg = $derived(teamBgClass(picker?.equipeAtiva));

	function handleCardClick(cartaId: string) {
		if (picker?.souLider) {
			onPreSelect(cartaId);
		} else if (picker?.souParceiroVotante) {
			onVote(cartaId);
		}
	}

	function handleConfirm() {
		if (!picker?.podeConfirmar || !cartaAtivaId || isConfirming) return;
		isConfirming = true;
		onConfirm(cartaAtivaId);
		setTimeout(() => (isConfirming = false), 1000);
	}
</script>

{#snippet optionBody(
	carta: SpectrumCard,
	index: number,
	isSelected: boolean,
	hasPartnerVote: boolean
)}
	<div class="flex w-full flex-col items-center gap-3">
		<div
			class="flex h-10 items-center justify-center gap-2 transition-opacity duration-150 {activeTeamText} {index ===
			1
				? 'order-last md:order-first'
				: ''} {hasPartnerVote ? 'opacity-100' : 'invisible opacity-0'}"
			aria-hidden={!hasPartnerVote}
		>
			<PptHandIcon variant="papel" size="sm" upright />
			<span class="font-body text-xs">{partnerName}</span>
			{#if hasPartnerVote}
				<span class="sr-only">votou na Opção {index + 1}</span>
			{/if}
		</div>

		<span
			class="chalk-regular font-sub text-xl sm:text-2xl {isSelected
				? activeTeamText
				: 'text-chalk-muted'}"
		>
			Opção {index + 1}
		</span>

		<div class="chalk-regular flex w-full items-center" aria-hidden="true">
			<span class="h-4 w-0.5 {isSelected ? activeTeamBg : 'bg-chalk-line/65'}"></span>
			<span class="h-0.5 flex-1 {isSelected ? activeTeamBg : 'bg-chalk-line/65'}"></span>
			<span class="h-4 w-0.5 {isSelected ? activeTeamBg : 'bg-chalk-line/65'}"></span>
		</div>

		<div class="flex w-full items-start justify-between gap-4 font-body text-base sm:text-xl">
			<span class="text-left {isSelected ? activeTeamText : 'text-chalk-muted'}">
				{carta.left || carta.esquerda}
			</span>
			<span class="text-right {isSelected ? activeTeamText : 'text-chalk-muted'}">
				{carta.right || carta.direita}
			</span>
		</div>

		<p class="min-h-5 font-body text-xs text-chalk-muted sm:text-sm">
			{carta.categoria ?? ''}
		</p>

		<span class="relative inline-flex h-0.5 w-32 {activeTeamText}" aria-hidden="true">
			<span
				class="h-full w-full origin-left bg-current transition-transform duration-200 {isSelected
					? 'scale-x-100'
					: 'scale-x-0 group-hover:scale-x-75'}"
			></span>
			{#if isSelected}
				<span class="chalk-line-dust pointer-events-none absolute inset-0"></span>
			{:else}
				<span class="chalk-line-hover-dust pointer-events-none absolute inset-y-0 left-0 w-3/4"
				></span>
			{/if}
		</span>
	</div>
{/snippet}

<section
	class="flex w-full flex-1 flex-col items-center justify-center gap-8 sm:gap-10"
	aria-label="Escolha de Espectro"
>
	{#if cartas.length === 0}
		<p class="font-body text-base text-chalk-muted">Carregando opções de espectro...</p>
	{:else}
		<div
			class="grid w-full max-w-4xl grid-cols-1 items-center gap-4 md:grid-cols-[1fr_auto_1fr] md:gap-8"
		>
			{#each cartas.slice(0, 2) as carta, index (carta.id)}
				{@const isSelected = cartaAtivaId === carta.id}
				{@const hasPartnerVote = picker?.votoParceiroCartaId === carta.id}

				{#if index === 1}
					<div
						class="pointer-events-none flex w-full items-center justify-center gap-3 select-none md:w-12 md:flex-col"
						aria-hidden="true"
					>
						<span
							class="chalk-thin -m-1.5 box-content h-[3px] w-20 shrink-0 bg-chalk-line/75 bg-clip-content p-1.5 sm:w-28 md:h-20 md:w-[3px]"
						></span>
						<span class="font-sub text-lg leading-none text-chalk-muted">x</span>
						<span
							class="chalk-thin -m-1.5 box-content h-[3px] w-20 shrink-0 bg-chalk-line/75 bg-clip-content p-1.5 sm:w-28 md:h-20 md:w-[3px]"
						></span>
					</div>
				{/if}

				{#if isInteractive}
					<button
						type="button"
						class="group flex min-h-11 w-full min-w-11 cursor-pointer flex-col items-center gap-3 px-2 py-3 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-chalk/80"
						aria-pressed={picker?.souLider ? isSelected : hasPartnerVote}
						aria-label="Opção {index + 1}: {carta.left || carta.esquerda} ou {carta.right ||
							carta.direita}"
						onclick={() => handleCardClick(carta.id)}
					>
						{@render optionBody(carta, index, isSelected, hasPartnerVote)}
					</button>
				{:else}
					<div class="flex w-full flex-col items-center gap-3 px-2 py-3 text-center">
						{@render optionBody(carta, index, isSelected, hasPartnerVote)}
					</div>
				{/if}
			{/each}
		</div>
	{/if}

	<div class="flex flex-col items-center gap-5 text-center">
		<div class="flex flex-wrap items-center justify-center gap-1">
			<p role="status" aria-live="polite" class="font-body text-base text-chalk-muted">
				{picker?.statusMensagem || 'Carregando opções de espectro...'}
			</p>
			{#if picker?.statusDica}
				<ActionTip text={picker.statusDica} label="Dica sobre a escolha do tema" align="center" />
			{/if}
		</div>

		{#if picker?.souLider}
			<ChalkButton
				type="button"
				size="lg"
				class="min-w-48"
				disabled={!picker.podeConfirmar || !cartaAtivaId || isConfirming}
				onclick={handleConfirm}
			>
				{isConfirming ? 'Confirmando...' : 'Confirmar'}
			</ChalkButton>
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
	</div>
</section>
