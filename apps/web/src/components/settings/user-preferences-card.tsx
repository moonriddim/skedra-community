import { LanguageSelect } from "@/components/language-select";
import { ThemePicker } from "@/components/theme/theme-picker";
import { useI18n } from "@/lib/i18n";
import { Palette } from "lucide-react";

/** Darstellung und Sprache — lokal im Browser gespeichert. */
export function UserPreferencesCard() {
	const { locale, t } = useI18n();

	return (
		<div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
			<div className="mb-4 flex items-center gap-3">
				<div className="rounded-xl bg-primary/10 p-2 text-primary">
					<Palette className="h-5 w-5" />
				</div>
				<div>
					<h3 className="text-base font-semibold text-foreground">
						{t("profileSettings.preferencesCard.title")}
					</h3>
					<p className="text-sm text-muted-foreground">
						{t("profileSettings.preferencesCard.themeDescription")}
					</p>
				</div>
			</div>

			<div className="grid gap-6 sm:grid-cols-2">
				<div>
					<ThemePicker labelSet="profile" />
				</div>
				<div>
					<p className="mb-1.5 text-xs font-medium text-muted-foreground">
						{t("profileSettings.preferencesCard.language")}
					</p>
					<p className="mb-2 text-xs text-muted-foreground">
						{t("profileSettings.preferencesCard.languageDescription")}
					</p>
					<LanguageSelect className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" />
				</div>
			</div>

			<p className="mt-4 text-xs text-muted-foreground">
				{t("profileSettings.preferencesCard.storageHint", { locale })}
			</p>
		</div>
	);
}
