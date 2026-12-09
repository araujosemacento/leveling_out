<script lang="ts">
	import { resolve } from '$app/paths';
	import ChalkButton from './ChalkButton.svelte';
	import ChalkInput from './ChalkInput.svelte';
	import ChalkboardModal from './ChalkboardModal.svelte';
	import { validateNickname } from '$lib/engine/input/sanitize';

	type StatusConexao = 'VERIFICANDO' | 'AGUARDANDO_APELIDO' | 'CONECTANDO' | 'CONECTADO' | 'ERRO';

	let {
		isOpen,
		roomCode,
		statusConexao,
		erroIngresso = $bindable(''),
		rawNickname = $bindable(''),
		onSubmit
	} = $props<{
		isOpen: boolean;
		roomCode: string;
		statusConexao: StatusConexao;
		erroIngresso: string;
		rawNickname: string;
		onSubmit: (e: SubmitEvent) => void;
	}>();

	let validation = $derived(validateNickname(rawNickname));
	let hasInteracted = $state(false);
	let isRoomFull = $derived(/lotação máxima|4 jogadores|cheia/i.test(erroIngresso));
	let isMatchInProgress = $derived(/já está em andamento/i.test(erroIngresso));

	let feedbackErro = $derived(
		erroIngresso ||
			(hasInteracted && !validation.valido ? (validation.erro ?? 'Nickname inválido') : '')
	);

	function handleInput() {
		hasInteracted = true;
		if (erroIngresso) {
			erroIngresso = '';
		}
	}
</script>

<ChalkboardModal {isOpen} labelledBy="modal-apelido-titulo">
	{#if isRoomFull}
		<h2 id="modal-apelido-titulo" class="chalk-regular font-title text-3xl text-chalk sm:text-4xl">
			Sala cheia
		</h2>
		<div
			class="chalk-regular -my-1 box-content h-0.5 w-48 max-w-full bg-chalk-line bg-clip-content py-1"
			aria-hidden="true"
		></div>
		<p class="font-body text-base text-chalk-muted sm:text-lg">
			Esta sala já atingiu o limite de 4 jogadores.
		</p>
		<a href={resolve('/')} class="chalk-action chalk-regular px-4 py-2 text-2xl sm:text-3xl"
			>Voltar</a
		>
	{:else if isMatchInProgress}
		<h2 id="modal-apelido-titulo" class="chalk-regular font-title text-3xl text-chalk sm:text-4xl">
			Partida em andamento
		</h2>
		<div
			class="chalk-regular -my-1 box-content h-0.5 w-48 max-w-full bg-chalk-line bg-clip-content py-1"
			aria-hidden="true"
		></div>
		<p class="font-body text-base text-chalk-muted sm:text-lg">
			A partida já está em andamento nesta sala.
		</p>
		<a href={resolve('/')} class="chalk-action chalk-regular px-4 py-2 text-2xl sm:text-3xl"
			>Voltar</a
		>
	{:else}
		<h2 id="modal-apelido-titulo" class="sr-only">
			Identifique-se para entrar na sala {roomCode}
		</h2>
		<p class="font-body text-sm text-chalk-muted">
			Sala: <span class="font-code text-chalk">{roomCode}</span>
		</p>

		<form onsubmit={onSubmit} class="flex w-full flex-col items-center gap-6">
			<ChalkInput
				id="nickname-input"
				label="Nome de usuário"
				placeholder="Usuário"
				tipText="Insira o nome de usuário que deseja utilizar"
				tipLabel="Dica sobre o nome de usuário"
				bind:value={rawNickname}
				maxlength={20}
				disabled={statusConexao === 'CONECTANDO'}
				hasError={Boolean(feedbackErro)}
				describedBy={feedbackErro ? 'nickname-error' : undefined}
				oninput={handleInput}
			/>

			<p
				id="nickname-error"
				role="alert"
				aria-live="assertive"
				class="min-h-5 font-body text-sm text-chalk-danger transition-opacity duration-150 {feedbackErro
					? 'opacity-100'
					: 'opacity-0'}"
			>
				{feedbackErro}
			</p>

			<ChalkButton
				type="submit"
				size="md"
				class="min-w-36"
				disabled={statusConexao === 'CONECTANDO' || !validation.valido}
			>
				{statusConexao === 'CONECTANDO' ? 'Entrando...' : 'Entrar'}
			</ChalkButton>

			<a
				href={resolve('/')}
				class="inline-flex min-h-11 min-w-11 items-center justify-center px-3 font-body text-sm text-chalk-muted transition-colors hover:text-chalk focus-visible:text-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chalk/80"
			>
				Voltar ao início
			</a>
		</form>
	{/if}
</ChalkboardModal>
