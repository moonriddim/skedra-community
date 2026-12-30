function webBase(value?: string): string | undefined {
	if (!value) return;
	const url = URL.parse(value);
	if (
		!url ||
		(url.protocol !== "http:" && url.protocol !== "https:") ||
		url.username ||
		url.password
	) {
		return;
	}
	// Only the public origin and proxy path belong in a board link.
	return url.origin + url.pathname.replace(/\/+$/u, "");
}

export function createBoardUrlBuilder(webUrl?: string, appUrl?: string) {
	const base = webBase(webUrl) ?? webBase(appUrl) ?? "";
	return (id: string) => `${base}/board/${encodeURIComponent(id)}`;
}

export function boardUrl(id: string, webUrl?: string, appUrl?: string): string {
	return createBoardUrlBuilder(webUrl, appUrl)(id);
}
