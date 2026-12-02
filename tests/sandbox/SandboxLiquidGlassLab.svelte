<script lang="ts">
	import { theme } from '$lib/stores/theme';
	import TestTube from '$lib/components/TestTube.svelte';
	import AnalogSlider from '$lib/components/AnalogSlider.svelte';
	import SpectrumCard from '$lib/components/SpectrumCard.svelte';
	import { SANDBOX_SPECTRUM_DECK } from './presets';
	import {
		createBubblesScene,
		createCanvasBackdropScene,
		createEtherealFluidScene,
		DEFAULT_BUBBLE_CONFIG,
		DEFAULT_FBO_SCALE,
		DEFAULT_FLUID_CONFIG,
		DEFAULT_OPTICS_CONFIG,
		GlassStage,
		GlassSurface,
		MAX_BUBBLE_COUNT,
		type EtherealFluidMode,
		type GlassBackdropScene,
		type GlassEngineMode,
		type GlassRendererStats
	} from '$lib/glass';
	import { paintBackdropCanvas, type SandboxBackdropMode } from './glass/backdrop-painter';

	import IconSun from '~icons/lucide/sun';
	import IconMoon from '~icons/lucide/moon';
	import IconRotateCcw from '~icons/lucide/rotate-ccw';
	import IconCheck from '~icons/lucide/check';
	import IconArrowLeftRight from '~icons/lucide/arrow-left-right';
	import IconDroplet from '~icons/lucide/droplet';
	import IconLayers from '~icons/lucide/layers';
	import IconSparkles from '~icons/lucide/sparkles';
	import IconMove from '~icons/lucide/move';
	import IconPause from '~icons/lucide/pause';
	import IconPlay from '~icons/lucide/play';

	const ENGINE_OPTIONS: ReadonlyArray<{ id: GlassEngineMode; label: string }> = [
		{ id: 'webgl', label: 'WebGL2 Refrativo' },
		{ id: 'optical-css', label: 'Ótica CSS' },
		{ id: 'reduced-transparency', label: 'Transparência Reduzida' }
	];

	const BACKDROP_OPTIONS: ReadonlyArray<{ id: SandboxBackdropMode; label: string }> = [
		{ id: 'fluido', label: 'Fluido Etéreo' },
		{ id: 'bolhas', label: 'Bolhas Animadas' },
		{ id: 'crepusculo', label: 'Horizonte Contraste' },
		{ id: 'equipes', label: 'Atmosfera Equipes' },
		{ id: 'laboratorio', label: 'Mesa Laboratório' },
		{ id: 'liso', label: 'Fundo Liso' }
	];

	const FLUID_STYLE_OPTIONS: ReadonlyArray<{ id: EtherealFluidMode; label: string }> = [
		{ id: 'vapor', label: 'Vapor Denso' },
		{ id: 'aurora', label: 'Onda Etérea' },
		{ id: 'corrente', label: 'Corrente Hextech' }
	];

	const STRESS_PILLS: ReadonlyArray<{ id: string; label: string }> = [
		{ id: 'p01', label: 'Pílula 01' },
		{ id: 'p02', label: 'Pílula 02' },
		{ id: 'p03', label: 'Pílula 03' },
		{ id: 'p04', label: 'Pílula 04' },
		{ id: 'p05', label: 'Pílula 05' },
		{ id: 'p06', label: 'Pílula 06' },
		{ id: 'p07', label: 'Pílula 07' },
		{ id: 'p08', label: 'Pílula 08' },
		{ id: 'p09', label: 'Pílula 09' },
		{ id: 'p10', label: 'Pílula 10' },
		{ id: 'p11', label: 'Pílula 11' },
		{ id: 'p12', label: 'Pílula 12' }
	];

	const ACCESSIBILITY_ROWS: ReadonlyArray<{
		contexto: string;
		parTokens: string;
		contraste: string;
		regra: string;
	}> = [
		{
			contexto: 'Texto Primário Light',
			parTokens: '#271602 em #faf4eb',
			contraste: '15.8:1 (AA / AAA)',
			regra: 'Preservado em superfícies e leitura'
		},
		{
			contexto: 'Texto Primário Dark',
			parTokens: '#fdecd8 em #140e05',
			contraste: '16.4:1 (AA / AAA)',
			regra: 'Preservado com brilho calibrado'
		},
		{
			contexto: 'Carta Espectro Pato',
			parTokens: '#221101 em #df8b19',
			contraste: '7.4:1 (AAA)',
			regra: 'Mantida opaca e com cantos retos'
		},
		{
			contexto: 'Carta Espectro Ganso',
			parTokens: '#f7f2ff em #4325a7',
			contraste: '9.8:1 (AAA)',
			regra: 'Mantida opaca e com cantos retos'
		}
	];

	const BUDGET_METRICS: ReadonlyArray<{ label: string; target: string; detail: string }> = [
		{
			label: 'Draw Calls WebGL2',
			target: 'Até 3 (Instanced)',
			detail: '1 bolhas instanciadas + 1 blit + 1 vidros instanciados'
		},
		{
			label: 'LUT & Dual Kawase',
			target: 'Blur Liso 1/8x',
			detail: 'Snell LUT 1D (128px) e Dual Kawase FBO (1/2..1/8x)'
		},
		{
			label: 'Memória Exclusiva',
			target: 'FBO 0.65x',
			detail: 'Desalocação de buffers inativos e scratch 2D pós-upload'
		},
		{
			label: 'Arrasto Zero Reflow',
			target: 'setSurfaceOffset',
			detail: '0 medições de layout e 0 flicker em drag de controles'
		}
	];

	let engineMode = $state<GlassEngineMode>('webgl');
	let backdropMode = $state<SandboxBackdropMode>('fluido');
	let showStressPills = $state(false);
	let bubbleCount = $state(DEFAULT_BUBBLE_CONFIG.count);
	let bubbleSpeed = $state(DEFAULT_BUBBLE_CONFIG.speed);
	let bubblesPaused = $state(false);
	let fluidMode = $state<EtherealFluidMode>(DEFAULT_FLUID_CONFIG.mode);
	let fluidDensity = $state(DEFAULT_FLUID_CONFIG.density);
	let fluidSpeed = $state(DEFAULT_FLUID_CONFIG.speed);
	let fluidGlow = $state(DEFAULT_FLUID_CONFIG.glow);
	let fluidPaused = $state(false);

	const bubblesController = createBubblesScene({
		count: DEFAULT_BUBBLE_CONFIG.count,
		speed: DEFAULT_BUBBLE_CONFIG.speed,
		paused: false
	});

	const fluidController = createEtherealFluidScene(DEFAULT_FLUID_CONFIG);

	$effect(() => {
		bubblesController.update({
			count: bubbleCount,
			speed: bubbleSpeed,
			paused: bubblesPaused
		});
	});

	$effect(() => {
		fluidController.update({
			mode: fluidMode,
			density: fluidDensity,
			speed: fluidSpeed,
			glow: fluidGlow,
			paused: fluidPaused
		});
	});

	let activeScene = $derived.by<GlassBackdropScene>(() => {
		if (backdropMode === 'fluido') {
			return fluidController.scene;
		}
		if (backdropMode === 'bolhas') {
			return bubblesController.scene;
		}
		const mode = backdropMode;
		return createCanvasBackdropScene(mode, (ctx, width, height, currentTheme) => {
			paintBackdropCanvas(ctx, width, height, mode, currentTheme);
		});
	});

	let bevel = $state(DEFAULT_OPTICS_CONFIG.bevel);
	let scale = $state(DEFAULT_OPTICS_CONFIG.scale);
	let chroma = $state(DEFAULT_OPTICS_CONFIG.chroma);
	let blur = $state(DEFAULT_OPTICS_CONFIG.blur);

	let scorePato = $state(6);
	let scoreGanso = $state(4);
	let activeTeam = $state<'pato' | 'ganso'>('pato');
	let tubeLevel = $state(68);
	let selectedCardId = $state('c1');

	let lensPos = $state({ x: 24, y: 12 });
	let isDraggingLens = $state(false);
	let lensTrackEl: HTMLElement | null = $state(null);
	let lensDragStart = { pointerX: 0, pointerY: 0, startX: 24, startY: 12 };

	let glStats = $state<GlassRendererStats>({
		ready: false,
		backend: 'none',
		contextCount: 0,
		surfaceCount: 0,
		drawCalls: 0,
		textureUploads: 0,
		layoutMeasures: 0,
		lastFrameMs: 0,
		dpr: 1,
		fboScale: DEFAULT_FBO_SCALE,
		estimatedVramMb: 0,
		visible: true
	});

	let opticsConfig = $derived({
		radius: 20,
		bevel,
		scale,
		chroma,
		blur,
		saturate: DEFAULT_OPTICS_CONFIG.saturate,
		brightness: $theme === 'dark' ? 0.92 : 0.98
	});

	let activeCard = $derived(
		SANDBOX_SPECTRUM_DECK.find((c) => c.id === selectedCardId) ?? SANDBOX_SPECTRUM_DECK[0]
	);

	function resetDefaults() {
		bevel = DEFAULT_OPTICS_CONFIG.bevel;
		scale = DEFAULT_OPTICS_CONFIG.scale;
		chroma = DEFAULT_OPTICS_CONFIG.chroma;
		blur = DEFAULT_OPTICS_CONFIG.blur;
		engineMode = 'webgl';
		backdropMode = 'fluido';
		bubbleCount = DEFAULT_BUBBLE_CONFIG.count;
		bubbleSpeed = DEFAULT_BUBBLE_CONFIG.speed;
		bubblesPaused = false;
		fluidMode = DEFAULT_FLUID_CONFIG.mode;
		fluidDensity = DEFAULT_FLUID_CONFIG.density;
		fluidSpeed = DEFAULT_FLUID_CONFIG.speed;
		fluidGlow = DEFAULT_FLUID_CONFIG.glow;
		fluidPaused = false;
		showStressPills = false;
		lensPos = { x: 24, y: 12 };
	}

	function adjustScore(team: 'A' | 'B', delta: number) {
		if (team === 'A') {
			scorePato = Math.min(10, Math.max(0, scorePato + delta));
		} else {
			scoreGanso = Math.min(10, Math.max(0, scoreGanso + delta));
		}
	}

	function toggleActiveTeam() {
		activeTeam = activeTeam === 'pato' ? 'ganso' : 'pato';
	}

	function handleLensPointerDown(e: PointerEvent) {
		const target = e.currentTarget as HTMLElement;
		target.setPointerCapture(e.pointerId);
		isDraggingLens = true;
		lensDragStart = {
			pointerX: e.clientX,
			pointerY: e.clientY,
			startX: lensPos.x,
			startY: lensPos.y
		};
	}

	function handleLensPointerMove(e: PointerEvent) {
		if (!isDraggingLens) return;
		const dx = e.clientX - lensDragStart.pointerX;
		const dy = e.clientY - lensDragStart.pointerY;
		const maxX = Math.max(120, (lensTrackEl?.clientWidth ?? 600) - 290);
		lensPos = {
			x: Math.max(0, Math.min(maxX, Math.round(lensDragStart.startX + dx))),
			y: Math.max(-12, Math.min(72, Math.round(lensDragStart.startY + dy)))
		};
	}

	function handleLensPointerUp(e: PointerEvent) {
		if (!isDraggingLens) return;
		const target = e.currentTarget as HTMLElement;
		if (target.hasPointerCapture(e.pointerId)) {
			target.releasePointerCapture(e.pointerId);
		}
		isDraggingLens = false;
	}
</script>

<section
	aria-label="Mockup Interativo de Vidro Refrativo WebGL para Reformulação Visual"
	class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8"
>
	<!-- Cabeçalho Técnico e Controles do Estúdio -->
	<header class="flex flex-col gap-4 border-b border-border-subtle pb-5">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="flex flex-col gap-1">
				<div class="flex flex-wrap items-center gap-2">
					<h1 class="font-display text-2xl tracking-tight text-text-primary sm:text-3xl">
						Mockup Liquid Glass
					</h1>
					<span
						class="glass-stage-label rounded-full px-3 py-0.5 font-mono text-[11px] font-semibold text-accent"
					>
						GlassStage + GlassSurface
					</span>
				</div>
				<p class="max-w-2xl font-util-body text-xs text-text-muted sm:text-sm">
					Arquitetura modular de contexto WebGL único com presets por superfície, fast-path GLSL no
					interior plano e arrasto zero-reflow para Light e Dark.
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					onclick={() => theme.toggle()}
					class="btn-soft-elevated gap-2 px-4 py-2 text-xs font-semibold"
					aria-label="Alternar tema Light e Dark"
				>
					<span>{$theme === 'dark' ? 'Tema: Dark' : 'Tema: Light'}</span>
					{#if $theme === 'dark'}
						<IconMoon class="h-3.5 w-3.5" />
					{:else}
						<IconSun class="h-3.5 w-3.5" />
					{/if}
				</button>

				<button
					type="button"
					onclick={resetDefaults}
					class="btn-soft-elevated gap-2 px-4 py-2 text-xs font-semibold"
				>
					<span>Restaurar Padrão</span>
					<IconRotateCcw class="h-3.5 w-3.5" />
				</button>
			</div>
		</div>

		<!-- Linha de Seleção de Motor, Plano de Fundo e Teste de Carga -->
		<div class="flex flex-wrap items-center justify-between gap-3 text-xs">
			<div class="flex flex-wrap items-center gap-2">
				<span class="font-util-heading font-bold text-text-muted uppercase">Motor:</span>
				{#each ENGINE_OPTIONS as opt (opt.id)}
					<button
						type="button"
						aria-pressed={engineMode === opt.id}
						onclick={() => (engineMode = opt.id)}
						class="cursor-pointer rounded-full px-3 py-1.5 font-util-heading text-xs font-semibold transition-colors {engineMode ===
						opt.id
							? 'bg-accent text-text-on-accent'
							: 'border border-border-subtle bg-bg-surface text-text-primary hover:border-accent'}"
					>
						<span>{opt.label}</span>
					</button>
				{/each}
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<span class="font-util-heading font-bold text-text-muted uppercase">Fundo:</span>
				{#each BACKDROP_OPTIONS as bg (bg.id)}
					<button
						type="button"
						aria-pressed={backdropMode === bg.id}
						onclick={() => (backdropMode = bg.id)}
						class="cursor-pointer rounded-full px-3 py-1.5 font-util-heading text-xs font-semibold transition-colors {backdropMode ===
						bg.id
							? 'bg-primary text-text-on-primary'
							: 'border border-border-subtle bg-bg-surface text-text-primary hover:border-primary'}"
					>
						<span>{bg.label}</span>
					</button>
				{/each}
			</div>

			<button
				type="button"
				aria-pressed={showStressPills}
				onclick={() => (showStressPills = !showStressPills)}
				class="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 font-util-heading text-xs font-semibold transition-colors {showStressPills
					? 'border-accent bg-accent-soft text-accent'
					: 'border-border-subtle bg-bg-surface text-text-muted'}"
			>
				<span>+12 Pílulas WebGL</span>
				<IconSparkles class="h-3.5 w-3.5" />
			</button>
		</div>

		<!-- Barra de Telemetria de Performance Real -->
		<div
			class="flex flex-wrap items-center justify-between gap-2 border border-border-subtle bg-bg-surface-soft px-3 py-2 font-mono text-[11px] text-text-muted"
		>
			<span>
				Backend: {glStats.backend.toUpperCase()} / Superfícies: {glStats.surfaceCount} / Draw Calls: {glStats.drawCalls}
				/ Frame: {glStats.lastFrameMs.toFixed(2)}ms
			</span>
			<span>
				VRAM est.: {glStats.estimatedVramMb.toFixed(1)}MB / FBO: {glStats.fboScale.toFixed(2)}x /
				Uploads: {glStats.textureUploads}
				/ DPR: {glStats.dpr.toFixed(1)}x
			</span>
		</div>

		<!-- Sliders de Calibração Ótica -->
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
			<label class="flex flex-col gap-1 border border-border-subtle bg-bg-surface p-3 text-xs">
				<div class="flex items-center justify-between font-mono">
					<span class="font-util-heading font-semibold text-text-primary">Chanfro (Bevel)</span>
					<span class="font-bold text-accent">{bevel}px</span>
				</div>
				<input type="range" min="8" max="32" step="1" bind:value={bevel} class="accent-accent" />
			</label>

			<label class="flex flex-col gap-1 border border-border-subtle bg-bg-surface p-3 text-xs">
				<div class="flex items-center justify-between font-mono">
					<span class="font-util-heading font-semibold text-text-primary">Refração (Scale)</span>
					<span class="font-bold text-accent">{scale}</span>
				</div>
				<input type="range" min="0" max="120" step="2" bind:value={scale} class="accent-accent" />
			</label>

			<label class="flex flex-col gap-1 border border-border-subtle bg-bg-surface p-3 text-xs">
				<div class="flex items-center justify-between font-mono">
					<span class="font-util-heading font-semibold text-text-primary">Dispersão RGB</span>
					<span class="font-bold text-accent">{chroma.toFixed(2)}</span>
				</div>
				<input
					type="range"
					min="0"
					max="0.45"
					step="0.01"
					bind:value={chroma}
					class="accent-accent"
				/>
			</label>

			<label class="flex flex-col gap-1 border border-border-subtle bg-bg-surface p-3 text-xs">
				<div class="flex items-center justify-between font-mono">
					<span class="font-util-heading font-semibold text-text-primary">Desfoque (Blur)</span>
					<span class="font-bold text-accent">{blur.toFixed(1)}px</span>
				</div>
				<input type="range" min="0" max="16" step="0.5" bind:value={blur} class="accent-accent" />
			</label>
		</div>

		{#if backdropMode === 'fluido'}
			<div
				aria-label="Controles do fluido etéreo no fundo"
				class="flex flex-col gap-3 border border-border-subtle bg-bg-surface-soft p-3"
			>
				<div class="flex flex-wrap items-center justify-between gap-2 text-xs">
					<div class="flex flex-wrap items-center gap-2">
						<span class="font-util-heading font-bold text-text-muted uppercase">
							Estilo do Fluido:
						</span>
						{#each FLUID_STYLE_OPTIONS as styleOpt (styleOpt.id)}
							<button
								type="button"
								aria-pressed={fluidMode === styleOpt.id}
								onclick={() => (fluidMode = styleOpt.id)}
								class="cursor-pointer rounded-full px-3 py-1 font-util-heading text-xs font-semibold transition-colors {fluidMode ===
								styleOpt.id
									? 'bg-accent text-text-on-accent'
									: 'border border-border-subtle bg-bg-surface text-text-primary hover:border-accent'}"
							>
								<span>{styleOpt.label}</span>
							</button>
						{/each}
					</div>

					<button
						type="button"
						aria-pressed={fluidPaused}
						onclick={() => (fluidPaused = !fluidPaused)}
						class="btn-soft-elevated gap-2 px-3.5 py-1.5 text-xs font-semibold"
					>
						<span>{fluidPaused ? 'Retomar Fluido' : 'Pausar Fluido'}</span>
						{#if fluidPaused}
							<IconPlay class="h-3.5 w-3.5" />
						{:else}
							<IconPause class="h-3.5 w-3.5" />
						{/if}
					</button>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<label class="flex flex-col gap-1 text-xs">
						<div class="flex items-center justify-between font-mono">
							<span class="font-util-heading font-semibold text-text-primary">Densidade</span>
							<span class="font-bold text-accent tabular-nums">{fluidDensity.toFixed(2)}x</span>
						</div>
						<input
							type="range"
							min="0.2"
							max="1.8"
							step="0.05"
							bind:value={fluidDensity}
							aria-label="Ajustar densidade do fluido etéreo"
							class="accent-accent"
						/>
					</label>

					<label class="flex flex-col gap-1 text-xs">
						<div class="flex items-center justify-between font-mono">
							<span class="font-util-heading font-semibold text-text-primary">Velocidade</span>
							<span class="font-bold text-accent tabular-nums">
								{fluidPaused || fluidSpeed === 0 ? 'Pausado' : `${fluidSpeed.toFixed(1)}x`}
							</span>
						</div>
						<input
							type="range"
							min="0"
							max="3"
							step="0.1"
							bind:value={fluidSpeed}
							aria-label="Ajustar velocidade do fluido etéreo"
							class="accent-accent"
						/>
					</label>

					<label class="flex flex-col gap-1 text-xs">
						<div class="flex items-center justify-between font-mono">
							<span class="font-util-heading font-semibold text-text-primary">Brilho</span>
							<span class="font-bold text-accent tabular-nums">{fluidGlow.toFixed(2)}x</span>
						</div>
						<input
							type="range"
							min="0.3"
							max="1.8"
							step="0.05"
							bind:value={fluidGlow}
							aria-label="Ajustar brilho do fluido etéreo"
							class="accent-accent"
						/>
					</label>
				</div>
			</div>
		{:else if backdropMode === 'bolhas'}
			<div
				aria-label="Controles das bolhas animadas no fundo"
				class="grid grid-cols-1 items-center gap-3 border border-border-subtle bg-bg-surface-soft p-3 sm:grid-cols-12"
			>
				<label class="flex flex-col gap-1 text-xs sm:col-span-5">
					<div class="flex items-center justify-between font-mono">
						<span class="font-util-heading font-semibold text-text-primary">
							Quantidade de Bolhas
						</span>
						<span class="font-bold text-accent tabular-nums">{bubbleCount} bolhas</span>
					</div>
					<input
						type="range"
						min="0"
						max={MAX_BUBBLE_COUNT}
						step="1"
						bind:value={bubbleCount}
						aria-label="Ajustar quantidade de bolhas no fundo"
						class="accent-accent"
					/>
				</label>

				<label class="flex flex-col gap-1 text-xs sm:col-span-5">
					<div class="flex items-center justify-between font-mono">
						<span class="font-util-heading font-semibold text-text-primary">
							Velocidade das Bolhas
						</span>
						<span class="font-bold text-accent tabular-nums">
							{bubblesPaused || bubbleSpeed === 0 ? 'Pausado' : `${bubbleSpeed.toFixed(1)}x`}
						</span>
					</div>
					<input
						type="range"
						min="0"
						max="3"
						step="0.1"
						bind:value={bubbleSpeed}
						aria-label="Ajustar velocidade de subida das bolhas"
						class="accent-accent"
					/>
				</label>

				<div class="flex justify-end sm:col-span-2">
					<button
						type="button"
						aria-pressed={bubblesPaused}
						onclick={() => (bubblesPaused = !bubblesPaused)}
						class="btn-soft-elevated w-full gap-2 px-3.5 py-2 text-xs font-semibold"
					>
						<span>{bubblesPaused ? 'Retomar Bolhas' : 'Pausar Bolhas'}</span>
						{#if bubblesPaused}
							<IconPlay class="h-3.5 w-3.5" />
						{:else}
							<IconPause class="h-3.5 w-3.5" />
						{/if}
					</button>
				</div>
			</div>
		{/if}
	</header>

	<!-- Palco Componível WebGL (1 Contexto Compartilhado) -->
	<GlassStage
		theme={$theme}
		scene={activeScene}
		{engineMode}
		optics={opticsConfig}
		onStats={(next) => (glStats = next)}
		class="border border-border-subtle p-4 sm:p-6"
	>
		<div class="flex flex-col gap-8">
			<!-- Lente Flutuante Arrastável (Zero Reflows no Drag) -->
			<div bind:this={lensTrackEl} class="relative min-h-24">
				<GlassSurface
					preset="pill"
					radius={22}
					offsetX={lensPos.x}
					offsetY={lensPos.y}
					role="application"
					ariaLabel="Lente de vidro flutuante arrastável para testar refração"
					onpointerdown={handleLensPointerDown}
					onpointermove={handleLensPointerMove}
					onpointerup={handleLensPointerUp}
					onpointercancel={handleLensPointerUp}
					class="inline-flex cursor-grab items-center rounded-[22px] px-5 py-3 select-none active:cursor-grabbing"
					style="touch-action: none;"
				>
					<div class="flex items-center gap-2.5 text-xs">
						<span class="font-util-heading font-bold text-text-primary">
							Arraste esta lente sobre o fundo
						</span>
						<span class="font-code text-[11px] font-semibold text-accent">
							({lensPos.x}, {lensPos.y})
						</span>
						<IconMove class="h-4 w-4 text-primary" />
					</div>
				</GlassSurface>
			</div>

			{#if showStressPills}
				<div
					class="flex flex-wrap items-center gap-2.5"
					aria-label="Teste de carga com 12 pílulas WebGL"
				>
					{#each STRESS_PILLS as pill (pill.id)}
						<GlassSurface preset="pill" radius={999} class="rounded-full px-3.5 py-1.5">
							<span class="font-code text-[11px] font-semibold text-text-primary">
								{pill.label}
							</span>
						</GlassSurface>
					{/each}
				</div>
			{/if}

			<!-- 1. HUD Superior de Sala e Placar (Preset hud + Células Rebaixadas) -->
			<div class="flex flex-col gap-2">
				<span
					class="glass-stage-label rounded-full px-3 py-1 font-util-heading text-xs font-bold tracking-wider uppercase"
				>
					1. Barra Superior de Sala e Placar (Preset HUD + Células Rebaixadas)
				</span>

				<GlassSurface preset="hud" radius={16} class="rounded-2xl p-4 sm:p-5">
					<div class="flex flex-col gap-4">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<div class="flex flex-wrap items-center gap-3">
								<span class="font-display text-xl text-text-primary">Leveling Out</span>
								<span
									class="glass-well rounded-full px-3 py-1 font-code text-xs font-semibold text-text-primary"
								>
									SALA-DEV
								</span>
								<span class="font-util-body text-xs font-medium text-text-primary">
									Rodada 4 / Meta: 10 pontos
								</span>
							</div>

							<div class="flex flex-wrap items-center gap-2">
								<button
									type="button"
									onclick={() => adjustScore('A', 1)}
									class="btn-soft-elevated gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
								>
									<span>+1 Pato</span>
									<IconCheck class="h-3.5 w-3.5" />
								</button>
								<button
									type="button"
									onclick={() => adjustScore('B', 1)}
									class="btn-soft-elevated gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
								>
									<span>+1 Ganso</span>
									<IconCheck class="h-3.5 w-3.5" />
								</button>
							</div>
						</div>

						<!-- Células Rebaixadas de Placar e Trilho de Progresso -->
						<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div class="glass-well flex flex-col gap-2 rounded-xl p-3">
								<div class="flex items-center justify-between text-xs">
									<span class="font-util-heading font-bold text-accent">Equipe Pato</span>
									<span class="font-code font-bold text-text-primary">{scorePato} / 10</span>
								</div>
								<div class="glass-track h-2.5 w-full overflow-hidden rounded-full">
									<div
										class="h-full rounded-full bg-accent transition-[width] duration-300"
										style="width: {scorePato * 10}%"
									></div>
								</div>
							</div>

							<div class="glass-well flex flex-col gap-2 rounded-xl p-3">
								<div class="flex items-center justify-between text-xs">
									<span class="font-util-heading font-bold text-secondary">Equipe Ganso</span>
									<span class="font-code font-bold text-text-primary">{scoreGanso} / 10</span>
								</div>
								<div class="glass-track h-2.5 w-full overflow-hidden rounded-full">
									<div
										class="h-full rounded-full bg-secondary transition-[width] duration-300"
										style="width: {scoreGanso * 10}%"
									></div>
								</div>
							</div>
						</div>
					</div>
				</GlassSurface>
			</div>

			<!-- 2. Palco do Tubo de Ensaio + Calibração Analógica (Contínuo a 60fps) -->
			<div class="flex flex-col gap-2">
				<span
					class="glass-stage-label rounded-full px-3 py-1 font-util-heading text-xs font-bold tracking-wider uppercase"
				>
					2. Tubo de Ensaio e Barra Analógica (Vidro Contínuo em 60fps)
				</span>

				<div class="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
					<div class="flex flex-col items-center justify-center gap-2 lg:col-span-4">
						<TestTube
							level={tubeLevel}
							team={activeTeam}
							showScale={true}
							animated={true}
							class="h-auto w-36 sm:w-40"
						/>
						<GlassSurface preset="pill" radius={999} class="rounded-full px-3 py-1">
							<span class="font-code text-xs font-bold text-text-primary">
								Nível: {tubeLevel}%
							</span>
						</GlassSurface>
					</div>

					<div class="flex flex-col gap-4 lg:col-span-8">
						<GlassSurface preset="panel" radius={16} class="rounded-2xl p-4 sm:p-5">
							<div class="flex flex-col gap-4">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<div class="flex items-center gap-2">
										<IconDroplet class="h-4 w-4 text-primary" />
										<span class="font-subheading text-base text-text-primary">
											Calibração em Tempo Real
										</span>
									</div>
									<span
										class="glass-well rounded-full px-3 py-1 font-mono text-[11px] font-semibold"
									>
										Preset: panel (0 draw calls no arrasto)
									</span>
								</div>

								<AnalogSlider
									bind:value={tubeLevel}
									label="Slider analógico sob lente refrativa"
									leftLabel={activeCard.esquerda || activeCard.left}
									rightLabel={activeCard.direita || activeCard.right}
								/>

								<div
									class="glass-well flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
								>
									<span class="font-util-body text-text-muted">
										Dica simulada do Codificador:
									</span>
									<span class="font-util-heading font-bold text-text-primary">
										"Pipoca de cinema com manteiga extra"
									</span>
								</div>
							</div>
						</GlassSurface>
					</div>
				</div>
			</div>

			<!-- 3. Dock de Ações (Preset dock + Soft UI Canônico) -->
			<div class="flex flex-col gap-2">
				<span
					class="glass-stage-label rounded-full px-3 py-1 font-util-heading text-xs font-bold tracking-wider uppercase"
				>
					3. Dock de Ações (Preset Dock + Botões Soft UI Canônicos)
				</span>

				<GlassSurface preset="dock" radius={16} class="rounded-2xl px-4 py-3.5">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div class="flex flex-wrap items-center gap-2">
							<span
								class="glass-well rounded-full px-3 py-1 font-util-heading text-xs font-semibold text-text-primary"
							>
								Turno: {activeTeam === 'pato' ? 'Equipe Pato' : 'Equipe Ganso'}
							</span>
							<span class="glass-well rounded-full px-3 py-1 font-mono text-xs text-text-muted">
								Atalho Sandbox: G
							</span>
						</div>

						<div class="flex flex-wrap items-center gap-3">
							<button
								type="button"
								onclick={toggleActiveTeam}
								class="btn-soft-elevated gap-2 px-4 py-2 text-xs font-semibold"
							>
								<span>Alternar Equipe</span>
								<IconArrowLeftRight class="h-3.5 w-3.5" />
							</button>

							<button
								type="button"
								onclick={() => (tubeLevel = 72)}
								class="btn-soft-elevated gap-2 px-4 py-2 text-xs font-semibold text-accent"
							>
								<span>Confirmar Palpite</span>
								<IconCheck class="h-3.5 w-3.5" />
							</button>

							<button
								type="button"
								disabled
								class="btn-soft-elevated gap-2 px-4 py-2 text-xs font-semibold"
							>
								<span>Ação Bloqueada</span>
								<IconLayers class="h-3.5 w-3.5" />
							</button>
						</div>
					</div>
				</GlassSurface>
			</div>

			<!-- 4. Contraste Material Canônico (Carta de Espectro Intacta vs Vidro Rebaixado) -->
			<div class="flex flex-col gap-2">
				<span
					class="glass-stage-label rounded-full px-3 py-1 font-util-heading text-xs font-bold tracking-wider uppercase"
				>
					4. Fronteira Material (SpectrumCard Opaca vs Células Rebaixadas)
				</span>

				<div class="grid grid-cols-1 items-start gap-6 md:grid-cols-12">
					<div class="flex flex-col gap-3 md:col-span-6">
						<SpectrumCard
							carta={activeCard}
							equipe={activeTeam === 'pato' ? 'A' : 'B'}
							interativo={true}
							selecionada={true}
							onclick={() => (selectedCardId = selectedCardId === 'c1' ? 'c2' : 'c1')}
						/>
						<span class="glass-stage-label rounded-full px-3 py-1 font-util-body text-xs">
							Clique na carta para alternar espectro: cantos retos e papel opaco preservados.
						</span>
					</div>

					<div class="flex flex-col gap-3 md:col-span-6">
						<div class="glass-well flex flex-col gap-2 rounded-xl p-4">
							<div class="flex items-center justify-between text-xs">
								<span class="font-util-heading font-bold text-text-primary">
									Compartimento da Dica (Célula Rebaixada)
								</span>
								<IconSparkles class="h-3.5 w-3.5 text-primary" />
							</div>
							<p class="font-util-body text-xs text-text-muted">
								Sub-células usam apenas gradiente translúcido e sombras inset sobre o vidro WebGL,
								mantendo legibilidade sem readbacks extras de compositor.
							</p>
						</div>

						<div class="grid grid-cols-2 gap-3">
							{#each BUDGET_METRICS as metric (metric.label)}
								<div class="glass-well flex flex-col gap-1 rounded-xl p-3">
									<span class="font-util-heading text-[11px] font-bold text-text-muted uppercase">
										{metric.label}
									</span>
									<span class="font-code text-sm font-bold text-accent">
										{metric.target}
									</span>
									<span class="font-util-body text-[11px] text-text-muted">
										{metric.detail}
									</span>
								</div>
							{/each}
						</div>
					</div>
				</div>
			</div>
		</div>
	</GlassStage>

	<!-- 5. Matriz de Contraste e Acessibilidade Verificada -->
	<section
		aria-label="Matriz de Contraste e Acessibilidade"
		class="border border-border-subtle bg-bg-surface p-4"
	>
		<h2 class="mb-3 font-subheading text-base text-text-primary">
			Matriz de Contraste e Guardrails de Acessibilidade
		</h2>
		<div class="overflow-x-auto">
			<table class="w-full border-collapse text-left text-xs">
				<thead>
					<tr class="border-b border-border-subtle font-util-heading text-text-muted">
						<th class="py-2 pr-4">Superfície / Texto</th>
						<th class="py-2 pr-4">Tokens de Cor</th>
						<th class="py-2 pr-4">Razão de Contraste</th>
						<th class="py-2">Adaptação Aplicada</th>
					</tr>
				</thead>
				<tbody>
					{#each ACCESSIBILITY_ROWS as row (row.contexto)}
						<tr class="border-b border-border-subtle/50 font-util-body">
							<td class="py-2 pr-4 font-semibold text-text-primary">{row.contexto}</td>
							<td class="py-2 pr-4 font-code text-[11px] text-text-muted">{row.parTokens}</td>
							<td class="py-2 pr-4 font-mono font-semibold text-accent">{row.contraste}</td>
							<td class="py-2 text-text-muted">{row.regra}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</section>
