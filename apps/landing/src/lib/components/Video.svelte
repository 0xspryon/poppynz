<script lang="ts">
	/** A muted, looping background video with its credit link. */
	type Props = { id: string; poster: string; src: string; page: string; credit: string };
	let { id, poster, src, page, credit }: Props = $props();

	// Some browsers only autoplay a muted video after an explicit play().
	function autoplay(video: HTMLVideoElement) {
		video.muted = true;
		video.play().catch(() => {});
	}
</script>

<div {id} class="media">
	<video autoplay muted loop playsinline preload="metadata" {poster} {@attach autoplay}>
		<source {src} type="video/mp4" />
	</video>
	<a href={page} target="_blank" rel="noopener" class="media-credit">{credit}</a>
</div>
