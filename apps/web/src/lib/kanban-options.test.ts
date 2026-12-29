import assert from "node:assert/strict";
import test from "node:test";
import { loadI18nMessages } from "@/lib/i18n";
import { useLocaleStore } from "@/stores/locale";
import {
	getDefaultKanbanBoardLists,
	getDefaultKanbanCardTitle,
	getDefaultKanbanListName,
	getKanbanPriorities,
} from "./canvas/kanban-options";

test("uses Chinese defaults for Kanban creation and priorities", async () => {
	await loadI18nMessages("zh-CN");
	const previous = useLocaleStore.getState().locale;
	useLocaleStore.setState({ locale: "zh-CN" });
	try {
		assert.equal(getDefaultKanbanCardTitle(), "新卡片");
		assert.equal(getDefaultKanbanListName(), "新列表");
		assert.deepEqual(getDefaultKanbanBoardLists(), [
			{ name: "待办", cards: ["任务 1", "任务 2"] },
			{ name: "进行中", cards: ["任务 3"] },
			{ name: "已完成", cards: [] },
		]);
		assert.deepEqual(
			getKanbanPriorities().map(({ value, label }) => ({ value, label })),
			[
				{ value: "low", label: "低" },
				{ value: "medium", label: "中" },
				{ value: "high", label: "高" },
				{ value: "urgent", label: "紧急" },
			],
		);
	} finally {
		useLocaleStore.setState({ locale: previous });
	}
});
