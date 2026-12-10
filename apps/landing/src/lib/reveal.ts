/**
 * Fades an element up the first time it scrolls into view (see `.reveal` in site.css).
 * The class is added from script, so without JavaScript, and in the prerendered HTML,
 * everything shows as normal. `delay` (ms) staggers cards in a row.
 */
export function reveal(node: HTMLElement, delay = 0) {
	node.classList.add('reveal');
	node.style.setProperty('--reveal-delay', `${delay}ms`);
	const io = new IntersectionObserver(
		([entry]) => {
			// Show it once it's on screen, or straight away if it's already above the viewport
			// (a reload partway down the page, or a jump past it).
			if (!entry || (!entry.isIntersecting && entry.boundingClientRect.top > 0)) return;
			node.classList.add('in');
			io.disconnect();
		},
		{ rootMargin: '0px 0px -8% 0px' }
	);
	io.observe(node);
	return { destroy: () => io.disconnect() };
}
