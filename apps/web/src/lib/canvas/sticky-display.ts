import { translate } from "@/lib/i18n";
import { getCurrentLocale } from "@/stores/locale";
import {
	buildStickyNoteModeChange,
	getStickyNoteContent,
	getStickyNoteMode,
	isStickyNote,
} from "@skedra/canvas-core";

export {
	buildStickyNoteModeChange,
	getStickyNoteContent,
	getStickyNoteMode,
	isStickyNote,
};

const colors = [
	{ key: "yellow", value: "#FFF3BF" },
	{ key: "green", value: "#D3F9D8" },
	{ key: "blue", value: "#D0EBFF" },
	{ key: "pink", value: "#FFD6E0" },
	{ key: "orange", value: "#FFE0CC" },
	{ key: "purple", value: "#E5DBFF" },
];

export function getStickyColors() {
	const locale = getCurrentLocale();
	return colors.map(({ key, value }) => ({
		name: translate(locale, `stickyNotes.colors.${key}`),
		value,
	}));
}
