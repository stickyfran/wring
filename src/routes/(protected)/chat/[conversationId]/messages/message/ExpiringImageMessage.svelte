<script lang="ts" module>
	import { SvelteMap } from "svelte/reactivity";

	import type { MediaDimensions } from "#lib/util/media-dimensions.ts";

	export type LoadedImage = { url: string; size: MediaDimensions | null };

	const EXPIRING_IMAGE_CACHE_KEY = "open_cached_expiring_images_v1";

	function loadExpiringImagesCache(): SvelteMap<string, LoadedImage> {
		const map = new SvelteMap<string, LoadedImage>();
		if (typeof window === "undefined" || !window.localStorage) return map;
		try {
			const raw = localStorage.getItem(EXPIRING_IMAGE_CACHE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw);
				if (Array.isArray(parsed)) {
					for (const item of parsed) {
						if (Array.isArray(item) && item.length === 2) {
							map.set(String(item[0]), item[1] as LoadedImage);
						}
					}
				}
			}
		} catch (e) {
			console.warn(
				"Failed to load expiring image cache from localStorage:",
				e,
			);
		}
		return map;
	}

	function saveExpiringImagesCache(map: Map<string, LoadedImage>) {
		if (typeof window === "undefined" || !window.localStorage) return;
		try {
			const entries = Array.from(map.entries());
			localStorage.setItem(
				EXPIRING_IMAGE_CACHE_KEY,
				JSON.stringify(entries),
			);
		} catch (e) {
			console.warn(
				"Failed to save expiring image cache to localStorage:",
				e,
			);
		}
	}

	export const expiringImageCache = loadExpiringImagesCache();
</script>

<script lang="ts">
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import { untrack } from "svelte";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { getSingleMessage } from "#lib/api/messaging/messages.ts";
	import {
		MATURE_CONTENT_SETTING_HREF,
		matureContentCovered,
	} from "#lib/components/mature-content/mature-content.ts";
	import MatureContentBadge from "#lib/components/mature-content/MatureContentBadge.svelte";
	import { t } from "#lib/i18n/index.ts";
	import {
		type ExpiringImageMessage,
		expiringImageMessageSchema,
	} from "#lib/model/messaging/messages.ts";
	import { measureImage } from "#lib/util/media-dimensions.ts";
	import { proxyMediaUrl } from "#lib/util/media.ts";
	import {
		applyPhotoSwipeDownloadButton,
		openLightbox,
	} from "#lib/util/photoswipe/index.ts";
	import LockedMedia from "./LockedMedia.svelte";
	import { MessageMediaState } from "./message-media.svelte";

	let {
		conversationId,
		messageId,
		message,
		isOut,
	}: {
		conversationId: string;
		messageId: string;
		message: ExpiringImageMessage["body"];
		isOut: boolean;
	} = $props();

	const media = new MessageMediaState();
	const covered = $derived(!isOut && matureContentCovered());

	const className: import("svelte/elements").ClassValue = $derived([
		"relative",
		{ "size-full": media.clone },
	]);

	const contentClass: import("svelte/elements").ClassValue = $derived([
		"rounded-xl",
		media.cornerClass,
	]);

	const bubbleClass: import("svelte/elements").ClassValue = $derived([
		"flex w-fit items-center gap-2 px-4 py-3 text-start font-medium",
		className,
		contentClass,
		"border border-border bg-input",
	]);

	type ImageState =
		| { status: "idle" }
		| { status: "loading" }
		| { status: "open"; image: LoadedImage }
		| { status: "expired" };

	let imageState = $state<ImageState>({ status: "idle" });
	const cachedImage = $derived(expiringImageCache.get(messageId) ?? null);

	const ownUrl = $derived(
		isOut && message.url !== null ? proxyMediaUrl(message.url) : null,
	);

	const viewable = $derived.by(() => {
		if (cachedImage !== null) return true;
		if (isOut) {
			return ownUrl !== null;
		} else {
			return (
				imageState.status !== "expired" &&
				message.viewed !== true &&
				message.viewsRemaining !== 0
			);
		}
	});

	function openImage(event: MouseEvent & { currentTarget: HTMLElement }) {
		if (imageState.status !== "idle") return;
		if (event.detail > 0) event.currentTarget.blur();
		imageState =
			cachedImage === null
				? { status: "loading" }
				: { status: "open", image: cachedImage };
	}

	async function fetchImageUrl(): Promise<string | null> {
		const { body: image } = await getSingleMessage({
			conversationId,
			messageId,
		}).then((res) => expiringImageMessageSchema.parse(res.message));
		return image.url === null ? null : proxyMediaUrl(image.url);
	}

	async function loadImage(): Promise<LoadedImage | null> {
		const cached = expiringImageCache.get(messageId) ?? cachedImage;
		if (cached) return cached;
		const url = ownUrl ?? (await fetchImageUrl());
		if (url === null) return null;
		const loadedImage = {
			url,
			size: await measureImage(url).catch(() => null),
		};
		expiringImageCache.set(messageId, loadedImage);
		saveExpiringImagesCache(expiringImageCache);
		return loadedImage;
	}

	$effect(() => {
		if (imageState.status !== "loading") return;
		const controller = new AbortController();
		untrack(loadImage)
			.then((image) => {
				if (controller.signal.aborted) return;
				imageState =
					image === null
						? { status: "expired" }
						: { status: "open", image };
			})
			.catch((error: unknown) => {
				if (controller.signal.aborted) return;
				console.error(error);
				showErrorToast({
					label: t("chat.message.expiringImage.errors.loadFailed"),
					error,
				});
				imageState = { status: "idle" };
			});
		return () => controller.abort();
	});

	$effect(() => {
		if (imageState.status !== "open") return;
		const { image } = imageState;
		const controller = new AbortController();
		openLightbox({
			items: [
				{
					src: image.url,
					width: image.size?.width ?? 0,
					height: image.size?.height ?? 0,
				},
			],
			configure: (lightbox) => {
				if (!isOut) {
					applyPhotoSwipeDownloadButton(lightbox);
				}
			},
			signal: controller.signal,
			onClosed: () => {
				imageState = { status: "idle" };
			},
		}).catch((error: unknown) => {
			if (controller.signal.aborted) return;
			console.error(error);
			showErrorToast({
				label: t("chat.message.expiringImage.errors.openFailed"),
				error,
			});
			imageState = { status: "idle" };
		});
		return () => controller.abort();
	});
</script>

{#snippet bubbleContent()}
	<ImagesIcon size={24} weight="fill" class="shrink-0" />
	<span>{t("chat.messagePreview.expiringPhoto")}</span>
	{#if covered}
		<MatureContentBadge />
	{/if}
	{@render media.adornments?.()}
{/snippet}

{#if viewable && covered}
	<a
		data-slot="expiring-image-message-covered"
		href={MATURE_CONTENT_SETTING_HREF}
		class={bubbleClass}
		{@attach media.attach}
	>
		{@render bubbleContent()}
	</a>
{:else if viewable}
	<button
		data-slot="expiring-image-message"
		class={[
			bubbleClass,
			{
				"cursor-pointer": imageState.status === "idle",
				"opacity-50": imageState.status === "loading",
			},
		]}
		onclick={openImage}
		ondblclick={(event) => event.preventDefault()}
		aria-disabled={imageState.status !== "idle"}
		{@attach media.attach}
	>
		{@render bubbleContent()}
	</button>
{:else if isOut}
	<div
		data-slot="expiring-image-message-spent"
		class={[bubbleClass, "text-muted-foreground"]}
		{@attach media.attach}
	>
		{@render bubbleContent()}
	</div>
{:else}
	<div
		data-slot="expiring-image-message-expired"
		class={["w-fit", className, contentClass]}
		{@attach media.attach}
	>
		<LockedMedia
			class={[
				media.cornerClass,
				"gap-2 px-4 py-3 font-medium text-neutral-600 contrast-more:text-muted-foreground",
			]}
			size="sm"
		>
			{t("chat.message.expiringImage.expired")}
		</LockedMedia>
		{@render media.adornments?.()}
	</div>
{/if}

<style>
	:global(.pswp__img) {
		object-fit: contain;
	}
</style>
