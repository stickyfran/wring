<script lang="ts">
	import DownloadSimpleIcon from "phosphor-svelte/lib/DownloadSimpleIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { exportProfileData } from "#lib/util/profile-exporter.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { holdsStillOnPull } from "../hold-still-on-pull";
	import type { PendingViewabilityChange } from "../profile-state.svelte";
	import EditProfileButton from "./EditProfileButton.svelte";
	import FavoriteProfileToggle from "./FavoriteProfileToggle.svelte";
	import ProfileActionsMenu from "./ProfileActionsMenu.svelte";
	import ProfileMenu from "./ProfileMenu.svelte";

	let {
		profileId,
		ourProfile,
		profile,
		changingViewability,
		markBlocked,
		markHidden,
		onFavorite,
	}: {
		profileId: number;
		ourProfile: boolean;
		profile: Profile | null;
		changingViewability: boolean;
		markBlocked: () => PendingViewabilityChange;
		markHidden: () => PendingViewabilityChange;
		onFavorite: (isFavorite: boolean) => void;
	} = $props();
</script>

{#if ourProfile || profile}
	<nav
		aria-label={t("profile.topNav.a11y.navigation")}
		class="absolute right-2 flex -translate-y-1/2 items-center gap-1.5"
		{@attach holdsStillOnPull}
	>
		{#if ourProfile}
			<ProfileMenu {profileId} />
			<EditProfileButton />
		{:else if profile}
			<Button
				size="icon-lg"
				variant="secondary"
				aria-label="Download profile data and photos"
				class="size-13 shrink-0 text-primary hover:bg-primary hover:text-primary-foreground"
				onclick={() =>
					exportProfileData({
						profileId: profile.profileId,
						existingProfile: profile,
					})}
			>
				<DownloadSimpleIcon class="size-7" />
			</Button>
			<ProfileActionsMenu
				{profileId}
				{profile}
				{changingViewability}
				{markBlocked}
				{markHidden}
			/>
			<FavoriteProfileToggle
				{profileId}
				isFavorite={profile.isFavorite}
				{onFavorite}
			/>
		{/if}
	</nav>
{/if}
