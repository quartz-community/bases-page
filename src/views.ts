import type { BasesView } from "./types";

/**
 * The view a base opens on: as in Obsidian, the first view in the file. A site can prefer a
 * view type with the `defaultViewType` option.
 */
export function initialViewIndex(views: BasesView[], defaultViewType?: string): number {
  if (!defaultViewType) return 0;
  return Math.max(
    0,
    views.findIndex((view) => view.type === defaultViewType),
  );
}

const slugName = (name: string) =>
  name
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]/g, "");

/**
 * The view an embed such as `![[Tasks.base#Open]]` names. As in Obsidian the name matches
 * exactly (case-sensitively). When only the slugged anchor is known (`#open`), views are
 * matched by slug.
 */
export function findEmbeddedView(
  views: BasesView[],
  name: string,
  exact: boolean,
): BasesView | undefined {
  if (exact) return views.find((view) => view.name === name);
  return views.find((view) => view.name !== undefined && slugName(view.name) === slugName(name));
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const contentSlugCache = new WeakMap<string[], { length: number; slugs: string[] }>();

/**
 * The site's slugs without .base pages and their aliases (what bases link to), once per allSlugs
 * array (again if slugs were added since): every page with a base used to filter them anew.
 */
export function contentSlugs(allSlugs: string[]): string[] {
  let cached = contentSlugCache.get(allSlugs);
  if (!cached || cached.length !== allSlugs.length) {
    const baseSlugs = new Set(allSlugs.filter((s) => s.endsWith(".base")));
    const baseAliases = new Set([...baseSlugs].map((s) => s.replace(/\.base$/, "")));
    const slugs = allSlugs.filter((s) => !baseSlugs.has(s) && !baseAliases.has(s));
    cached = { length: allSlugs.length, slugs };
    contentSlugCache.set(allSlugs, cached);
  }
  return cached.slugs;
}
