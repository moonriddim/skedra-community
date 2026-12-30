import {
	CANVAS_BOUNDS_ELEMENT_TYPES,
	CANVAS_ELEMENT_TYPES,
} from "@skedra/canvas-core";
import { z } from "zod";

/** Erlaubte Element-Typen fuer die Public API. */
export const canvasElementTypeSchema = z.enum(CANVAS_ELEMENT_TYPES);

/** Einzelnes Element zum Hinzufuegen via REST/MCP. */
export const addCanvasElementSchema = z
	.object({
		id: z.string().min(1).optional(),
		type: canvasElementTypeSchema,
		x: z
			.number()
			.describe(
				"Board pixels from (0,0), positive right. Left edge of the unrotated box; local origin for path points.",
			),
		y: z
			.number()
			.describe(
				"Board pixels from (0,0), positive down. Top edge of the unrotated box; local origin for path points.",
			),
		width: z
			.number()
			.positive()
			.describe(
				"Unrotated box width in px (>0). Standalone text boxes render at least 20 px wide. Text wraps inside the padding. Use 1 for a vertical path with zero x span.",
			),
		height: z
			.number()
			.positive()
			.describe(
				"Unrotated box height in px (>0). Standalone text boxes render at least 20 px high. Allow for all lines and padding to avoid clipping. Use 1 for a horizontal path with zero y span.",
			),
		rotation: z
			.number()
			.optional()
			.describe(
				"Degrees clockwise about (x + width/2, y + height/2); 0 is unrotated.",
			),
		fill: z.string().optional(),
		stroke: z.string().optional(),
		strokeWidth: z
			.number()
			.optional()
			.describe(
				"Stroke thickness in px (default 2). A centered outline extends half its width beyond each edge without enlarging the box.",
			),
		strokeStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
		opacity: z
			.number()
			.min(0)
			.max(100)
			.optional()
			.describe("Opacity in percent: 0 transparent, 100 opaque (default)."),
		locked: z.boolean().optional(),
		groupId: z
			.string()
			.nullable()
			.optional()
			.describe(
				"Share a nonempty ID across elements to select and move them together in the editor. Use null to ungroup. API edits still target individual IDs.",
			),
		flipX: z.boolean().optional(),
		flipY: z.boolean().optional(),
		link: z.string().optional(),
		text: z.string().optional(),
		fontSize: z
			.number()
			.optional()
			.describe(
				"Text size in px (default 16). Budget 1.4 × fontSize per line plus padding. Newlines are preserved; wider glyphs or larger type can cause extra wrapping.",
			),
		fontFamily: z
			.string()
			.optional()
			.describe(
				'CSS font stack. Generic canvas text defaults to Kalam, Architects Daughter, Segoe Print, cursive. Browsers fall back by availability and glyph; try "Noto Sans SC, system-ui, sans-serif" for Chinese.',
			),
		fontWeight: z.enum(["normal", "bold"]).optional(),
		fontStyle: z.enum(["normal", "italic"]).optional(),
		textDecoration: z.enum(["none", "underline"]).optional(),
		textAlign: z.enum(["left", "center", "right"]).optional(),
		textColor: z.string().optional(),
		points: z
			.array(z.tuple([z.number(), z.number()]))
			.min(2)
			.optional(),
		arrowMode: z
			.enum(["straight", "curve", "elbow"])
			.optional()
			.describe(
				"Open lines/arrows: straight (default) joins points in order; curve uses 3 points for quadratic or 4 for cubic Bézier, smoothing longer paths. Elbow rounds supplied bends; provide distinct axis-aligned waypoints, not just endpoints. Two points always draw a straight segment.",
			),
		arrowHeadStart: z.enum(["none", "arrow", "triangle", "dot"]).optional(),
		arrowHeadEnd: z.enum(["none", "arrow", "triangle", "dot"]).optional(),
		frameId: z
			.string()
			.optional()
			.describe(
				"ID of an existing frame element, not its label or a group ID. Members still use absolute board coordinates. A group can belong to a frame: set frameId on each member.",
			),
		frameLabel: z.string().optional(),
		cornerRadius: z.number().optional(),
		cornerRadiusPercent: z.number().min(0).max(100).optional(),
		arcStartAngle: z.number().optional(),
		arcEndAngle: z.number().optional(),
		pathTrimStart: z.number().min(0).lt(1).optional(),
		pathTrimEnd: z.number().min(0).lt(1).optional(),
		cloudArcRadius: z.number().min(4).max(48).optional(),
		pyramidSections: z.number().int().min(1).max(12).optional(),
		polygonSides: z.number().int().min(4).max(12).optional(),
		closed: z.boolean().optional(),
		arrowHeadScale: z.number().min(0.25).max(4).optional(),
		arrowHeadFilled: z.boolean().optional(),
		roughness: z.number().optional(),
		roughFillStyle: z
			.enum(["solid", "hachure", "cross-hatch", "dots", "dashed"])
			.optional(),
		roughFillScale: z.number().optional(),
		stackIndex: z.string().min(1).optional(),
		customData: z.record(z.string(), z.unknown()).optional(),
	})
	.passthrough();

export const addCanvasElementsSchema = z.object({
	elements: z.array(addCanvasElementSchema).min(1).max(100),
});

/** Canonical bounds-only input used by transports such as the MCP. */
export const canvasBoundsElementInputSchema = addCanvasElementSchema
	.pick({
		type: true,
		x: true,
		y: true,
		width: true,
		height: true,
		rotation: true,
		fill: true,
		stroke: true,
		strokeWidth: true,
		strokeStyle: true,
		opacity: true,
		locked: true,
		groupId: true,
		flipX: true,
		flipY: true,
		text: true,
		fontSize: true,
		fontFamily: true,
		fontWeight: true,
		fontStyle: true,
		textDecoration: true,
		textAlign: true,
		textColor: true,
		points: true,
		arrowMode: true,
		arrowHeadStart: true,
		arrowHeadEnd: true,
		frameId: true,
		frameLabel: true,
		cornerRadius: true,
		cornerRadiusPercent: true,
		arcStartAngle: true,
		arcEndAngle: true,
		pathTrimStart: true,
		pathTrimEnd: true,
		cloudArcRadius: true,
		pyramidSections: true,
		polygonSides: true,
		closed: true,
		arrowHeadScale: true,
		arrowHeadFilled: true,
		roughness: true,
		roughFillStyle: true,
		roughFillScale: true,
	})
	.extend({ type: z.enum(CANVAS_BOUNDS_ELEMENT_TYPES) });

export type CanvasBoundsElementInput = z.infer<
	typeof canvasBoundsElementInputSchema
>;

const fields = addCanvasElementSchema.shape;
const canvasElementVisualUpdateShape = {
	x: fields.x.optional(),
	y: fields.y.optional(),
	width: fields.width.optional(),
	height: fields.height.optional(),
	rotation: fields.rotation,
	fill: z.string().optional(),
	stroke: z.string().optional(),
	strokeWidth: fields.strokeWidth,
	strokeStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
	opacity: fields.opacity,
	locked: z.boolean().optional(),
	groupId: fields.groupId,
	flipX: z.boolean().optional(),
	flipY: z.boolean().optional(),
	text: z.string().optional(),
	fontSize: fields.fontSize,
	fontFamily: fields.fontFamily,
	fontWeight: z.enum(["normal", "bold"]).optional(),
	fontStyle: z.enum(["normal", "italic"]).optional(),
	textDecoration: z.enum(["none", "underline"]).optional(),
	textAlign: z.enum(["left", "center", "right"]).optional(),
	textColor: z.string().optional(),
	points: z
		.array(z.tuple([z.number(), z.number()]))
		.min(2)
		.optional(),
	arrowMode: fields.arrowMode,
	arrowHeadStart: z.enum(["none", "arrow", "triangle", "dot"]).optional(),
	arrowHeadEnd: z.enum(["none", "arrow", "triangle", "dot"]).optional(),
	frameId: fields.frameId,
	frameLabel: z.string().optional(),
	cornerRadius: z.number().optional(),
	cornerRadiusPercent: z.number().min(0).max(100).optional(),
	arcStartAngle: z.number().optional(),
	arcEndAngle: z.number().optional(),
	pathTrimStart: z.number().min(0).lt(1).optional(),
	pathTrimEnd: z.number().min(0).lt(1).optional(),
	cloudArcRadius: z.number().min(4).max(48).optional(),
	pyramidSections: z.number().int().min(1).max(12).optional(),
	polygonSides: z.number().int().min(4).max(12).optional(),
	closed: z.boolean().optional(),
	arrowHeadScale: z.number().min(0.25).max(4).optional(),
	arrowHeadFilled: z.boolean().optional(),
	roughness: z.number().optional(),
	roughFillStyle: z
		.enum(["solid", "hachure", "cross-hatch", "dots", "dashed"])
		.optional(),
	roughFillScale: z.number().optional(),
};

/** Safe visual changes for transports that expose semantic layer operations. */
export const canvasElementVisualUpdateSchema = z
	.object(canvasElementVisualUpdateShape)
	.strict()
	.refine((value) => Object.keys(value).length > 0, {
		message: "Mindestens ein Feld zum Aktualisieren erforderlich",
	});

/** Partielles Update eines bestehenden Elements via REST. */
export const updateCanvasElementSchema = z
	.object({
		...canvasElementVisualUpdateShape,
		stackIndex: z.string().min(1).optional(),
		customData: z.record(z.string(), z.unknown()).optional(),
	})
	.refine((value) => Object.keys(value).length > 0, {
		message: "Mindestens ein Feld zum Aktualisieren erforderlich",
	});

export type UpdateCanvasElementInput = z.infer<
	typeof updateCanvasElementSchema
>;

export type AddCanvasElementInput = z.infer<typeof addCanvasElementSchema>;
