import { PublicSiteLayout } from "@/components/public/public-site-layout";
import { useI18n } from "@/lib/i18n";

export function ImprintPage() {
	const { t } = useI18n();
	return (
		<PublicSiteLayout>
			<article className="mx-auto max-w-3xl px-6 py-16">
				<h1 className="mb-6 text-3xl font-semibold">
					{t("instanceInfo.imprintTitle")}
				</h1>
				<p className="leading-7 text-muted-foreground">
					{t("instanceInfo.imprintBody")}
				</p>
			</article>
		</PublicSiteLayout>
	);
}
