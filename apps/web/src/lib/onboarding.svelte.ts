/**
 * The applicant's getting-started journey, shared by the Getting started card,
 * the sidebar entry and its "To do" badges, and "Save & continue" — so every
 * surface agrees on what comes next. The role layout calls `start(role,
 * account)` when it mounts (each sign-in) and `refresh()` after each
 * navigation; anything that completes a step (a
 * save, an upload) can call `refresh()` itself before moving on.
 *
 * The step statuses come from the API (`journey` on /me/onboarding[/family]);
 * this store only holds the latest answer.
 */
import {
	getFamilyOnboardingState,
	getOnboardingState,
	type FamilyOnboardingState,
	type OnboardingState
} from './api/onboarding';

export type ApplicantRole = 'family' | 'service-provider';
export type Journey = FamilyOnboardingState['journey'] | OnboardingState['journey'];
export type JourneyStepKey = Journey['steps'][number]['key'];
export type JourneyStepStatus = Journey['steps'][number]['status'];

/** Per account, so someone else signing in on this browser starts fresh. */
const hiddenKey = (account: string) => `poppynz.getting-started-hidden.${account}`;

class OnboardingStore {
	role = $state<ApplicantRole | null>(null);
	family = $state<FamilyOnboardingState | null>(null);
	helper = $state<OnboardingState | null>(null);
	/** The latest load failed (pages show a retry message until one works). */
	failed = $state(false);
	/** Whose state this is (the signed-in email). */
	private account: string | null = null;
	/** `show()` arrived before `start()` (a fresh page load of the landing
	 * page with ?getting-started): honour it once the account is known. */
	private showOnStart = false;
	/** Whose journey this is, for anything that remembers what it last saw. */
	get owner(): string | null {
		return this.account;
	}

	/** Ignores a response that a later refresh has already superseded. */
	private latestRequest = 0;

	/** The current role's onboarding state, or null until the first load. */
	current = $derived<FamilyOnboardingState | OnboardingState | null>(
		this.role === 'family' ? this.family : this.role === 'service-provider' ? this.helper : null
	);

	journey = $derived<Journey | null>(this.current?.journey ?? null);

	/** Show getting-started guidance (the sidebar entry, badges, Save &
	 * continue) only while there is something left to finish. */
	active = $derived(this.journey !== null && !this.journey.complete);

	/** The applicant closed the card on the landing page; the sidebar's
	 * Getting started entry opens it again. Remembered per browser. */
	hidden = $state(false);

	hide(): void {
		this.setHidden(true);
	}

	show(): void {
		if (this.account === null) this.showOnStart = true;
		this.setHidden(false);
	}

	private setHidden(hidden: boolean): void {
		this.hidden = hidden;
		if (this.account === null) return;
		try {
			if (hidden) localStorage.setItem(hiddenKey(this.account), '1');
			else localStorage.removeItem(hiddenKey(this.account));
		} catch {
			// Storage can be unavailable (private mode); the card just reopens.
		}
	}

	private readHidden(account: string): boolean {
		try {
			return localStorage.getItem(hiddenKey(account)) === '1';
		} catch {
			return false;
		}
	}

	/** A fresh start for whoever just signed in: nothing from a previous
	 * account (on a shared device) may show while their own state loads. */
	start(role: ApplicantRole, account: string): Promise<void> {
		this.role = role;
		this.account = account;
		this.family = null;
		this.helper = null;
		this.failed = false;
		if (this.showOnStart) {
			this.showOnStart = false;
			this.setHidden(false);
		} else {
			this.hidden = this.readHidden(account);
		}
		return this.refresh();
	}

	async refresh(): Promise<void> {
		const request = ++this.latestRequest;
		const role = this.role;
		if (role === null) return;
		const result =
			role === 'family' ? await getFamilyOnboardingState() : await getOnboardingState();
		if (request !== this.latestRequest || role !== this.role) return;
		this.failed = !result.ok;
		if (!result.ok) return;
		if (role === 'family') this.family = result.data as FamilyOnboardingState;
		else this.helper = result.data as OnboardingState;
	}

	statusOf(key: JourneyStepKey): JourneyStepStatus | null {
		return this.journey?.steps.find((step) => step.key === key)?.status ?? null;
	}
}

export const onboarding = new OnboardingStore();
