<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Leveling Out</title>
</svelte:head>

<div class="flex min-h-dvh w-full flex-col bg-board text-chalk">
	<main class="flex flex-1 flex-col">
		{@render children()}
	</main>
</div>
