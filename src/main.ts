import {
	Component,
	type MarkdownPostProcessorContext,
	MarkdownRenderChild,
	Notice,
	parseYaml,
	Plugin
} from "obsidian";
import { ItemaryApi } from "./api";
import { Itemary } from "./itemary";
import { BUILT_IN_ID, builtInLayout } from "./layouts";
import { ItemarySettingTab } from "./settings";
import { ItemSuggester } from "./suggest";
import {
	API_VERSION,
	supportsApi,
	type FantasyStatblocksApi,
	type Item,
	type Layout,
	type RenderOptions,
	type StatblockLayouts
} from "./types";
import { ITEM_VIEW, ItemView } from "./view";
import { ItemWatcher } from "./watcher";

export interface ItemarySettings {
	/** Folders with item notes; empty means the whole vault. */
	folders: string[];
	/** Read item notes at startup and when they change. */
	autoParse: boolean;
	layouts: Layout[];
	/** Id of the layout for items that don't name one. */
	defaultLayout: string;
	debug: boolean;
}

export const DEFAULT_SETTINGS: ItemarySettings = {
	folders: [],
	autoParse: true,
	layouts: [],
	defaultLayout: BUILT_IN_ID,
	debug: false
};

/** How long to wait for Fantasy Statblocks' API after it announces loading. */
const API_TIMEOUT_MS = 15000;

/** An itemblock in a note, kept to render it again when FS reloads. */
interface Rendered {
	el: HTMLElement;
	render: () => void;
	child: Component | null;
	/** Item named in the code block, if any. */
	name: string | null;
	/** Id of the layout it was rendered with. */
	layout: string | null;
}

export default class ItemaryPlugin extends Plugin {
	settings!: ItemarySettings;
	itemary = new Itemary();
	api = new ItemaryApi(this);
	watcher: ItemWatcher | null = null;
	#rendered = new Set<Rendered>();

	get fs(): FantasyStatblocksApi | undefined {
		return window.FantasyStatblocks;
	}

	/** The connected Fantasy Statblocks API, or null if not (yet) there. */
	connected: FantasyStatblocksApi | null = null;

	async onload() {
		await this.loadSettings();

		this.registerMarkdownCodeBlockProcessor("itemblock", (source, el, ctx) =>
			this.itemblock(source, el, ctx)
		);
		this.registerEditorSuggest(new ItemSuggester(this));
		this.registerView(ITEM_VIEW, (leaf) => new ItemView(leaf, this));
		this.addCommand({
			id: "open-item-pane",
			name: "Open item pane",
			callback: () => this.openItemPane()
		});
		this.addSettingTab(new ItemarySettingTab(this.app, this));

		(window as any).FantasyStatblocksItemary = this.api;
		this.register(() => delete (window as any).FantasyStatblocksItemary);

		// An item that names its own layout gets it once it's read.
		this.register(
			this.itemary.onChange((item) => {
				for (const rendered of this.#rendered) {
					if (rendered.name != item.name) continue;
					if (this.layoutFor({ creature: item.name }).id != rendered.layout) rendered.render();
				}
			})
		);

		this.app.workspace.onLayoutReady(() => this.connectWhenReady(true));
		this.registerEvent(
			(this.app.workspace as any).on("fantasy-statblocks:loaded", () => this.connectWhenReady(false))
		);
		this.register(() => {
			if (this.#connectTimer != null) window.clearInterval(this.#connectTimer);
		});
	}

	onunload() {
		for (const layout of this.settings.layouts) this.connected?.removeLayoutStyles?.(layout.id);
	}

	async loadSettings() {
		const data = (await this.loadData()) ?? {};
		this.settings = { ...DEFAULT_SETTINGS, ...data };
		if (!this.settings.layouts.length) this.settings.layouts = [builtInLayout()];
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	// Layouts

	/** The item layouts, for Fantasy Statblocks' renderer and layout editor. */
	readonly layouts: StatblockLayouts = {
		all: () => this.settings.layouts,
		default: () =>
			this.settings.layouts.find((l) => l.id == this.settings.defaultLayout) ??
			this.settings.layouts[0] ??
			builtInLayout()
	};

	/** Saves the layouts and updates their CSS and the rendered itemblocks. */
	async layoutsChanged(removed: string[] = []) {
		await this.saveSettings();
		for (const id of removed) this.connected?.removeLayoutStyles?.(id);
		this.applyLayoutStyles();
		this.rerender();
	}

	applyLayoutStyles() {
		for (const layout of this.settings.layouts) this.connected?.setLayoutStyles?.(layout);
	}

	/**
	 * The layout of an itemblock or item: the one it names (`layout` or
	 * `statblock`, in the code block or else in the item), or the default.
	 */
	layoutFor(params: Record<string, unknown>, item?: Item): Layout {
		const named = (entry?: Record<string, unknown>) => (entry?.layout ?? entry?.statblock) as string | undefined;
		const name = typeof params.creature == "string" ? params.creature : undefined;
		const wanted = named(params) ?? named(item ?? (name ? this.itemary.get(name) : undefined));
		return this.settings.layouts.find((l) => l.name == wanted) ?? this.layouts.default();
	}

	/** How Fantasy Statblocks renders items with a layout. */
	renderOptions(layout?: Layout): RenderOptions {
		return {
			store: this.itemary,
			layouts: this.layouts,
			layout,
			kind: "item",
			sourceNames: ["item"],
			// `itemblock-layout-<name>` lets CSS tell item layouts from
			// creature layouts of the same name.
			cssClasses: ["itemblock", ...(layout ? [`itemblock-layout-${layoutClass(layout.name)}`] : [])],
			canSave: false
		};
	}

	// Connecting to Fantasy Statblocks

	#connectTimer: number | null = null;

	/**
	 * Connects as soon as Fantasy Statblocks' API is there (also again
	 * after it reloads, when it has a new API object).
	 */
	private connectWhenReady(warn: boolean) {
		if (this.#connectTimer != null) window.clearInterval(this.#connectTimer);
		this.#connectTimer = null;
		const started = Date.now();
		const ready = () => supportsApi(this.fs) && this.fs != this.connected;
		if (ready() || (this.fs && this.fs == this.connected)) {
			this.connect(warn);
			return;
		}
		this.#connectTimer = window.setInterval(() => {
			const timedOut = Date.now() - started > API_TIMEOUT_MS;
			if (!ready() && !timedOut) return;
			window.clearInterval(this.#connectTimer!);
			this.#connectTimer = null;
			this.connect(warn);
		}, 100);
	}

	private connect(warn: boolean) {
		const api = this.fs;
		if (api && api == this.connected) return;
		const version = (api as FantasyStatblocksApi | null | undefined)?.pluginApiVersion;
		if (!supportsApi(api)) {
			this.connected = null;
			if (warn) {
				new Notice(
					`Fantasy Statblock Itemary needs Fantasy Statblocks with the plugin API, version ${API_VERSION}` +
						(version ? ` (this one has version ${version}).` : ".")
				);
			}
			return;
		}
		this.connected = api;
		this.applyLayoutStyles();
		if (!this.watcher) {
			this.watcher = this.addChild(
				new ItemWatcher(this.app, this.itemary, {
					folders: () => this.settings.folders,
					transformLinks: (source) => this.connected?.transformLinks?.(source) ?? source,
					debug: this.settings.debug
				})
			);
			if (this.settings.autoParse) this.watcher.parseAll();
			else this.itemary.setResolved(true);
		}
		this.rerender();
	}

	// Rendering

	private itemblock(source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) {
		el.addClass("statblock-plugin-container");
		el.parentElement?.addClass("statblock-plugin-parent");
		let params: Record<string, unknown>;
		try {
			const transformed = this.connected?.transformLinks?.(source) ?? source;
			params = (parseYaml(transformed) as Record<string, unknown>) ?? {};
		} catch (e) {
			el.createEl("pre", { text: `The itemblock couldn't be read:\n${e instanceof Error ? e.message : e}` });
			return;
		}
		const blockParams = itemParams(params);
		const rendered: Rendered = {
			el,
			child: null,
			name: typeof blockParams.creature == "string" ? blockParams.creature : null,
			layout: null,
			render: () => {
				rendered.child?.unload();
				rendered.child = null;
				el.empty();
				if (!this.connected?.renderStatblock) {
					el.createDiv({ cls: "itemary-waiting", text: "Waiting for Fantasy Statblocks…" });
					return;
				}
				const layout = this.layoutFor(blockParams);
				rendered.layout = layout.id;
				rendered.child = this.connected.renderStatblock(el, { params: blockParams }, {
					...this.renderOptions(layout),
					sourcePath: ctx.sourcePath,
					section: () => ctx.getSectionInfo(el)
				});
				rendered.child.load();
			}
		};
		const holder = new MarkdownRenderChild(el);
		holder.onunload = () => {
			rendered.child?.unload();
			this.#rendered.delete(rendered);
		};
		ctx.addChild(holder);
		this.#rendered.add(rendered);
		rendered.render();
	}

	/** Renders the itemblocks again, e.g. after layouts changed or FS reloaded. */
	rerender() {
		for (const rendered of this.#rendered) {
			if (!rendered.el.isConnected) {
				rendered.child?.unload();
				this.#rendered.delete(rendered);
				continue;
			}
			rendered.render();
		}
	}

	/** Renders an item (not from a code block) into an element. */
	renderItem(item: Item, el: HTMLElement, sourcePath = ""): Component | null {
		if (!this.connected?.renderStatblock) return null;
		const child = this.connected.renderStatblock(el, { source: item }, {
			...this.renderOptions(this.layoutFor({}, item)),
			sourcePath
		});
		child.load();
		return child;
	}

	async openItemPane() {
		const existing = this.app.workspace.getLeavesOfType(ITEM_VIEW)[0];
		const leaf = existing ?? this.app.workspace.getRightLeaf(false);
		if (!leaf) return;
		if (!existing) await leaf.setViewState({ type: ITEM_VIEW });
		this.app.workspace.revealLeaf(leaf);
	}
}

/**
 * Code block parameters for Fantasy Statblocks: it looks names up with
 * `creature`, so `item: Dagger` is passed as `creature: Dagger`.
 */
/** CSS class part of a layout name, as Fantasy Statblocks makes it. */
export function layoutClass(name: string): string {
	return name.toLowerCase().replace(/\s+/g, "-").replaceAll(".", "-");
}

export function itemParams(params: Record<string, unknown>): Record<string, unknown> {
	if (!("item" in params) || "creature" in params) return params;
	const { item, ...rest } = params;
	return { creature: item, ...rest };
}
