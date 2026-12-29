import type { CanvasThemeState } from "@/lib/canvas/canvas-defaults";
import { getCanvasElementFactoryDefaults } from "@/lib/canvas/canvas-factory-defaults";
import {
	type CanvasElement,
	createBaseCanvasElement,
	createGanttChartElements,
	createKanbanBoardElements,
} from "@skedra/canvas-core";
import { ganttAppearance, ganttDateLabel } from "./gantt";
import { templateText } from "./shared";

export function createAiLaunchTemplate(
	cx: number,
	cy: number,
	theme?: CanvasThemeState,
): CanvasElement[] {
	const defaults = getCanvasElementFactoryDefaults(theme);
	const text = (key: string) => templateText(`aiLaunch.${key}`);
	const title = createBaseCanvasElement(defaults, {
		type: "text",
		x: cx - 700,
		y: cy - 620,
		width: 1150,
		height: 70,
		fill: "transparent",
		stroke: "transparent",
		strokeWidth: 0,
		text: text("title"),
		fontSize: 34,
		fontFamily: defaults.kanbanFontFamily ?? defaults.fontFamily,
		textAlign: "left",
	});
	const subtitle = createBaseCanvasElement(defaults, {
		type: "text",
		x: cx - 700,
		y: cy - 555,
		width: 1150,
		height: 52,
		fill: "transparent",
		stroke: "transparent",
		strokeWidth: 0,
		text: text("subtitle"),
		fontSize: 18,
		fontFamily: defaults.kanbanFontFamily ?? defaults.fontFamily,
		textAlign: "left",
	});

	const kanban = createKanbanBoardElements(defaults, {
		x: cx - 700,
		y: cy - 450,
		lists: [
			{ name: text("backlog"), cards: [text("landingPage"), text("posts")] },
			{ name: text("progress"), cards: [text("record"), text("registry")] },
			{ name: text("ready"), cards: [text("trial"), text("analytics")] },
		],
		defaultCardTitle: text("newTask"),
	});
	const tasks = [
		{
			id: "story",
			title: text("story"),
			startDay: 0,
			durationDays: 4,
			progress: 100,
			status: "completed" as const,
		},
		{
			id: "demo",
			title: text("demo"),
			startDay: 3,
			durationDays: 6,
			progress: 55,
			status: "active" as const,
		},
		{
			id: "docs",
			title: text("docs"),
			startDay: 5,
			durationDays: 5,
			progress: 35,
			status: "active" as const,
		},
		{
			id: "launch",
			title: text("launch"),
			startDay: 11,
			durationDays: 1,
			progress: 0,
			status: "planned" as const,
			milestone: true,
		},
	];
	const gantt = createGanttChartElements(defaults, {
		x: cx - 700,
		y: cy + 90,
		title: text("timeline"),
		startDate: new Date().toISOString().slice(0, 10),
		dayCount: 21,
		canvasViewportDayCount: 21,
		tasks,
		dependencies: [
			{ fromTaskId: "story", toTaskId: "demo" },
			{ fromTaskId: "demo", toTaskId: "launch" },
			{ fromTaskId: "docs", toTaskId: "launch" },
		],
		appearance: ganttAppearance(theme),
		dateLabel: ganttDateLabel,
		showToday: true,
		today: new Date().toISOString().slice(0, 10),
	});

	return [title, subtitle, ...kanban, ...gantt];
}
