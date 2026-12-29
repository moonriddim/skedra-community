import assert from "node:assert/strict";
import test from "node:test";
import { Window } from "happy-dom";
import { getPublicPathLocale, localizePublicPath } from "../lib/public-path";

test("first visits use the browser language and preserve saved choices and localized links", async (t) => {
	const browser = new Window({ url: "https://skedra.xyz/?invite=abc#canvas" });
	const values = {
		window: browser,
		document: browser.document,
		navigator: { language: "da-DK", languages: ["da-DK", "en", "de"] },
		localStorage: browser.localStorage,
	};
	const previous = new Map(
		Object.keys(values).map((key) => [
			key,
			Object.getOwnPropertyDescriptor(globalThis, key),
		]),
	);
	for (const [key, value] of Object.entries(values)) {
		Object.defineProperty(globalThis, key, {
			value,
			configurable: true,
			writable: true,
		});
	}
	t.after(() => {
		for (const [key, descriptor] of previous) {
			if (descriptor) Object.defineProperty(globalThis, key, descriptor);
			else Reflect.deleteProperty(globalThis, key);
		}
		void browser.happyDOM.close();
	});

	const { detectBrowserLocale, getCurrentLocale, initLocale, useLocaleStore } =
		await import("./locale");
	// Load i18n after happy-dom globals so the persisted locale store uses this test's storage.
	const { loadI18nMessages, translate } = await import("../lib/i18n");
	for (const language of ["de", "de-DE", "de-CH", "de-AT", "DE-de"]) {
		assert.equal(detectBrowserLocale([language]), "de", language);
	}
	for (const language of ["da-DK", "en-US", "fr-CH", "it-CH", "nl-NL"]) {
		assert.equal(detectBrowserLocale([language, "de"]), "en", language);
	}
	assert.equal(detectBrowserLocale([]), "en");
	assert.equal(detectBrowserLocale(), "en");
	assert.equal(detectBrowserLocale(["de-CH", "en"]), "de");
	assert.equal(detectBrowserLocale(["zh-CN", "en-US"]), "zh-CN");
	assert.equal(detectBrowserLocale(["zh-TW", "en-US"]), "zh-CN");

	assert.equal(getCurrentLocale(), "en");
	initLocale();
	assert.equal(browser.document.documentElement.lang, "en");
	assert.equal(browser.location.pathname, "/en");
	assert.equal(browser.location.search, "?invite=abc");
	assert.equal(browser.location.hash, "#canvas");

	// A manual choice survives reopening the neutral entry URL.
	useLocaleStore.getState().setLocale("de");
	const savedPreference = browser.localStorage.getItem("skedra-locale");
	assert.ok(savedPreference);
	useLocaleStore.setState({ locale: "en" });
	browser.localStorage.setItem("skedra-locale", savedPreference);
	await useLocaleStore.persist.rehydrate();
	browser.history.replaceState(null, "", "/");
	initLocale();
	assert.equal(getCurrentLocale(), "de");
	assert.equal(browser.location.pathname, "/");
	assert.equal(browser.document.documentElement.lang, "de");

	useLocaleStore.getState().setLocale("en");
	await useLocaleStore.persist.rehydrate();
	browser.history.replaceState(null, "", "/");
	initLocale();
	assert.equal(browser.location.pathname, "/en");

	for (const [path, locale] of [
		["/whiteboard", "de"],
		["/en/whiteboard", "en"],
		["/en", "en"],
		["/zh-CN/whiteboard/", "zh-CN"],
		["/zh-CN", "zh-CN"],
		["/en/", "en"],
	] as const) {
		browser.history.replaceState(null, "", path);
		initLocale();
		assert.equal(getCurrentLocale(), locale);
		assert.equal(browser.document.documentElement.lang, locale);
		assert.equal(browser.location.pathname, path);
	}

	browser.history.replaceState(null, "", "/login");
	initLocale();
	assert.equal(getCurrentLocale(), "en");
	assert.equal(browser.location.pathname, "/login");

	useLocaleStore.getState().setLocale("zh-CN");
	assert.equal(getCurrentLocale(), "zh-CN");
	assert.equal(browser.document.documentElement.lang, "zh-CN");
	await loadI18nMessages("zh-CN");
	assert.equal(translate("zh-CN", "common.save"), "保存");
	assert.equal(translate("zh-CN", "common.simplifiedChinese"), "简体中文");
	assert.equal(translate("zh-CN", "guestCanvas.clearCanvas"), "清空画布");
	assert.equal(
		translate("zh-CN", "project.activityFeed.events.boardRenamed", {
			user: "小林",
			previous: "草稿",
			board: "定稿",
		}),
		"小林 将“草稿”重命名为“定稿”",
	);
	browser.history.replaceState(null, "", "/?invite=abc#canvas");
	await useLocaleStore.persist.rehydrate();
	initLocale();
	assert.equal(
		browser.location.href,
		"https://skedra.xyz/zh-CN?invite=abc#canvas",
	);
	assert.equal(localizePublicPath("/en", "zh-CN"), "/zh-CN");
	assert.equal(
		localizePublicPath("/en/whiteboard", "zh-CN"),
		"/zh-CN/whiteboard",
	);
	assert.equal(localizePublicPath("/whiteboard", "zh-CN"), "/zh-CN/whiteboard");
	assert.equal(localizePublicPath("/zh-CN", "en"), "/en");
	assert.equal(localizePublicPath("/zh-CN", "de"), "/");
	assert.equal(getPublicPathLocale("/zh-CN/"), "zh-CN");
	assert.equal(getPublicPathLocale("/zh-CN/whiteboard/"), "zh-CN");
	assert.equal(
		localizePublicPath("/zh-CN/whiteboard/", "en"),
		"/en/whiteboard",
	);
	assert.equal(localizePublicPath("/zh-CN/whiteboard", "de"), "/whiteboard");
	assert.equal(localizePublicPath("/board/abc/", "zh-CN"), "/board/abc/");
	assert.equal(localizePublicPath("/en/about", "zh-CN"), "/en/about");
	assert.equal(getPublicPathLocale("/zh-CN/about"), null);
});
