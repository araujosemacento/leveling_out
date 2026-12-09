<script lang="ts">
	import IconDuck from '~icons/game-icons/duck';
	import IconGoose from '~icons/game-icons/goose';

	let { visible = true, celebrating = false }: { visible?: boolean; celebrating?: boolean } =
		$props();
</script>

{#if visible}
	<div aria-hidden="true" class="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
		<IconDuck
			class="absolute -top-6 -left-6 h-36 w-36 text-team-pato opacity-[0.07] sm:-top-10 sm:-left-10 sm:h-56 sm:w-56 sm:opacity-[0.10] lg:-top-12 lg:-left-12 lg:h-72 lg:w-72 {celebrating
				? 'animate-watermark-dance'
				: ''}"
		/>
		<IconGoose
			class="absolute -right-6 -bottom-6 h-36 w-36 -scale-x-100 text-team-ganso opacity-[0.07] sm:-right-10 sm:-bottom-10 sm:h-56 sm:w-56 sm:opacity-[0.10] lg:-right-12 lg:-bottom-12 lg:h-72 lg:w-72 {celebrating
				? 'animate-watermark-dance-alt'
				: ''}"
		/>
	</div>
{/if}
