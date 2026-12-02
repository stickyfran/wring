import { mount } from "svelte";

import {
	accountEpoch,
	isAccountEpochCurrent,
	registerAccountCache,
} from "#lib/api/account-caches.ts";
import {
	type AlbumContentResponse,
	getAlbumContent,
} from "#lib/api/messaging/albums.ts";
import { mediaFailure, remedyFor } from "#lib/platform/media-failure.ts";
import { now } from "#lib/util/clock.ts";
import {
	measureImage,
	type MediaDimensions,
} from "#lib/util/media-dimensions.ts";
import { proxyMediaUrl } from "#lib/util/media.ts";
import {
	applyPhotoSwipeComponent,
	applyPhotoSwipeDownloadButton,
	type LightboxItem,
	openLightbox,
} from "#lib/util/photoswipe/index.ts";
import { applyPhotoSwipeReply } from "#lib/util/photoswipe/reply.ts";
import type { AlbumReplyTarget } from "#lib/model/messaging/messages.ts";
import { hasNoPlaysLeft, isVideoContent } from "./album";
import NoPlaysLeftSlide from "./NoPlaysLeftSlide.svelte";

export type AlbumSlide = AlbumContentResponse["content"][number] &
	Partial<MediaDimensions>;

export function albumReplyTarget({
	album,
	slide,
}: {
	album: Pick<AlbumReplyTarget, "albumId" | "ownerProfileId" | "expiresAt">;
	slide: AlbumSlide;
}): AlbumReplyTarget {
	return {
		albumId: album.albumId,
		ownerProfileId: album.ownerProfileId,
		expiresAt: album.expiresAt,
		albumContentId: slide.contentId,
		previewUrl: slide.thumbUrl,
		viewable: true,
		contentType: slide.contentType,
	};
}

const SLIDES_TTL_MS = 5 * 60 * 1000;
const UNMEASURED: MediaDimensions = { width: 1080, height: 1080 };
const SIZED_ON_LOAD: MediaDimensions = { width: 0, height: 0 };
const ALBUM_CACHE_KEY = "open_cached_albums_v1";

function loadAlbumsCache(): Map<number, AlbumSlide[]> {
	const map = new Map<number, AlbumSlide[]>();
	if (typeof window === "undefined" || !window.localStorage) return map;
	try {
		const raw = localStorage.getItem(ALBUM_CACHE_KEY);
		if (raw) {
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) {
				for (const item of parsed) {
					if (Array.isArray(item) && item.length === 2) {
						const albumId = Number(item[0]);
						const value = item[1];
						if (Array.isArray(value)) {
							map.set(albumId, value as AlbumSlide[]);
						} else if (
							value &&
							typeof value === "object" &&
							Array.isArray(
								(value as { slides?: AlbumSlide[] }).slides,
							)
						) {
							map.set(
								albumId,
								(value as { slides: AlbumSlide[] }).slides,
							);
						}
					}
				}
			}
		}
	} catch (e) {
		console.warn("Failed to load album cache from localStorage:", e);
	}
	return map;
}

export function saveAlbumsCache(map: Map<number, AlbumSlide[]>) {
	if (typeof window === "undefined" || !window.localStorage) return;
	try {
		const entries = Array.from(map.entries()).filter(([, slides]) =>
			Array.isArray(slides),
		);
		localStorage.setItem(ALBUM_CACHE_KEY, JSON.stringify(entries));
	} catch (e) {
		console.warn("Failed to save album cache to localStorage:", e);
	}
}

export const persistentAlbumCache = loadAlbumsCache();

export function getPersistentAlbumSlides(albumId: number): AlbumSlide[] {
	const cached = persistentAlbumCache.get(albumId);
	if (Array.isArray(cached)) {
		return cached;
	}
	if (
		cached &&
		typeof cached === "object" &&
		Array.isArray((cached as { slides?: AlbumSlide[] }).slides)
	) {
		const slides = (cached as { slides: AlbumSlide[] }).slides;
		persistentAlbumCache.set(albumId, slides);
		return slides;
	}
	return [];
}

export function hasCachedAlbum(albumId: number): boolean {
	return (
		slidesByAlbum.has(albumId) ||
		getPersistentAlbumSlides(albumId).length > 0
	);
}

export function getCachedAlbumCover(albumId: number): string | null {
	const memory = slidesByAlbum.get(albumId)?.slides;
	const slides = Array.isArray(memory)
		? memory
		: getPersistentAlbumSlides(albumId);
	if (slides.length > 0) {
		const first = slides[0];
		if (first) {
			return first.coverUrl || first.url;
		}
	}
	return null;
}

const slidesByAlbum = new Map<number, { slides: AlbumSlide[]; at: number }>();
const forgetCountByAlbum = new Map<number, number>();

registerAccountCache({
	reset: () => {
		slidesByAlbum.clear();
		persistentAlbumCache.clear();
	},
});

function forgetCountOf(albumId: number): number {
	return forgetCountByAlbum.get(albumId) ?? 0;
}

export function forgetAlbumSlides(albumId: number): void {
	slidesByAlbum.delete(albumId);
	forgetCountByAlbum.set(albumId, forgetCountOf(albumId) + 1);
}

export async function loadAlbumSlides(albumId: number): Promise<AlbumSlide[]> {
	const cached = slidesByAlbum.get(albumId);
	if (cached !== undefined && now() - cached.at < SLIDES_TTL_MS) {
		return cached.slides;
	}
	const epoch = accountEpoch();
	const forgetCount = forgetCountOf(albumId);
	const requestedAt = now();
	try {
		const album = await getAlbumContent(albumId);
		const ready = album.content.filter((item) => !item.processing);
		const persistentExisting = getPersistentAlbumSlides(albumId);
		const slides = await Promise.all(
			ready.map(async (slide) => {
				const kind = isVideoContent(slide.contentType)
					? "video"
					: "image";
				const existing = persistentExisting.find(
					(s) => s.contentId === slide.contentId,
				);
				let rawUrl = slide.url;
				let rawCover = slide.coverUrl;
				if ((!rawUrl || rawUrl === "") && existing?.url) {
					rawUrl = existing.url;
				}
				if ((!rawCover || rawCover === "") && existing?.coverUrl) {
					rawCover = existing.coverUrl;
				}
				const url = proxyMediaUrl(rawUrl, { as: kind });
				const cover = proxyMediaUrl(rawCover);
				if (!hasNoPlaysLeft(slide)) {
					return { ...slide, url, coverUrl: cover };
				}
				const still = cover ?? proxyMediaUrl(slide.thumbUrl);
				const size = await measureImage(still).catch(() => UNMEASURED);
				return { ...slide, url, coverUrl: still, ...size };
			}),
		);
		const forgottenMeanwhile =
			!isAccountEpochCurrent(epoch) ||
			forgetCountOf(albumId) !== forgetCount;
		if (!forgottenMeanwhile && ready.length === album.content.length) {
			slidesByAlbum.set(albumId, { slides, at: requestedAt });
			persistentAlbumCache.set(albumId, slides);
			saveAlbumsCache(persistentAlbumCache);
		}
		return slides;
	} catch (error) {
		const persistent = getPersistentAlbumSlides(albumId);
		if (persistent.length > 0) {
			return persistent;
		}
		throw error;
	}
}

export function albumPhotoRenewal({
	albumId,
	slides,
	items,
}: {
	albumId: number;
	slides: AlbumSlide[];
	items: LightboxItem[];
}) {
	const renewed = new Set<number>();
	let fresh: Promise<AlbumSlide[]> | null = null;

	return async function renew({
		index,
		refresh,
	}: {
		index: number;
		refresh: () => void;
	}): Promise<void> {
		const slide = slides[index];
		const item = items[index];
		if (slide === undefined || item === undefined) return;
		if (isVideoContent(slide.contentType) || renewed.has(slide.contentId))
			return;
		if (remedyFor(await mediaFailure(item.src)) !== "renew") return;
		renewed.add(slide.contentId);
		fresh ??= (async () => {
			forgetAlbumSlides(albumId);
			return await loadAlbumSlides(albumId);
		})().finally(() => (fresh = null));
		for (const renewedSlide of await fresh) {
			slides.forEach((old, position) => {
				const target = items[position];
				if (old.contentId !== renewedSlide.contentId || !target) return;
				if (isVideoContent(old.contentType)) return;
				target.src = renewedSlide.url;
			});
		}
		refresh();
	};
}

export function openAlbumLightbox({
	albumId,
	albumContentId,
	slides,
	onreply,
	onreact,
	signal,
	onClosed,
	allowDownload = true,
}: {
	albumId: number;
	albumContentId?: number;
	slides: AlbumSlide[];
	onreply?: (reply: { slide: AlbumSlide; text: string }) => void;
	onreact?: (slide: AlbumSlide) => void;
	signal: AbortSignal;
	onClosed: () => void;
	allowDownload?: boolean;
}): Promise<void> {
	const index =
		albumContentId === undefined
			? 0
			: slides.findIndex((slide) => slide.contentId === albumContentId);
	if (index < 0)
		return Promise.reject(
			new Error("This album item is no longer available."),
		);
	const items = slides.map((slide) => ({
		src: slide.url,
		width: slide.width,
		height: slide.height,
	}));
	const videoAt = (index: number) => {
		const slide = slides[index];
		if (
			slide === undefined ||
			!isVideoContent(slide.contentType) ||
			hasNoPlaysLeft(slide)
		)
			return null;
		return { src: slide.url, poster: slide.coverUrl };
	};
	const renew = albumPhotoRenewal({ albumId, slides, items });
	const reacted = new Set<number>();
	return openLightbox({
		items,
		index,
		videoAt,
		configure: (lightbox) => {
			if (allowDownload) {
				applyPhotoSwipeDownloadButton(lightbox, videoAt);
			}
			if (onreply || onreact)
				applyPhotoSwipeReply(lightbox, {
					label: "media.lightbox.reply.a11y.albumItem",
					signal,
					canReply: (pswp) => {
						const slide = slides[pswp.currIndex];
						return !!slide && !hasNoPlaysLeft(slide);
					},
					onreply: onreply
						? ({ text, pswp }) => {
								const slide = slides[pswp.currIndex];
								if (!slide) return;
								return () => onreply({ slide, text });
							}
						: undefined,
					hasReacted: (pswp) => {
						const slide = slides[pswp.currIndex];
						return !!slide && reacted.has(slide.contentId);
					},
					onreact: onreact
						? (pswp) => {
								const slide = slides[pswp.currIndex];
								if (!slide || reacted.has(slide.contentId))
									return;
								onreact(slide);
								reacted.add(slide.contentId);
							}
						: undefined,
				});
			lightbox.on("loadError", ({ content }) => {
				void renew({
					index: content.index,
					refresh: () =>
						lightbox.pswp?.refreshSlideContent(content.index),
				});
			});
			applyPhotoSwipeComponent(lightbox, {
				slideAt: (index) => {
					const slide = slides[index];
					return slide !== undefined && hasNoPlaysLeft(slide)
						? slide
						: null;
				},
				render: ({ target, slide, content }) => {
					const locked = mount(NoPlaysLeftSlide, {
						target,
						props: { still: slide.coverUrl },
					});
					content.onLoaded();
					return locked;
				},
			});
		},
		signal,
		onClosed,
	});
}
