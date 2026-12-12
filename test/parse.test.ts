import { test } from "node:test";
import assert from "node:assert/strict";
import { firstItemblock, frontmatterOf, inFolders, itemFlag, parseItem } from "../src/parse";

// Minimal YAML for tests: "key: value" lines and JSON values.
const yaml = (text: string) => {
	const out: Record<string, unknown> = {};
	for (const line of text.split("\n")) {
		const m = line.match(/^([\w-]+):\s*(.*)$/);
		if (!m) continue;
		try {
			out[m[1]] = JSON.parse(m[2]);
		} catch {
			out[m[1]] = m[2];
		}
	}
	return out;
};
const file = { path: "Items/Dagger.md", basename: "Dagger", mtime: 5 };

test("item flags", () => {
	assert.equal(itemFlag({ itemblock: true }), "frontmatter");
	assert.equal(itemFlag({ itemblock: "true" }), "frontmatter");
	assert.equal(itemFlag({ itemblock: "inline" }), "inline");
	assert.equal(itemFlag({ statblock: true }), null);
	assert.equal(itemFlag(undefined), null);
});

test("frontmatter and first itemblock", () => {
	assert.equal(frontmatterOf("---\nname: A\n---\nbody"), "name: A");
	assert.equal(frontmatterOf("---\r\nname: A\r\n---\r\n"), "name: A");
	assert.equal(frontmatterOf("---\n---\n"), "");
	assert.equal(frontmatterOf("no frontmatter"), null);
	assert.equal(firstItemblock("x\n```itemblock\nname: B\n```\n```itemblock\nname: C\n```"), "name: B\n");
	assert.equal(firstItemblock("```statblock\nname: B\n```"), null);
});

test("parses a frontmatter item", () => {
	const item = parseItem('---\nitemblock: true\nname: Dagger\nrarity: common\ntraits: [["Light", "Easy to carry."]]\n---\n', "frontmatter", file, yaml);
	assert.deepEqual(item, {
		name: "Dagger",
		rarity: "common",
		traits: [{ name: "Light", desc: "Easy to carry." }],
		path: "Items/Dagger.md",
		mtime: 5
	});
});

test("parses an inline item and links its heading", () => {
	const item = parseItem('---\nitemblock: inline\n---\n```itemblock\nname: Dagger\nitemblock-link: #Lore\n```\n', "inline", file, yaml);
	assert.equal(item?.name, "Dagger");
	assert.equal(item?.["itemblock-link"], "[Dagger](Items/Dagger.md#Lore)");
	assert.equal(item?.itemblock, undefined);
});

test("items without a name are skipped; links are transformed before parsing", () => {
	assert.equal(parseItem("---\nitemblock: true\nrarity: rare\n---\n", "frontmatter", file, yaml), null);
	const seen: string[] = [];
	parseItem("---\nname: [[X]]\n---\n", "frontmatter", file, yaml, (s) => (seen.push(s), s.replace("[[X]]", "LINK")));
	assert.deepEqual(seen, ["name: [[X]]"]);
});

test("folders", () => {
	assert.ok(inFolders("a/b.md", []));
	assert.ok(inFolders("a/b.md", ["/"]));
	assert.ok(inFolders("Items/b.md", ["Items"]));
	assert.ok(inFolders("Items/x/b.md", ["/Items/"]));
	assert.ok(!inFolders("Itemsx/b.md", ["Items"]));
});
