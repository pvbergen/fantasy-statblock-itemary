/** Helpers for itemblock code blocks and layouts (no Obsidian imports). */
import type { LayoutBlock } from "./types";

/** Keys the layout shows (properties of its blocks, nested ones too). */
export function layoutKeys(blocks: LayoutBlock[]): string[] {
	const keys: string[] = [];
	for (const block of blocks) {
		for (const prop of block.properties ?? []) if (!keys.includes(prop)) keys.push(prop);
		if (Array.isArray(block.nested)) {
			for (const key of layoutKeys(block.nested)) if (!keys.includes(key)) keys.push(key);
		}
	}
	return keys;
}

/** Lines of the itemblock the cursor is in (without fences), or null. */
export function blockAround(lines: string[], line: number): { from: number; to: number } | null {
	let start = -1;
	for (let i = line - 1; i >= 0; i--) {
		if (/^\s*(```|~~~)/.test(lines[i])) {
			if (/^\s*(```|~~~)\s*itemblock\b/.test(lines[i])) start = i;
			break;
		}
	}
	if (start < 0) return null;
	for (let i = start + 1; i < lines.length; i++) {
		if (/^\s*(```|~~~)\s*$/.test(lines[i])) return line < i ? { from: start + 1, to: i - 1 } : null;
	}
	return { from: start + 1, to: lines.length - 1 };
}
