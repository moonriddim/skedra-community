import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createSkedraMcpServer } from "./index.js";

interface Schema {
	properties?: Record<string, Schema>;
	items?: Schema;
	description?: string;
}

test("tools/list explains canvas coordinates and layout for additions and edits", async (t) => {
	const server = createSkedraMcpServer();
	const client = new Client({ name: "schema-discovery", version: "0.1.0" });
	const [left, right] = InMemoryTransport.createLinkedPair();
	t.after(async () => {
		await client.close();
		await server.close();
	});
	await server.connect(right);
	await client.connect(left);
	const { tools } = await client.listTools();
	function input(name: string): Schema {
		const tool = tools.find((candidate) => candidate.name === name);
		assert.ok(tool, `Missing tool: ${name}`);
		return tool.inputSchema as Schema;
	}
	const add = input("add_board_elements").properties?.elements?.items;
	const edit = input("edit_board_elements").properties?.edits?.items?.properties
		?.changes;
	for (const [operation, schema] of Object.entries({ add, edit })) {
		const fields = schema?.properties;
		assert.ok(fields, `${operation}: missing visual fields`);
		for (const field of [
			"width",
			"height",
			"fontFamily",
			"fontSize",
			"opacity",
			"strokeWidth",
			"arrowMode",
		]) {
			assert.ok(fields[field]?.description?.trim(), `${operation}.${field}`);
		}
		for (const [field, concept] of Object.entries({
			x: /right/i,
			y: /down/i,
			points: /local|relative|offset/i,
			rotation: /degree|°/i,
			groupId: /select|mov|together/i,
			frameId: /canvas|board|absolute|coordinate/i,
		})) {
			assert.match(
				fields[field]?.description ?? "",
				concept,
				`${operation}.${field}`,
			);
		}
	}
	const layer = add?.properties?.zIndex?.description ?? "";
	assert.match(layer, /batch|request|new elements/i);
	assert.match(layer, /stable|tie|equal|same|input order|request order/i);
	assert.equal(edit?.properties?.zIndex, undefined);
});
