import { z } from "zod";

// Homogeneous array items work with Codex's schema parser; tuple items do not.
// Keep exactly two coordinates and the canonical tuple type after validation.
export const mcpCanvasPointsSchema = z
	.array(
		z
			.array(z.number())
			.length(2)
			.transform((point): [number, number] => [point[0], point[1]])
			.describe("[dx,dy] in px from the element's (x,y), before rotation."),
	)
	.min(2)
	.describe(
		'Ordered local points. Adding a line/arrow without points generates [[0,0],[width,height]]. Editing replaces the entire list only if supplied; changing bounds alone does not rescale points. Add examples (omit type in edits): horizontal {"type":"arrow","x":0,"y":0,"width":120,"height":1,"points":[[0,0],[120,0]]}; vertical {"type":"arrow","x":160,"y":0,"width":1,"height":80,"points":[[0,0],[0,80]]}; elbow {"type":"arrow","x":200,"y":0,"width":120,"height":80,"arrowMode":"elbow","points":[[0,0],[60,0],[60,80],[120,80]]}.',
	);
