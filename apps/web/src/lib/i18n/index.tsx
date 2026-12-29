import { useLocaleStore } from "@/stores/locale";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import type {
	LocaleMessages,
	TranslationParams,
	TranslationTree,
} from "./messages";

export type Locale = "de" | "en" | "zh-CN";

export const dateLocales: Record<Locale, string> = {
	de: "de-CH",
	en: "en-US",
	"zh-CN": "zh-CN",
};
const loadedMessages: Partial<LocaleMessages> = {};
const loadingMessages = new Map<Locale, Promise<TranslationTree>>();

const localeLoaders: Record<Locale, () => Promise<TranslationTree>> = {
	de: () => import("./messages.de").then((module) => module.deMessages),
	en: () => import("./messages.en").then((module) => module.enMessages),
	"zh-CN": () =>
		import("./messages.zh-CN").then((module) => module.zhCNMessages),
};

async function loadLocaleMessages(locale: Locale) {
	if (loadedMessages[locale]) return loadedMessages[locale];
	const existing = loadingMessages.get(locale);
	if (existing) return existing;

	const next = localeLoaders[locale]().then((messages) => {
		loadedMessages[locale] = messages;
		return messages;
	});
	loadingMessages.set(locale, next);
	try {
		return await next;
	} finally {
		loadingMessages.delete(locale);
	}
}

export async function loadI18nMessages(
	locale: Locale = useLocaleStore.getState().locale,
) {
	if (locale === "de") {
		await loadLocaleMessages("de");
	} else {
		await Promise.all([loadLocaleMessages("de"), loadLocaleMessages(locale)]);
	}
	return loadedMessages;
}

interface I18nContextValue {
	locale: Locale;
	setLocale: (locale: Locale) => Promise<boolean>;
	languageLoadFailed: boolean;
	t: (key: string, params?: TranslationParams) => string;
}

const globalScope = globalThis as typeof globalThis & {
	__skedraI18nContext?: ReturnType<
		typeof createContext<I18nContextValue | null>
	>;
};

const I18nContext =
	globalScope.__skedraI18nContext ??
	createContext<I18nContextValue | null>(null);

if (!globalScope.__skedraI18nContext) {
	globalScope.__skedraI18nContext = I18nContext;
}

I18nContext.displayName = "SkedraI18nContext";

function setDocumentLocale(locale: Locale) {
	document.documentElement.lang = locale;
}

function interpolate(template: string, params: TranslationParams = {}) {
	return template.replace(/\{(\w+)\}/g, (_, key) => String(params[key] ?? ""));
}

function resolveValue(
	tree: Record<string, unknown> | null | undefined,
	key: string,
): unknown {
	if (!tree) return undefined;
	return key.split(".").reduce<unknown>((current, part) => {
		if (
			!current ||
			typeof current === "string" ||
			typeof current === "function"
		)
			return undefined;
		return (current as Record<string, unknown>)[part];
	}, tree);
}

export function translate(
	locale: Locale,
	key: string,
	params?: TranslationParams,
) {
	const messages = loadedMessages;
	const localized = resolveValue(messages[locale], key);
	const fallback = resolveValue(messages.de, key);
	const value = localized ?? fallback;

	if (typeof value === "function") return value(params ?? {});
	if (typeof value === "string") return interpolate(value, params);
	return key;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
	const locale = useLocaleStore((state) => state.locale);
	const commitLocale = useLocaleStore((state) => state.setLocale);
	const request = useRef(0);
	const [languageLoadFailed, setLanguageLoadFailed] = useState(false);
	// Canvas defaults are persisted, so don't expose a locale with only fallback strings.
	const setLocale = useCallback(
		async (next: Locale) => {
			const id = ++request.current;
			setLanguageLoadFailed(false);
			try {
				if (!loadedMessages[next]) await loadI18nMessages(next);
			} catch {
				if (request.current === id) setLanguageLoadFailed(true);
				return false;
			}
			if (request.current !== id) return false;
			commitLocale(next);
			return true;
		},
		[commitLocale],
	);
	const [messagesVersion, setMessagesVersion] = useState(0);

	useEffect(() => {
		let cancelled = false;
		setDocumentLocale(locale);
		if (loadedMessages[locale]) return;
		void loadI18nMessages(locale).then(
			() => {
				if (!cancelled) setMessagesVersion((version) => version + 1);
			},
			() => {
				if (!cancelled) setLanguageLoadFailed(true);
			},
		);
		return () => {
			cancelled = true;
		};
	}, [locale]);

	const contextValue: I18nContextValue = {
		locale,
		setLocale,
		languageLoadFailed,
		t: (key, params) => {
			void messagesVersion;
			return translate(locale, key, params);
		},
	};

	return (
		<I18nContext.Provider value={contextValue}>{children}</I18nContext.Provider>
	);
}

export function useI18n() {
	const context = useContext(I18nContext);
	if (!context) {
		throw new Error("useI18n must be used within an I18nProvider");
	}
	return context;
}
