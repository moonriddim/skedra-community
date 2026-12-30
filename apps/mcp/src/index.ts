#!/usr/bin/env node
/**
 * Skedra MCP Server — verbindet Agents mit der Skedra Public API.
 *
 * Env:
 *   SKEDRA_API_URL  — z.B. http://localhost:3001/api/v1
 *   SKEDRA_API_KEY  — sked_… Key aus den Skedra-Einstellungen
 *   SKEDRA_MCP_WEB_URL — optional public web origin and proxy path for board links
 */

import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
	type CanvasElement,
	type CanvasMutationPlan,
	applyCanvasMutationPlan,
	createGanttChartElements,
	createKanbanBoardElements,
	createSequenceDiagramElements,
	getGanttChartSummaries,
	getSequenceDiagramSummaries,
	planGanttChartEdit,
	planSequenceDiagramEdit,
} from "@skedra/canvas-core";
import {
	aiGanttChartEditActionSchema,
	aiSequenceDiagramEditActionSchema,
} from "@skedra/shared/ai-generation";
import { z } from "zod";
import { createBoardUrlBuilder } from "./board-url.js";
import {
	type EncryptedBoardUpdate,
	createPlainCanvasMutationUpdate,
	decryptBoardState,
	encryptCanvasMutationUpdate,
	readPlainBoardState,
} from "./canvas-e2ee.js";
import { type SkedraApiClient, createSkedraClientFromEnv } from "./client.js";
import { buildMcpElementUpdates, elementEditSchema } from "./element-edit.js";
import {
	createMcpCanvasElement,
	elementInputSchema,
	orderMcpCanvasElementInputs,
} from "./element-input.js";
import { buildMcpLayerUpdates, layerOperationSchema } from "./layer-order.js";
import { getMcpSequenceAppearance } from "./sequence-appearance.js";

/** Factory-Defaults für Canvas-Elemente aus dem MCP (eigene IDs, neutraler Stroke). */
const elementDefaults = {
	createId: () => randomUUID(),
	stroke: "#1e1e1e",
};

async function pushBoardElements(
	client: SkedraApiClient,
	boardId: string,
	e2eeKey: string | undefined,
	elements: CanvasElement[],
) {
	const { board, updates } = await loadBoardMutationState(
		client,
		boardId,
		e2eeKey,
	);
	const result = await pushBoardMutation(
		client,
		boardId,
		e2eeKey,
		updates,
		board.encryptionMode,
		{ create: elements, update: [], deleteIds: [] },
	);
	return {
		added: elements.length,
		updateId: result.updateId,
		encryptionMode: result.encryptionMode,
	};
}

const UPDATE_PAGE_SIZE = 1000;

async function loadEncryptedBoardUpdates(
	client: SkedraApiClient,
	boardId: string,
): Promise<EncryptedBoardUpdate[]> {
	const updates: EncryptedBoardUpdate[] = [];
	let afterId: string | undefined;
	let afterCreatedAt: string | undefined;

	for (;;) {
		const page = await client.listBoardUpdates(boardId, {
			afterId,
			afterCreatedAt,
			limit: UPDATE_PAGE_SIZE,
		});
		updates.push(...page.updates);

		if (page.updates.length < UPDATE_PAGE_SIZE) break;
		const last = page.updates.at(-1);
		if (!last) break;
		afterId = last.id;
		afterCreatedAt = last.createdAt;
	}

	return updates;
}

async function readBoardState(
	client: SkedraApiClient,
	boardId: string,
	e2eeKey?: string,
) {
	const [{ board }, updates] = await Promise.all([
		client.getBoard(boardId),
		loadEncryptedBoardUpdates(client, boardId),
	]);
	if (board.encryptionMode === "e2ee" && !e2eeKey) {
		throw new Error(
			"Dieses Board ist E2EE-verschlüsselt. Übergib den e2eeKey aus Skedra.",
		);
	}
	const state =
		board.encryptionMode === "server"
			? readPlainBoardState(updates)
			: decryptBoardState(updates, e2eeKey as string);
	const lastUpdate = updates.at(-1);
	return {
		boardId,
		encryptionMode: board.encryptionMode,
		updateCount: updates.length,
		appliedUpdates: state.appliedUpdates,
		cursor: lastUpdate
			? { id: lastUpdate.id, createdAt: lastUpdate.createdAt }
			: null,
		elements: state.elements,
		views: state.views,
		canvasBg: state.canvasBg,
	};
}

async function loadBoardMutationState(
	client: SkedraApiClient,
	boardId: string,
	e2eeKey?: string,
) {
	const [{ board }, updates] = await Promise.all([
		client.getBoard(boardId),
		loadEncryptedBoardUpdates(client, boardId),
	]);
	if (board.encryptionMode === "e2ee" && !e2eeKey) {
		throw new Error(
			"Dieses Board ist E2EE-verschluesselt. Uebergib den e2eeKey aus Skedra.",
		);
	}
	const state =
		board.encryptionMode === "server"
			? readPlainBoardState(updates)
			: decryptBoardState(updates, e2eeKey as string);
	return { board, updates, state };
}

async function pushBoardMutation(
	client: SkedraApiClient,
	boardId: string,
	e2eeKey: string | undefined,
	updates: EncryptedBoardUpdate[],
	encryptionMode: "server" | "e2ee",
	plan: CanvasMutationPlan,
) {
	if (encryptionMode === "server") {
		const mutation = createPlainCanvasMutationUpdate(updates, plan);
		const result = await client.appendBoardUpdate(boardId, {
			clientId: `mcp-${randomUUID()}`,
			update: mutation.update,
		});
		return {
			changed: mutation.changed,
			updateId: result.id,
			encryptionMode,
		};
	}
	if (!e2eeKey) {
		throw new Error(
			"Dieses Board ist E2EE-verschluesselt. Uebergib den e2eeKey aus Skedra.",
		);
	}
	const mutation = encryptCanvasMutationUpdate(updates, e2eeKey, plan);
	const result = await client.appendBoardUpdate(boardId, {
		clientId: `mcp-${randomUUID()}`,
		keyHash: mutation.keyHash,
		update: mutation.update,
	});
	return {
		changed: mutation.changed,
		updateId: result.id,
		encryptionMode,
	};
}

/** Lazy init — der Key wird erst beim ersten Tool-Aufruf benoetigt, nicht beim Prozessstart. */
export function createSkedraMcpServer(
	clientFactory: () => SkedraApiClient = createSkedraClientFromEnv,
	{ webUrl, appUrl }: { webUrl?: string; appUrl?: string } = {
		webUrl: process.env.SKEDRA_MCP_WEB_URL,
	},
) {
	const urlForBoard = createBoardUrlBuilder(webUrl, appUrl);
	let client: SkedraApiClient | null = null;
	const getClient = () => {
		if (!client) client = clientFactory();
		return client;
	};

	const server = new McpServer(
		{
			name: "skedra",
			version: "0.1.0",
		},
		{
			instructions:
				"Skedra Whiteboard MCP. Nutze list_boards zuerst und get_board_canvas_state, wenn du bestehende Inhalte lesen oder mit edit_board_elements bearbeiten musst. Schichte überlappende neue Elemente mit zIndex in add_board_elements (Hintergrund klein, Beschriftung gross) und korrigiere bestehende Ebenen mit reorder_board_elements. Für Sequenzdiagramme nutze list_sequence_diagrams vor edit_sequence_diagram. Für Projektpläne nutze list_gantt_charts vor edit_gantt_chart, damit chartId, taskId und dependencyIndex stimmen. Für strukturierte Inhalte stehen create_kanban_board, create_sequence_diagram und create_gantt_chart bereit. Serverseitig verschlüsselte Boards funktionieren automatisch mit API-Key und Board-Berechtigung. Nur E2EE-Boards benötigen zusätzlich den e2eeKey aus Skedra. Alle Änderungen erscheinen sofort live. " +
				"Board-Links nutzen SKEDRA_MCP_WEB_URL, dann APP_URL (nur beim HTTP-Server), sonst den relativen Pfad /board/<id>; Links teilen kein Board und enthalten keine Secrets.",
		},
	);

	function textResult(data: unknown) {
		return {
			content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
		};
	}

	function withBoardUrl(board: unknown) {
		if (
			!board ||
			typeof board !== "object" ||
			!("id" in board) ||
			typeof board.id !== "string"
		) {
			return board;
		}
		return { ...board, url: urlForBoard(board.id) };
	}

	function boardMetadataResult(
		result: { board: unknown } | { boards: unknown[] },
	) {
		return textResult(
			"boards" in result
				? { ...result, boards: result.boards.map(withBoardUrl) }
				: { ...result, board: withBoardUrl(result.board) },
		);
	}

	server.registerTool(
		"list_boards",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Boards auflisten",
			description:
				"Listet alle aktiven Whiteboards des authentifizierten Users.",
			inputSchema: z.object({}),
		},
		async () => boardMetadataResult(await getClient().listBoards()),
	);

	server.registerTool(
		"list_archived_boards",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Archivierte Boards",
			description: "Listet Boards im Papierkorb.",
			inputSchema: z.object({}),
		},
		async () => boardMetadataResult(await getClient().listArchivedBoards()),
	);

	server.registerTool(
		"create_board",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Board erstellen",
			description:
				"Erstellt ein Skedra-Whiteboard. Serverseitige Verschlüsselung funktioniert automatisch; E2EE gibt zusätzlich einen clientseitigen Key zurück.",
			inputSchema: z.object({
				name: z.string().min(1).max(120).describe("Name des Boards"),
				encryptionMode: z.enum(["server", "e2ee"]).default("server"),
			}),
		},
		async ({ name, encryptionMode }) =>
			boardMetadataResult(await getClient().createBoard(name, encryptionMode)),
	);

	server.registerTool(
		"get_board",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Board abrufen",
			description: "Gibt Metadaten eines Boards zurueck.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
			}),
		},
		async ({ boardId }) =>
			boardMetadataResult(await getClient().getBoard(boardId)),
	);

	server.registerTool(
		"get_board_canvas_state",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Canvas-Zustand lesen",
			description:
				"Liest Canvas-Elemente und Views. Serverseitig verschlüsselte Boards funktionieren automatisch; E2EE-Boards benötigen den e2eeKey.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z
					.string()
					.min(20)
					.optional()
					.describe(
						"Board-Schlüssel aus #skedraKey der Board-URL oder aus create_board.",
					),
			}),
		},
		async ({ boardId, e2eeKey }) =>
			textResult(await readBoardState(getClient(), boardId, e2eeKey)),
	);

	server.registerTool(
		"update_board",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: true,
			},
			title: "Board umbenennen",
			description: "Ändert den Namen eines Boards.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				name: z.string().min(1).max(120),
			}),
		},
		async ({ boardId, name }) =>
			textResult(await getClient().updateBoard(boardId, name)),
	);

	server.registerTool(
		"archive_board",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: true,
			},
			title: "Board archivieren",
			description: "Verschiebt ein Board in den Papierkorb.",
			inputSchema: z.object({ boardId: z.string().uuid() }),
		},
		async ({ boardId }) => textResult(await getClient().archiveBoard(boardId)),
	);

	server.registerTool(
		"restore_board",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Board wiederherstellen",
			description: "Stellt ein archiviertes Board wieder her.",
			inputSchema: z.object({ boardId: z.string().uuid() }),
		},
		async ({ boardId }) => textResult(await getClient().restoreBoard(boardId)),
	);

	server.registerTool(
		"permanent_delete_board",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: true,
			},
			title: "Board endgueltig loeschen",
			description:
				"Loescht ein archiviertes Board unwiderruflich (Papierkorb). Erfordert boards:delete Scope.",
			inputSchema: z.object({ boardId: z.string().uuid() }),
		},
		async ({ boardId }) =>
			textResult(await getClient().permanentDeleteBoard(boardId)),
	);

	// Realtime-E2EE-Schreibpfad: Elemente werden im MCP verschlüsselt (canvas-e2ee.ts)
	// und über POST /boards/:id/updates angehängt. Der Server sieht nur Ciphertext; die
	// Änderung erscheint dank Live-Bus sofort bei allen Web-Clients. Der Agent muss den
	// E2EE-Schlüssel (#skedraKey aus der Board-URL) übergeben; create_board liefert ihn.

	server.registerTool(
		"add_board_elements",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Canvas-Elemente hinzufügen",
			description:
				"Fügt Shapes und Texte oberhalb bestehender Inhalte hinzu. Die Reihenfolge im Request bleibt stabil; mit zIndex werden Elemente innerhalb des neuen Batches geschichtet (kleinere Werte hinten, grössere vorne). Serverseitig verschlüsselte Boards funktionieren automatisch; E2EE-Boards benötigen den e2eeKey. Erscheint sofort live.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				elements: z.array(elementInputSchema).min(1).max(100),
			}),
		},
		async ({ boardId, e2eeKey, elements }) => {
			const built = orderMcpCanvasElementInputs(elements).map((element) =>
				createMcpCanvasElement(elementDefaults, element),
			);
			return textResult(
				await pushBoardElements(getClient(), boardId, e2eeKey, built),
			);
		},
	);

	server.registerTool(
		"edit_board_elements",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: true,
			},
			title: "Canvas-Elemente bearbeiten",
			description:
				"Bearbeitet vorhandene Elemente atomar: Position, Grösse, Text, Farben, Linien, Typografie, Rotation, Deckkraft und weitere visuelle Eigenschaften. Nutze get_board_canvas_state zuerst für die Element-IDs und reorder_board_elements für Ebenenänderungen.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				edits: z.array(elementEditSchema).min(1).max(100),
			}),
		},
		async ({ boardId, e2eeKey, edits }) => {
			const { board, updates, state } = await loadBoardMutationState(
				getClient(),
				boardId,
				e2eeKey,
			);
			const elementUpdates = buildMcpElementUpdates(state.elements, edits);
			return textResult(
				await pushBoardMutation(
					getClient(),
					boardId,
					e2eeKey,
					updates,
					board.encryptionMode,
					{ create: [], update: elementUpdates, deleteIds: [] },
				),
			);
		},
	);

	server.registerTool(
		"reorder_board_elements",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: true,
			},
			title: "Canvas-Ebenen ändern",
			description:
				"Ändert die Ebenenreihenfolge vorhandener Canvas-Elemente deterministisch. Nutze get_board_canvas_state zuerst, um die Element-IDs zu lesen.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				elementIds: z.array(z.string().min(1)).min(1).max(100),
				operation: layerOperationSchema,
			}),
		},
		async ({ boardId, e2eeKey, elementIds, operation }) => {
			const { board, updates, state } = await loadBoardMutationState(
				getClient(),
				boardId,
				e2eeKey,
			);
			const layerUpdates = buildMcpLayerUpdates(
				state.elements,
				elementIds,
				operation,
			);
			if (layerUpdates.length === 0) {
				return textResult({
					changed: 0,
					updateId: null,
					encryptionMode: board.encryptionMode,
				});
			}
			return textResult(
				await pushBoardMutation(
					getClient(),
					boardId,
					e2eeKey,
					updates,
					board.encryptionMode,
					{ create: [], update: layerUpdates, deleteIds: [] },
				),
			);
		},
	);

	server.registerTool(
		"create_kanban_board",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Kanban-Board erzeugen",
			description:
				"Erzeugt ein Kanban-Board. Serverseitig verschlüsselte Boards funktionieren automatisch; E2EE-Boards benötigen den e2eeKey. Erscheint sofort live.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				x: z.number().optional(),
				y: z.number().optional(),
				lists: z
					.array(
						z.object({
							name: z.string().min(1),
							cards: z.array(z.string()).default([]),
						}),
					)
					.min(1)
					.max(12),
			}),
		},
		async ({ boardId, e2eeKey, x, y, lists }) => {
			const built = createKanbanBoardElements(elementDefaults, {
				x: x ?? 100,
				y: y ?? 100,
				lists: lists.map((list) => ({ name: list.name, cards: list.cards })),
			});
			return textResult(
				await pushBoardElements(getClient(), boardId, e2eeKey, built),
			);
		},
	);

	server.registerTool(
		"create_gantt_chart",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Gantt-Diagramm erzeugen",
			description:
				"Erzeugt einen strukturierten Projektzeitplan mit Aufgaben, Fortschritt, Meilensteinen und Abhängigkeiten. Serverseitig verschlüsselte Boards funktionieren automatisch; E2EE-Boards benötigen den e2eeKey.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				x: z.number().optional(),
				y: z.number().optional(),
				title: z.string().min(1).optional(),
				startDate: z
					.string()
					.regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD erwartet")
					.optional(),
				dayCount: z.number().int().min(7).max(180).optional(),
				tasks: z
					.array(
						z.object({
							id: z.string().min(1),
							title: z.string().min(1),
							startDay: z.number().int().min(0),
							durationDays: z.number().int().min(1),
							progress: z.number().min(0).max(100).optional(),
							status: z
								.enum(["planned", "active", "completed", "delayed"])
								.optional(),
							owner: z.string().optional(),
							color: z.string().optional(),
							milestone: z.boolean().optional(),
							critical: z.boolean().optional(),
							group: z.boolean().optional(),
							parentId: z.string().optional(),
							collapsed: z.boolean().optional(),
						}),
					)
					.min(1)
					.max(40),
				dependencies: z
					.array(
						z.object({
							fromTaskId: z.string().min(1),
							toTaskId: z.string().min(1),
							type: z
								.enum([
									"finish-to-start",
									"start-to-start",
									"finish-to-finish",
									"start-to-finish",
								])
								.optional(),
						}),
					)
					.max(80)
					.optional(),
			}),
		},
		async ({
			boardId,
			e2eeKey,
			x,
			y,
			title,
			startDate,
			dayCount,
			tasks,
			dependencies,
		}) => {
			const built = createGanttChartElements(elementDefaults, {
				x: x ?? 100,
				y: y ?? 100,
				title,
				startDate,
				dayCount,
				tasks,
				dependencies,
				fontFamily: "system-ui, sans-serif",
			});
			return textResult(
				await pushBoardElements(getClient(), boardId, e2eeKey, built),
			);
		},
	);

	server.registerTool(
		"list_gantt_charts",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Projektpläne lesen",
			description:
				"Listet strukturierte Projektpläne mit chartId, Aufgaben, Meilensteinen und nummerierten Abhängigkeiten auf. Vor edit_gantt_chart verwenden.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
			}),
		},
		async ({ boardId, e2eeKey }) => {
			const state = await readBoardState(getClient(), boardId, e2eeKey);
			return textResult({
				boardId,
				charts: getGanttChartSummaries(state.elements).map((chart) => ({
					...chart,
					dependencies: chart.dependencies.map((dependency, index) => ({
						index,
						...dependency,
					})),
				})),
			});
		},
	);

	server.registerTool(
		"edit_gantt_chart",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: true,
			},
			title: "Projektplan bearbeiten",
			description:
				"Bearbeitet einen vorhandenen Projektplan atomar. Unterstützt Plan-Metadaten, Aufgaben, Meilensteine, Gruppen, Verschiebungen, Fortschritt, Status und Abhängigkeiten. IDs vorher mit list_gantt_charts lesen.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				chartId: z.string().min(1).max(160),
				action: aiGanttChartEditActionSchema.describe(
					"Semantische Einzelaktion für den Projektplan.",
				),
			}),
		},
		async ({ boardId, e2eeKey, chartId, action }) => {
			const mutationState = await loadBoardMutationState(
				getClient(),
				boardId,
				e2eeKey,
			);
			const planned = planGanttChartEdit({
				defaults: elementDefaults,
				elements: mutationState.state.elements,
				chartId,
				action,
				buildOptions: {
					fontFamily: "system-ui, sans-serif",
					today: new Date().toISOString().slice(0, 10),
				},
			});
			if (!planned) {
				throw new Error(
					"Projektplan-Aktion konnte nicht angewendet werden. Prüfe chartId, taskId und dependencyIndex mit list_gantt_charts.",
				);
			}
			const pushed = await pushBoardMutation(
				getClient(),
				boardId,
				e2eeKey,
				mutationState.updates,
				mutationState.board.encryptionMode,
				planned.plan,
			);
			return textResult({
				...pushed,
				operation: action.operation,
				affectedTaskId: planned.affectedTaskId,
				chart: {
					id: chartId,
					...planned.document,
					appearance: undefined,
					dependencies: planned.document.dependencies.map(
						(dependency, index) => ({ index, ...dependency }),
					),
				},
			});
		},
	);

	server.registerTool(
		"create_sequence_diagram",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Sequenzdiagramm erzeugen",
			description:
				"Erzeugt ein strukturiertes, im Sequenzdiagramm-Editor weiterbearbeitbares Diagramm aus Mermaid-Sequenzsyntax. Serverseitig verschlüsselte Boards funktionieren automatisch; E2EE-Boards benötigen den e2eeKey.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				theme: z
					.enum(["light", "dark"])
					.optional()
					.describe(
						"Farbschema des Diagramms. Ohne Angabe wird der gespeicherte Canvas-Hintergrund verwendet; bei einem Theme-Hintergrund gilt dark.",
					),
				x: z.number().optional(),
				y: z.number().optional(),
				source: z
					.string()
					.min(20)
					.max(12_000)
					.refine(
						(value) =>
							/^\s*(?:```(?:mermaid)?\s*)?sequenceDiagram\b/iu.test(value),
						"Mermaid-Sequenzsyntax muss mit sequenceDiagram beginnen.",
					),
			}),
		},
		async ({ boardId, e2eeKey, x, y, source, theme }) => {
			const mutationState = await loadBoardMutationState(
				getClient(),
				boardId,
				e2eeKey,
			);
			const built = createSequenceDiagramElements({
				source,
				x: x ?? 100,
				y: y ?? 100,
				defaults: elementDefaults,
				appearance: getMcpSequenceAppearance(
					mutationState.state.canvasBg,
					theme,
				),
			});
			const pushed = await pushBoardMutation(
				getClient(),
				boardId,
				e2eeKey,
				mutationState.updates,
				mutationState.board.encryptionMode,
				{ create: built, update: [], deleteIds: [] },
			);
			return textResult({
				added: built.length,
				updateId: pushed.updateId,
				encryptionMode: pushed.encryptionMode,
			});
		},
	);

	server.registerTool(
		"list_sequence_diagrams",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Sequenzdiagramme lesen",
			description:
				"Listet strukturierte Sequenzdiagramme mit diagramId, Teilnehmer-IDs, Nachrichten und eventIndex auf. Vor edit_sequence_diagram verwenden.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
			}),
		},
		async ({ boardId, e2eeKey }) => {
			const state = await readBoardState(getClient(), boardId, e2eeKey);
			return textResult({
				boardId,
				diagrams: getSequenceDiagramSummaries(state.elements),
			});
		},
	);

	server.registerTool(
		"edit_sequence_diagram",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: false,
				destructiveHint: true,
			},
			title: "Sequenzdiagramm bearbeiten",
			description:
				"Bearbeitet ein vorhandenes strukturiertes Sequenzdiagramm atomar. Unterstützt Teilnehmer/Nachrichten hinzufügen, Nachrichten ändern/löschen, Aktivierung sowie Bedingung oder Wiederholung. IDs und eventIndex vorher mit list_sequence_diagrams lesen.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				e2eeKey: z.string().min(20).optional(),
				theme: z.enum(["light", "dark"]).optional(),
				diagramId: z.string().min(1).max(160),
				action: aiSequenceDiagramEditActionSchema.describe(
					"Semantische Einzelaktion für das Sequenzdiagramm.",
				),
			}),
		},
		async ({ boardId, e2eeKey, diagramId, action, theme }) => {
			const mutationState = await loadBoardMutationState(
				getClient(),
				boardId,
				e2eeKey,
			);
			const elements = new Map(
				mutationState.state.elements.map((element) => [element.id, element]),
			);
			const plan = planSequenceDiagramEdit({
				elements,
				diagramId,
				action,
				defaults: elementDefaults,
				appearance: getMcpSequenceAppearance(
					mutationState.state.canvasBg,
					theme,
				),
			});
			if (!plan) {
				throw new Error(
					"Sequenzdiagramm-Aktion konnte nicht angewendet werden. Prüfe diagramId, Teilnehmer-IDs und eventIndex mit list_sequence_diagrams.",
				);
			}
			const pushed = await pushBoardMutation(
				getClient(),
				boardId,
				e2eeKey,
				mutationState.updates,
				mutationState.board.encryptionMode,
				plan,
			);
			const nextElements = applyCanvasMutationPlan(
				mutationState.state.elements,
				plan,
			);
			return textResult({
				...pushed,
				operation: action.operation,
				diagram: getSequenceDiagramSummaries(nextElements).find(
					(diagram) => diagram.id === diagramId,
				),
			});
		},
	);

	server.registerTool(
		"list_board_team_roles",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Board-Team-Rollen",
			description:
				"Listet Team-Rollen, die fuer direkte Board-Einladungen verwendet werden koennen.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
			}),
		},
		async ({ boardId }) =>
			textResult(await getClient().listBoardTeamRoles(boardId)),
	);

	server.registerTool(
		"invite_board_member",
		{
			annotations: {
				readOnlyHint: false,
				openWorldHint: true,
				destructiveHint: false,
			},
			title: "Mitglied einladen",
			description:
				"Laedt einen registrierten User per E-Mail zum Board ein. Nutze vorher list_board_team_roles und uebergib die gewuenschte roleId.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				email: z.string().email(),
				roleId: z.string().uuid(),
			}),
		},
		async ({ boardId, email, roleId }) =>
			textResult(await getClient().inviteMember(boardId, email, roleId)),
	);

	server.registerTool(
		"list_activity",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Aktivitaeten",
			description: "Letzte Aktivitaeten ueber alle Boards.",
			inputSchema: z.object({
				limit: z.number().min(1).max(100).optional(),
			}),
		},
		async ({ limit }) =>
			textResult(await getClient().listActivity(limit ?? 30)),
	);

	server.registerTool(
		"list_board_activity",
		{
			annotations: {
				readOnlyHint: true,
				openWorldHint: false,
				destructiveHint: false,
			},
			title: "Board-Aktivitaeten",
			description: "Aktivitaeten fuer ein bestimmtes Board.",
			inputSchema: z.object({
				boardId: z.string().uuid(),
				limit: z.number().min(1).max(100).optional(),
			}),
		},
		async ({ boardId, limit }) =>
			textResult(await getClient().listBoardActivity(boardId, limit ?? 50)),
	);

	return server;
}

async function main() {
	const server = createSkedraMcpServer();
	const transport = new StdioServerTransport();
	await server.connect(transport);
}

const normalizedEntryPath = process.argv[1]?.replaceAll("\\", "/");
const isDirectRun =
	normalizedEntryPath?.endsWith("/apps/mcp/src/index.ts") === true ||
	normalizedEntryPath?.endsWith("/apps/mcp/dist/index.js") === true ||
	normalizedEntryPath?.includes("/node_modules/@skedra/mcp/dist/index.js") ===
		true;

if (isDirectRun) {
	main().catch((error) => {
		console.error("[skedra-mcp]", error);
		process.exit(1);
	});
}
