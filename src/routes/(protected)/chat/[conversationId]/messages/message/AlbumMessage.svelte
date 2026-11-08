<script lang="ts">
	import LockSimpleIcon from "phosphor-svelte/lib/LockSimpleIcon";

	import {
		getCachedAlbumCover,
		hasCachedAlbum,
		loadAlbumSlides,
	} from "#lib/components/album/album-lightbox.ts";
	import AlbumPreview from "#lib/components/album/AlbumPreview.svelte";
	import type { AlbumMessage } from "#lib/model/messaging/messages.ts";
	import { AlbumMessageState } from "./album-message.svelte";
	import LockedMedia from "./LockedMedia.svelte";
	import { mediaRenewal } from "./media-renewal";
	import { MessageMediaState } from "./message-media.svelte";
	import { singleClick } from "./single-click";

	let {
		message,
		isOut = false,
	}: {
		message: AlbumMessage["body"];
		isOut?: boolean;
	} = $props();

	const media = new MessageMediaState();
	const renewMedia = mediaRenewal();
	const album = new AlbumMessageState({ message: () => message });

	const isCached = $derived(hasCachedAlbum(message.albumId));
	const canOpen = $derived(album.isViewable || isCached);
	const coverUrl = $derived(
		message.coverUrl ?? getCachedAlbumCover(message.albumId),
	);

	$effect(() => {
		if (album.isViewable && !isCached) {
			loadAlbumSlides(message.albumId).catch(() => {});
		}
	});

	const className: import("svelte/elements").ClassValue = $derived([
		"aspect-3/4 h-auto",
		media.widthClass,
		"max-h-photo",
	]);
	const contentClass: import("svelte/elements").ClassValue = $derived([
		className,
		"w-full",
		"rounded-2xl",
		"overflow-hidden",
		"focus-visible:outline-2",
		"focus-visible:outline-offset-2",
	]);
</script>

{#if canOpen}
	<AlbumPreview
		albumId={message.albumId}
		{coverUrl}
		hasPhoto={message.hasPhoto}
		hasVideo={message.hasVideo}
		ourAlbum={album.isOurAlbum}
		class={[className, { "opacity-75": !album.isViewable }]}
		{contentClass}
		attach={(element) => {
			const stopMedia = media.attach(element);
			const stopClick = singleClick(element);
			return () => {
				stopMedia?.();
				stopClick?.();
			};
		}}
		onexpired={renewMedia}
		allowDownload={!isOut}
		onreply={album.canReply ? album.reply : undefined}
		onreact={album.canReply ? album.react : undefined}
	>
		{#if !album.isViewable}
			<div
				class="absolute top-2 right-2 z-2 flex items-center gap-1 rounded-full bg-destructive px-2 py-0.5 text-2xs font-semibold text-white shadow-md"
			>
				<LockSimpleIcon weight="bold" class="size-3" />
				Unshared
			</div>
		{/if}
		{@render media.adornments?.()}
	</AlbumPreview>
{:else}
	<LockedMedia
		class={[className, "rounded-2xl"]}
	/>
{/if}
