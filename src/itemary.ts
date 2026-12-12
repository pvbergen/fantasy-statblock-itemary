/**
 * The items known from notes. Fantasy Statblocks looks up `item:` names and
 * `extends` here when it renders itemblocks (see StatblockStore).
 */
import type { Item, StatblockStore } from "./types";

export class Itemary implements StatblockStore {
	/** Items by name. */
	#items = new Map<string, Item>();
	/** Name of the item each note defines. */
	#byPath = new Map<string, string>();
	#listeners = new Set<(item: Item) => void>();
	#updated = new Set<() => void>();
	#resolved = false;
	#resolvedListeners = new Set<() => void>();

	get(name: string): Item | undefined {
		return this.#items.get(name);
	}

	has(name: string): boolean {
		return this.#items.has(name);
	}

	/** All items, sorted by name. */
	all(): Item[] {
		return [...this.#items.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
	}

	names(): string[] {
		return this.all().map((item) => String(item.name));
	}

	/** Path of the note an item comes from, or null. */
	pathOf(name: string): string | null {
		return this.#items.get(name)?.path ?? null;
	}

	/** Name of the item a note defines, or null. */
	nameAt(path: string): string | null {
		return this.#byPath.get(path) ?? null;
	}

	/** Sets (or with null removes) the item a note defines. */
	setFromNote(path: string, item: Item | null) {
		const previous = this.#byPath.get(path);
		if (previous != null && previous != item?.name && this.#items.get(previous)?.path == path) {
			this.#items.delete(previous);
		}
		if (!item?.name) {
			this.#byPath.delete(path);
			if (previous != null) this.#notifyUpdated();
			return;
		}
		this.#byPath.set(path, item.name);
		this.#items.set(item.name, item);
		for (const listener of this.#listeners) {
			try {
				listener(item);
			} catch (e) {
				console.error("Fantasy Statblock Itemary: listener failed", e);
			}
		}
		this.#notifyUpdated();
	}

	removeNote(path: string) {
		this.setFromNote(path, null);
	}

	renameNote(oldPath: string, path: string) {
		const name = this.#byPath.get(oldPath);
		if (name == null) return;
		this.#byPath.delete(oldPath);
		this.#byPath.set(path, name);
		const item = this.#items.get(name);
		if (item?.path == oldPath) item.path = path;
	}

	/** Whether the note's item is parsed and the note unchanged since. */
	isCurrent(path: string, mtime: number): boolean {
		const name = this.#byPath.get(path);
		return name != null && this.#items.get(name)?.mtime == mtime;
	}

	/** Calls back when an item is added or changed. Returns a function that stops it. */
	onChange(callback: (item: Item) => void): () => void {
		this.#listeners.add(callback);
		return () => this.#listeners.delete(callback);
	}

	/** Calls back when items are added, changed or removed. */
	onUpdated(callback: () => void): () => void {
		this.#updated.add(callback);
		return () => this.#updated.delete(callback);
	}

	#notifyUpdated() {
		if (!this.#resolved) return;
		for (const callback of this.#updated) callback();
	}

	/** Whether all notes have been parsed. */
	isResolved(): boolean {
		return this.#resolved;
	}

	setResolved(resolved: boolean) {
		this.#resolved = resolved;
		if (!resolved) return;
		for (const callback of this.#resolvedListeners) callback();
		this.#resolvedListeners.clear();
		this.#notifyUpdated();
	}

	/** Calls back once all notes are parsed (right away if they are). */
	onResolved(callback: () => void): () => void {
		if (this.#resolved) {
			callback();
			return () => {};
		}
		this.#resolvedListeners.add(callback);
		return () => this.#resolvedListeners.delete(callback);
	}

	/**
	 * The item followed by everything it extends, nearest first, as defined
	 * (not merged).
	 */
	getExtensions(item: Item, seen: Set<string> = new Set()): Item[] {
		const list: Item[] = [{ ...item }];
		if (item.name) seen.add(item.name);
		const parents = item.extends == null ? [] : [item.extends].flat();
		for (const name of parents) {
			if (typeof name != "string" || seen.has(name)) continue;
			const parent = this.#items.get(name);
			if (parent) list.push(...this.getExtensions(parent, seen));
		}
		return list;
	}

	clear() {
		this.#items.clear();
		this.#byPath.clear();
	}
}
