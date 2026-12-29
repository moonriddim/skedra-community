import { type Locale, translate } from "@/lib/i18n";

/** Kurze relative Zeitangabe für Kommentare (z. B. „vor 2 Std.“). */
export function formatRelativeTime(locale: Locale, value: Date | string) {
	const date = value instanceof Date ? value : new Date(value);
	const diffMs = Date.now() - date.getTime();
	const diffMinutes = Math.floor(diffMs / 60_000);

	if (diffMinutes < 1) return translate(locale, "relativeTime.now");
	if (diffMinutes < 60)
		return translate(locale, "relativeTime.minutes", { count: diffMinutes });
	const diffHours = Math.floor(diffMinutes / 60);
	if (diffHours < 24)
		return translate(locale, "relativeTime.hours", { count: diffHours });
	const diffDays = Math.floor(diffHours / 24);
	if (diffDays < 7)
		return translate(locale, "relativeTime.days", { count: diffDays });
	return date.toLocaleDateString(locale, { day: "numeric", month: "short" });
}
