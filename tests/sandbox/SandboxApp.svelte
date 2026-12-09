<script lang="ts">
	import { onMount } from 'svelte';
	import './sandbox.css';
	import DevToolbar from './DevToolbar.svelte';
	import ChalkFilters from '../../src/lib/components/ChalkFilters.svelte';
	import RoomPage from '../../src/routes/[sala]/+page.svelte';
	import type { SandboxViewMode } from './presets';
	import { sandboxController } from './mocks/mock-game-socket';

	let viewMode = $state<SandboxViewMode>('route');
	let animationNonce = $state(sandboxController.animationNonce);

	onMount(() => {
		const unsub = sandboxController.subscribe(() => {
			animationNonce = sandboxController.animationNonce;
		});
		return unsub;
	});
</script>

<ChalkFilters />

<div class="chalkboard-surface flex min-h-dvh flex-col bg-board text-chalk antialiased">
	<DevToolbar bind:viewMode />

	<main class="w-full flex-1">
		{#if viewMode === 'route'}
			{#key animationNonce}
				<RoomPage data={{ roomCode: 'SALA-DEV' }} params={{ sala: 'SALA-DEV' }} />
			{/key}
		{/if}
	</main>
</div>
