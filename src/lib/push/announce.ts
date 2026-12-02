import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
import { isDesktopPlatform } from "#lib/platform/os.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import { conversationDeeplink, TAPS_DEEPLINK } from "./deeplink";
import { notify } from "./index";
import { type Announcement, TAP_TAG_PREFIX } from "./types";

const MESSAGE_BODIES: Partial<
	Record<ApiResponseMessage["type"], PlainMessageKey>
> = {
	Image: "chat.notification.picture",
	ProfilePhotoReply: "chat.notification.picture",
	ExpiringImage: "chat.notification.expiringImage",
	Album: "chat.notification.album",
	ExpiringAlbum: "chat.notification.album",
	ExpiringAlbumV2: "chat.notification.album",
	AlbumContentReply: "chat.notification.album",
	AlbumContentReaction: "chat.notification.albumReaction",
	Audio: "chat.notification.audio",
	Video: "chat.notification.video",
	PrivateVideo: "chat.notification.video",
	NonExpiringVideo: "chat.notification.video",
	Gaymoji: "chat.notification.gaymoji",
	Giphy: "chat.notification.gif",
	Location: "chat.notification.location",
};

function typedText(message: ApiResponseMessage): string {
	switch (message.type) {
		case "Text":
			return message.body.text;
		case "AlbumContentReply":
			return message.body.albumContentReply;
		case "ProfilePhotoReply":
			return message.body.photoContentReply;
		default:
			return "";
	}
}

async function forwardToNtfy(announcement: Announcement): Promise<void> {
	try {
		const prefs = preferencesSnapshot();
		if (!prefs.ntfyEnabled || !prefs.ntfyTopic.trim()) return;

		const baseUrl = prefs.ntfyServer.trim().replace(/\/+$/, "");
		const topicClean = prefs.ntfyTopic.trim().replace(/^\/+/, "");
		if (!baseUrl || !topicClean) return;

		const url = `${baseUrl}/${topicClean}`;
		const tag =
			announcement.category === "messages"
				? "speech_balloon"
				: "sparkles";

		await fetch(url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				topic: topicClean,
				title: announcement.title,
				message: announcement.body,
				priority: 4,
				tags: [tag, "open"],
				click: announcement.deeplink,
			}),
		});
	} catch (error) {
		console.error("Failed to forward announcement to ntfy:", error);
	}
}

function announce(announcement: Announcement): void {
	void forwardToNtfy(announcement);
	if (!isDesktopPlatform()) return;
	notify(announcement).catch((error: unknown) => {
		console.error("Failed to show the notification", error);
	});
}

export function announceMessage({
	message,
	sender,
}: {
	message: ApiResponseMessage;
	sender: string;
}): void {
	announce({
		category: "messages",
		tag: message.conversationId,
		messageId: message.messageId,
		title: sender || t("common.someone"),
		body:
			typedText(message) ||
			t(MESSAGE_BODIES[message.type] ?? "chat.notification.message"),
		deeplink: conversationDeeplink(message.conversationId),
	});
}

export function announceTap({
	senderId,
	senderName,
}: {
	senderId: number;
	senderName: string | null;
}): void {
	announce({
		category: "taps",
		tag: `${TAP_TAG_PREFIX}${senderId}`,
		messageId: null,
		title: senderName || t("common.someone"),
		body: t("interest.taps.notification"),
		deeplink: TAPS_DEEPLINK,
	});
}
