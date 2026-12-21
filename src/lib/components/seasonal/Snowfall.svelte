<!-- Light, decorative snowfall (Christmas) or gold confetti (New Year).
     Pure CSS, never blocks clicks, and hidden for visitors who ask for
     reduced motion. -->
<script>
	/** @type {{ holiday: 'christmas' | 'newyear' }} */
	let { holiday } = $props();

	// Deterministic "random" spread so server and client render the same.
	const FLAKES = Array.from({ length: 28 }, (_, i) => {
		const r = (/** @type {number} */ n) => ((i * 9301 + n * 49297) % 233280) / 233280;
		return {
			left: (r(1) * 100).toFixed(2),
			size: (4 + r(2) * 6).toFixed(1),
			duration: (11 + r(3) * 12).toFixed(1),
			delay: (-r(4) * 23).toFixed(1),
			drift: (r(5) * 60 - 30).toFixed(0)
		};
	});
</script>

<div class="snow {holiday}" aria-hidden="true">
	{#each FLAKES as f, i (i)}
		<span
			class="flake"
			style="left: {f.left}%; --size: {f.size}px; --dur: {f.duration}s; --delay: {f.delay}s; --drift: {f.drift}px"
		></span>
	{/each}
</div>

<style>
	.snow {
		position: fixed;
		inset: 0;
		z-index: 90; /* under the sticky navbar (z-100) */
		pointer-events: none;
		overflow: hidden;
	}
	.flake {
		position: absolute;
		top: -12px;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		animation: fall var(--dur) linear infinite;
		animation-delay: var(--delay);
	}
	/* Soft blue-gray so flakes still read on the warm off-white background. */
	.christmas .flake {
		background: rgb(148 163 184 / 0.45);
		box-shadow: 0 0 3px rgb(255 255 255 / 0.9);
	}
	.newyear .flake {
		border-radius: 1px;
		width: calc(var(--size) * 0.7);
		height: calc(var(--size) * 1.3);
		opacity: 0.6;
	}
	.newyear .flake:nth-child(3n + 1) {
		background: #d4a94c;
	}
	.newyear .flake:nth-child(3n + 2) {
		background: #bf5730;
	}
	.newyear .flake:nth-child(3n + 3) {
		background: #a8a29e;
	}

	@keyframes fall {
		from {
			transform: translate3d(0, 0, 0) rotate(0deg);
		}
		to {
			transform: translate3d(var(--drift), 105vh, 0) rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.snow {
			display: none;
		}
	}
</style>
