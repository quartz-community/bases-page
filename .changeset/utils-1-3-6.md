---
"@quartz-community/bases-page": patch
---

Built with `@quartz-community/utils` 1.3.6 instead of 1.3.2. The plugin bundles utils, so these link fixes reach it only now:

- Links resolve as Obsidian resolves them (utils 1.3.5): when several pages match a name, those under the linking page's folder come first; a `./` target is relative to the page; a `/` target is a path from the root.
- A target starting with `../` stays under the site's base path (utils 1.3.4).
- A path ending in "undefined" keeps it: `[[JavaScript undefined]]` links to `javascript-undefined` (utils 1.3.3).
- Resolving a link no longer scans every page of the site (utils 1.3.6).
