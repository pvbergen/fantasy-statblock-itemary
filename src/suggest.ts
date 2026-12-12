/**
 * Suggests item names, layouts and keys while writing an itemblock code
 * block.
 */
import {
	type Editor,
	type EditorPosition,
	EditorSuggest,
	type EditorSuggestContext,
	type EditorSuggestTriggerInfo
} from "obsidian";
import type ItemaryPlugin from "./main";
import { blockAround, layoutKeys } from "./blocks";

const STANDARD_KEYS = ["item", "name", "layout", "extends", "source", "dice", "render", "columns", "forceColumns", "columnWidth", "columnHeight"];

type Kind = "item" | "layout" | "key" | "bool";

export class ItemSuggester extends EditorSuggest<string> {
	#kind: Kind = "key";
	#used: string[] = [];
	#layout = "";

	constructor(private plugin: ItemaryPlugin) {
		super(plugin.app);
	}

	onTrigger(cursor: EditorPosition, editor: Editor): EditorSuggestTriggerInfo | null {
		const lines = editor.getValue().split("\n");
		const block = blockAround(lines, cursor.line);
		if (!block) return null;
		const before = editor.getLine(cursor.line).slice(0, cursor.ch);
		const blockLines = lines.slice(block.from, block.to + 1);
		this.#used = blockLines.map((l) => l.match(/^([\w-]+)\s*:/)?.[1]).filter((k): k is string => !!k);
		this.#layout = blockLines.map((l) => l.match(/^layout\s*:\s*(.+)$/)?.[1]?.trim()).find((v) => v) ?? "";

		const value = before.match(/^([\w-]+)\s*:\s*(.*)$/);
		if (value) {
			const [, key, query] = value;
			const kind: Kind | null =
				key == "item" || key == "extends" ? "item" : key == "layout" ? "layout" : ["dice", "render", "forceColumns"].includes(key) ? "bool" : null;
			if (!kind) return null;
			this.#kind = kind;
			return { start: { line: cursor.line, ch: before.length - query.length }, end: cursor, query };
		}
		const key = before.match(/^([\w-]*)$/);
		if (!key) return null;
		this.#kind = "key";
		return { start: { line: cursor.line, ch: 0 }, end: cursor, query: key[1] };
	}

	getSuggestions(ctx: EditorSuggestContext): string[] {
		let list: string[];
		switch (this.#kind) {
			case "item":
				list = this.plugin.itemary.names();
				break;
			case "layout":
				list = this.plugin.layouts.all().map((l) => l.name);
				break;
			case "bool":
				list = ["true", "false"];
				break;
			default: {
				const layout = this.plugin.layouts.all().find((l) => l.name == this.#layout) ?? this.plugin.layouts.default();
				list = [...new Set([...STANDARD_KEYS, ...layoutKeys(layout.blocks)])].filter((k) => !this.#used.includes(k));
			}
		}
		const q = ctx.query.toLowerCase();
		return list.filter((s) => s.toLowerCase().includes(q)).slice(0, 200);
	}

	renderSuggestion(value: string, el: HTMLElement) {
		el.setText(value);
	}

	selectSuggestion(value: string) {
		if (!this.context) return;
		const { editor, start, end } = this.context;
		const text = this.#kind == "key" ? `${value}: ` : value;
		editor.replaceRange(text, start, end);
		editor.setCursor({ line: start.line, ch: start.ch + text.length });
		this.close();
	}
}
