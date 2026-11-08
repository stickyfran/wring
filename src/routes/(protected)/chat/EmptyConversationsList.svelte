<script lang="ts">
	import ChatCircleSlashIcon from "phosphor-svelte/lib/ChatCircleSlashIcon";
	import CheckCircleIcon from "phosphor-svelte/lib/CheckCircleIcon";
	import FunnelIcon from "phosphor-svelte/lib/FunnelIcon";
	import PushPinSlashIcon from "phosphor-svelte/lib/PushPinSlashIcon";
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import * as Empty from "#lib/components/ui/empty/index.ts";

	let {
		filtered = false,
		tab = "inbox",
	}: { filtered?: boolean; tab?: string } = $props();

	const Icon = $derived(
		filtered
			? FunnelIcon
			: tab === "unread"
				? CheckCircleIcon
				: tab === "favorites"
					? StarIcon
					: tab === "pinned"
						? PushPinSlashIcon
						: ChatCircleSlashIcon,
	);
</script>

<Empty.Root>
	<Empty.Header>
		<Empty.Media variant="icon">
			<Icon weight="fill" />
		</Empty.Media>
		{#if filtered}
			<Empty.Title>No Results</Empty.Title>
			<Empty.Description>
				No conversations match these filters.
			</Empty.Description>
		{:else if tab === "unread"}
			<Empty.Title>No Unread Messages</Empty.Title>
			<Empty.Description>
				You are all caught up on all conversations.
			</Empty.Description>
		{:else if tab === "favorites"}
			<Empty.Title>No Favorites Yet</Empty.Title>
			<Empty.Description>
				Star profiles or conversations to see them here.
			</Empty.Description>
		{:else if tab === "pinned"}
			<Empty.Title>No Pinned Chats</Empty.Title>
			<Empty.Description>
				Long press or select a conversation to pin it here.
			</Empty.Description>
			<div class="mt-3 flex justify-center">
				<a
					href="/settings/account/contacts"
					class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary/80"
				>
					Import / Export Favorites & Pins
				</a>
			</div>
		{:else}
			<Empty.Title>No Conversations Yet</Empty.Title>
			<Empty.Description>
				Browse <a href="/">Grid</a> to find people to chat with.
			</Empty.Description>
		{/if}
	</Empty.Header>
</Empty.Root>
