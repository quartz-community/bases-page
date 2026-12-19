---
"@quartz-community/bases-page": patch
---

One click on a column header sorts one step again: the script set up a base again on every `nav`/`render` (and when it loaded), adding a click handler each time, so a click went none → desc on a first load, and a `render` (encrypted-pages, after an unlock) reset the selected view. A preview of a `.base` page now shows the base, not only its title.
