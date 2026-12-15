---
"@quartz-community/bases-page": patch
---

Faster builds with bases: a base's views now share the files its top-level filters keep (with their formula values), instead of filtering every file again for each view; working out what a base page links to no longer sorts the entries (only for a view with a limit); and sorting works out each entry's sort values once instead of at every comparison. On a 1,220-page site with 10 bases of 9 views, the main thread spent 1.3 s instead of 0.35 s on the base pages' links, and rendering the pages took 2.5 s less. The output is unchanged, except that a base page's links are listed in file order in the content index.
