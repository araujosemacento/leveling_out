<script lang="ts">
	import PptHandIcon from './PptHandIcon.svelte';
	import { teamBorderClass, teamTextClass } from './scale-geometry';
	import type { PptProjection } from '$lib/engine/render/projections';
	import type { PptMove, TeamId } from '$lib/engine/types';

	interface Props {
		ppt: PptProjection | null;
		isHost?: boolean;
		onSelectMove: (move: PptMove) => void;
		onAbortMatch?: () => void;
	}

	let { ppt, isHost = false, onSelectMove, onAbortMatch }: Props = $props();

	const MOVES: Array<{ id: PptMove; label: string }> = [
		{ id: 'pedra', label: 'Pedra' },
		{ id: 'papel', label: 'Papel' },
		{ id: 'tesoura', label: 'Tesoura' }
	];

	const MOVE_LABELS: Record<PptMove, string> = {
		pedra: 'Pedra',
		papel: 'Papel',
		tesoura: 'Tesoura'
	};

	let contagemSegundos = $state<number | null>(null);

	$effect(() => {
		if (ppt?.subfase !== 'CONTAGEM' || !ppt.revelacaoEmIso) {
			contagemSegundos = null;
			return;
		}
		const targetMs = new Date(ppt.revelacaoEmIso).getTime();
		const updateCountdown = () => {
			const diffMs = targetMs - Date.now();
			contagemSegundos = Number.isFinite(diffMs) ? Math.max(1, Math.ceil(diffMs / 1000)) : null;
		};
		updateCountdown();
		const timer = setInterval(updateCountdown, 100);
		return () => clearInterval(timer);
	});

	let localTeamTitle = $derived(
		ppt?.minhaEquipe === 'A'
			? 'Pato'
			: ppt?.minhaEquipe === 'B'
				? 'Ganso'
				: ppt?.minhaEquipeNome || 'Sua equipe'
	);

	let opponentTeamTitle = $derived(
		ppt?.equipeAdversaria === 'A'
			? 'Pato'
			: ppt?.equipeAdversaria === 'B'
				? 'Ganso'
				: ppt?.equipeAdversariaNome || 'Adversário'
	);

	let localHandVariant = $derived<PptMove>(
		ppt?.subfase === 'RESULTADO' ? (ppt.lanceLocalRevelado ?? 'pedra') : 'pedra'
	);

	let opponentHandVariant = $derived<PptMove>(
		ppt?.subfase === 'RESULTADO' ? (ppt.lanceAdversarioRevelado ?? 'pedra') : 'pedra'
	);

	let animKey = $derived(
		ppt?.subfase === 'CONTAGEM'
			? `c-${contagemSegundos ?? 0}`
			: ppt?.subfase === 'RESULTADO'
				? `r-${ppt.lanceLocalRevelado ?? ''}-${ppt.lanceAdversarioRevelado ?? ''}`
				: 'idle'
	);

	function moveLabel(move: PptMove | null | undefined): string {
		return move ? MOVE_LABELS[move] : '';
	}

	let localStatus = $derived.by(() => {
		if (!ppt) return '';
		if (ppt.subfase === 'RESULTADO') return moveLabel(ppt.lanceLocalRevelado);
		if (ppt.subfase === 'CONTAGEM') return 'Pronto';
		if (ppt.minhaEquipeEnviou) {
			return ppt.meuLance ? `Escolha: ${moveLabel(ppt.meuLance)}` : 'Lance enviado';
		}
		return ppt.souRepresentante ? 'Sua vez' : 'Escolhendo...';
	});

	let opponentStatus = $derived.by(() => {
		if (!ppt) return '';
		if (ppt.subfase === 'RESULTADO') return moveLabel(ppt.lanceAdversarioRevelado);
		if (ppt.subfase === 'CONTAGEM') return 'Pronto';
		return ppt.adversarioEnviou ? 'Lance enviado' : 'Escolhendo...';
	});

	let resultStatusColor = $derived(
		ppt?.resultado === 'VITORIA_A'
			? 'text-team-pato'
			: ppt?.resultado === 'VITORIA_B'
				? 'text-team-ganso'
				: 'text-chalk'
	);

	let myActionColorStyle = $derived(
		ppt?.minhaEquipe === 'A'
			? '--action-color: var(--team-pato);'
			: ppt?.minhaEquipe === 'B'
				? '--action-color: var(--team-ganso);'
				: undefined
	);
</script>

{#snippet fighterColumn(
	team: TeamId | null,
	teamTitle: string,
	playerName: string,
	isSelf: boolean,
	handVariant: PptMove,
	statusText: string,
	mirrored: boolean,
	isWinner: boolean
)}
	{@const teamColor = teamTextClass(team)}
	{@const animClass =
		ppt?.subfase === 'CONTAGEM'
			? mirrored
				? 'animate-ppt-beat-right'
				: 'animate-ppt-beat-left'
			: ppt?.subfase === 'RESULTADO'
				? mirrored
					? 'animate-ppt-reveal-right'
					: 'animate-ppt-reveal-left'
				: ''}
	<div class="flex flex-col items-center gap-3 text-center">
		<div
			class="chalk-regular flex w-44 max-w-full flex-col items-center border-b-2 pb-2 sm:w-56 {teamBorderClass(
				team
			)}"
		>
			<h2 class="font-sub text-2xl sm:text-3xl {teamColor}">{teamTitle}</h2>
		</div>

		<p class="font-body text-lg text-chalk sm:text-xl">
			<span class="chalk-thin">{playerName}</span>
			{#if isSelf}
				<span class="text-sm text-chalk-muted">(você)</span>
			{/if}
		</p>

		<div class="flex h-24 items-center justify-center sm:h-28">
			{#key animKey}
				<div class="{animClass} {teamColor}">
					<PptHandIcon variant={handVariant} size="lg" {mirrored} />
				</div>
			{/key}
		</div>

		<p class="min-h-6 font-body text-sm {isWinner ? teamColor : 'text-chalk-muted'}">
			{statusText}
		</p>
	</div>
{/snippet}

<section
	class="flex w-full flex-1 flex-col items-center justify-center gap-6 sm:gap-8"
	aria-label="Disputa de Iniciativa"
>
	<div
		class="grid w-full max-w-4xl grid-cols-1 items-center gap-5 md:grid-cols-[1fr_3rem_1fr] md:gap-8"
	>
		{@render fighterColumn(
			ppt?.minhaEquipe ?? null,
			localTeamTitle,
			ppt?.nomeRepresentanteLocal || 'Sua equipe',
			Boolean(ppt?.souRepresentante),
			localHandVariant,
			localStatus,
			false,
			ppt?.subfase === 'RESULTADO' && ppt.vitoriaLocal === true
		)}

		<div class="flex items-center justify-center gap-4 md:flex-col md:gap-3" aria-hidden="true">
			<div
				class="chalk-thin -m-1.5 box-content h-[3px] w-20 shrink-0 bg-chalk-line/85 bg-clip-content p-1.5 sm:w-28 md:h-16 md:w-[3px]"
			></div>
			<div class="flex h-12 w-12 items-center justify-center tabular-nums">
				{#if ppt?.subfase === 'CONTAGEM' && contagemSegundos !== null}
					{#key contagemSegundos}
						<span class="animate-ppt-pop font-title text-4xl text-chalk">{contagemSegundos}</span>
					{/key}
				{:else}
					<span class="font-sub text-xl text-chalk-muted">vs</span>
				{/if}
			</div>
			<div
				class="chalk-thin -m-1.5 box-content h-[3px] w-20 shrink-0 bg-chalk-line/85 bg-clip-content p-1.5 sm:w-28 md:h-16 md:w-[3px]"
			></div>
		</div>

		{@render fighterColumn(
			ppt?.equipeAdversaria ?? null,
			opponentTeamTitle,
			ppt?.nomeRepresentanteAdversario || 'Oponente',
			false,
			opponentHandVariant,
			opponentStatus,
			true,
			ppt?.subfase === 'RESULTADO' && ppt.vitoriaLocal === false
		)}
	</div>

	<div class="flex flex-col items-center gap-4 text-center">
		<p
			role="status"
			aria-live="polite"
			class="flex min-h-9 items-center justify-center {ppt?.subfase === 'RESULTADO'
				? `chalk-regular font-title text-2xl sm:text-3xl ${resultStatusColor}`
				: 'font-body text-base text-chalk-muted'}"
		>
			{ppt?.mensagemStatus || 'Preparando disputa de iniciativa...'}
		</p>

		<div
			class="flex min-h-24 flex-wrap items-center justify-center gap-6 sm:gap-10"
			role="group"
			aria-label="Escolha seu lance"
		>
			{#if ppt?.souRepresentante}
				{#each MOVES as move (move.id)}
					<button
						type="button"
						style={myActionColorStyle}
						class="chalk-action chalk-regular min-h-11 min-w-11 flex-col gap-1.5 px-3 py-2 text-2xl disabled:cursor-not-allowed sm:text-3xl {ppt.meuLance ===
						move.id
							? ''
							: 'disabled:opacity-40'}"
						aria-pressed={ppt.meuLance === move.id}
						disabled={!ppt.podeEscolherLance}
						onclick={() => onSelectMove(move.id)}
					>
						<PptHandIcon variant={move.id} size="sm" />
						<span>{move.label}</span>
					</button>
				{/each}
			{/if}
		</div>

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
