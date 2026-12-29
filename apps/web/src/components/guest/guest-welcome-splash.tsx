import { BrandLogo } from "@/components/brand/brand-logo";
import { useCanvasStore } from "@/hooks/use-canvas-store";
import { DISCORD_URL } from "@/lib/community-links";
import { useI18n } from "@/lib/i18n";
import { localizePublicPath } from "@/lib/public-path";
import {
	ArrowRight,
	Cloud,
	FolderOpen,
	HelpCircle,
	PenLine,
	StickyNote,
	Users,
} from "lucide-react";
import { Link } from "react-router";
import "./guest-welcome.css";

interface GuestWelcomeSplashProps {
	visible: boolean;
	onSave: () => void;
	onOpenHelp: () => void;
	onOpenLiveCollaboration: () => void;
	onOpenFile: () => void;
	isLoggedIn: boolean;
}

export function GuestWelcomeSplash({
	visible,
	onSave,
	onOpenHelp,
	onOpenLiveCollaboration,
	onOpenFile,
	isLoggedIn,
}: GuestWelcomeSplashProps) {
	const { t, locale } = useI18n();
	const setActiveTool = useCanvasStore((state) => state.setActiveTool);
	const setActivePanel = useCanvasStore((state) => state.setActivePanel);
	const publicPath = (path: string) => localizePublicPath(path, locale);
	if (!visible) return null;

	return (
		<div className="pointer-events-none absolute inset-0 z-30">
			<div className="studio-welcome-scroll">
				<section
					className="studio-welcome"
					aria-label={t("guestWelcome.label")}
				>
					<BrandLogo markClassName="h-10 w-10" wordmarkClassName="text-2xl" />
					<p className="studio-welcome-kicker">{t("guestWelcome.kicker")}</p>
					<h1>
						{t("guestWelcome.headline")}
						<br />
						<span>{t("guestWelcome.highlight")}</span>
					</h1>
					<p className="studio-welcome-description">
						{t("guestWelcome.description")}
					</p>
					<div className="studio-start-actions">
						<button type="button" onClick={() => setActiveTool("freehand")}>
							<PenLine />
							<strong>{t("guestWelcome.draw")}</strong>
							<span>{t("guestWelcome.drawHint")}</span>
							<ArrowRight />
						</button>
						<button type="button" onClick={() => setActivePanel("sticky")}>
							<StickyNote />
							<strong>{t("guestWelcome.ideas")}</strong>
							<span>{t("guestWelcome.ideasHint")}</span>
							<ArrowRight />
						</button>
						<button type="button" onClick={onOpenFile}>
							<FolderOpen />
							<strong>{t("guestWelcome.open")}</strong>
							<span>{t("guestWelcome.openHint")}</span>
							<ArrowRight />
						</button>
					</div>
					<div className="studio-welcome-cloud">
						<div>
							<Cloud />
							<span>{t("guestWelcome.together")}</span>
						</div>
						<button type="button" onClick={onOpenLiveCollaboration}>
							{t("guestWelcome.collaborate")}
							<ArrowRight />
						</button>
					</div>
					<p className="studio-storage-note">
						{t("guestCanvas.storageWarning")}
					</p>
					<nav
						className="studio-welcome-links"
						aria-label={t("guestWelcome.more")}
					>
						<a
							href={
								locale === "de"
									? "https://skedra.xyz/"
									: "https://skedra.xyz/en/"
							}
							target="_blank"
							rel="noreferrer"
						>
							{t("guestWelcome.discover")}
						</a>
						<button type="button" onClick={onOpenHelp}>
							<HelpCircle />
							{t("guestCanvas.help")}
						</button>
						<button type="button" onClick={onSave}>
							{t("guestCanvas.saveToCloud")}
						</button>
						<a href={DISCORD_URL} target="_blank" rel="noreferrer">
							<Users />
							{t("guestWelcome.community")}
						</a>
						{!isLoggedIn && (
							<Link
								to={`/login?redirect=${encodeURIComponent(publicPath("/"))}`}
							>
								{t("guestCanvas.signIn")}
							</Link>
						)}
						{!isLoggedIn && (
							<Link to="/register">{t("guestCanvas.signUp")}</Link>
						)}
					</nav>
					<a
						className="studio-selfhost"
						href="https://skedra.xyz/docs/self-host/"
					>
						{t("guestCanvas.selfHost.title")}
						<ArrowRight />
					</a>
				</section>
			</div>
		</div>
	);
}
