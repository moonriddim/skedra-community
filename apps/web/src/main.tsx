import { useCanvasStore } from "@/hooks/use-canvas-store";
import {
	installChunkLoadRecovery,
	markChunkLoadingHealthy,
} from "@/lib/chunk-recovery";
import { loadI18nMessages } from "@/lib/i18n";
import { getCurrentLocale, initLocale } from "@/stores/locale";
import { initTheme } from "@/stores/theme";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./app.css";

initLocale();
initTheme();
useCanvasStore.getState().syncTheme();
installChunkLoadRecovery();

async function bootstrap() {
	await loadI18nMessages(getCurrentLocale());

	const rootElement = document.getElementById("root");
	if (!rootElement) {
		throw new Error("Root element not found");
	}

	createRoot(rootElement).render(<App />);
	markChunkLoadingHealthy();
}

// These labels must be available even when the locale bundle fails to load.
const loadErrors = {
	de: {
		message: "Skedra konnte nicht geladen werden. Bitte lade die Seite neu.",
		reload: "Neu laden",
	},
	en: {
		message: "Skedra could not be loaded. Please reload the page.",
		reload: "Reload",
	},
	"zh-CN": { message: "无法加载 Skedra，请重新加载页面。", reload: "重新加载" },
};

function renderBootstrapError(error: unknown) {
	const labels = loadErrors[getCurrentLocale()];
	console.error("Skedra bootstrap failed", error);
	const rootElement = document.getElementById("root");
	if (!rootElement) return;
	const container = document.createElement("main");
	container.className =
		"flex min-h-screen items-center justify-center bg-background p-6 text-foreground";
	const message = document.createElement("p");
	message.textContent = labels.message;
	const reload = document.createElement("button");
	reload.type = "button";
	reload.className =
		"ml-4 rounded-md bg-primary px-4 py-2 text-primary-foreground";
	reload.textContent = labels.reload;
	reload.addEventListener("click", () => window.location.reload());
	container.append(message, reload);
	rootElement.replaceChildren(container);
}

void bootstrap().catch(renderBootstrapError);
