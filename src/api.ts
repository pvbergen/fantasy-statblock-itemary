/**
 * `window.FantasyStatblocksItemary`: items and item layouts for other
 * plugins (e.g. an editor).
 */
import type { Component } from "obsidian";
import type ItemaryPlugin from "./main";
import type { Item, Layout } from "./types";

export class ItemaryApi {
	#plugin: ItemaryPlugin;
	constructor(plugin: ItemaryPlugin) {
		this.#plugin = plugin;
	}

	/** All items, sorted by name. */
	getItems(): Item[] {
		return this.#plugin.itemary.all();
	}

	getItemNames(): string[] {
		return this.#plugin.itemary.names();
	}

	/** The item as defined in its note (not merged with what it extends). */
	getItem(name: string): Item | null {
		return this.#plugin.itemary.get(name) ?? null;
	}

	hasItem(name: string): boolean {
		return this.#plugin.itemary.has(name);
	}

	/** Path of the note an item was parsed from, or null. */
	getItemPath(name: string): string | null {
		return this.#plugin.itemary.pathOf(name);
	}

	/** The item followed by everything it extends, nearest first, unmerged. */
	getExtensions(item: Item): Item[] {
		return this.#plugin.itemary.getExtensions(item);
	}

	/** The item layouts (kept by this plugin, not Fantasy Statblocks'). */
	getLayouts(): Layout[] {
		return this.#plugin.layouts.all();
	}

	getDefaultLayout(): Layout {
		return this.#plugin.layouts.default();
	}

	/** Whether all item notes have been read. */
	isResolved(): boolean {
		return this.#plugin.itemary.isResolved();
	}

	/** Calls back once all item notes are read (right away if they are). */
	onResolved(callback: () => void): () => void {
		return this.#plugin.itemary.onResolved(callback);
	}

	/** Calls back when items are added, changed or removed. */
	onUpdated(callback: () => void): () => void {
		return this.#plugin.itemary.onUpdated(callback);
	}

	/**
	 * Renders an item with the item layouts. Returns the component (unload it
	 * when done), or null while Fantasy Statblocks isn't available.
	 */
	render(item: Item, el: HTMLElement, sourcePath = ""): Component | null {
		return this.#plugin.renderItem(item, el, sourcePath);
	}
}
