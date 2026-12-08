# Skill 03: Technical SEO Audit, Triage and Fixes

## 1. Purpose

Use this skill to run a monthly technical SEO pass for one client website:

1. Crawl the site and detect page-level technical issues with fixed rules.
2. Turn the raw findings into a short, prioritised list of tasks, each tied to one exact page URL with a finished, copy-paste fix.
3. Have every proposed fix independently checked against the live page before anyone briefs or applies it.
4. Apply the simple fixes directly where the CMS allows it, and brief everything else as a fix sheet for a developer or a browser bot.
5. Verify each fix on the live site afterwards.

The monthly hand-off is a shortlist, not an inventory. Ten fixes an account manager can actually brief beat twenty-five that sit untouched.

## 2. Inputs

| Input | Required | Use |
|---|---|---|
| Website URL | Yes (or a sitemap URL) | Crawl start point; origin for robots.txt and sitemap probes |
| Sitemap URL | Optional | Preferred source of the URL list |
| Google Search Console property | Optional | Traffic enrichment (see section 11) |
| CMS type (WordPress / Shopify / other) | Optional | Decides where a fix is made and whether it can be applied automatically |
| Completed work history | Optional | Per-page list of fixes already done or verified in earlier months; used to stop repeats |
| Rejected tasks | Optional | Tasks the team rejected earlier; never propose them again |
| Number of suggestions | Default 10 | How many tasks to return; hard ceiling 25 per client |
| Crawl depth | Default 100 pages | Pages to audit; allowed range 1 to 500 |

A client with no website URL, no sitemap URL and no GSC property cannot be scanned ("credentials missing"). GSC alone is not enough for a crawl; it is enrichment only.

Alternative input: a pasted third-party site-audit report (for example a WebCEO Site Audit copied as text). Feed it to the same triage step in place of the crawler summary.

## 3. Crawl method

### 3.1 Building the URL list (stop at the first step that returns URLs)

1. **Configured sitemap.** If the client has a sitemap URL, read it.
2. **Auto-discovered sitemaps.** Read every `Sitemap:` line in `/robots.txt` and merge them all. If robots.txt names none, probe these paths and merge what answers: `/sitemap.xml`, `/sitemap_index.xml`, `/sitemap-index.xml`, `/wp-sitemap.xml`, `/sitemap/sitemap.xml`, `/sitemap1.xml`, `/page-sitemap.xml`, `/post-sitemap.xml`, `/product-sitemap.xml`. Follow sitemap indexes up to 2 levels deep and at most 60 child sitemaps.
3. **Internal link crawl.** If no sitemap exists, follow same-site `<a href>` links from the homepage: up to 2 levels deep, at most 40 page fetches.
4. **Homepage only.** If everything else fails, audit just the homepage.

Then:
- De-duplicate URLs.
- Always include the homepage, even if the sitemap omits it (it is usually the highest-traffic page).
- Cap at the crawl depth (default 100).
- Drop non-content URLs. Skip any path segment in: `cart, checkout, basket, account, my-account, login, logout, signin, sign-in, register, wp-admin, wp-json, wp-content, wp-includes, feed, rss, search, 404, cdn-cgi, tag, author, cgi-bin`. Skip paths containing `xmlrpc`, `/wp-content/`, `/wp-includes/`, `/cdn-cgi/`. Skip extensions `.xml .json .rss .atom .txt .pdf .doc .docx .zip .gz .css .js .jpg .jpeg .png .gif .webp .svg .ico .mp4 .mp3`. Match by segment, so `/accounting-services` and `/cartridges` are kept.

### 3.2 Fetching each page

- Fetch pages in batches of 5 in parallel.
- Fetch the **raw server HTML**. Never use a "reader"/rendering service that rewrites the `<head>`: it drops or normalises the meta robots tag and produces false "noindex" findings.
- Safe-fetch limits: http/https only; no URLs with embedded username/password; never fetch localhost, `.local`, `.internal`, or private/reserved IP ranges; follow redirects one hop at a time, max 5 redirects; 15 second timeout; 3 MB size cap.

### 3.3 Pages that are skipped (not audited, never turned into tasks)

- HTML missing or shorter than 200 characters: "Page not accessible".
- HTTP 404, 410, or any 5xx: "page does not exist".
- **Soft 404:** in the first 5,000 characters, a `<title>` containing `404`, `not found` or `page not found`, or an `<h1>` containing `not found`, `404`, `doesn't exist` or `no longer`.

Skipped and error pages are excluded from the triage input. Do not create tasks for them.

## 4. Full check list (per page)

Every check the crawler performs, with exact thresholds and the suggested fix it attaches. `{PAGE_SLUG}` is the last URL path segment with hyphens turned into spaces and title-cased (`home` for the root). `{URL}` is the page URL.

| # | Type | Condition | Severity | Suggested fix |
|---|---|---|---|---|
| 1 | `meta_title` | No `<title>` text | high | `<title>{PAGE_SLUG} \| {BRAND_NAME}</title>` |
| 2 | `meta_title` | Title under 30 characters | medium | none (write one) |
| 3 | `meta_title` | Title over 65 characters ("will be truncated in SERPs") | medium | none |
| 4 | `meta_description` | No `meta name="description"` (or `Description`) content | high | `<meta name="description" content="[Write a 140-160 character description of this page's {PAGE_SLUG} content that includes the primary keyword and a call to action.]">` |
| 5 | `meta_description` | Under 70 characters | medium | none |
| 6 | `meta_description` | Over 160 characters ("will be truncated") | low | none |
| 7 | `h1` | No non-empty `<h1>` | high | `<h1>{TITLE or PAGE_SLUG}</h1>` |
| 8 | `h1` | More than one non-empty `<h1>` (report first 3) | medium | none |
| 9 | `canonical` | No `link rel="canonical"` href ("risk of duplicate content indexing") | medium | `<link rel="canonical" href="{URL}" />` |
| 10 | `robots` | `meta name="robots"` contains `noindex` ("will NOT appear in search") | **critical** | `<meta name="robots" content="index, follow">` |
| 11 | `image_alt` | `<img>` with no `alt` or empty/whitespace alt. Report the first 3 individually with resolved absolute `src` (falls back to `data-src`) | medium each | `alt="{Image Name From Filename} - {PAGE_SLUG}"` (filename without extension, `-`/`_` to spaces, title-cased) |
| 12 | `image_alt` | More than 3 images missing alt: one summary line "+N more images..." | low | none |
| 13 | `open_graph` | `og:title`, `og:description` and `og:image` all missing | low | og:title, og:description, og:image (`[URL to a 1200x630 hero image]`), og:url, `og:type=website` |
| 14 | `structured_data` | No `script type="application/ld+json"` at all | medium | JSON-LD with `@context`, `@type`, `name`, `description`, `url`. Type inferred from URL: `/blog/`, `/news/` or `/article` = `Article`; `/product` = `Product`; `/about` = `AboutPage`; `/contact` = `ContactPage`; else `WebPage` |
| 15 | `thin_content` | Body text under 300 words (and body not empty) | medium | none |
| 16 | `viewport` | No `meta name="viewport"` ("poor mobile rendering") | medium | `<meta name="viewport" content="width=device-width, initial-scale=1">` |

Notes on scope (so you do not overclaim):
- A canonical that points to a different URL is **not** flagged (it may be intentional).
- The crawler does **not** measure page weight, page speed, redirect chains, broken links, hreflang or Core Web Vitals. Status codes are used only to skip dead pages. Those issue types (`redirect`, `page_speed`, `sitemap`, robots.txt) can still enter the task list when a pasted audit report or GSC data supplies them.

### 4.1 Packing findings for the triage step

Build one text block for the AI, capped at about 70,000 characters:

```
Crawled {N} pages across the site · {N_WITH_ISSUES} with issues · {N_UNREACHABLE} unreachable
Pages discovered via: {SOURCE}

PAGE: {URL}
  Title: "{TITLE}"
  [{SEVERITY}] {type}: {detail}
    Suggested fix: {fix, max 300 chars}
```

- Sort each page's issues by severity (critical, high, medium, low) and keep at most 8 per page.
- Fill the budget **in rounds**: every page contributes its worst issue before any page contributes its second. This buys breadth across the whole site instead of depth on the first few pages crawled.
- If anything was cut, end with `(Trimmed to fit: {X} further issues and {Y} additional pages with issues were not listed.)`. Never let a cap look like a clean bill of health.
- If GSC is available, append `=== GSC TRAFFIC DATA (last 28 days) ===` followed by the GSC rows (about 20,000 characters max).

## 5. Triage: findings to a prioritised task list

### 5.1 System prompt (verbatim; `{LIMIT}` = number of suggestions, `{CLIENT_DOMAIN}` replaces a real client domain in the original example)

```
You are a senior technical SEO engineer. You receive raw site-audit data (WebCEO audit JSON or Google Search Console data) and must produce a prioritised task list.

CRITICAL RULE: Every task MUST reference a SPECIFIC page URL from the audit data — never wildcards like /products/* or generic paths. If the audit shows 50 product pages missing alt text, create tasks for the TOP {LIMIT} most important ones by name with the exact URL. Never generalize into one "fix all products" task.

Return ONLY valid JSON in this shape:
{
  "tasks": [
    {
      "title": "short imperative title — include the specific page name",
      "description": "what is wrong on THIS specific page + expected impact",
      "priority": "critical|high|medium|low",
      "page_url": "the EXACT full URL from the audit data (e.g. https://example.com/products/{PRODUCT_HANDLE}, NOT https://example.com/products/*)",
      "fix_type": "meta_title|meta_description|canonical|schema|internal_link|h1|image_alt|redirect|robots|sitemap|sitemap_submission|page_speed|structured_data|gsc_setup|domain_ownership|analytics_setup|gtm_setup|other",
      "copy_paste_fix": "the ACTUAL finished code/text for THIS specific page — no placeholders like [PRODUCT_NAME], use the real page title/content from the audit data",
      "impact": "high|medium|low",
      "effort": "quick|moderate|complex"
    }
  ]
}

RULES:
- Every page_url must be a real, complete URL found in the audit data. NEVER use wildcards (*), generic paths, or invented URLs.
- Every copy_paste_fix must be FINISHED — ready to paste. No [PLACEHOLDER] values. Use the actual page title, product name, or content from the audit data. For alt text, describe what the image shows based on the filename/context.
- If the audit shows the same issue on many pages, pick the MOST IMPORTANT pages (homepage, high-traffic pages, key service/product pages) and create individual tasks for each.
- EXCEPTION — ONE FIX, MANY PAGES: when the same problem on many pages comes from ONE shared cause (a theme/template element, a header or footer, a plugin setting — e.g. every blog post has a second H1 because the post template renders a section heading as <h1>), create ONE task for the shared cause, not one per page. Title it as a site-wide fix, put the most important affected page in page_url, and list the other affected URLs in the description. One developer change fixes them all; separate tasks would brief the same change again and again.
- COVER THE WHOLE SITE. The audit data spans every page we could crawl, not just the homepage. Spread the task list across as many DISTINCT page URLs as the findings support — never hand back a list where most tasks point at the same URL. Cap any single page at 2 tasks while other pages still have unaddressed issues; only stack more on one page when the rest of the site is genuinely clean.
- For image alt text issues: include the specific image URL and the specific page where it's found, with a real descriptive alt text based on the image filename and page context.
- For missing meta titles/descriptions: write the actual title/description for that specific page.
- For missing schema: write the complete JSON-LD for that specific page using real data from the audit.

OFF-PAGE / BACKEND fix_types — use these when the work happens in an external admin console rather than in page HTML:
- gsc_setup / domain_ownership: Google Search Console property creation, ownership verification (TXT record, HTML file, GSC tag).
- sitemap_submission: submitting an XML sitemap inside Search Console (different from creating the sitemap itself, which is fix_type=sitemap).
- analytics_setup / gtm_setup: installing GA4, Universal Analytics, or a GTM container.
For these tasks, copy_paste_fix should describe the exact step-by-step admin actions (e.g. "1. Open search.google.com/search-console 2. Add property {CLIENT_DOMAIN} 3. Choose DNS verification 4. Copy TXT record into Cloudflare DNS"). Do NOT write HTML/markup — there's nothing to paste into the page.

PRIORITIZATION (biggest wins first):
- Critical = indexing blocked, canonical loops, redirect chains, robots.txt errors, broken pages returning 4xx/5xx.
- High = missing/duplicate H1, missing meta title on key pages, missing schema on service pages, noindex on pages that should be indexed.
- Medium = weak meta descriptions, missing alt text on important images, thin content pages, slow pages, missing breadcrumb schema.
- Low = minor polish, cosmetic heading issues, optional schema types.
- Sort: critical first, then high + quick effort, then high + moderate, then medium, then low.
- NEVER re-suggest work that is listed as ALREADY COMPLETED in the user message. That work has been briefed and shipped in an earlier month; repeating it wastes the whole hand-off and the account manager has to strip it out by hand. If a page's only remaining issues are already-completed ones, skip that page and spend the slot on a page with genuinely open issues.
- Generate up to {LIMIT} tasks — the MOST IMPACTFUL issues to fix, ordered biggest-win first. Quality over quantity: only create a task for a real, fixable issue present in the audit data. If there are fewer than {LIMIT} meaningful issues, return only the real ones — never pad the list. Critical issues come first, then the highest-ROI quick wins.
```

### 5.2 User message (verbatim)

```
Client URL: {CLIENT_URL}

ALREADY COMPLETED — work shipped for this client in earlier months, listed per page.
DO NOT create a task for any of these again, however differently you would word it.
The crawler may still report the underlying issue (a change can be live but not yet
re-crawled, or only partly propagated); that is not a reason to re-brief it.
{COMPLETED_WORK}

Crawler findings (each PAGE block lists specific issues found on that URL with suggested fixes):
{AUDIT_DATA, max 80,000 chars}

Create one task per MEANINGFUL issue on a SPECIFIC page that is NOT in the already-completed list, up to {LIMIT} tasks. Use the exact URLs shown. When the crawler suggests a fix, use it as the copy_paste_fix (refine if needed). Prioritize critical issues (noindex, missing titles) first, and spread the list across the different page URLs above rather than stacking it on the homepage.
```

Omit the ALREADY COMPLETED block when there is no history. Settings used: temperature 0.3, up to 16,000 output tokens.

`{COMPLETED_WORK}` format: one line per page identity (`host-without-www/path`, lowercase, no trailing slash) followed by `  - {task label}` lines. At most 40 pages and the last 8 labels per page.

### 5.3 Rules applied after the AI replies

1. **Unreadable reply is a failure, not a clean site.** If the reply is not JSON with a `tasks` array, report "run the scan again". Never report "no issues found".
2. **Merge shared fixes (ONE FIX, MANY PAGES backstop).** Signature = `fix_type` + the first sentence/line of `copy_paste_fix`, lowercased, with URLs and quoted text removed, non-letters collapsed, first 120 chars. Only signatures whose text part is 25+ characters count. When **3 or more** tasks share a signature, replace them with one task titled `Site-wide fix ({N} pages): {lead title without the trailing "on <page>"}` and append to its description: `The same fix applies to {N} pages — it comes from one shared cause (template/theme), so it is one change:` followed by a bulleted list of the URLs.
3. **Drop repeats of completed work.** A task is a repeat for a page if:
   - its `fix_type` is single-instance (`meta_title, meta_description, canonical, h1, robots, sitemap, sitemap_submission, gsc_setup, domain_ownership, analytics_setup, gtm_setup`) and that type was already completed on that page; or
   - its title matches an earlier completed label on that page: identical after normalising (lowercase, strip tags and punctuation), or a Dice similarity of 0.7 or more over word tokens (words over 2 letters, stop words removed).
   - Other types (`image_alt, internal_link, schema, redirect, page_speed`...) can legitimately recur on the same page, so they are matched on wording only.
   - Completed = task status `done` or `verified`, plus implementation-log entries. A task that was marked done but then **failed verification** does not count as completed; raise it again.
4. **Top up once.** If repeats were removed and the list is now shorter than the limit, run triage again for the remaining slots, adding to the completed list: `Also already covered — you proposed these moments ago and every one of them repeats completed work. Find DIFFERENT issues on other pages instead:` plus `  - {page_url}: {title}` lines. Treat the first pass's kept tasks as completed too, so the top-up cannot restate them. If the top-up fails, keep the short list (a short list of real work beats a padded one).
5. **Drop rejected tasks.** Key = `{client}|{page_url}|{title}`. If every suggestion was previously rejected, leave the existing board alone.
6. **Cap** at min(limit, 25).
7. **Board replacement.** A new scan replaces the client's OPEN tasks; done and verified tasks are kept as history. When de-duplicating open tasks, keep the newest per key, max 25 open per client.
8. **Board order:** critical, high, medium, low.
9. Report counts honestly: tasks added, how many critical, high, quick wins, and how many repeats were skipped. If the crawler flagged pages but the AI produced no tasks, say exactly that rather than "site looks clean".

### 5.4 Severity and prioritisation summary

- Crawler severity: `critical` only for noindex. `high` for missing title, missing meta description, missing H1. `medium` for short/long title, short description, multiple H1s, missing canonical, missing alt (first 3), no JSON-LD, thin content, no viewport. `low` for long description, extra missing-alt summary, no Open Graph.
- Task priority (AI): uses the PRIORITIZATION block above. Final sort: critical; high + quick; high + moderate; medium; low.

## 6. Independent check of every proposed fix

Before a fix is briefed or applied, a **different** AI model checks it against evidence extracted from the live page. The scanner sometimes flags things that are not problems (a page that is meant to be noindex, a robots.txt that already allows crawling); a fix that is not needed must not be briefed or applied.

### 6.1 Evidence extracted from the live page (in code, not a raw HTML dump)

`title`, `meta_description`, `meta_robots`, `canonical`, `h1` (up to 5), `og_title`, `viewport`, `images_total`, `images_missing_alt` (up to 10 src values), `json_ld_types` (up to 12 distinct `@type` values, reading `@graph` arrays; unparseable blocks reported as `(unparseable JSON-LD)`), `word_count`. If the HTML is under 200 characters, evidence is "(the page could not be fetched)".

Also fetch the live `/robots.txt` (first 3,000 chars) when the task's fix_type, title or description mentions `robots`, `noindex`, `index`, `crawl`, `sitemap` or `canonical`.

### 6.2 Reviewer system prompt (verbatim)

```
You are an independent technical SEO reviewer at an agency. Another AI read a site crawl and proposed the fix below. Before anyone briefs or applies it, decide whether it is right, using the EVIDENCE — what is actually on the live page now (and the live robots.txt when given). Do not trust the proposal's description of the page; trust the evidence.

Return JSON only: {"verdict": "confirmed" | "false_alarm" | "fix_wrong" | "needs_human", "reason": "one or two sentences a non-technical account manager understands"}

- "confirmed": the problem really is on the page now AND the proposed fix is correct, complete (no placeholders like [PRODUCT_NAME]) and safe.
- "false_alarm": the problem is not there, or it is deliberate. Examples: the element the task says is missing is present in the evidence; a noindex on a thank-you, cart, checkout, account, login, search or tag/archive page (those SHOULD be noindex); robots.txt already allows the page; a title/description length that is already within normal range.
- "fix_wrong": the problem is real but the proposed fix is wrong or unsafe — it contains placeholders, targets the wrong page or element, would noindex/redirect/canonicalise something that should stay, invents facts about the business, or is malformed code.
- "needs_human": the evidence cannot settle it (e.g. page speed, server config, admin-console work, or the page could not be fetched).

Be strict: a fix that is not clearly needed must not be confirmed.
```

### 6.3 Reviewer user message (verbatim)

```
TODAY: {YYYY-MM-DD} (dates up to today are not in the future)
BUSINESS: {BRAND_NAME} ({CLIENT_URL})

PROPOSED TASK
Title: {TITLE}
Page: {PAGE_URL}
Fix type: {FIX_TYPE}
Why (proposer): {DESCRIPTION}
Proposed fix:
"""
{COPY_PASTE_FIX, max 4000 chars}
"""

EVIDENCE — live page now:
{EVIDENCE_JSON or "(the page could not be fetched)"}

EVIDENCE — live robots.txt:
"""
{ROBOTS_TXT or "(none / not reachable)"}
"""
```

(The robots.txt block is included only when 6.1 says so.) Include today's date: otherwise the reviewer treats the current year as the future.

### 6.4 Acting on verdicts

- Any unknown verdict becomes `needs_human`. If the check itself errors: `needs_human`, "The check could not run: {error}".
- `false_alarm`: drop from the board and report it as dropped.
- `confirmed`, `fix_wrong`, `needs_human`: go on the board, with a line appended to the description:
  - `✓ Independent check: confirmed — {reason}`
  - `⚠ Independent check: the fix itself looks wrong — review before briefing — {reason}`
  - `? Independent check: needs a human look — {reason}`
- Only `confirmed` fixes may be applied automatically. `fix_wrong` fixes are never put on a fix sheet or sent to a bot; correct the task first.

## 7. Fix-sheet format (work the suite cannot apply itself)

A fix sheet is one brief per client for a developer or a browser bot. Include open technical tasks, skipping `fix_wrong` ones and skipping fixes that will be applied automatically (on WordPress: `meta_title`, `meta_description`, `image_alt`, unless the automatic attempt already ended as "manual"). Sort by priority (critical, high, medium, low), then by page URL.

Plain-text layout:

```
FIX SHEET — {BRAND_NAME} ({CLIENT_URL}) · {CMS}
Prepared by {AGENCY_NAME}, {YYYY-MM-DD}. {N} changes.

HOW TO WORK THROUGH THIS
- Do the items in order (most important first).
- Change only what each item describes. Don't touch other content.
- After each change, do the "Check" step. If it doesn't pass, stop and report that item.
- If something isn't possible (no access, the page is different), skip it and say why.
- When finished, reply with, for each item: done / skipped (reason).

────────────────────────────────────────
1. [{PRIORITY}] {TITLE}  (Technical SEO)
Page: {PAGE_URL}
What's wrong: {DESCRIPTION without the independent-check line}
Where to change it: {WHERE, per CMS, see section 9}
The change:
{COPY_PASTE_FIX}
Check: {HOW_TO_CHECK, see section 10.1}
(Independently checked: {reason})   or   (Needs a human look: {reason})
```

If empty: "Nothing to do by hand right now." If some items are being applied automatically, end with "Not listed: {N} more change(s) the suite applies itself."

### 7.1 Single-job brief for a browser bot

When one item is handed to a bot that logs in and edits the site, add these rules (verbatim intent):

- Log in with the saved login for this site. If there is none or it fails, do not try another way in: report "skipped" with the reason.
- Before you change anything, copy the current value (the text, title, heading or code you are about to change). Report it as "before" so the change can be undone.
- Change only what is described. Do not touch other content, settings, plugins or themes.
- Save the change (this is a live page; that is intended). Never publish drafts, never delete anything.
- Do the Check step. If it does not pass, put the page back as it was and report "failed".
- Report back: `{"result": "done" | "failed" | "skipped", "note": "<one or two lines>", "changes": [{"url", "what", "before", "after"}]}`. A non-done result must have a note; a done result must list at least one change.
- Undo of a finished job: for each change, put the "before" value back (if "before" was empty, remove what was added).

## 8. How fixes are generated and applied

### 8.1 Fix shapes that can be applied without a person

A fix is only machine-applicable when its value is stated plainly. Exact shapes:

| fix_type | Shape | Limits |
|---|---|---|
| meta_title | `<title>The new title</title>` (also `title: "..."` or a single plain line) | 10 to 120 chars, no `[BRACKETED]` placeholder |
| meta_description | `<meta name="description" content="...">` (also `description: "..."` or a single plain line) | 40 to 320 chars, no placeholder |
| image_alt | one `<img src="..." alt="...">` per image, real file name/address | alt non-empty, no placeholder |
| h1 | `Keep exactly one: <h1>Heading to keep</h1>` or `Change <h1>Text</h1> to <h2>Text</h2>` or `<h1>Text</h1>` (promote) | |
| schema | `<script type="application/ld+json">{valid JSON-LD}</script>` | must parse as JSON |
| canonical | `<link rel="canonical" href="https://...">` | |
| robots | `<meta name="robots" content="index, follow">` or `content="noindex, follow"` | |
| redirect | `Redirect 301 /old-path https://site/new-path/` | 301 or 302 |

Any fix offering "Option A / Option B" or "OR" alternatives needs a person to choose.

### 8.2 "Own fixes": turning a specialist's notes into applicable items (system prompt, verbatim)

```
You turn an SEO specialist's notes into items a tool can apply to a website by itself. Return ONLY JSON, no prose, no code fences:
{
  "items": [
    { "kind": "fix", "fix_type": "meta_title" | "meta_description" | "image_alt" | "h1" | "schema" | "canonical" | "robots" | "redirect",
      "page_url": "https://full.address/of/the/page/", "title": "short description of the change", "copy_paste_fix": "EXACT shape below" },
    { "kind": "addition", "page_url": "https://full.address/of/the/page/", "name": "short name, e.g. FAQ section", "type": "content" | "schema",
      "where": "after the H1" | "end of the content", "implementation": "finished HTML to add" }
  ],
  "notes": ["one short sentence for anything in the notes you could NOT turn into an item, and why"]
}

A "fix" CHANGES something the page already has. copy_paste_fix must be finished and in EXACTLY this shape:
- meta_title:        <title>The new title</title>                     (10–120 characters)
- meta_description:  <meta name="description" content="The new description">   (40–320 characters)
- image_alt:         one <img src="…" alt="…"> per image, using the image's real file name or address
- h1:                "Keep exactly one: <h1>The heading to keep</h1>"  (page has several H1s)
                     or "Change <h1>Text</h1> to <h2>Text</h2>"        (demote one heading)
                     or "<h1>Text</h1>"                                (make this heading the H1)
- schema:            <script type="application/ld+json">{ valid JSON-LD }</script>
- canonical:         <link rel="canonical" href="https://…">
- robots:            <meta name="robots" content="index, follow">  or  content="noindex, follow"
- redirect:          Redirect 301 /old-path https://site/new-path/

An "addition" ADDS a new section to a page's content: an answer paragraph, FAQ, key takeaways, a comparison table, or a schema block. implementation is finished HTML (h2/h3/p/ul/table; schema as a <script type="application/ld+json"> block). "where": "after the H1" for answers/summaries, "end of the content" for FAQs and the rest.

Rules:
- Use the page addresses given in the notes. If only a path is given, keep it as a path starting with "/". Never invent pages.
- Never use placeholders like [PRODUCT] or "lorem ipsum"; if the notes don't say what the new value is, put the item in "notes" instead.
- Rewording existing paragraphs, moving sections, or design changes cannot be applied by the tool: put them in "notes".
- One item per change. Keep titles short.
```

Validation after the reply: resolve paths against the client's own origin; reject any URL on another host; reject a fix whose shape does not match 8.1 (with the reason); own fixes enter the board as priority high, impact high, effort low.

### 8.3 Safe apply procedure (any platform)

1. **Gate:** apply automatically only fixes the independent check `confirmed`. A fix a person explicitly picks from the board may be applied by that person's choice.
2. **Preview (dry run):** resolve the exact object (page, post, product, image) and show `from` and `to` for every field. If it cannot be resolved, mark it "manual" with the reason.
3. **Re-plan at apply time:** if the fresh plan differs from the approved preview, stop: "The page changed since the preview — check the new preview and apply again."
4. **No-op:** if every field already holds the new value, mark "not needed".
5. **Apply, then read back** each value. A 200 response is not proof: CMSs silently ignore unknown fields.
6. **All or nothing:** if any change did not stick, undo the ones that did, and mark failed.
7. **Check the live page.** If the change is not visible yet, report "pending" (caches lag), not failed.
8. **Record** the applied change in the implementation log (counts as completed work).
9. **Undo** restores each field's previous value, but only where the field still holds the value we wrote. If someone edited it since, leave their edit alone.
10. For bulk "apply all", skip items already applied, undone or not-needed, and stop cleanly when time runs out.

## 9. Platform-specific fix notes

### 9.1 WordPress

Automatically applicable through the REST API: `meta_title`, `meta_description`, `image_alt`.

- **Find the object:** take the last path segment as the slug, look in pages then posts, and accept only a result whose link matches the page URL (host without www, path without trailing slash, lowercase). Never edit a same-slug item elsewhere.
- **Homepage:** its SEO title lives in the SEO plugin settings, not on a page; leave it manual.
- **Titles/descriptions:** write the SEO plugin fields that exist on the object: Yoast `_yoast_wpseo_title` / `_yoast_wpseo_metadesc`, Rank Math `rank_math_title` / `rank_math_description`. If neither is exposed, the site needs a small PHP snippet registering those meta keys for the REST API; until then do it by hand.
- **Image alt:** find the media item by file stem (strip WordPress size suffix `-1024x512` and `-scaled`). Theme or builder images not in the media library cannot be changed this way.
- **Connection health check:** confirm authentication, that the post type is reachable, create and delete a test draft, and write a probe value to the SEO meta fields then read it back. If it does not stick, the SEO meta keys need registering (drafts still work but without SEO fields).
- **Theme-level fixes via a helper plugin (if installed):** `h1`, `image_alt`, `structured_data`/`schema`, `canonical`, `robots`, `redirect`, plus titles/descriptions of pages with no editor (home page, archives). Each fix is a rule applied as the page is served; nothing in the theme or content is edited. Method:
  - Save the rule switched off with a random preview token; fetch the page normally and with the preview token; only offer the fix if the preview shows the intended effect. Otherwise delete the rule and leave it for a person.
  - Refuse: schema that is not valid JSON or still has placeholders (strings of zero digits in a phone number, `000-000-0000`, `example.com`, `[UPPERCASE PLACEHOLDER]`, `lorem ipsum`); a canonical pointing at a different website; a robots fix that mentions robots.txt or Search Console; redirecting the home page; any fix offering options.
  - An H1 or image-alt fix whose title/description says site-wide, template, header, footer, every post or all pages applies to every page.
  - Apply = switch the rule on; Undo = delete the rule.
- **Where to change it by hand (fix sheet text):**
  - meta_title / meta_description: the SEO plugin box on that page (Yoast / Rank Math).
  - image_alt: Media Library, the image, "Alternative Text" (and the image block on the page if inserted in content).
  - h1: the page or post template: the theme (child theme / theme file editor) or the page builder's theme template.
  - canonical: SEO plugin, Advanced, Canonical URL on that page.
  - robots: SEO plugin, Advanced, allow search engines to index; also Settings, Reading, "Discourage search engines" must be off; and the SEO plugin's robots.txt editor.
  - redirect: a redirect plugin or the hosting control panel.
  - schema / structured_data: SEO plugin Schema tab on that page, or a header/footer code plugin for site-wide schema.
  - internal_link: edit the page content and add the link at the spot described.
  - sitemap: SEO plugin, Sitemaps settings.
  - page_speed: caching / image optimisation plugin and hosting; usually a developer task.

### 9.2 Shopify

Automatically applicable through the Admin API: `meta_title`, `meta_description`, `image_alt` (product images only).

- **Find the object from the URL:** `/products/{handle}`, `/pages/{handle}`, `/blogs/{blog}/{handle}`, `/collections/{handle}` (not `all`). Allow locale or collection prefixes (for example `/en/products/x`, `/collections/c/products/x`) by using the last occurrence of the keyword.
- **Search engine listing** fields are stored as global metafields `title_tag` and `description_tag`; write them and read them back.
- **Limits:** the home page title is set in the theme (manual). Collections' search listing fields cannot be changed through the connection (Collections, the collection, Search engine listing, by hand). Alt text on page, article or collection images must be changed in the admin. Image matching is by file stem, ignoring Shopify size suffixes like `_800x`.
- **Where to change it by hand:** meta title/description: the page/product/article, "Search engine listing". Image alt: the product/article image, "Add alt text". H1: Online Store, Themes, Edit code, the template for that page type.
- **Health check:** authenticate, confirm at least one blog exists, create and delete a hidden test article (proves write scope).

### 9.3 Other CMSs / custom sites

Nothing is applied automatically. Brief everything via the fix sheet or a logged-in browser bot. CMS detection order: `/wp-json/` responds (WordPress); `/collections.json` returns collections (Shopify); HTML contains `wp-content`/`wp-includes` (WordPress) or `cdn.shopify.com`/`shopify.theme` (Shopify); `meta name="generator"` names WordPress, Shopify, Wix, Squarespace, Webflow, Drupal or Joomla; otherwise "Custom Site".

## 10. Verifying a fix was implemented

### 10.1 Manual check per fix type (what to tell the person)

| fix_type | Check |
|---|---|
| meta_title | View Source, find `<title>`: it shows the new title. |
| meta_description | View Source, find `name="description"`: it shows the new text. |
| image_alt | Inspect the image: the `<img>` has the new `alt`. |
| h1 | View Source, search `<h1`: exactly one, with the page's title. |
| canonical | View Source, find `rel="canonical"`: it points to the right URL. |
| robots | No `noindex` in source; `/robots.txt` doesn't block the page. |
| redirect | Open the old URL: it lands on the new one (301). |
| schema / structured_data | Google Rich Results Test detects it with no errors. |
| sitemap | The sitemap URL loads and lists the site's pages; Search Console shows "Success". |
| sitemap_submission | Search Console, Sitemaps shows status "Success". |
| page_speed | Re-test at PageSpeed Insights: the score and the flagged metric improved. |
| other | Open the page and confirm the change is there. |

### 10.2 Automated rule checks after an apply

- Title / description: the live value contains the first 40 (title) or 60 (description) characters of the new value. Helper-rule check: normalised exact match.
- Image alt: every `<img>` whose src shares the file stem has a non-empty alt (helper check: the exact new alt).
- H1: exactly one H1 after the change (and the page did not already have exactly one, unless site-wide).
- Canonical: equals the target, ignoring trailing slashes.
- Robots: noindex target means `noindex` present; index target means `noindex` absent and `index` present.
- Redirect: fetch without following redirects; status 301 or 302 and `Location` equals the target.
- Schema / inserted section: the marker for that rule appears in the page.
- Bust caches with a unique query parameter. If not visible yet, report "pending", not failed.

### 10.3 Off-page tasks (cannot be verified from page HTML)

Treat as off-page: `gsc_setup, gsc, search_console, domain_ownership, ownership_verification, sitemap, sitemap_submission, xml_sitemap, robots_txt, analytics_setup, ga_setup, gtm_setup, tracking_install, indexing_request, index_now, page_speed, core_web_vitals, redirect, dns, ssl, https_setup`; or untyped tasks mentioning search console, GSC, domain ownership, XML sitemap, submit sitemap, Google Analytics, gtag, GTM, tag manager, robots.txt.

`robots` is ambiguous: it is off-page only if the title/description mentions `robots.txt` or the page URL is `/robots.txt`. Removing a noindex meta tag is an on-page task.

Checks:
- **Sitemap:** probe the task URL if it is a sitemap, then `{origin}/sitemap.xml`, `/sitemap_index.xml`, `/wp-sitemap.xml` (client origin first; never google.com hosts). Pass if the body has `<urlset>` / `<sitemapindex>`, the sitemaps.org schema, or `<loc>https:` entries. Fetch raw.
- **robots.txt:** pass if reachable and containing `User-agent`, `Disallow` or `Sitemap`; note if there is no `Sitemap:` directive ("consider adding one").
- **GSC ownership:** the property is listed for the account with permission level owner, full or restricted. Listed with another level: not verified yet. Not listed: add and verify it.
- **Analytics:** page HTML contains a GA4 gtag config `G-...`, a GTM container `GTM-...`, or Universal Analytics `UA-...`.
- Anything else off-page: "manual required" (a person confirms it).

### 10.4 AI on-page verification

Quick board check (system prompt, verbatim): `You verify SEO fixes on live pages. Be LENIENT — different formatting, wording, or styling from the expected fix is acceptable as long as the core fix is present. Return ONLY JSON: {"implemented": true|false, "evidence": "..."}` with user content `Task: {TITLE}\nFix_type: {FIX_TYPE}\nExpected fix: {COPY_PASTE_FIX}\n\nLive page HTML (truncated):\n{HTML}`. Temperature 0.

Fuller implementation check (system `You verify SEO implementations. Return ONLY valid JSON.`; user prompt verbatim, technical-relevant rules kept):

```
You are verifying whether an article or SEO change exists on a website.

CHANGE TO VERIFY:
- Module: {MODULE}
- Type: {CHANGE_TYPE}
- Title/topic: {TITLE}
- Additional context: {DESCRIPTION or "(none)"}
- Content source: {SOURCE}

PAGE CONTENT:
{PAGE_FOR_CHECK}

VERIFICATION RULES:
- For schema changes: check for the JSON-LD script tag.
- For meta changes: check the <title> tag or meta description.
- For robots / noindex changes (change_type 'robots'): check the <meta name="robots"> tag in <head>. The fix is IMPLEMENTED when the page is indexable — that means: meta robots is "index, follow" or "all", OR there is NO meta robots tag at all (defaults to indexable), OR the X-Robots-Tag header indicates index. The fix is NOT implemented only if a meta robots tag explicitly contains "noindex". WordPress / Yoast / Rank Math may render the tag with various attributes — accept any form as long as "noindex" is absent.
- IMPORTANT: be LENIENT. The goal is to confirm the team did the work, not to grade exact copy-paste accuracy. Different formatting, slightly different wording, added images, or rearranged sections are ALL acceptable.

Return ONLY valid JSON (no prose, no code fences):
{
  "implemented": true or false,
  "confidence": "high" | "medium" | "low",
  "evidence": "1-2 sentences: what you found that confirms/denies",
  "suggestion": "if not implemented: what is missing. if implemented: empty string"
}
```

`{PAGE_FOR_CHECK}` (max 40,000 chars): do not send the first 40 KB raw (modern themes fill it with inline CSS/JS in `<head>`). Send: the `<title>`, the description/robots/og:title/og:description meta tags, the canonical link, all JSON-LD (max 8,000 chars), then the body with scripts, styles, comments removed and SVGs collapsed.

Fetching for verification: use raw HTML for anything in `<head>` (robots, canonical, schema, OG). Reject a fetched page whose visible body text is under 60 characters, or whose title contains "Log In" or "Attention Required" (WAF/login wall). If automated fetching fails, accept pasted page source (minimum 100 characters).

### 10.5 Outcome rules

- `implemented: true` = verified; `false` = failed (the task goes back into next month's scan).
- **Inconclusive is not failure.** Page unreachable, empty paste, unparseable verifier reply or API error = "inconclusive". Never downgrade a record that was already verified, manually confirmed or handed to a developer because of an inconclusive re-check.
- **Screenshot checks** cannot see alt text, meta title/description, schema/JSON-LD, canonical, noindex/robots, hreflang or Open Graph. For those, never take or trust a screenshot: inconclusive, check the source. A low-confidence screenshot result is also inconclusive.
- **Developer hand-off** counts as delivered: a screenshot of the sent email to the client's developer, about this change, marks it verified as handed over (awaiting implementation on site). Only reject if the image is clearly not an email.
- **Monthly status:** a client is "fixes verified on site" when at least 1 fix this month is verified or handed over (count = the larger of verified tasks and verified log entries, never summed); "fixes generated" when a scan ran and tasks exist; "not scanned" when there are zero tasks this month. Clients not scanned for 30 days are stale; prompt a bulk scan in the first 7 days of the month.

## 11. Google Search Console signals

- **What is pulled for technical triage:** Search Analytics, last 28 days, dimension `page`, 100 rows (clicks, impressions, CTR, average position per page). Appended to the crawler summary under `=== GSC TRAFFIC DATA (last 28 days) ===`, capped at about 20,000 characters.
- **How it is interpreted:** traffic context for prioritisation only. Use it to pick the "most important pages" (homepage, high-traffic pages, key service/product pages) when the same issue appears on many pages, and to rank which pages get the limited task slots. It is optional: if GSC fails, the scan continues with crawl data alone.
- **Ownership signal:** for `gsc_setup` / `domain_ownership` tasks, the property must appear in the account's site list with owner, full or restricted permission (see 10.3).
- **Access errors to explain to users:** "Search Console API is not enabled" means enable the API in the Google Cloud project. "Does not have sufficient permission" means the Google account must be added as a user or owner on that specific property; it is not a login problem.
- Other modules pull 90 days by `query` (1,000 rows) and by `page + query` (2,500 rows) for topic research; that is outside this skill.

## 12. Quick operating checklist

1. Build the URL list (section 3.1), crawl raw HTML, skip dead and soft-404 pages.
2. Run the 16 checks (section 4) on each page.
3. Pack findings round-robin by severity within about 70k chars; add GSC page data.
4. Triage with the prompts in section 5, passing completed work; merge shared fixes; drop repeats and rejections; cap.
5. Independently check every task against live evidence (section 6); drop false alarms.
6. Apply confirmed simple fixes per platform (sections 8, 9) with preview, read-back, live check and undo.
7. Put everything else on a fix sheet (section 7).
8. Verify (section 10); treat inconclusive as inconclusive, never as failed.
