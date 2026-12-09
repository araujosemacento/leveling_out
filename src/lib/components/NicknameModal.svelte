<script lang="ts">
	import { resolve } from '$app/paths';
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

{#if isOpen}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-board-overlay p-4 backdrop-blur-sm"
		role="dialog"
		aria-modal="true"
		aria-labelledby="modal-apelido-titulo"
	>
		<div
			class="flex w-full max-w-lg flex-col items-center gap-6 border-2 border-chalk-line bg-board p-6 text-center sm:p-10"
		>
			{#if isRoomFull}
				<h2 id="modal-apelido-titulo" class="font-title text-3xl text-chalk sm:text-4xl">
					Sala cheia
				</h2>
				<div class="h-0.5 w-48 bg-chalk-line"></div>
				<p class="font-body text-base text-chalk-muted sm:text-lg">
					Esta sala já atingiu o limite de 4 jogadores.
				</p>
				<a
					href={resolve('/')}
					class="inline-flex min-h-11 min-w-11 items-center justify-center border-b-2 border-chalk-line px-6 py-2 font-sub text-2xl text-chalk hover:opacity-80"
				>
					Voltar
				</a>
			{:else}
				<h2 id="modal-apelido-titulo" class="sr-only">Identifique-se para entrar na sala</h2>
				<p class="font-body text-sm text-chalk-muted">
					Sala: <span class="font-code text-chalk">{roomCode}</span>
				</p>

				<form onsubmit={onSubmit} class="flex w-full flex-col items-center gap-6">
					<div class="w-full">
						<label for="nickname-input" class="sr-only">Nome de usuário</label>
						<input
							id="nickname-input"
							type="text"
							bind:value={rawNickname}
							oninput={handleInput}
							placeholder="Usuário"
							maxlength="20"
							autocomplete="off"
							spellcheck="false"
							disabled={statusConexao === 'CONECTANDO'}
							class="min-h-12 w-full border-b-2 {feedbackErro
								? 'border-chalk-danger'
								: 'border-chalk-line'} bg-transparent px-3 py-2 text-center font-body text-2xl text-chalk placeholder:text-chalk-faint focus:border-chalk focus:outline-none sm:text-3xl"
						/>
					</div>

					{#if feedbackErro}
						<p role="alert" aria-live="assertive" class="font-body text-sm text-chalk-danger">
							{feedbackErro}
						</p>
					{/if}

					<button
						type="submit"
						disabled={statusConexao === 'CONECTANDO' || !validation.valido}
						class="min-h-11 min-w-11 cursor-pointer border-b-2 border-transparent px-6 py-2 font-sub text-2xl text-chalk transition-colors hover:border-chalk disabled:cursor-not-allowed disabled:opacity-40 sm:text-3xl"
					>
						{statusConexao === 'CONECTANDO' ? 'Entrando...' : 'Entrar'}
					</button>

					<a
						href={resolve('/')}
						class="inline-flex min-h-11 min-w-11 items-center justify-center px-3 font-body text-sm text-chalk-muted underline hover:text-chalk"
					>
						Voltar ao início
					</a>
				</form>
			{/if}
		</div>
	</div>
{/if}
