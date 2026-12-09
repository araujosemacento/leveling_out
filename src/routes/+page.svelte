<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChalkButton from '$lib/components/ChalkButton.svelte';
	import ChalkDoodleCanvas from '$lib/components/ChalkDoodleCanvas.svelte';
	import ChalkInput from '$lib/components/ChalkInput.svelte';
	import ChalkboardModal from '$lib/components/ChalkboardModal.svelte';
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

<ChalkDoodleCanvas disabled={Boolean(alertaModal)} />

<div
	class="pointer-events-none relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col items-center justify-center px-6 py-10 select-none"
>
	<h1 class="chalk-regular text-center font-title text-5xl leading-none text-chalk sm:text-7xl">
		Leveling
		<span class="-mt-0.5 block pl-16 text-3xl sm:mt-0 sm:pl-26 sm:text-5xl">out</span>
	</h1>

	<form
		onsubmit={handleRoomSubmit}
		class="pointer-events-auto mt-12 flex w-full max-w-md flex-col items-center gap-9"
	>
		<ChalkInput
			id="room-code-input"
			label="Código da Sala"
			placeholder="Sala"
			tipText="Insira o código da sala que deseja ingressar"
			tipLabel="Dica sobre o código da sala"
			bind:value={rawRoomCode}
			maxlength={16}
		/>

		<ChalkButton type="submit">Jogar</ChalkButton>
	</form>
</div>

<ChalkboardModal
	isOpen={Boolean(alertaModal)}
	labelledBy="modal-aviso-titulo"
	onClose={() => (alertaModal = '')}
>
	<h2 id="modal-aviso-titulo" class="chalk-regular font-title text-3xl text-chalk">
		Aviso da Sala
	</h2>
	<div
		class="chalk-regular -my-1 box-content h-0.5 w-44 max-w-full bg-chalk-line bg-clip-content py-1"
		aria-hidden="true"
	></div>
	<p class="font-body text-base text-chalk-muted">{alertaModal}</p>
	<ChalkButton type="button" size="md" onclick={() => (alertaModal = '')}>Entendido</ChalkButton>
</ChalkboardModal>
