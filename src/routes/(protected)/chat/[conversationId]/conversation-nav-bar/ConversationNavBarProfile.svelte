<script lang="ts">
	import DisplayName from "#lib/components/profile/DisplayName.svelte";
	import DistanceFormatted from "#lib/components/profile/DistanceFormatted.svelte";
	import ProfileStatusIndicator from "#lib/components/profile/ProfileStatusIndicator.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import * as Avatar from "#lib/components/ui/avatar/index.ts";
	import * as Card from "#lib/components/ui/card/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { ConversationProfile } from "../conversation-state.svelte";

	let {
		profile,
		isBlocked = false,
	}: { profile: ConversationProfile; isBlocked?: boolean } = $props();
</script>

<a
	href="/profile/{profile.profileId}"
	class="flex h-full flex-1 items-center rounded-s-[--spacing(9.5)] rounded-e-chat-panel ps-2 pe-4 -outline-offset-2"
>
	<Card.Header class="flex min-w-0 flex-1 items-center gap-4 px-0">
		<Avatar.Root
			class={[
				"size-avatar after:rounded-full",
				isBlocked && "rounded-full ring-2 ring-red-500 ring-offset-1",
			]}
		>
			<UserAvatar
				mediaHash={profile.mediaHash ?? null}
				class="size-full *:rounded-full"
				size="lg"
			/>
		</Avatar.Root>
		<div class="flex min-w-0 flex-col">
			<Card.Title
				role="heading"
				aria-level={1}
				class={[
					"flex min-w-0 items-center gap-1",
					{ "text-muted-foreground": !profile.name },
				]}
			>
				<ProfileStatusIndicator onlineUntil={profile.onlineUntil} />
				<DisplayName
					name={profile.name}
					class={[
						"truncate",
						isBlocked && "font-bold text-red-500 dark:text-red-400",
					]}
				/>
				{#if isBlocked}
					<span
						class="py-0.2 rounded bg-destructive/20 px-1 text-[10px] font-bold tracking-wider text-destructive uppercase"
					>
						Blocked
					</span>
				{/if}
			</Card.Title>
			{#if profile.distance !== null && profile.distance !== undefined}
				<Card.Description class="flex items-center gap-1.5 truncate">
					<DistanceFormatted distance={profile.distance} />
					{#if isBlocked}
						<span class="font-medium text-destructive">• Blocked</span>
					{/if}
				</Card.Description>
			{:else if isBlocked}
				<Card.Description class="truncate font-medium text-destructive">
					This user blocked you or chat is unavailable
				</Card.Description>
			{:else}
				<Card.Description class="truncate">
					{t("chat.conversation.navBar.distanceUnknown")}
				</Card.Description>
			{/if}
		</div>
	</Card.Header>
</a>
