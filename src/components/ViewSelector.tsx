import type { ComponentChild } from "preact";

import type { BasesView, RenderedView, ViewsLayoutProps } from "../types";

export interface ViewSelectorProps {
  views: BasesView[];
  activeIndex: number;
  locale: string;
  /** Prefix of the tabs' and views' ids ({@link viewTabId}, {@link viewPanelId}). */
  idPrefix?: string;
}

/** The id of the tab of view `index`. */
export function viewTabId(idPrefix: string, index: number): string {
  return `${idPrefix}-tab-${index}`;
}

/** The id of view `index` (the tab's panel). */
export function viewPanelId(idPrefix: string, index: number): string {
  return `${idPrefix}-view-${index}`;
}

/**
 * The view tabs, as WAI-ARIA tabs: each tab controls its view (`role="tabpanel"`, rendered by
 * the caller with {@link viewPanelAttributes}); only the selected tab is in the tab order, and the
 * arrow keys, Home and End move between tabs (`bases.inline.ts`).
 */
export function ViewSelector({
  views,
  activeIndex,
  idPrefix = "bases",
}: ViewSelectorProps): ComponentChild {
  if (views.length <= 1) return null;

  return (
    <div class="bases-view-tabs" role="tablist" aria-orientation="horizontal">
      {views.map((view, index) => (
        <button
          type="button"
          role="tab"
          id={viewTabId(idPrefix, index)}
          aria-controls={viewPanelId(idPrefix, index)}
          aria-selected={index === activeIndex ? "true" : "false"}
          tabindex={index === activeIndex ? 0 : -1}
          class={index === activeIndex ? "is-active" : ""}
          data-view-index={index}
        >
          {viewLabel(view)}
        </button>
      ))}
    </div>
  );
}

/** A view's tab label: its name, or its type. */
export function viewLabel(view: BasesView): string {
  return view.name ?? view.type;
}

/** View `index` of `views`, rendered as `content`, as a views layout receives it. */
export function renderedView(
  views: BasesView[],
  index: number,
  idPrefix: string,
  content: ComponentChild,
): RenderedView {
  const view = views[index]!;
  return {
    view,
    label: viewLabel(view),
    content,
    panelAttributes: viewPanelAttributes(idPrefix, index, views.length),
  };
}

/** The default views layout: the view tabs, above the views with the active one shown. */
export function DefaultViewsLayout({
  views,
  activeIndex,
  idPrefix,
  locale,
}: ViewsLayoutProps): ComponentChild {
  return (
    <>
      <ViewSelector
        views={views.map((v) => v.view)}
        activeIndex={activeIndex}
        locale={locale}
        idPrefix={idPrefix}
      />
      <div class="bases-view-container">
        {views.map(({ view, content, panelAttributes }, index) => (
          <div
            class={index === activeIndex ? "bases-view is-active" : "bases-view"}
            {...panelAttributes}
            data-view-index={index}
            data-view-type={view.type}
          >
            {content}
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * The ARIA attributes of view `index`: a tab panel labelled by its tab, when there are tabs (more
 * than one view).
 */
export function viewPanelAttributes(
  idPrefix: string,
  index: number,
  viewCount: number,
): Record<string, string | number> {
  if (viewCount <= 1) return {};
  return {
    id: viewPanelId(idPrefix, index),
    role: "tabpanel",
    "aria-labelledby": viewTabId(idPrefix, index),
    tabindex: 0,
  };
}
