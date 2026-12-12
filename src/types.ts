/**
 * The parts of the Fantasy Statblocks API and layout format this plugin
 * uses. Kept local so the plugin builds without the Fantasy Statblocks
 * sources.
 */
import type { Component, MarkdownSectionInformation } from "obsidian";

/** An item as written in a note or code block. */
export type Item = Record<string, unknown> & {
	name?: string;
	extends?: string | string[];
	layout?: string;
	statblock?: string;
	/** Note the item was parsed from (set by this plugin). */
	path?: string;
	/** Modification time of that note when parsed. */
	mtime?: number;
};

export interface LayoutBlock {
	id: string;
	type: string;
	properties?: string[];
	nested?: LayoutBlock[];
	[key: string]: unknown;
}

export interface Layout {
	id: string;
	name: string;
	blocks: LayoutBlock[];
	[key: string]: unknown;
}

/** Where FS looks up names and `extends` when rendering. */
export interface StatblockStore {
	get(name: string): Item | undefined;
	onChange?(callback: (entry: Item) => void): () => void;
}

/** Layouts FS uses for `layout` keys, nested layout blocks and the default. */
export interface StatblockLayouts {
	all(): Layout[];
	default(): Layout;
}

export interface RenderOptions {
	layout?: Layout;
	section?: () => MarkdownSectionInformation | null;
	store?: StatblockStore;
	layouts?: StatblockLayouts;
	kind?: string;
	sourceNames?: string[];
	cssClasses?: string[];
	canSave?: boolean;
	sourcePath?: string;
}

export interface EditLayoutOptions {
	title?: string;
	layouts?: StatblockLayouts;
	previewEntries?: () => Item[];
	previewPlaceholder?: string;
	render?: Omit<RenderOptions, "layout" | "layouts" | "section" | "sourcePath">;
}

export interface FantasyStatblocksApi {
	/** Version of the plugin API; raised on incompatible changes. */
	pluginApiVersion?: number;
	renderStatblock?(
		el: HTMLElement,
		input: { params: Record<string, unknown> } | { source: Item },
		options?: RenderOptions
	): Component;
	editLayout?(layout: Layout, options?: EditLayoutOptions): Promise<Layout | null>;
	setLayoutStyles?(layout: Layout): void;
	removeLayoutStyles?(id: string): void;
	/** Replaces links with placeholders so YAML can parse them. */
	transformLinks?(source: string): string;
	/** Turns placeholders back into links. */
	stringifyLinks?(source: string): string;
}

declare global {
	interface Window {
		FantasyStatblocks?: FantasyStatblocksApi;
	}
}

/** Version of Fantasy Statblocks' plugin API this plugin is written for. */
export const API_VERSION = 1;

/** The API calls this plugin needs. */
export const REQUIRED_API: (keyof FantasyStatblocksApi)[] = [
	"renderStatblock",
	"editLayout",
	"setLayoutStyles",
	"transformLinks"
];

/** Whether Fantasy Statblocks offers the plugin API this plugin needs. */
export function supportsApi(api: FantasyStatblocksApi | undefined): api is FantasyStatblocksApi {
	return api?.pluginApiVersion == API_VERSION && REQUIRED_API.every((key) => api[key]);
}
