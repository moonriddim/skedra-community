import assert from "node:assert/strict";
import test from "node:test";
import { deMessages } from "./messages.de";
import { enMessages } from "./messages.en";

function shape(value: unknown, path = ""): string[] {
	if (typeof value === "string" || typeof value === "function") {
		return [`${path}:${typeof value}`];
	}
	assert.ok(value && typeof value === "object", `Invalid translation: ${path}`);
	return [
		`${path}:object`,
		...Object.entries(value).flatMap(([key, child]) =>
			shape(child, path ? `${path}.${key}` : key),
		),
	].sort();
}

test("English and German catalogs have matching key paths and value types", () => {
	assert.deepEqual(shape(enMessages), shape(deMessages));
});

test("mindmapStudio layoutHint is a string in both catalogs", () => {
	assert.equal(typeof enMessages.mindmapStudio.layoutHint, "string");
	assert.equal(typeof deMessages.mindmapStudio.layoutHint, "string");
});
