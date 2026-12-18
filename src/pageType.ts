import type {
  QuartzPageTypePlugin,
  PageMatcher,
  FullSlug,
  FilePath,
  VirtualPage,
  TreeTransform,
  QuartzComponentProps,
} from "@quartz-community/types";
import type { Root as HtmlRoot, Element, ElementContent } from "hast";
import { visit } from "unist-util-visit";
import { decorateLinks, linkSettings } from "./components/shared/decorate";
import { render } from "preact-render-to-string";
import { h, Fragment } from "preact";
import { fromHtml } from "hast-util-from-html";
import { readFileSync } from "fs";
import { join } from "path";
import { joinSegments, slugifyFilePath } from "@quartz-community/utils";
import type { SimpleSlug } from "@quartz-community/utils";
import { parseBasesData } from "./parser";
import { buildSelfContext, resolveBasesEntries, viewSlugs } from "./resolver";
import BasesBody from "./components/BasesBody";
import type { BasesPageOptions, BasesData, QuartzPluginData } from "./types";
import type { EvalContext } from "./compiler";
import { registerBuiltinViews } from "./components/views";
import { registerCustomViews, viewRegistry } from "./registry";
import { i18n } from "./i18n";
import { ViewSelector, viewPanelAttributes } from "./components/ViewSelector";
import { contentSlugs, escapeHtml, findEmbeddedView, initialViewIndex } from "./views";
import { siteHasTagPages } from "./tagPages";

/**
 * What a .base page links to: the notes its views show, each view with its own filters (from
 * community PR #7). Resolving without a view applied only the top-level filters, so a base
 * whose filters sit on its views linked to every note, and showed up in every note's backlinks.
 */
export function linkedSlugs(
  basesData: BasesData,
  allFileData: Record<string, unknown>[],
  selfContext?: EvalContext["self"],
): SimpleSlug[] {
  const slugs = new Set<SimpleSlug>();
  const views = basesData.views && basesData.views.length > 0 ? basesData.views : [undefined];
  for (const view of views) {
    for (const slug of viewSlugs(basesData, allFileData, view, selfContext)) {
      slugs.add(slug as SimpleSlug);
    }
  }
  return [...slugs];
}

const basesMatcher: PageMatcher = ({ fileData }) => {
  return "basesData" in fileData;
};

export const BasesPage: QuartzPageTypePlugin<BasesPageOptions> = (opts) => ({
  name: "BasesPage",
  priority: 20,
  fileExtensions: [".base"],
  match: basesMatcher,
  generate({ content, ctx }) {
    const baseFiles = ctx.allFiles.filter((fp) => fp.endsWith(".base"));
    const allFileData = content.map((c) => c[1].data);
    const virtualPages: VirtualPage[] = [];

    for (const filePath of baseFiles) {
      const fullPath = join(ctx.argv.directory, filePath);
      let raw: string;
      try {
        raw = readFileSync(fullPath, "utf-8");
      } catch {
        continue;
      }

      const basesData = parseBasesData(raw);
      if (!basesData) continue;

      const slug = slugifyFilePath(filePath as unknown as FilePath) as unknown as FullSlug;
      const fileWithoutExt = filePath.replace(/\.base$/, "");
      const baseName = fileWithoutExt.split("/").pop() ?? "Base";

      const lastSlash = filePath.lastIndexOf("/");
      const folder = lastSlash >= 0 ? filePath.slice(0, lastSlash) : "/";
      const dotIndex = filePath.lastIndexOf(".");
      const ext = dotIndex >= 0 ? filePath.slice(dotIndex + 1) : "";
      // opened directly, `this` is the .base file itself, without properties
      const basesSelfContext = {
        note: {},
        file: {
          name: filePath.split("/").pop() ?? baseName,
          basename: baseName,
          fullname: filePath.split("/").pop() ?? baseName,
          path: filePath,
          folder,
          ext,
          tags: [],
          links: [],
        },
      };

      virtualPages.push({
        slug,
        title: baseName,
        data: {
          // The page stands for the .base file: give it the file's paths (instead of the
          // synthetic `<slug>.md`), like canvas pages. Publish filters see a file without
          // frontmatter (bases-page#11), and the content index has its real path.
          filePath: joinSegments(ctx.argv.directory, filePath) as FilePath,
          relativePath: filePath as unknown as FilePath,
          frontmatter: { title: baseName, tags: [] },
          links: linkedSlugs(basesData, allFileData, basesSelfContext),
          basesData,
          basesOptions: opts,
          basesSelfContext,
        },
      });
    }

    return virtualPages;
  },
  layout: "bases",
  body: BasesBody,
  treeTransforms(_ctx) {
    return [createBasesCodeblockTransform(opts)];
  },
});

const basesBlocksBySite = new WeakMap<object, boolean>();

/** Whether any page of the site has a Bases block (inline or an embedded .base file). */
function siteHasBasesBlocks(allFiles: QuartzPluginData[]): boolean {
  let known = basesBlocksBySite.get(allFiles);
  if (known === undefined) {
    known = allFiles.some(
      (file) => ((file as Record<string, unknown>).basesBlocks as unknown[] | undefined)?.length,
    );
    basesBlocksBySite.set(allFiles, known);
  }
  return known;
}

/**
 * Creates a tree transform that resolves `data-qz-bases-codeblock` placeholder
 * divs at render time, replacing them with fully rendered Bases views.
 *
 * This runs after transclusion in `renderPage()`, when `allFiles` is available.
 */
function createBasesCodeblockTransform(opts: BasesPageOptions | undefined): TreeTransform {
  let builtinViewsRegistered = false;

  return (root: HtmlRoot, _slug: FullSlug, componentData: QuartzComponentProps) => {
    const fileData = componentData.fileData as Record<string, unknown>;
    const allFilesForLookup = (componentData.allFiles ?? []) as QuartzPluginData[];
    // A placeholder comes from a page's Bases blocks (its own or a transcluded note's): on a site
    // without any, no page has one, and the walk below is skipped (it ran on every page).
    if (
      !(fileData.basesBlocks as unknown[] | undefined)?.length &&
      !siteHasBasesBlocks(allFilesForLookup)
    )
      return;

    // Ensure built-in views are registered
    if (!builtinViewsRegistered) {
      registerBuiltinViews();
      builtinViewsRegistered = true;
    }
    if (opts?.customViews) {
      registerCustomViews(opts.customViews);
    }

    const locale = componentData.cfg?.locale ?? "en-US";
    const localeStrings = i18n(locale).components.bases;
    const allFiles = componentData.allFiles;
    const slug = (componentData.fileData.slug as string) ?? "";
    const allSlugs = ((componentData.ctx as Record<string, unknown>)?.allSlugs as string[]) ?? [];
    const linkResolution = opts?.linkResolution ?? "shortest";

    visit(root, "element", (node: Element, index, parent) => {
      if (!parent || index === undefined) return;
      const blockIndexStr = node.properties?.["dataQzBasesCodeblock"] as string | undefined;
      if (blockIndexStr === undefined) return;

      // the note whose block this is: the page itself, or the note transcluded into it. As in
      // Obsidian, `this` is that note too.
      const source = node.properties?.["dataQzBasesSource"] as string | undefined;
      const owner =
        source && source !== fileData.slug
          ? allFilesForLookup.find((file) => file.slug === source)
          : fileData;
      const ownerBlocks = owner?.basesBlocks as BasesData[] | undefined;
      const blockIndex = Number(blockIndexStr);
      const basesData = ownerBlocks?.[blockIndex];
      if (!owner || !basesData) return;

      const viewName = node.properties?.["dataQzBasesView"] as string | undefined;
      const viewNameExact = node.properties?.["dataQzBasesViewExact"] !== undefined;

      const selfContext = buildSelfContext(owner);

      const htmlString = renderBasesInline(
        basesData,
        allFiles,
        locale,
        localeStrings,
        opts,
        slug,
        contentSlugs(allSlugs),
        linkResolution,
        viewName,
        selfContext,
        viewNameExact,
        siteHasTagPages(componentData.ctx),
        // ids unique among the note's blocks (bases.inline.ts renames repeats, e.g. a note
        // transcluded twice)
        `bases-${source && source !== fileData.slug ? "embed-" : ""}${blockIndex}`,
      );
      const fragment = fromHtml(htmlString, { fragment: true }) as HtmlRoot;
      // the site's link settings, as the links built-in applies them to the note's own links
      decorateLinks(
        fragment,
        linkSettings((componentData.cfg as { links?: unknown } | undefined)?.links),
        slug,
      );

      // Replace the placeholder node's children with the rendered content
      node.tagName = "div";
      node.properties = { class: "bases-page bases-inline" };
      node.children = fragment.children as ElementContent[];
    });
  };
}

/**
 * Render a BasesData block to an HTML string, replicating the core rendering
 * logic of BasesBody.tsx but invoked at tree-transform time.
 */
function renderBasesInline(
  basesData: BasesData,
  allFiles: Record<string, unknown>[],
  locale: string,
  localeStrings: { noData: string; noViews: string },
  opts: BasesPageOptions | undefined,
  slug: string,
  allSlugs: string[],
  linkResolution: "absolute" | "relative" | "shortest",
  viewName?: string,
  selfContext?: EvalContext["self"],
  viewNameExact = false,
  tagPages?: boolean,
  idPrefix = "bases",
): string {
  let views = basesData.views ?? [];

  if (viewName) {
    const view = findEmbeddedView(views, viewName, viewNameExact);
    if (!view) {
      // Obsidian's message
      return `<div class="bases-empty">View &quot;${escapeHtml(viewName)}&quot; not found</div>`;
    }
    views = [view];
  }

  if (views.length === 0) {
    return `<div class="bases-empty">${localeStrings.noViews}</div>`;
  }

  const initialIndex = initialViewIndex(views, opts?.defaultViewType);

  // Collect CSS from custom view registrations (deduplicated by type)
  const activeTypes = new Set(views.map((v) => v.type));
  const viewCssChunks: string[] = [];
  for (const typeId of activeTypes) {
    const reg = viewRegistry.get(typeId);
    if (reg?.css) viewCssChunks.push(reg.css);
  }

  // Render the view selector
  const selectorHtml = render(
    h(Fragment, null, ViewSelector({ views, activeIndex: initialIndex, locale, idPrefix })),
  );

  // Render each view panel
  const viewPanels = views.map((view, index) => {
    const { entries, total } = resolveBasesEntries(basesData, allFiles, view, selfContext, locale);
    const registration = viewRegistry.get(view.type);
    const Renderer = registration?.render;
    const activeClass = index === initialIndex ? " is-active" : "";

    let innerHtml: string;
    if (entries.length === 0) {
      innerHtml = `<div class="bases-empty">${localeStrings.noData}</div>`;
    } else if (Renderer) {
      innerHtml = render(
        h(
          Fragment,
          null,
          Renderer({
            entries,
            view,
            basesData,
            total,
            locale,
            slug,
            allSlugs,
            linkResolution,
            propertyLabels: opts?.propertyLabels,
            options: registration?.options,
            tagPages,
          }),
        ),
      );
    } else {
      innerHtml = `<div class="bases-empty">Unknown view type: ${view.type}</div>`;
    }

    const panel = Object.entries(viewPanelAttributes(idPrefix, index, views.length))
      .map(([name, value]) => ` ${name}="${escapeHtml(String(value))}"`)
      .join("");
    return `<div class="bases-view${activeClass}"${panel} data-view-index="${index}" data-view-type="${view.type}">${innerHtml}</div>`;
  });

  const cssBlock = viewCssChunks.length > 0 ? `<style>${viewCssChunks.join("\n")}</style>` : "";

  return `${cssBlock}${selectorHtml}<div class="bases-view-container">${viewPanels.join("")}</div>`;
}
