/** A side pane to look up items and show them. */
import { AbstractInputSuggest, type Component, ItemView as ObsidianItemView, type App, type WorkspaceLeaf } from "obsidian";
import type ItemaryPlugin from "./main";
import type { Item } from "./types";

export const ITEM_VIEW = "fantasy-statblock-item-pane";

class ItemSuggest extends AbstractInputSuggest<Item> {
	constructor(
		app: App,
		input: HTMLInputElement,
		private items: () => Item[]
	) {
		super(app, input);
	}
	getSuggestions(query: string): Item[] {
		const q = query.toLowerCase();
		return this.items()
			.filter((item) => String(item.name).toLowerCase().includes(q))
			.slice(0, 100);
	}
	renderSuggestion(item: Item, el: HTMLElement) {
		el.createDiv({ text: String(item.name) });
		if (item.path) el.createEl("small", { cls: "itemary-suggestion-path", text: item.path });
	}
}

export class ItemView extends ObsidianItemView {
	#shown: Component | null = null;
	#itemEl!: HTMLElement;

	constructor(
		leaf: WorkspaceLeaf,
		private plugin: ItemaryPlugin
	) {
		super(leaf);
	}

	getViewType() {
		return ITEM_VIEW;
	}
	getDisplayText() {
		return "Items";
	}
	getIcon() {
		return "sword";
	}

	async onOpen() {
		const content = this.contentEl;
		content.empty();
		content.addClass("itemary-pane");
		const input = content.createEl("input", {
			type: "search",
			cls: "itemary-pane-search",
			attr: { placeholder: "Find an item" }
		});
		this.#itemEl = content.createDiv("itemary-pane-item");
		const suggest = new ItemSuggest(this.app, input, () => this.plugin.itemary.all());
		suggest.onSelect((item) => {
			input.value = "";
			suggest.close();
			this.show(item);
		});
	}

	show(item: Item) {
		this.#shown?.unload();
		this.#itemEl.empty();
		this.#shown = this.plugin.renderItem(item, this.#itemEl.createDiv(), item.path ?? "");
		if (!this.#shown) this.#itemEl.setText("Waiting for Fantasy Statblocks…");
	}

	async onClose() {
		this.#shown?.unload();
	}
}
