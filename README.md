# Fantasy Statblock Itemary

Items for [Fantasy Statblocks](https://github.com/Obsidian-TTRPG-Community/fantasy-statblocks): `itemblock` code blocks, items read from notes, and item layouts of their own. Fantasy Statblocks renders them; this plugin keeps the items and layouts.

Requires Fantasy Statblocks with the plugin API, version 1 (`pluginApiVersion`). Until it's part of a Fantasy Statblocks release, install the `develop` branch of [pvbergen/fantasy-statblocks](https://github.com/pvbergen/fantasy-statblocks/tree/develop). Without it the plugin shows a notice and stays inactive.

## Items

- **Notes:** a note with `itemblock: true` in its frontmatter is an item (its frontmatter, with `name`). With `itemblock: inline`, the item is the note's first `itemblock` code block.
- **Code blocks:** `item: Dagger` shows an item; other keys in the block override or add to it, like in `statblock` code blocks (`extends`, `traits+`, …).

  ````markdown
  ```itemblock
  item: Dagger
  layout: DnD 2024 Item
  ```
  ````

- `extends` works between items.
- The item pane (command *Open item pane*) finds items and shows them.

## Layouts

Item layouts are kept by this plugin (not in Fantasy Statblocks' layout list) and edited with Fantasy Statblocks' layout editor: *Settings → Fantasy Statblock Itemary → Item layouts*. A built-in "Basic 5e Item Layout" is added when there are none.

- Layout code (callbacks, conditions, JavaScript blocks) sees the item as `item`, and as `monster` like in creature layouts.
- An item or itemblock picks a layout with `layout: <name>`; otherwise the default item layout is used.
- Rendered itemblocks have the classes `itemblock` and `itemblock-layout-<layout name>` (lower case, spaces as `-`), so CSS can tell item layouts from creature layouts.

## Settings

- **Read item notes** at startup and when they change, in the **Folders** listed (empty: the whole vault).
- **Item layouts:** default layout; new, edit, copy, export, import (layouts with JavaScript ask first), delete.

## API

`window.FantasyStatblocksItemary`: `getItems()`, `getItemNames()`, `getItem(name)`, `hasItem(name)`, `getItemPath(name)`, `getExtensions(item)`, `getLayouts()`, `getDefaultLayout()`, `isResolved()`, `onResolved(cb)`, `onUpdated(cb)`, `render(item, el, sourcePath?)`.

## Development

```
npm install
npm test          # unit tests (Node)
npm run build     # type check and main.js
```

## Releasing

```
npm version patch      # or minor: updates package.json, manifest.json, versions.json, commits and tags
git push --follow-tags # the "Release" workflow tests, builds and publishes the release
```

Install a release with [BRAT](https://github.com/TfTHacker/obsidian42-brat) until the plugin is in the community list.
