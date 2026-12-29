import type { Locale } from "@/lib/i18n";

// Only the guest app routes have a Chinese page. Don't synthesize links to
// translations of static website pages that aren't published.
const publicPaths: Array<{ de: string; en: string; "zh-CN"?: string }> = [
	{ de: "/", en: "/en", "zh-CN": "/zh-CN" },
	{ de: "/whiteboard", en: "/en/whiteboard", "zh-CN": "/zh-CN/whiteboard" },
	{ de: "/mcp", en: "/en/mcp" },
	{ de: "/pricing", en: "/en/pricing" },
	{ de: "/about", en: "/en/about" },
	{ de: "/guides", en: "/en/guides" },
	{
		de: "/online-whiteboard-ohne-anmeldung",
		en: "/en/online-whiteboard-without-signup",
	},
	{
		de: "/verschluesseltes-online-whiteboard",
		en: "/en/encrypted-online-whiteboard",
	},
	{
		de: "/open-source-whiteboard-self-hosted",
		en: "/en/open-source-whiteboard-self-hosted",
	},
	{ de: "/infinite-canvas", en: "/en/infinite-canvas" },
	{ de: "/skedra-vs-excalidraw", en: "/en/skedra-vs-excalidraw" },
];

function normalizePath(pathname: string) {
	return pathname.length > 1 && pathname.endsWith("/")
		? pathname.slice(0, -1)
		: pathname;
}

/** Returns the locale encoded in an indexable public URL. */
export function getPublicPathLocale(pathname: string): Locale | null {
	const path = normalizePath(pathname);
	for (const page of publicPaths) {
		if (page.de === path) return "de";
		if (page.en === path) return "en";
		if (page["zh-CN"] === path) return "zh-CN";
	}
	return null;
}

/** Keeps public navigation inside the selected language URL namespace. */
export function localizePublicPath(pathname: string, locale: Locale) {
	const path = normalizePath(pathname);
	const page = publicPaths.find(
		(p) => p.de === path || p.en === path || p["zh-CN"] === path,
	);
	return page?.[locale] ?? pathname;
}
