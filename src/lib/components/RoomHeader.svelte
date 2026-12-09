<script lang="ts">
	let {
		roomCode,
		totalJogadores,
		copied,
		copyError = '',
		subtitle,
		countdownIso = null,
		onCopyLink
	} = $props<{
		roomCode: string;
		totalJogadores: number;
		copied: boolean;
		copyError?: string;
		subtitle?: string;
		countdownIso?: string | null;
		onCopyLink: () => void;
	}>();

	let remainingSeconds = $state<number | null>(null);

	$effect(() => {
		const targetIso = countdownIso;
		if (!targetIso) {
			remainingSeconds = null;
			return;
		}
		const updateRemaining = () => {
			const diffMs = new Date(targetIso).getTime() - Date.now();
			remainingSeconds = Number.isFinite(diffMs) ? Math.max(0, Math.ceil(diffMs / 1000)) : null;
		};
		updateRemaining();
		const timer = setInterval(updateRemaining, 250);
		return () => clearInterval(timer);
	});
</script>

<header class="relative flex w-full flex-col items-center gap-1.5 text-center">
	<div class="flex max-w-full items-center justify-center gap-1 sm:gap-2">
		<h1 class="chalk-regular min-w-0 font-title text-3xl break-all text-chalk sm:text-5xl">
			{roomCode}
		</h1>
		<button
			type="button"
			class="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
			aria-label={copied ? 'Link da sala copiado' : 'Copiar link da sala'}
			title={copied ? 'Link copiado' : 'Copiar link da sala'}
			onclick={onCopyLink}
		>
			{#if copied}
				<svg
					width="20"
					height="20"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M5 13l4 4L19 7" />
				</svg>
			{:else}
				<svg
					width="20"
					height="20"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<rect x="9" y="9" width="11" height="11" rx="2" />
					<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
				</svg>
			{/if}
		</button>
	</div>

	<div
		class="chalk-regular -my-1 box-content h-0.5 w-48 max-w-full bg-chalk-line bg-clip-content py-1 sm:w-56"
		aria-hidden="true"
	></div>

	<p class="font-body text-sm text-chalk-muted">
		{#if subtitle}
			<span>{subtitle}</span>{#if remainingSeconds !== null}
				<span> : </span><span class="inline-block w-[3.5ch] text-left font-code tabular-nums"
					>{remainingSeconds}s</span
				>
			{/if}
		{:else}
			<span class="tabular-nums">{totalJogadores}/4</span> jogadores
		{/if}
	</p>

	<p
		role="status"
		aria-live="polite"
		class={copied || copyError
			? 'pointer-events-none absolute top-full mt-1 font-body text-xs text-chalk-muted'
			: 'sr-only'}
	>
		{copyError ? copyError : copied ? 'Link da sala copiado' : ''}
	</p>
</header>
