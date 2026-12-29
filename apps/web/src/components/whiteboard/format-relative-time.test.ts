import assert from "node:assert/strict";
import test from "node:test";
import { loadI18nMessages } from "@/lib/i18n";
import { formatRelativeTime } from "./format-relative-time";

test("formats Chinese comment relative times", async () => {
	await loadI18nMessages("zh-CN");
	const now = Date.now();
	assert.equal(formatRelativeTime("zh-CN", new Date(now)), "刚刚");
	assert.equal(
		formatRelativeTime("zh-CN", new Date(now - 5 * 60_000)),
		"5 分钟前",
	);
	assert.equal(
		formatRelativeTime("zh-CN", new Date(now - 3 * 60 * 60_000)),
		"3 小时前",
	);
	assert.equal(
		formatRelativeTime("zh-CN", new Date(now - 2 * 24 * 60 * 60_000)),
		"2 天前",
	);
});
