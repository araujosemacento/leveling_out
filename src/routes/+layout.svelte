<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import ChalkFilters from '$lib/components/ChalkFilters.svelte';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Leveling Out</title>
</svelte:head>

<ChalkFilters />

<div class="chalkboard-surface flex min-h-dvh w-full flex-col text-chalk">
	<main class="flex flex-1 flex-col">
		{@render children()}
	</main>
</div>
