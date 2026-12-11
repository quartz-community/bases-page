---
"@quartz-community/bases-page": minor
---

Custom views can read entries the way the built-in views do: `resolveEntryPropertyValue` is exported from the package root, and `IconValue`, `HtmlValue` and `ImageValue` from `./compiler`, beside the value classes it already exported. A custom view no longer has to copy the column lookup, or guess an `icon()` result from its shape.
