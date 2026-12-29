import assert from "node:assert/strict";
import test from "node:test";
import type { TranslationParams, TranslationTree } from "./messages";
import { enMessages } from "./messages.en";
import { zhCNMessages } from "./messages.zh-CN";

// Render parameterized messages with visible markers, just like string templates.
const markers = new Proxy<TranslationParams>(
	{},
	{
		get: (_, name) => `{${String(name)}}`,
	},
);

function flatten(
	tree: TranslationTree,
	prefix = "",
	result: Record<string, string> = {},
) {
	for (const [key, value] of Object.entries(tree)) {
		const path = prefix + key;
		if (typeof value === "object") flatten(value, `${path}.`, result);
		else result[path] = typeof value === "function" ? value(markers) : value;
	}
	return result;
}

const english = flatten(enMessages);
const chinese = flatten(zhCNMessages);

test("Simplified Chinese covers every English message and preserves its parameters", () => {
	assert.deepEqual(Object.keys(chinese).sort(), Object.keys(english).sort());
	const parameters = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
	for (const [key, text] of Object.entries(chinese)) {
		assert.deepEqual(parameters(text), parameters(english[key]), key);
	}
});

test("Chinese messages have readable content and preserve intentional line breaks", () => {
	for (const [key, text] of Object.entries(chinese)) {
		assert.ok(text.trim(), key);
		assert.doesNotMatch(text, /\\[nrt]|___|�/, key);
		assert.equal(text.split("\n").length, english[key].split("\n").length, key);
		// Ignore proper names, identifiers and shortcuts, but catch untranslated sentences.
		if (/\b[a-z]+ [a-z]+ [a-z]+\b/.test(english[key])) {
			assert.notEqual(text, english[key], key);
		}
	}
});
