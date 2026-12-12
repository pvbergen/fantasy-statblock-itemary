import { type App, ButtonComponent, Modal, Notice, PluginSettingTab, Setting } from "obsidian";
import { BUILT_IN_ID, builtInLayout, copyName, freeName, hasJavaScript, importLayout, newId } from "./layouts";
import type ItemaryPlugin from "./main";
import type { Layout } from "./types";

/** Asks a yes/no question; resolves to true for yes. */
export function confirm(app: App, title: string, text: string, yes = "Yes"): Promise<boolean> {
	return new Promise((resolve) => {
		const modal = new Modal(app);
		let answer = false;
		modal.titleEl.setText(title);
		modal.contentEl.createEl("p", { text });
		const buttons = modal.contentEl.createDiv("modal-button-container");
		new ButtonComponent(buttons)
			.setButtonText(yes)
			.setCta()
			.onClick(() => {
				answer = true;
				modal.close();
			});
		new ButtonComponent(buttons).setButtonText("Cancel").onClick(() => modal.close());
		modal.onClose = () => resolve(answer);
		modal.open();
	});
}

export class ItemarySettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: ItemaryPlugin
	) {
		super(app, plugin);
	}

	get settings() {
		return this.plugin.settings;
	}

	display() {
		const el = this.containerEl;
		el.empty();
		el.addClass("itemary-settings");
		if (!this.plugin.connected) {
			el.createEl("p", {
				cls: "mod-warning",
				text: "Fantasy Statblocks (with the plugin API) isn't available: items can't be rendered, and layouts can't be edited."
			});
		}
		this.notes(el);
		this.layouts(el);
	}

	private notes(el: HTMLElement) {
		new Setting(el).setHeading().setName("Item notes");
		new Setting(el)
			.setName("Read item notes")
			.setDesc("Notes with `itemblock: true` (item in the frontmatter) or `itemblock: inline` (first itemblock code block) are read at startup and when they change.")
			.addToggle((t) =>
				t.setValue(this.settings.autoParse).onChange(async (v) => {
					this.settings.autoParse = v;
					await this.plugin.saveSettings();
				})
			);
		new Setting(el)
			.setName("Folders")
			.setDesc("Folders with item notes, one per line. Empty: the whole vault.")
			.addTextArea((t) => {
				t.setValue(this.settings.folders.join("\n")).onChange(async (v) => {
					this.settings.folders = v
						.split("\n")
						.map((f) => f.trim())
						.filter((f) => f);
					await this.plugin.saveSettings();
				});
				t.inputEl.rows = 4;
			});
		new Setting(el)
			.setName("Read again")
			.setDesc(`${this.plugin.itemary.all().length} items known.`)
			.addButton((b) =>
				b.setButtonText("Read item notes").onClick(async () => {
					if (!this.plugin.watcher) {
						new Notice("Fantasy Statblocks isn't available yet.");
						return;
					}
					this.plugin.itemary.clear();
					await this.plugin.watcher.parseAll();
					new Notice(`Read ${this.plugin.itemary.all().length} items.`);
					this.display();
				})
			);
		new Setting(el).setName("Debug").setDesc("Log the items read to the developer console.").addToggle((t) =>
			t.setValue(this.settings.debug).onChange(async (v) => {
				this.settings.debug = v;
				await this.plugin.saveSettings();
			})
		);
	}

	private layouts(el: HTMLElement) {
		new Setting(el).setHeading().setName("Item layouts");
		el.createEl("p", {
			cls: "setting-item-description",
			text: "Layouts of itemblocks, edited with Fantasy Statblocks' layout editor. Layout code sees the item as `item` (or `monster`). An item or itemblock picks one with `layout: <name>`."
		});
		new Setting(el).setName("Default layout").addDropdown((d) => {
			for (const layout of this.settings.layouts) d.addOption(layout.id, layout.name);
			d.setValue(this.plugin.layouts.default().id).onChange(async (v) => {
				this.settings.defaultLayout = v;
				await this.plugin.layoutsChanged();
			});
		});

		const add = new Setting(el).setName("Add a layout");
		add.addButton((b) =>
			b.setButtonText("New").onClick(() => this.edit({ id: newId(), name: freeName("Item Layout", this.settings.layouts), blocks: [] }, true))
		);
		if (!this.settings.layouts.some((l) => l.id == BUILT_IN_ID)) {
			add.addButton((b) =>
				b.setButtonText("Basic 5e item").setTooltip("Add the built-in item layout again").onClick(async () => {
					this.settings.layouts.push(builtInLayout());
					await this.plugin.layoutsChanged();
					this.display();
				})
			);
		}
		add.addButton((b) => b.setButtonText("Import").setTooltip("Import a layout exported as JSON").onClick(() => this.import()));

		for (const layout of this.settings.layouts) {
			const setting = new Setting(el).setName(layout.name);
			if (layout.id == this.plugin.layouts.default().id) setting.setDesc("Default");
			setting
				.addExtraButton((b) => b.setIcon("pencil").setTooltip("Edit").onClick(() => this.edit(layout, false)))
				.addExtraButton((b) =>
					b
						.setIcon("copy")
						.setTooltip("Create copy")
						.onClick(async () => {
							const copy: Layout = { ...structuredClone(layout), id: newId(), name: copyName(layout.name, this.settings.layouts) };
							this.settings.layouts.push(copy);
							await this.plugin.layoutsChanged();
							this.display();
						})
				)
				.addExtraButton((b) => b.setIcon("download").setTooltip("Export as JSON").onClick(() => this.export(layout)))
				.addExtraButton((b) =>
					b
						.setIcon("trash")
						.setTooltip("Delete")
						.onClick(async () => {
							if (this.settings.layouts.length == 1) {
								new Notice("Keep at least one item layout.");
								return;
							}
							if (!(await confirm(this.app, "Delete layout", `Delete the item layout "${layout.name}"?`, "Delete"))) return;
							this.settings.layouts = this.settings.layouts.filter((l) => l.id != layout.id);
							if (this.settings.defaultLayout == layout.id) this.settings.defaultLayout = this.settings.layouts[0].id;
							await this.plugin.layoutsChanged([layout.id]);
							this.display();
						})
				);
		}
	}

	/** Opens Fantasy Statblocks' layout editor; `isNew` adds the layout when saved. */
	private async edit(layout: Layout, isNew: boolean) {
		const fs = this.plugin.connected;
		if (!fs?.editLayout) {
			new Notice("Fantasy Statblocks isn't available: layouts can't be edited.");
			return;
		}
		const options = this.plugin.renderOptions(layout);
		const edited = await fs.editLayout(layout, {
			title: isNew ? "New Item Layout" : "Edit Item Layout",
			layouts: this.plugin.layouts,
			previewEntries: () => this.plugin.itemary.all(),
			previewPlaceholder: "Find an item",
			render: { store: options.store, kind: options.kind, sourceNames: options.sourceNames, cssClasses: options.cssClasses, canSave: false }
		});
		if (!edited) return;
		const index = this.settings.layouts.findIndex((l) => l.id == layout.id);
		if (index < 0) this.settings.layouts.push(edited);
		else this.settings.layouts[index] = edited;
		await this.plugin.layoutsChanged();
		this.display();
	}

	private export(layout: Layout) {
		const link = createEl("a");
		const url = URL.createObjectURL(new Blob([JSON.stringify(layout, null, "\t")], { type: "application/json" }));
		link.href = url;
		link.download = `${layout.name}.json`;
		link.click();
		URL.revokeObjectURL(url);
	}

	private import() {
		const input = createEl("input", { type: "file", attr: { accept: ".json", multiple: true } });
		input.onchange = async () => {
			let added = 0;
			for (const file of Array.from(input.files ?? [])) {
				const layout = importLayout(await file.text(), this.settings.layouts);
				if (typeof layout == "string") {
					new Notice(`${file.name}: ${layout}`);
					continue;
				}
				if (
					hasJavaScript(layout.blocks) &&
					!(await confirm(
						this.app,
						"Import layout with JavaScript",
						`"${layout.name}" contains JavaScript blocks, which can run code in your vault. Import it?`,
						"Import"
					))
				)
					continue;
				this.settings.layouts.push(layout);
				added++;
			}
			if (added) {
				await this.plugin.layoutsChanged();
				this.display();
			}
		};
		input.click();
	}
}
