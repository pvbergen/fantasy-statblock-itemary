/**
 * Item layouts: kept by this plugin, edited with Fantasy Statblocks' layout
 * editor. Layout code sees the item as `item` (and as `monster`).
 */
import type { Layout, LayoutBlock } from "./types";

/** Random id like the ones Fantasy Statblocks gives blocks and layouts. */
export function newId(): string {
	return Math.random().toString(16).slice(2, 14).padEnd(12, "0");
}

/**
 * "Weapon (dagger), uncommon" from `type` (the 5e category: weapon, armor,
 * potion, ring, rod, scroll, staff, wand, wondrous item), `subtype` and
 * `rarity`.
 */
const SUBHEADING = `const parts = [];
if (item.type) {
  const type = String(item.type);
  let category = type.charAt(0).toUpperCase() + type.slice(1);
  if (item.subtype) category += " (" + item.subtype + ")";
  parts.push(category);
} else if (item.subtype) {
  parts.push(String(item.subtype));
}
if (item.rarity) parts.push(String(item.rarity));
return parts.join(", ");`;

/** Style of a subheading block, as a default (zero specificity) so themes and snippets win. */
const SUBHEADING_STYLE =
	":where(.obsidian-statblock-plugin .subheading) { font-weight: var(--active-subheading-font-weight); " +
	"font-style: var(--active-subheading-font-style); font-size: var(--active-subheading-font-size); " +
	"font-family: var(--active-subheading-font-family); color: var(--active-subheading-font-color); margin: 0; }";

/**
 * Code of a JavaScript block that shows a line like a subheading block:
 * `body` returns the text (with `monster` and `item`). Fantasy Statblocks'
 * subheadings have no callback, so lines built in code use this.
 */
export function subheadingCode(body: string): string {
	const indented = body
		.trim()
		.split("\n")
		.map((line) => `    ${line}`)
		.join("\n");
	return [
		"// Subheading line, styled like a subheading block.",
		"const text = ((monster, item) => {",
		indented,
		'})(monster, typeof item !== "undefined" ? item : monster);',
		'if (text == null || String(text).trim() === "") return;',
		'const el = createDiv({ cls: "subheading" });',
		`el.createEl("style", { text: ${JSON.stringify(SUBHEADING_STYLE)} });`,
		"el.appendText(String(text));",
		"return el;"
	].join("\n");
}

const ATTUNEMENT =
	'const a = item.attunement; if (a === true || a === 1 || a === "1" || a === "true") return "required"; if (!a || a === "0" || a === "false") return "no"; return String(a);';

export const BUILT_IN_ID = "basic-5e-item-layout";

/**
 * Item in the style of the 5e magic items: name, then "Wondrous item, rare"
 * in italics, then the item's properties and its description.
 */
export function builtInLayout(): Layout {
	const blocks: LayoutBlock[] = [
		{
			type: "inline",
			id: newId(),
			properties: [],
			hasRule: true,
			nested: [
				{
					type: "group",
					id: newId(),
					properties: ["name", "type", "subtype", "rarity"],
					conditioned: true,
					nested: [
						{ type: "heading", id: newId(), properties: ["name"], conditioned: true, size: 1 },
						{
							type: "javascript",
							id: newId(),
							properties: ["type", "subtype", "rarity"],
							conditioned: true,
							code: subheadingCode(SUBHEADING)
						}
					]
				},
				{ type: "image", id: newId(), properties: ["image"] }
			]
		},
		{
			type: "group",
			id: newId(),
			properties: ["attunement", "prerequisite", "cost", "weight"],
			hasRule: true,
			conditioned: true,
			nested: [
				{
					type: "property",
					id: newId(),
					properties: ["attunement"],
					display: "Attunement",
					conditioned: true,
					callback: ATTUNEMENT
				},
				{ type: "property", id: newId(), properties: ["prerequisite"], display: "Prerequisite", conditioned: true },
				{ type: "property", id: newId(), properties: ["cost"], display: "Cost", conditioned: true },
				{ type: "property", id: newId(), properties: ["weight"], display: "Weight", conditioned: true }
			]
		},
		{ type: "text", id: newId(), properties: ["desc"], conditioned: true, text: null },
		{ type: "traits", id: newId(), properties: ["traits"], conditioned: true, dice: true }
	];
	return { id: BUILT_IN_ID, name: "Basic 5e Item Layout", blocks };
}

/** "Name Copy", "Name Copy (1)", … not used by any of the layouts yet. */
export function copyName(name: string, layouts: Layout[]): string {
	const names = new Set(layouts.map((l) => l.name));
	const base = `${name} Copy`;
	let candidate = base;
	for (let i = 1; names.has(candidate); i++) candidate = `${base} (${i})`;
	return candidate;
}

/** A name not used by any of the layouts: the name itself if it is free. */
export function freeName(name: string, layouts: Layout[]): string {
	return layouts.some((l) => l.name == name) ? copyName(name, layouts) : name;
}

/** Whether a layout runs code (JavaScript blocks), asked about before importing. */
export function hasJavaScript(blocks: LayoutBlock[] = []): boolean {
	return blocks.some(
		(block) =>
			block.type == "javascript" ||
			(Array.isArray(block.nested) && hasJavaScript(block.nested)) ||
			(Array.isArray(block.conditions) &&
				(block.conditions as { nested?: LayoutBlock[] }[]).some((c) => hasJavaScript(c.nested ?? [])))
	);
}

/**
 * Checks an imported layout file. Returns the layout with a new id and a
 * free name, or an error message.
 */
export function importLayout(json: string, existing: Layout[]): Layout | string {
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch (e) {
		return `Not a layout file: ${e instanceof Error ? e.message : e}`;
	}
	const layout = parsed as Partial<Layout>;
	if (!layout || typeof layout != "object" || !Array.isArray(layout.blocks)) {
		return "Not a layout file: no blocks.";
	}
	return {
		...layout,
		blocks: layout.blocks,
		diceParsing: Array.isArray(layout.diceParsing) ? layout.diceParsing : [],
		id: newId(),
		name: freeName(String(layout.name ?? "Imported Layout"), existing)
	};
}
