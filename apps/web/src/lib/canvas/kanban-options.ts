import { translate } from "@/lib/i18n";
import { getCurrentLocale } from "@/stores/locale";
import type { KanbanPriority } from "@skedra/canvas-core";

export function getDefaultKanbanCardTitle(): string {
	return translate(getCurrentLocale(), "canvas.kanban.newCard");
}

export function getDefaultKanbanListName(): string {
	return translate(getCurrentLocale(), "kanbanDefaults.newList");
}

export function getDefaultKanbanBoardLists(): Array<{
	name: string;
	cards: string[];
}> {
	const locale = getCurrentLocale();
	const task = (number: number) =>
		translate(locale, "kanbanDefaults.task", { number });
	return [
		{
			name: translate(locale, "kanbanDefaults.todo"),
			cards: [task(1), task(2)],
		},
		{ name: translate(locale, "kanbanDefaults.inProgress"), cards: [task(3)] },
		{ name: translate(locale, "kanbanDefaults.done"), cards: [] },
	];
}

const priorities = [
	{ value: "low", color: "#69DB7C" },
	{ value: "medium", color: "#FFD43B" },
	{ value: "high", color: "#FFA94D" },
	{ value: "urgent", color: "#FF6B6B" },
] as const;

export function getKanbanPriorities(): {
	value: KanbanPriority;
	label: string;
	color: string;
}[] {
	const locale = getCurrentLocale();
	return priorities.map(({ value, color }) => ({
		value,
		color,
		label: translate(locale, `canvas.kanban.${value}`),
	}));
}
