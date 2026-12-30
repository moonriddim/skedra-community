import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { boardUrl } from "./board-url.js";
import { createSkedraClient } from "./client.js";
import { createSkedraMcpServer } from "./index.js";

test("board links prefer the configured web entry, preserving proxy paths and encoding IDs", () => {
	assert.equal(
		boardUrl(
			"one/two ?#%",
			"http://100.78.193.48:3000/team/skedra///",
			"https://app.example",
		),
		"http://100.78.193.48:3000/team/skedra/board/one%2Ftwo%20%3F%23%25",
	);
	assert.equal(
		boardUrl(
			"a",
			undefined,
			"https://app.example/team%20space/?token=private#key",
		),
		"https://app.example/team%20space/board/a",
	);
	assert.equal(boardUrl("a/b"), "/board/a%2Fb");
});

test("unsafe web entries fall back to a trusted app URL or a relative path", () => {
	for (const unsafe of [
		" ",
		"not a URL",
		"//host.example/path",
		"https://user:secret@host.example",
		"https://secret@host.example",
		"javascript:alert(1)",
		"file:///tmp/skedra",
		"ftp://host.example",
	]) {
		assert.equal(
			boardUrl("a", unsafe, "https://app.example/"),
			"https://app.example/board/a",
		);
		assert.equal(boardUrl("a", undefined, unsafe), "/board/a");
	}
});

test("MCP metadata links leave sharing private and the E2EE creation key separate", async (t) => {
	const board = {
		id: "11111111-1111-4111-8111-111111111111",
		name: "Private notes",
		encryptionMode: "e2ee",
		presentationShareEnabled: false,
	};
	const other = {
		...board,
		id: "22222222-2222-4222-8222-222222222222",
		name: "Planning",
		encryptionMode: "server",
	};
	const archived = { ...other, archivedAt: "2026-01-02T00:00:00.000Z" };
	const apiUrl = "http://127.0.0.1:3001/api/v1";
	const writes: Array<{
		url: string;
		method?: string;
		body: Record<string, unknown>;
	}> = [];
	t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
		if (init.method !== "GET") {
			writes.push({
				url,
				method: init.method,
				body: JSON.parse(String(init.body)),
			});
			return Response.json({ board }, { status: 201 });
		}
		if (url === `${apiUrl}/boards/${board.id}`) return Response.json({ board });
		if (url === `${apiUrl}/boards/archived`)
			return Response.json({ boards: [archived] });
		assert.equal(url, `${apiUrl}/boards`);
		return Response.json({ boards: [board, other] });
	});
	const server = createSkedraMcpServer(
		() => createSkedraClient({ apiUrl, apiKey: "private-api-key" }),
		{
			webUrl:
				"https://web.example/skedra/?access_token=private#skedraKey=secret",
			appUrl: "https://app.example",
		},
	);
	const client = new Client({ name: "board-links", version: "0.1.0" });
	const [left, right] = InMemoryTransport.createLinkedPair();
	async function call(name: string, args: Record<string, unknown> = {}) {
		const result = await client.callTool({ name, arguments: args });
		assert.notEqual(result.isError, true);
		assert.ok(Array.isArray(result.content));
		assert.equal(result.content.length, 1);
		assert.equal(result.content[0].type, "text");
		return JSON.parse(result.content[0].text) as Record<string, unknown>;
	}
	try {
		await server.connect(right);
		await client.connect(left);
		const linked = {
			...board,
			url: `https://web.example/skedra/board/${board.id}`,
		};
		const otherUrl = `https://web.example/skedra/board/${other.id}`;
		const created = await call("create_board", {
			name: board.name,
			encryptionMode: board.encryptionMode,
		});
		assert.ok(typeof created.e2eeKey === "string");
		assert.match(created.e2eeKey, /^[\w-]{43}$/u);
		assert.deepEqual(created, { board: linked, e2eeKey: created.e2eeKey });
		assert.deepEqual(await call("get_board", { boardId: board.id }), {
			board: linked,
		});
		assert.deepEqual(await call("list_boards"), {
			boards: [linked, { ...other, url: otherUrl }],
		});
		assert.deepEqual(await call("list_archived_boards"), {
			boards: [{ ...archived, url: otherUrl }],
		});
		assert.equal(writes.length, 1);
		assert.equal(writes[0].url, `${apiUrl}/boards`);
		assert.equal(writes[0].method, "POST");
		const { e2eeKeyHash, ...body } = writes[0].body;
		assert.ok(typeof e2eeKeyHash === "string");
		assert.notEqual(e2eeKeyHash, created.e2eeKey);
		assert.deepEqual(body, {
			name: board.name,
			encryptionMode: board.encryptionMode,
		});
	} finally {
		await client.close();
		await server.close();
	}
});
