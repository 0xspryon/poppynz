<script lang="ts">
	/** Where to get a Vulnerable Sector Check online (Kay, 2026-12-11). Only a
	 * police service issues one, so we link to the official portals for the
	 * areas Poppynz serves first; people elsewhere apply with their own police. */
	import { m } from '$lib/paraglide/messages';

	const PORTALS = [
		{
			key: 'toronto',
			href: 'https://www.tps.ca/services/police-record-checks/',
			label: m.vsc_link_toronto
		},
		{ key: 'peel', href: 'https://rec-check.peelpolice.ca/', label: m.vsc_link_peel },
		{
			key: 'york',
			href: 'https://www.yrp.ca/reports-and-services/police-record-checks/vulnerable-sector-check',
			label: m.vsc_link_york
		}
	];
</script>

<div class="rounded-lg bg-info-content/40 p-3 text-sm" data-testid="vsc-police-links">
	<div class="font-semibold text-base-content">{m.vsc_links_title()}</div>
	<p class="mt-0.5 text-xs text-base-content-muted">{m.vsc_links_body()}</p>
	<ul class="mt-2 flex flex-col gap-1">
		{#each PORTALS as portal (portal.key)}
			<li>
				<a
					href={portal.href}
					target="_blank"
					rel="noopener noreferrer"
					class="link inline-flex items-center gap-1 font-semibold text-primary"
				>
					{portal.label()}
					<i class="las la-external-link-alt" aria-hidden="true"></i>
				</a>
			</li>
		{/each}
	</ul>
	<p class="mt-2 text-xs text-base-content-muted">{m.vsc_links_free_tip()}</p>
</div>
