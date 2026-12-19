import { freeIdPrefix, tabIndexForKey } from "./tabs";

/** A row group of a grouped table: its heading row, its summary rows and its data rows. */
interface RowGroup {
  header: HTMLTableRowElement | null;
  summaries: HTMLTableRowElement[];
  rows: HTMLTableRowElement[];
}

type SortDirection = "asc" | "desc" | "none";

/** Each sorted table's rows in their built order, for going back to "none". */
const originalOrder = new WeakMap<HTMLTableElement, HTMLTableRowElement[]>();

function setActiveView(page: HTMLElement, index: number) {
  const tabs = page.querySelectorAll<HTMLButtonElement>(".bases-view-tabs button");
  const views = page.querySelectorAll<HTMLElement>(".bases-view");

  tabs.forEach((tab) => {
    const active = tab.dataset.viewIndex === String(index);
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
    // roving tabindex: only the selected tab is in the tab order
    tab.tabIndex = active ? 0 : -1;
  });
  views.forEach((view) => {
    view.classList.toggle("is-active", view.dataset.viewIndex === String(index));
  });
}

function compareValues(a: string, b: string): number {
  const numA = Number(a);
  const numB = Number(b);
  if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
  // text naturally ("Chapter 2" before "Chapter 10"), case ignored, as the build sorts it
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

function sortDataRows(
  rows: HTMLTableRowElement[],
  columnIndex: number,
  direction: SortDirection,
): HTMLTableRowElement[] {
  if (rows.length === 0) return rows;
  rows.sort((rowA, rowB) => {
    const cellA = rowA.children[columnIndex] as HTMLElement | undefined;
    const cellB = rowB.children[columnIndex] as HTMLElement | undefined;
    const valueA = cellA?.dataset?.value ?? cellA?.textContent ?? "";
    const valueB = cellB?.dataset?.value ?? cellB?.textContent ?? "";
    return compareValues(valueA, valueB);
  });
  if (direction === "desc") rows.reverse();
  return rows;
}

function sortTable(table: HTMLTableElement, columnIndex: number, direction: SortDirection) {
  const body = table.querySelector("tbody");
  if (!body) return;
  const allRows = Array.from(body.querySelectorAll("tr"));
  if (direction === "none") {
    const original = originalOrder.get(table);
    if (original) {
      original.forEach((row) => body.appendChild(row));
    }
    return;
  }
  if (!originalOrder.has(table)) {
    originalOrder.set(table, Array.from(allRows));
  }
  const hasGroups = allRows.some((row) => row.classList.contains("bases-table-group-header"));
  if (hasGroups) {
    const groups: RowGroup[] = [];
    let currentGroup: RowGroup | null = null;
    for (const row of allRows) {
      if (row.classList.contains("bases-table-group-header")) {
        currentGroup = { header: row, summaries: [], rows: [] };
        groups.push(currentGroup);
      } else if (currentGroup && row.classList.contains("bases-group-summary-row")) {
        // a group's summary row stays under its heading
        currentGroup.summaries.push(row);
      } else if (currentGroup) {
        currentGroup.rows.push(row);
      } else {
        currentGroup = { header: null, summaries: [], rows: [row] };
        groups.push(currentGroup);
      }
    }
    for (const group of groups) {
      sortDataRows(group.rows, columnIndex, direction);
    }
    for (const group of groups) {
      if (group.header) body.appendChild(group.header);
      group.summaries.forEach((row) => body.appendChild(row));
      group.rows.forEach((row) => body.appendChild(row));
    }
  } else {
    sortDataRows(allRows, columnIndex, direction);
    allRows.forEach((row) => body.appendChild(row));
  }
}

function initTables(page: HTMLElement, cleanupFns: Array<() => void>) {
  const tables = page.querySelectorAll<HTMLTableElement>(".bases-table");
  tables.forEach((table) => {
    const headers = table.querySelectorAll<HTMLTableCellElement>("th[data-sortable='true']");
    headers.forEach((header, index) => {
      const handler = () => {
        const current = header.dataset.sortDirection || "none";
        const next: SortDirection =
          current === "asc" ? "desc" : current === "desc" ? "none" : "asc";
        headers.forEach((th) => {
          if (th !== header) th.dataset.sortDirection = "none";
          th.classList.remove("is-sorted-asc", "is-sorted-desc");
        });
        header.dataset.sortDirection = next;
        header.classList.toggle("is-sorted-asc", next === "asc");
        header.classList.toggle("is-sorted-desc", next === "desc");
        sortTable(table, index, next);
      };
      header.addEventListener("click", handler);
      cleanupFns.push(() => header.removeEventListener("click", handler));
    });
  });
}

/**
 * Give the tabs and views of a base ids no earlier base on the page has (the same note or base
 * can be on a page twice, e.g. transcluded), keeping each tab's aria-controls and each view's
 * aria-labelledby pointing at the other.
 */
function uniqueTabIds(page: HTMLElement, tabs: NodeListOf<HTMLButtonElement>, seen: Set<string>) {
  const panelOf = (tab: HTMLButtonElement): HTMLElement | undefined => {
    const index = tab.dataset.viewIndex;
    return Array.from(page.querySelectorAll<HTMLElement>(".bases-view")).find(
      (view) => view.dataset.viewIndex === index && view.closest(".bases-page") === page,
    );
  };
  const pairs = Array.from(tabs, (tab): [HTMLButtonElement, HTMLElement | undefined] => [
    tab,
    panelOf(tab),
  ]);
  const owned = pairs.flatMap(([tab, panel]) =>
    [tab, panel].filter((el): el is HTMLElement => !!el && el.id !== ""),
  );
  // an id is taken by an earlier base, or by another element in the document (a base in
  // another popover preview)
  const clashes = (el: HTMLElement) =>
    seen.has(el.id) || (document.getElementById(el.id) ?? el) !== el;
  if (owned.length > 0 && !owned.some(clashes)) {
    owned.forEach((el) => seen.add(el.id));
    // Quartz prefixes the ids in a popover preview (`popover-internal-`) but not the references
    // to them: point each tab and panel at the other again.
    for (const [tab, panel] of pairs) {
      if (!panel || !tab.id || !panel.id) continue;
      tab.setAttribute("aria-controls", panel.id);
      panel.setAttribute("aria-labelledby", tab.id);
    }
    return;
  }
  const base = (tabs[0]!.id || "bases-tab-0").replace(/-tab-\d+$/, "");
  const prefix = freeIdPrefix(
    base,
    (p) =>
      pairs.flatMap(([tab]) => [
        `${p}-tab-${tab.dataset.viewIndex}`,
        `${p}-view-${tab.dataset.viewIndex}`,
      ]),
    (id) => seen.has(id) || document.getElementById(id) !== null,
  );
  for (const [tab, panel] of pairs) {
    const index = tab.dataset.viewIndex;
    tab.id = `${prefix}-tab-${index}`;
    seen.add(tab.id);
    if (panel) {
      panel.id = `${prefix}-view-${index}`;
      seen.add(panel.id);
      tab.setAttribute("aria-controls", panel.id);
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      if (!panel.hasAttribute("tabindex")) panel.tabIndex = 0;
    }
  }
}

function initTabs(page: HTMLElement, cleanupFns: Array<() => void>, seenIds: Set<string>) {
  const tabs = page.querySelectorAll<HTMLButtonElement>(".bases-view-tabs button");
  if (tabs.length === 0) return;
  uniqueTabIds(page, tabs, seenIds);
  const initial = parseInt(page.dataset.initialView || "0", 10);
  setActiveView(page, Number.isNaN(initial) ? 0 : initial);

  const list = Array.from(tabs);
  list.forEach((tab, position) => {
    const select = () => {
      const index = parseInt(tab.dataset.viewIndex || "0", 10);
      setActiveView(page, Number.isNaN(index) ? 0 : index);
    };
    // Left/Right (wrapping), Home and End move to a tab and select it
    const onKeydown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const next = tabIndexForKey(e.key, position, list.length);
      if (next === undefined) return;
      e.preventDefault();
      list[next]!.focus();
      list[next]!.click();
    };
    tab.addEventListener("click", select);
    tab.addEventListener("keydown", onKeydown);
    cleanupFns.push(() => {
      tab.removeEventListener("click", select);
      tab.removeEventListener("keydown", onKeydown);
    });
  });
}

/**
 * Bases already set up. `nav`, `render` (encrypted-pages fires one after an unlock) and the
 * script's first run can each reach the same base: setting it up again added another click handler
 * (one click sorted two steps) and reset the selected view. Cleared by the cleanup that removes
 * the handlers.
 */
const ready = new WeakSet<Element>();

/** Sets up the bases in `root`: the page, or a popover preview of another page. */
function initBases(root: Document | Element = document) {
  const pages = Array.from(root.querySelectorAll<HTMLElement>(".bases-page")).filter(
    (page) => !ready.has(page),
  );
  if (pages.length === 0) return;
  const cleanupFns: Array<() => void> = [];
  const seenIds = new Set<string>();

  pages.forEach((page) => {
    ready.add(page);
    cleanupFns.push(() => ready.delete(page));
    initTabs(page, cleanupFns, seenIds);
    initTables(page, cleanupFns);
  });

  if (window.addCleanup) {
    window.addCleanup(() => {
      cleanupFns.forEach((fn) => {
        fn();
      });
    });
  }
}

document.addEventListener("nav", () => {
  initBases();
});
document.addEventListener("render", () => {
  initBases();
});
// A popover preview (Quartz 5.6+) holds the bases of another page: set up only those.
document.addEventListener("popover", (event) => {
  const element = event.detail?.element;
  if (element) initBases(element);
});

initBases();
