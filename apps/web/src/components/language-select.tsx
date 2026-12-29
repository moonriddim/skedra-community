import { type Locale, useI18n } from "@/lib/i18n";

interface LanguageSelectProps {
	className: string;
	onLocaleChanged?: (locale: Locale) => void;
}

export function LanguageSelect({
	className,
	onLocaleChanged,
}: LanguageSelectProps) {
	const { t, locale, setLocale, languageLoadFailed } = useI18n();
	return (
		<>
			<select
				aria-label={t("common.language")}
				value={locale}
				onChange={async (event) => {
					const next = event.currentTarget.value as Locale;
					if (await setLocale(next)) onLocaleChanged?.(next);
				}}
				className={className}
			>
				<option value="de" lang="de">
					{t("common.german")}
				</option>
				<option value="en" lang="en">
					{t("common.english")}
				</option>
				<option value="zh-CN" lang="zh-CN">
					{t("common.simplifiedChinese")}
				</option>
			</select>
			{languageLoadFailed && (
				<p role="alert" className="mt-1 text-xs text-destructive">
					{t("common.languageLoadFailed")}
				</p>
			)}
		</>
	);
}
