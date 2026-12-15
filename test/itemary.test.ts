import { test } from "node:test";
import assert from "node:assert/strict";
import { Itemary } from "../src/itemary";
import { blockAround, layoutKeys } from "../src/blocks";
import { builtInLayout, copyName, freeName, hasJavaScript, importLayout, subheadingCode } from "../src/layouts";

test("items from notes: add, rename, remove, notify", () => {
	const itemary = new Itemary();
	const changed: string[] = [];
	let updated = 0;
	itemary.onChange((item) => changed.push(String(item.name)));
	itemary.onUpdated(() => updated++);
	itemary.setFromNote("a.md", { name: "Dagger", path: "a.md", mtime: 1 });
	assert.equal(updated, 0, "no updates before resolved");
	itemary.setResolved(true);
	assert.equal(updated, 1);
	assert.equal(itemary.get("Dagger")?.path, "a.md");
	assert.ok(itemary.isCurrent("a.md", 1));
	assert.ok(!itemary.isCurrent("a.md", 2));

	// The note renames its item.
	itemary.setFromNote("a.md", { name: "Knife", path: "a.md", mtime: 2 });
	assert.equal(itemary.get("Dagger"), undefined);
	assert.deepEqual(itemary.names(), ["Knife"]);

	itemary.renameNote("a.md", "b.md");
	assert.equal(itemary.pathOf("Knife"), "b.md");
	assert.equal(itemary.nameAt("b.md"), "Knife");

	itemary.removeNote("b.md");
	assert.equal(itemary.has("Knife"), false);
	assert.deepEqual(changed, ["Dagger", "Knife"]);
});

test("another note with the same item name doesn't remove the other's item", () => {
	const itemary = new Itemary();
	itemary.setFromNote("a.md", { name: "Dagger", path: "a.md" });
	itemary.setFromNote("b.md", { name: "Dagger", path: "b.md" });
	itemary.setFromNote("a.md", { name: "Other", path: "a.md" });
	assert.equal(itemary.pathOf("Dagger"), "b.md");
});

test("extensions, nearest first, without cycles", () => {
	const itemary = new Itemary();
	itemary.setFromNote("a.md", { name: "A", extends: "B" });
	itemary.setFromNote("b.md", { name: "B", extends: ["C", "A"] });
	itemary.setFromNote("c.md", { name: "C" });
	assert.deepEqual(itemary.getExtensions(itemary.get("A")!).map((i) => i.name), ["A", "B", "C"]);
});

test("resolved callbacks", () => {
	const itemary = new Itemary();
	let calls = 0;
	itemary.onResolved(() => calls++);
	itemary.setResolved(true);
	itemary.onResolved(() => calls++);
	assert.equal(calls, 2);
});

test("layout keys and code block detection for suggestions", () => {
	assert.deepEqual(layoutKeys(builtInLayout().blocks), ["name", "type", "subtype", "rarity", "image", "attunement", "prerequisite", "cost", "weight", "desc", "traits"]);
	const lines = ["text", "```itemblock", "item: Dagger", "", "```", "after"];
	assert.deepEqual(blockAround(lines, 3), { from: 2, to: 3 });
	assert.equal(blockAround(lines, 5), null);
	assert.equal(blockAround(["```statblock", "x"], 1), null);
});

test("layout names and imports", () => {
	const layouts = [{ id: "1", name: "A", blocks: [] }, { id: "2", name: "A Copy", blocks: [] }];
	assert.equal(copyName("A", layouts), "A Copy (1)");
	assert.equal(freeName("B", layouts), "B");
	const imported = importLayout(JSON.stringify({ id: "1", name: "A", blocks: [{ id: "x", type: "javascript" }] }), layouts);
	assert.ok(typeof imported != "string");
	if (typeof imported != "string") {
		assert.notEqual(imported.id, "1");
		assert.equal(imported.name, "A Copy (1)");
		assert.ok(hasJavaScript(imported.blocks));
	}
	assert.match(importLayout("{", layouts) as string, /Not a layout file/);
	assert.match(importLayout("{}", layouts) as string, /no blocks/);
	assert.ok(hasJavaScript([{ id: "g", type: "ifelse", conditions: [{ condition: "", nested: [{ id: "j", type: "javascript" }] }] }]));
});

test("subheading lines as JavaScript blocks", () => {
	const created: { cls?: string; text: string; style?: string } = { text: "" };
	(globalThis as any).createDiv = (o: { cls?: string }) => {
		created.cls = o.cls;
		return {
			createEl: (_tag: string, opts: { text: string }) => (created.style = opts.text),
			appendText: (t: string) => (created.text += t)
		};
	};
	const code = subheadingCode('return [item.type, monster.rarity].join(", ");');
	const run = (names: string[], entry: object) => new Function(...names, "property", code)(...names.map(() => entry), null);
	run(["monster", "item"], { type: "Ring", rarity: "rare" });
	assert.equal(created.text, "Ring, rare");
	assert.equal(created.cls, "subheading");
	assert.match(created.style!, /^:where\(/);
	created.text = "";
	// Plain Fantasy Statblocks passes only `monster`.
	run(["monster"], { type: "Wand", rarity: "common" });
	assert.equal(created.text, "Wand, common");
	// Nothing to show: no element.
	const empty = subheadingCode('return "";');
	assert.equal(new Function("monster", "property", empty)({}, null), undefined);
});
