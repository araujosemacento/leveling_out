<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { sanitizeRoomCode } from '$lib/engine/input/sanitize';

	let rawRoomCode = $state('');
	let alertaModal = $state('');

	onMount(() => {
		if (typeof window !== 'undefined') {
			const alerta = window.sessionStorage.getItem('leveling_alerta_global');
			if (alerta) {
				alertaModal = alerta;
				window.sessionStorage.removeItem('leveling_alerta_global');
			}
		}
	});

	let cleanRoomCode = $derived(sanitizeRoomCode(rawRoomCode));

	function generateRoomCode(): string {
		const randomNum = Math.floor(1000 + Math.random() * 9000);
		return `sala-${randomNum}`;
	}

	function handleRoomSubmit(e: SubmitEvent) {
		e.preventDefault();
		const targetRoom = cleanRoomCode ? cleanRoomCode.toLowerCase() : generateRoomCode();
		goto(resolve('/[sala]', { sala: targetRoom }));
	}
</script>

<svelte:head>
	<title>Leveling Out</title>
</svelte:head>

<div
	class="mx-auto flex min-h-dvh w-full max-w-2xl flex-col items-center justify-center px-6 py-10"
>
	<h1 class="text-center font-title text-5xl leading-none text-chalk sm:text-7xl">
		Leveling <span class="block pl-16 text-3xl sm:pl-24 sm:text-5xl">out</span>
	</h1>

	<form onsubmit={handleRoomSubmit} class="mt-12 flex w-full max-w-md flex-col items-center gap-8">
		<div class="w-full">
			<label for="room-code-input" class="sr-only">Código da Sala</label>
			<input
				id="room-code-input"
				type="text"
				bind:value={rawRoomCode}
				placeholder="Sala"
				maxlength="16"
				autocomplete="off"
				spellcheck="false"
				class="min-h-12 w-full border-b-2 border-chalk-line bg-transparent px-3 py-2 text-center font-body text-2xl tracking-wide text-chalk placeholder:text-chalk-faint focus:border-chalk focus:outline-none sm:text-3xl"
			/>
		</div>

		<button
			type="submit"
			class="min-h-11 min-w-11 cursor-pointer border-b-2 border-transparent px-6 py-2 font-sub text-3xl text-chalk/85 transition-colors hover:border-chalk hover:text-chalk focus:outline-none sm:text-4xl"
		>
			Jogar
		</button>
	</form>
</div>

{#if alertaModal}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-board-overlay p-4 backdrop-blur-sm"
		role="dialog"
		aria-modal="true"
		aria-labelledby="modal-aviso-titulo"
	>
		<div
			class="flex w-full max-w-md flex-col items-center gap-6 border-2 border-chalk-line bg-board p-6 text-center sm:p-8"
		>
			<h2 id="modal-aviso-titulo" class="font-title text-3xl text-chalk">Aviso da Sala</h2>
			<p class="font-body text-base text-chalk-muted">{alertaModal}</p>
			<button
				type="button"
				onclick={() => (alertaModal = '')}
				class="min-h-11 min-w-11 cursor-pointer border-b-2 border-chalk-line px-6 py-2 font-sub text-2xl text-chalk hover:opacity-80 focus:outline-none"
			>
				Entendido
			</button>
		</div>
	</div>
{/if}
