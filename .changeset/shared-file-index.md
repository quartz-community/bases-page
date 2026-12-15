---
"@quartz-community/bases-page": patch
---

Bases build much faster on larger sites. Every view of every base (and every page a base is embedded in) re-read the properties of every file of the site, and parsed each filter and formula again for each file. Now the files' values are gathered once per build, compiled expressions are kept, formulas are evaluated only for the files a view lists, and link checks look slugs up instead of scanning them. On a site of 1,000 notes with 11 bases, bases-page took 1.7s instead of 16.6s; the output is unchanged.
