import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { SkedraApiClient } from "./client.js";
import { createSkedraMcpServer } from "./index.js";

const privateBoard = {
	id: "11111111-1111-4111-8111-111111111111",
	name: "Private notes",
	encryptionMode: "e2ee",
	isPublic: false,
} as const;
const otherBoard = {
	id: "22222222-2222-4222-8222-222222222222",
	name: "Planning",
	encryptionMode: "server",
} as const;
const e2eeKey = Buffer.alloc(32, 42).toString("base64url");

for (const base of ["https://boards.example.org/skedra", ""]) {
	test(`MCP board tools return ${base ? "configured" : "relative"} links without sharing or embedding secrets`, async (t) => {
		const env = {
			SKEDRA_API_URL: "http://localhost:3001/api/v1",
			SKEDRA_API_KEY: "sked_fixture_secret",
			SKEDRA_MCP_WEB_URL: base ? `${base}/` : undefined,
		};
		for (const [key, value] of Object.entries(env)) {
			const previous = process.env[key];
			t.after(() => {
				if (previous === undefined) delete process.env[key];
				else process.env[key] = previous;
			});
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}

		const calls: unknown[][] = [];
		const api = new Proxy({} as SkedraApiClient, {
			get(_target, method) {
				return async (...args: unknown[]) => {
					calls.push([method, ...args]);
					switch (method) {
						case "createBoard":
							return { board: { ...privateBoard }, e2eeKey };
						case "getBoard":
							return { board: { ...privateBoard } };
						case "listBoards":
							return { boards: [{ ...privateBoard }, { ...otherBoard }] };
						default:
							assert.fail(`Unexpected API call: ${String(method)}`);
					}
				};
			},
		});
		const server = createSkedraMcpServer(() => api);
		const client = new Client({ name: "board-links", version: "0.1.0" });
		const [left, right] = InMemoryTransport.createLinkedPair();
		t.after(async () => {
			await client.close();
			await server.close();
		});
		await server.connect(right);
		await client.connect(left);
		async function call(
			name: string,
			args: Record<string, unknown>,
		): Promise<unknown> {
			const result = await client.callTool({ name, arguments: args });
			assert.notEqual(result.isError, true, name);
			assert.ok(Array.isArray(result.content));
			const [block] = result.content;
			assert.equal(block.type, "text");
			return JSON.parse(block.text);
		}

		const board = { ...privateBoard, url: `${base}/board/${privateBoard.id}` };
		assert.deepEqual(
			await call("create_board", { name: board.name, encryptionMode: "e2ee" }),
			{ board, e2eeKey },
		);
		assert.deepEqual(await call("get_board", { boardId: board.id }), { board });
		assert.deepEqual(await call("list_boards", {}), {
			boards: [board, { ...otherBoard, url: `${base}/board/${otherBoard.id}` }],
		});
		assert.deepEqual(calls, [
			["createBoard", board.name, "e2ee"],
			["getBoard", board.id],
			["listBoards"],
		]);
	});
}
