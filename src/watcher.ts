/**
 * Keeps the itemary in sync with item notes: `itemblock: true` (item in the
 * frontmatter) or `itemblock: inline` (first itemblock code block).
 */
import { Component, parseYaml, TFile, type App } from "obsidian";
import type { Itemary } from "./itemary";
import { inFolders, itemFlag, parseItem } from "./parse";

export interface WatcherOptions {
	/** Folders with item notes; empty means the whole vault. */
	folders(): string[];
	/** Replaces links with placeholders so YAML can parse them (from FS). */
	transformLinks(source: string): string;
	debug?: boolean;
}

export class ItemWatcher extends Component {
	constructor(
		private app: App,
		private itemary: Itemary,
		private options: WatcherOptions
	) {
		super();
	}

	onload() {
		this.registerEvent(this.app.metadataCache.on("changed", (file) => this.parse(file)));
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				if (!(file instanceof TFile)) return;
				if (this.itemary.nameAt(oldPath) != null) this.itemary.renameNote(oldPath, file.path);
				this.parse(file);
			})
		);
		this.registerEvent(
			this.app.vault.on("delete", (file) => {
				if (file instanceof TFile) this.itemary.removeNote(file.path);
			})
		);
	}

	/** Parses all item notes in the folders. */
	async parseAll() {
		const started = Date.now();
		this.itemary.setResolved(false);
		const files = this.app.vault.getMarkdownFiles();
		for (const file of files) {
			await this.parse(file);
		}
		this.itemary.setResolved(true);
		if (this.options.debug) {
			console.debug(
				`Fantasy Statblock Itemary: parsed ${this.itemary.all().length} items in ${Date.now() - started} ms`
			);
		}
	}

	/** Reads the item of one note, or removes it if the note has none. */
	async parse(file: TFile) {
		if (file.extension != "md") return;
		const had = this.itemary.nameAt(file.path) != null;
		if (!inFolders(file.path, this.options.folders())) {
			if (had) this.itemary.removeNote(file.path);
			return;
		}
		const flag = itemFlag(this.app.metadataCache.getFileCache(file)?.frontmatter);
		if (!flag) {
			if (had) this.itemary.removeNote(file.path);
			return;
		}
		if (this.itemary.isCurrent(file.path, file.stat.mtime)) return;
		try {
			const content = await this.app.vault.cachedRead(file);
			const item = parseItem(
				content,
				flag,
				{ path: file.path, basename: file.basename, mtime: file.stat.mtime },
				(yaml) => parseYaml(yaml),
				(source) => this.options.transformLinks(source)
			);
			this.itemary.setFromNote(file.path, item);
			if (this.options.debug && item) console.debug(`Fantasy Statblock Itemary: ${had ? "updated" : "added"} ${item.name}`);
		} catch (e) {
			console.error(`Fantasy Statblock Itemary: couldn't parse the item in ${file.path}`, e);
		}
	}
}
