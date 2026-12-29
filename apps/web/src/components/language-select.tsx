import { type Locale, useI18n } from "@/lib/i18n";

interface LanguageSelectProps {
	className: string;
	onChange?: (locale: Locale) => void;
}

export function LanguageSelect({ className, onChange }: LanguageSelectProps) {
	const { t, locale, setLocale } = useI18n();
	return (
		<select
			aria-label={t("common.language")}
			value={locale}
			onChange={(event) =>
				(onChange ?? setLocale)(event.target.value as Locale)
			}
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
	);
}
