---
"@quartz-community/bases-page": minor
---

New `viewsLayout` option: a theme can replace how a base's views are laid out (by default, the view tabs above the views), on `.base` pages and in notes that embed a base. The layout receives each view already rendered, with its label and its ARIA attributes as a tab panel, and whether the base is embedded in a note or is its own page, so a theme can put the views in its own tab component instead of restyling the built-in tabs or rebuilding them from the rendered page. `DefaultViewsLayout` is exported for a layout that wraps the default one. With no layout set, the markup is unchanged, apart from a trailing space no longer left in an inactive view's `class` on `.base` pages.
