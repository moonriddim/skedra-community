import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";

test("a failed language switch keeps the current language and allows a retry", async (t) => {
	const window = new Window({ url: "http://localhost/en" });
	const globals = {
		window,
		document: window.document,
		localStorage: window.localStorage,
		IS_REACT_ACT_ENVIRONMENT: true,
	};
	for (const [key, value] of Object.entries(globals)) {
		const previous = Object.getOwnPropertyDescriptor(globalThis, key);
		Object.defineProperty(globalThis, key, { configurable: true, value });
		t.after(() => {
			if (previous) Object.defineProperty(globalThis, key, previous);
			else Reflect.deleteProperty(globalThis, key);
		});
	}
	const { createRoot } = await import("react-dom/client");
	const { I18nProvider, loadI18nMessages } = await import("@/lib/i18n");
	const { useLocaleStore } = await import("@/stores/locale");
	const { installChunkLoadRecovery } = await import("@/lib/chunk-recovery");
	const { LanguageSelect } = await import("./language-select");
	await loadI18nMessages("en");
	useLocaleStore.getState().setLocale("en");
	installChunkLoadRecovery();
	const changes: string[] = [];
	const container = document.createElement("div");
	document.body.append(container);
	const picker = createRoot(container);
	try {
		await act(() =>
			picker.render(
				createElement(
					I18nProvider,
					null,
					createElement(LanguageSelect, {
						className: "",
						onLocaleChanged: (locale) => changes.push(locale),
					}),
				),
			),
		);
		const select = container.querySelector("select");
		assert.ok(select);
		const switchLanguage = () =>
			act(async () => {
				select.value = "zh-CN";
				select.dispatchEvent(
					new window.Event("change", { bubbles: true }) as unknown as Event,
				);
				await loadI18nMessages("zh-CN").catch(() => {});
			});
		const offline = registerHooks({
			resolve(specifier, context, next) {
				if (specifier.includes("messages.zh-CN")) {
					const error = new Error(
						"Failed to fetch dynamically imported module: http://localhost/assets/messages.zh-CN-12abc.js",
					);
					const event = Object.assign(
						new window.Event("vite:preloadError", { cancelable: true }),
						{ payload: error },
					);
					window.dispatchEvent(event);
					throw error;
				}
				return next(specifier, context);
			},
		});
		try {
			await switchLanguage();
		} finally {
			offline.deregister();
		}
		assert.equal(window.sessionStorage.getItem("skedra:chunk-reload-at"), null);
		assert.equal(select.value, "en");
		assert.equal(document.documentElement.lang, "en");
		assert.deepEqual(changes, []);
		assert.match(
			container.querySelector('[role="alert"]')?.textContent ?? "",
			/retry/,
		);
		await switchLanguage();
		assert.equal(select.value, "zh-CN");
		assert.equal(document.documentElement.lang, "zh-CN");
		assert.deepEqual(changes, ["zh-CN"]);
		assert.equal(container.querySelector('[role="alert"]'), null);
	} finally {
		await act(() => picker.unmount());
		await window.happyDOM.close();
	}
});
