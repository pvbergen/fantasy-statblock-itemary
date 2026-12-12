/**
 * Reading items from notes. Pure functions: YAML parsing and link handling
 * are passed in (Obsidian's parseYaml, Fantasy Statblocks' transformLinks).
 */
import type { Item } from "./types";

/** Frontmatter flag of item notes: `itemblock: true` or `itemblock: inline`. */
export type ItemFlag = "frontmatter" | "inline";

export function itemFlag(frontmatter: Record<string, unknown> | undefined): ItemFlag | null {
	const flag = frontmatter?.itemblock;
	if (flag === true || flag === "true") return "frontmatter";
	if (flag === "inline") return "inline";
	return null;
}

/** The YAML between the opening and closing `---` of a note, or null. */
export function frontmatterOf(content: string): string | null {
	const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
	if (match) return match[1];
	// Empty frontmatter.
	return /^---\r?\n---[ \t]*(?:\r?\n|$)/.test(content) ? "" : null;
}

/** The body of the first `itemblock` code block, or null. */
export function firstItemblock(content: string): string | null {
	const match = content.match(/^```[^\S\r\n]*itemblock\s?\n([\s\S]+?)^```/m);
	return match ? match[1] : null;
}

/** Trait lists written as `[name, desc]` pairs become `{name, desc}` objects. */
function normalizeTraits(list: unknown): unknown {
	if (!Array.isArray(list)) return list;
	return list.map((trait) => {
		if (Array.isArray(trait)) {
			return { name: String(trait[0] ?? ""), desc: trait.slice(1).map((v) => String(v ?? "")).join(" ") };
		}
		return trait;
	});
}

const TRAIT_KEYS = ["traits", "actions", "bonus_actions", "reactions", "legendary_actions"];

/**
 * Parses the item of a note: its frontmatter (`itemblock: true`) or its
 * first itemblock code block (`itemblock: inline`). Returns null if there
 * is none or it has no name.
 */
export function parseItem(
	content: string,
	flag: ItemFlag,
	file: { path: string; basename: string; mtime: number },
	parse: (yaml: string) => unknown,
	transformLinks: (source: string) => string = (s) => s
): Item | null {
	const yaml = flag == "inline" ? firstItemblock(content) : frontmatterOf(content);
	if (yaml == null) return null;
	const parsed = parse(transformLinks(yaml));
	if (!parsed || typeof parsed != "object" || Array.isArray(parsed)) return null;
	const item = { ...(parsed as Item) };
	if (flag == "frontmatter") delete item.itemblock;
	if (item.name == null || item.name === "") return null;
	item.name = String(item.name);
	for (const key of TRAIT_KEYS) {
		if (key in item) item[key] = normalizeTraits(item[key]);
	}
	// `itemblock-link: "#Heading"` links to a heading of the item's note.
	const link = item["itemblock-link"];
	if (typeof link == "string" && link.startsWith("#")) {
		item["itemblock-link"] = `[${item.name}](${file.path}${link})`;
	}
	item.path = file.path;
	item.mtime = file.mtime;
	return item;
}

/** Whether a path is in one of the folders (`/` or empty means everywhere). */
export function inFolders(path: string, folders: string[]): boolean {
	if (!folders.length) return true;
	return folders.some((folder) => {
		const f = folder.replace(/^\/+|\/+$/g, "");
		return !f || path == f || path.startsWith(f + "/");
	});
}
