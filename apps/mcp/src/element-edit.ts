import type { CanvasElement, CanvasElementUpdate } from "@skedra/canvas-core";
import { canvasElementVisualUpdateSchema } from "@skedra/shared";
import { z } from "zod";
import { mcpCanvasPointsSchema } from "./canvas-points.js";

const visualChangesSchema = z
	.strictObject({
		...canvasElementVisualUpdateSchema.shape,
		points: mcpCanvasPointsSchema.optional(),
	})
	.refine((value) => Object.keys(value).length > 0, {
		message: "Mindestens ein Feld zum Aktualisieren erforderlich",
	});

export const elementEditSchema = z
	.object({
		elementId: z
			.string()
			.min(1)
			.describe("Existing ID from get_board_canvas_state."),
		changes: visualChangesSchema,
	})
	.strict()
	.describe(
		'Patch existing elements by ID, not new objects as in add_board_elements. Supply only changed fields; scalar position/size fields use absolute board values, while points remain local [dx,dy] offsets from the element x/y. Omitted fields stay unchanged. Example edits: [{"elementId":"title-id","changes":{"text":"复核"}},{"elementId":"body-id","changes":{"text":"已检查\\n待提交","height":72}}]. Use reorder_board_elements, not zIndex, for existing layers.',
	);

export type McpCanvasElementEdit = z.infer<typeof elementEditSchema>;

export function buildMcpElementUpdates(
	elements: Iterable<CanvasElement>,
	edits: readonly McpCanvasElementEdit[],
): CanvasElementUpdate[] {
	const currentIds = new Set(Array.from(elements, (element) => element.id));
	const missingIds = Array.from(
		new Set(
			edits
				.map((edit) => edit.elementId)
				.filter((elementId) => !currentIds.has(elementId)),
		),
	);
	if (missingIds.length > 0) {
		throw new Error(`Canvas-Elemente nicht gefunden: ${missingIds.join(", ")}`);
	}

	return edits.map((edit) => ({
		id: edit.elementId,
		changes: edit.changes,
	}));
}
