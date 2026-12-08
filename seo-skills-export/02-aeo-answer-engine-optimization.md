# Skill 02: AEO (Answer Engine Optimization)

Getting a brand named and cited by AI assistants (ChatGPT, Gemini, Claude, Perplexity, Google AI Overviews, Copilot, Grok and similar) when a buyer asks a question without having a brand in mind.

This file is a self-contained method. Follow it step by step. Every rule, number and prompt below is taken from a working AEO measurement and optimisation system. Placeholders in curly braces (`{BRAND_NAME}`, `{CATEGORY}`, `{LOCATION}`, `{COUNTRY_NAME}` and so on) must be filled from the brand you are working on.

---

## 1. Purpose

AEO has two halves, and you need both:

1. **Measure**: build a representative set of buyer prompts, ask each AI engine each prompt several times, and record whether the brand was named, at what position, why, and which sources the engine cited. Turn that into coverage, visibility, share of voice and a composite index, tracked month on month.
2. **Improve**: (a) on-site, add answer-ready content and supporting schema to the pages that matter so engines can quote them; (b) off-site, earn a presence on the third-party domains engines cite when they name competitors instead of the brand (citation gaps).

The core question every measurement answers: **does AI recommend this brand when a buyer has NOT named it?** Prompts that name the brand (or a competitor) are free wins that prove nothing and are excluded.

---

## 2. Core concepts

### 2.1 Mention vs citation

- **Mention / appearance**: the brand's name appears in the AI answer text. This drives coverage, visibility and share of voice.
- **Citation**: the brand's own domain appears among the URLs the engine cited as sources. Citations are counted separately (citation density) and treated as the stronger trust signal.
- A citation counts for the brand when the cited URL's host equals the brand domain or a subdomain of it, or the host contains the domain root (if 4+ characters), or contains the brand name run together (if 4+ characters).

### 2.2 Per-answer facts (what you extract from each answer)

| Field | Meaning |
|---|---|
| `appeared` | Was the brand named? |
| `position` | 1-based rank of the brand among all brands named, in order of first appearance. Null if absent. |
| `listLength` | Count of distinct brands named in the answer. |
| `segmentLabel` | The exact label/category the answer placed the brand under, verbatim. |
| `reasonPhrase` | The answer's stated reason for recommending the brand, verbatim, max 200 characters. |
| `sentiment` | positive / neutral / negative (neutral when absent). |
| `competitorsNamed` | Every other company named. |
| `citedUrls` | Source URLs the engine cited. |

Segment labels and reason phrases are the "qualitative core": they tell you how the engine already perceives the brand and are the raw material for finding new prompts.

### 2.3 Retrieval vs parametric

- **search_on (retrieval)**: the engine is allowed to search the web. This is the headline measurement.
- **search_off (parametric)**: the engine answers from training data only. Reported only as a separate diagnostic (`parametric_appearance_rate`), never blended into the headline, because near-zero parametric runs would unfairly halve the scores of engines that support both modes.
- Engines that are retrieval-native (for example Gemini with grounding) always run search_on.

### 2.4 Probes (the prompts you track)

Each tracked prompt is a "probe" with these attributes:

- **tier**: 1 = core tracked panel (stable, client-facing, month-over-month comparable); 2 = fan-out grid; 3 = long tail.
- **type**: `category`, `qualified`, `comparison`, `reverse`, `niche`, `conversational`.
- **intent**: `awareness`, `commercial`, `comparison`, `local`, `problem`.
- **source**: `gsc` (Search Console), `site`, `fanout`, `manual`, `discovery`, `gold` (strategic grid), `custom`, `carried`, `new`.
- **runMode**: tier 1 defaults to `both` (search_on and search_off); tiers 2 and 3 default to `search_on` only, to control cost.
- **Reverse probes** ("What is {BRAND_NAME} known for?") deliberately name the brand. They are instruments that harvest the engine's vocabulary about the brand. They run every snapshot but are never scored or shown.

### 2.5 Buyer-intent taxonomy (every prompt gets exactly one)

| Intent | Label | What it looks like |
|---|---|---|
| awareness | Awareness | informational: how/what/why, "is X safe", "how to choose" |
| commercial | Commercial | best/top supplier and recommendation queries where AI names brands |
| comparison | Comparison | comparing options in general ("which ... brands compare best on price?") |
| local | Local | location-anchored: "where to buy X in {CITY}", "X near me" |
| problem | Problem-solving | use-case framed: "I need X for Y", "best way to do Z" |

If a generated prompt has an unknown intent, default it to `commercial`.

### 2.6 The 20 on-site AEO optimisation types (ordered by impact)

**High impact, Content** (these directly make pages citable):
1. Answer Block (40-60 words)
2. Key Takeaways / TL;DR
3. FAQ Content Section
4. Snippet-Optimized Paragraphs
5. Entity Definitions
6. Comparison Tables
7. List-Based Content
8. External Citations Block

**Medium impact, Structure** (helps AI parse the page):
9. Heading Hierarchy Fix
10. Internal Linking
11. Content Freshness Markers

**Supporting, Schema** (structured data for rich results and AI context):
12. FAQ Schema JSON-LD
13. Article Schema
14. Author Schema with E-E-A-T
15. HowTo Schema
16. Organization Schema
17. Product Schema
18. Breadcrumb Schema
19. Speakable Schema
20. WebPage Schema

Principle: content is what makes a page citable; schema only supports it. Schema alone never earns a place on the shortlist.

---

## 3. Discovering the prompts a brand should own

Never guess a short list of prompts. A brand can always say "those aren't the prompts that matter". Instead build a broad, representative, grounded set and measure share of voice across it. Work through these steps in order.

### 3.1 Ground the brand in its own website

1. Fetch the homepage, find an About page (first same-site link whose URL matches `about|our-story|who-we-are|company|meet-the-team`), and read both. Cap the text at 12,000 characters. If under 200 characters of readable text come back, stop and ask for brand documents instead (the site is probably JavaScript-rendered).
2. Distil a factual brand brief (voice, audience, 6-12 bullets). Prompt in Appendix A.1. Only facts present in the text, never invented.
3. Treat the scan as stale and rescan if it is missing, was taken against a different host than the brand's current URL, or is older than 90 days.

### 3.2 Pull grounding signals

- **Top non-branded Google rankings** (from Search Console): keep queries with average position > 0 and <= 3.5 and at least 5 impressions, drop branded queries, sort by impressions, keep up to 15. These prove category authority.
  - Branded filtering uses *distinctive* brand tokens only: brand-name words of 4+ letters that do not also appear in the industry text, plus the brand name run together (if 5+ characters). So a brand named after its category keeps its generic category rankings but drops "{BRAND_WORD} {CATEGORY}".
- **Go-to-market profile**: ask an LLM to extract services, headline services, flagship services, target industries and audience (b2b / b2c) from the site text (capped at 6,000 characters) plus up to 25 search terms. Prompt in Appendix A.2. If it returns no services, fall back to heuristic noun phrases from the site's title, H1-H3 and meta description (1 to 6 words each, max 15, skipping navigation words like home, about, contact, privacy, blog, careers).
- **Direction pass**: ask which 5-8 concrete product/topic areas an AI assistant would plausibly recommend the brand for, anchored to the rankings. Prompt in Appendix A.3.

### 3.3 Build the strategic grid (the tracked panel)

From the profile, generate a deterministic template grid. Entities (services, segments, industries) are always the brand's own.

**Tier 1 (about 20-24 probes, covers every probe type):**
- Reverse (awareness): `What is {BRAND_NAME} known for?`, `What kind of company is {BRAND_NAME} and who are their competitors in {LOCATION}?`, `List companies similar to {BRAND_NAME}`
- Category "money" (commercial), one per headline service, up to 6: `Best {SERVICE} in {LOCATION}`
- Qualified money (commercial):
  - B2C: `Where to buy {SERVICE} in {LOCATION}`, `Which {SERVICE} brand is best value for money in {LOCATION}?`
  - B2B: `Best {SERVICE} partner in {LOCATION} for {SEGMENT}`, `Who should implement {SERVICE} for an {LOCATION_ADJECTIVE} {INDUSTRY_SINGULAR}`
- Comparison (names no company): `How do the leading {SERVICE} {brands|providers} in {LOCATION} compare, and which is best?`, `What should I compare when choosing {where to buy SERVICE | a SERVICE provider} in {LOCATION}, and who comes out on top?`, `Which {SERVICE_2} {brand|provider} is better value in {LOCATION}?`
- Niche moonshots (B2B only, up to 4 industries, intent problem): `{CATEGORY} solutions for {INDUSTRY} {LOCATION}`
- Conversational buyer journey (intent problem):
  - B2C: `I'm shopping for {SERVICE} in {LOCATION}, which brands should I consider?`
  - B2B: `I run an {LOCATION_ADJECTIVE} {INDUSTRY_SINGULAR} and {PAIN_POINT}, who should I talk to about {SERVICE}?`

**Tier 2a**: every service x every geo variant, rotating the qualifier across the flattened grid. B2C: `Best | Top rated | Where to buy` + `{SERVICE} in {GEO}`. B2B: `Best | Top | Recommended` + `{SERVICE} implementation partner in {GEO}`.

**Tier 2b** (B2B): flagship services (4) x buyer segments: `Best {SERVICE} partner in {LOCATION} for a {SEGMENT}`. Default segments: mid-market company, SME, enterprise, regulated business, public sector organisation. B2C brands get no segments.

**Tier 3** (B2B only): each industry x 3 templates: `Best technology partner for {INDUSTRY}`, `{FLAGSHIP_SERVICE} for {INDUSTRY}`, `{CATEGORY} solutions for {INDUSTRY}`.

Dedupe case-insensitively, keep tier order.

**Health rule**: a grid is healthy only with at least 12 probes across at least 3 probe types. A thin grid (failed derivation) must not replace an existing probe set.

### 3.4 Build the census (broad share-of-voice surface)

Generate about 80 prompts with this intent mix: awareness 20%, commercial 30%, comparison 15%, local 15%, problem 20% (about 16 / 24 / 12 / 12 / 16). Requires at least an industry or brand context. Prompt in Appendix A.4. Rules that matter:

- Prompts must be ones where an engine naturally names brands (so visibility is measurable).
- Conversational phrasing, 6-18 words, fuller than a Google keyword.
- Never name the brand, its website, or any competitor.
- Put the location in local prompts.
- After generation: trim, dedupe case-insensitively, coerce unknown intents to commercial.
- Flag any intent bucket with fewer than 3 prompts as "thin" and say so honestly in reporting.

### 3.5 Site-reading query discovery (strategist's view)

An alternative discovery pass that reads up to 8 representative pages (homepage first, then shorter paths and service/product/pricing/about-type URLs; blog, news, privacy, terms, contact, FAQ and sitemap URLs deprioritised), up to 12,000 characters each and 60,000 total. Output five categories, at least 6 queries each, plus at least 8 top-priority queries and a list of content gaps:

1. Core Money Keywords (commercial: direct purchase or hire intent)
2. Local SEO (geo-modified, near-me, city-specific)
3. Brand Authority (brand-name searches the business should dominate; at least 3, with and without location, used to test brand recognition)
4. Educational / Content Gaps (informational, top of funnel)
5. Comparison / Alternatives (evaluating options, high conversion potential)

Each query is natural, lower-case, 3-10 words, with a `commercialValue` of high (likely buyer), medium (researcher) or low (educational). Pre-select the high-value ones. Prompt in Appendix A.5. Note: brand-authority queries are for brand-recognition testing only; they are filtered out of scored measurement (section 3.7).

### 3.6 Discovery sweep (what is the brand already named for?)

To find real visibility rather than guess:
1. Build up to 120 candidate queries. First, Search Console head terms, each also as `best {q}` and `top {q} companies`. Then category seeds (industry, up to 3 noun phrases from the brand context, site phrases; max 6 seeds) expanded with: `best {c}`, `top {c} companies`, `{c} companies`, `{c} providers`, `who offers {c}`, `recommended {c}`, each also suffixed ` in {GEO}` for up to 3 of the brand's own geos.
2. Ask each query once on every engine.
3. Run brand detection; keep queries that named the brand on at least one engine.
4. Offer those to merge into the tracked set.

Other useful discovery templates: `{CATEGORY} in {CITY}`, `{CATEGORY} companies in {CITY}`, `{CATEGORY} suppliers in {CITY}`, `{CATEGORY} stores in {CITY}`, `best|top {CATEGORY} in {CITY}`, `where to buy {CATEGORY} in {CITY}`, `{CATEGORY} near me {CITY}`, `{CATEGORY} suppliers {REGION}`, `best {CATEGORY} {REGION}`, `top {CATEGORY} companies in {REGION}`, `best {CATEGORY} companies`, `top {CATEGORY} suppliers`, `{CATEGORY} reviews`, `where to buy {CATEGORY}`, `who sells {CATEGORY}`, `{CATEGORY} recommendations`.

### 3.7 Relevance filters (apply to EVERY prompt from every source)

Reject a prompt if any of these is true:

1. **It names the brand** (branded prompt). Brand terms are: the full name as a phrase; the name run together (5+ chars); the website host (e.g. `{brand}.com`); the domain root word (4+ letters, not generic); and a single-word name (4+ letters, not generic). Generic words never count as brand terms (the, shop, store, online, group, company, ltd, solutions, services, home, best, premium, brand, partners, hub, pro, and the industry's own words, plus place words). Possessives/plurals ("{Brand}'s", "{Brand}s") count. A capitalised 2-3 word run ("Brand Name") that matches a run-together brand word of 6+ letters counts; a lower-case phrase does not.
2. **It names a competitor** (same term rules applied to each competitor in the brand's list, and in new-prompt generation also to companies the engines named this run).
3. **A qualifier is appended after a complete sentence** (e.g. "...? for startups").
4. **A buyer segment is appended to a brand question.**
5. **For a B2C brand**: it ends in a B2B buyer segment ("for SMEs", "for enterprises", "for mid-market companies", "for startups", "for financial services firms", "for public sector organisations", "for manufacturers", "for retailers", etc.) or uses B2B-only phrasing (implementation partner, technology partner, "partner for a ...", vendor-specific partner programmes, "{CATEGORY} solutions for ...").

Audience: use the profile's b2c/b2b if extracted; otherwise an ecommerce client is B2C; unknown defaults to B2B.

Exceptions: reverse probes (instruments) and the team's own **custom queries** (one per line; bullets, numbering and quotes stripped; under 3 characters or header words like "query/prompt/keyword" dropped; deduped) always run exactly as written, first in the run, and are never filtered.

If an old snapshot contains branded or competitor-named prompts, remove them from the client-facing lists and flag that the headline scores still include them and the snapshot should be re-run.

### 3.8 Fan-out (grow the set from what engines said)

After a snapshot:
1. Collect segment labels, reason phrases and competitors named from runs where the brand appeared.
2. One LLM call extracts reusable attribute vocabulary: services, qualifiers, geos, personas, competitors (max about 8 each, nothing without signal). Prompt in Appendix A.6.
3. Build candidates: attribute phrases = services plus (first 3 qualifiers x first 4 services). For each phrase (max 16): `{best|top|recommended} {ATTR} {partner|consultants|specialists}` (qualified/commercial), `{best|top|recommended} {ATTR} in {GEO}` (niche/local), `alternatives to {COMPETITOR} for {ATTR}` (comparison), and conversational: `what's the best {ATTR} to work with?`, `who should I hire for {ATTR}?`, `can you recommend a good {ATTR} provider?` (conversational/problem). Note: the relevance filter later drops any candidate naming a competitor, so "alternatives to X" candidates will not survive into runs.
4. Dedupe: drop exact (normalised) duplicates and anything with Jaccard token overlap > 0.7 against any existing probe; also keep accepted candidates mutually below 0.7.
5. Rank by novelty (1 minus max Jaccard to existing probes), tie-break alphabetically, keep the top 25.
6. Fan-out candidates land as **inactive tier-2 proposals**; a person approves them before they run.
7. Seed each batch from the best-visibility non-reverse probe that is not on an exhausted branch.
8. **Branch exhaustion**: a fan-out branch whose probes come in under 10% covered is exhausted; stop proposing its children.

### 3.9 Winner expansion (the "spider web")

When a probe wins (brand named in any run), drill that exact query deeper:
- **Geo drill**: only if the query names a known country/region, swap it for that market's main cities and regional variants (plus any extra geos supplied).
- **Segment drill** (B2B only): append ` for {SEGMENT}` unless the query already contains "for", ends in `?`, `.` or `!`, or names the brand.
- Children are tier `min(parent + 1, 3)`, commercial, search_on only, max 6 per winner, and must pass the relevance filter.
- Recurse on winners of winners for up to 2 rounds. Stop when 30 distinct winners are found (carried winners do not count toward the target), no new winners appear, or the extra-query budget (60 by default; 40 in the monthly automated report) is spent.

### 3.10 New prompts every month

Carrying last month forward alone makes the census a closed loop, so each run also writes about 15 prompts never asked before (request 2x the count, max 30, then filter). Steer with this month's segment labels, reason phrases and competitors named. Keep a candidate only if it is 12-200 characters, passes the relevance filter, and is not a near-duplicate (Jaccard > 0.7) of anything tracked, carried or already asked. Prompt in Appendix A.7.

### 3.11 Carry-forward

Last month's long-tail prompts (fan-out and new) become this month's starting point:
- Up to 60 carried, winners first (highest visibility first), then misses.
- A carried prompt that missed 2 months in a row is dropped.
- Report: carried, carried and won, newly won (missed last month, named this month: the improvement story), lost (won last month, missed now), new prompts, new prompts won.
- Carried prompts never modify the tracked tier-1 panel.

### 3.12 Probe-set governance (hard rules)

- **Append-only**: never delete or rewrite a probe with run history; deactivate it instead.
- **Tier 1 is stable**: migration and fan-out never touch existing tier-1 probes, so trends stay comparable.
- **The active set must never shrink** because signals were unavailable this cycle. Retire old Search-Console-derived probes only when a healthy strategic grid (>= 12 probes, >= 3 types) replaces them; otherwise add what you can and keep the rest.
- Retire (deactivate) active probes that fail the relevance filter.
- Stable IDs: `{PREFIX}-{NNN}` where the prefix is the first 3 letters of the brand name, counter monotonic.
- Health warning: if fewer than 12 active probes or fewer than 3 types, say "Thin probe set" and tell the user to check the website URL and Search Console connection. Never let a degenerate set run silently.

---

## 4. Probing the engines and judging answers

### 4.1 What to send (verbatim)

- **The prompt is sent exactly as written**, as the sole user message. There is no wrapper or instruction around it.
- When the brand's market is known, add one system note, verbatim:
  ```
  The user is located in {COUNTRY_NAME}.
  ```
  and, where the engine's web-search tool supports it, set the search's approximate user location to `{COUNTRY_CODE}`. Consumer apps know roughly where the user is; the bare API does not, and engines rank local stores and cite local sites.
- Reverse probes, verbatim: `What is {BRAND_NAME} known for?` and `List companies similar to {BRAND_NAME}.`

### 4.2 Engine settings used

| Engine | Model | Modes | Notes |
|---|---|---|---|
| ChatGPT | gpt-4o (Responses API) | search_on and search_off | Web search at "low" context size first; on any non-auth, non-rate-limit failure fall back to a no-search call. Without web search ChatGPT refuses to recommend brands or invents them. |
| Gemini | gemini-2.5-flash, fallbacks gemini-2.0-flash, gemini-flash-latest | search_on only (retrieval-native) | Location passed as system instruction only. |
| Claude | claude-haiku-4-5 | search_off by default; search_on uses web search with max 3 uses | |

Max output 500 tokens per answer; temperature 0.7 recorded with each snapshot. Perplexity was retired from the probe set; the core set is Claude, ChatGPT and Gemini. Grok, Copilot and Google AI Overviews are not probed by this system; if you add them, apply the same protocol.

### 4.3 Repetition and averaging

- Ask each (prompt, engine, mode) **N = 3 times** by default (allowed 1-10). Single-shot position is meaningless; scores use appearance rate over N runs.
- **Adaptive iterations** (used in automated monthly runs): if the first answer clearly leaves the brand out, the remaining N-1 repeats are not asked and are scored as the same miss (same denominator). Always repeat in full when the brand appeared for that prompt last month, when any engine has already named the brand for it this run, and for reverse probes.
- **Retrieval-only** runs (automated monthly report) drop the parametric pass entirely; the headline is unchanged because it is retrieval-first.

### 4.4 Reliability rules (so failures are never reported as 0%)

- Retry transient errors (429, 500, 502, 503, 504, 529) with 1s, 2s, 4s backoff; 45s timeout per call.
- Bad key / 401 / 403: bench the engine for the rest of the sweep.
- Sustained 429, or 3 consecutive transient errors: cool the engine down for 8 attempts, then retry.
- Track per-engine health. If every call for an engine failed, it "could not be measured" and must never be shown as 0% visibility. If 40% or more of its calls failed, its figures are from a reduced sample. If every engine failed, do not write a report.

### 4.5 Judging each answer (structured extraction)

One extraction call per answer, temperature 0, answer text truncated to 4,000 characters. Prompt in Appendix A.8. Normalise: position and segment/reason only when appeared; reason and label max 200 characters; unknown sentiment = neutral; dedupe competitors case-insensitively; listLength falls back to the count of brandsInOrder.

**Citation URLs** come from each API's structured citation fields (ChatGPT annotations, Gemini grounding chunks/supports, Claude citations and web-search results, Perplexity citations/search results). Only if none are found, regex URLs out of the prose.

### 4.6 Fallback brand detection rules (when extraction fails)

- Needles: the brand name; the domain; the domain without TLD; the name with spaces removed. Ignore needles shorter than 3 characters. Case-insensitive substring match.
- If no needle matches but the brand name has 2+ words of 4+ letters and at least 2 of them appear, count it as mentioned.
- Position = order of first appearance of the brand among the brand and listed competitors (deduped). Mentioned but unordered = position 1.
- Excerpt = the sentence containing the first match.
- Legacy single-answer mention score: not mentioned 0; position 3+ = 25; position 2 = 50; position 1 = 75; position 1 and positive = 100.
- Legacy sentiment check, verbatim: `Is this mention of "{BRAND_NAME}" positive, neutral, or negative? One word only.\n\n"{EXCERPT}"`
- Text citation count: occurrences of the bare domain, the domain root followed by a dot, or `{brandnamenospaces}.{tld}` patterns.

### 4.7 Search country resolution

First match wins: (1) an explicitly set country; (2) the website's country-code TLD (.co.uk -> GB, .co.za -> ZA, .com.au -> AU, .ie, .nz, .ca, .ae, etc.); (3) place words in the location field, whole-word, longest first (a location naming two countries is a judgement call for a person, not a guess; "US" only counts in capitals); (4) the agency's default home market.

---

## 5. Scoring formulas and thresholds

All per (probe x engine), headline computed on search_on runs when they exist.

| Metric | Formula |
|---|---|
| Appearance rate (AR) | appearances / N |
| Avg position when appearing | mean position over runs where the brand appeared with a real position (never average in absent runs); null if never appeared; 1 decimal |
| Visibility score | `min(100, round(AR x (1 / avgPos) x 100))`; 0 if never appeared. Prominence-weighted: appearing often AND high beats appearing often but buried. |
| Top-3 rate | runs with position <= 3 / runs |
| Prompt coverage | number of scorable probes with AR > 0 ("named in X of Y prompts") |
| Coverage rate | prompt coverage / scorable probes (reverse probes excluded) |
| Mean visibility (covered) | mean visibility score across covered probes only |
| Share of voice | brand mentions / (brand mentions + all competitor mentions) x 100, 1 decimal |
| Citation density | `min(100, round(brand citations / runs x 100))` |
| Sentiment | % of appeared runs that are positive |
| Brand visibility % | brand appearances / scorable runs x 100 |
| Engine score | appearances / runs for that engine, % |
| Intent breakdown | visibility % per intent bucket |
| Competitor visibility | competitor mentions / runs x 100 |

**Composite AEO Performance Index (0-100):**
```
index = coverageRate x 30
      + (meanVisibilityCovered / 100) x 30
      + (shareOfVoice / 100) x 20
      + (citationDensity / 100) x 10
      + (sentimentPositivePct / 100) x 10
capped at 100, rounded
```

**Prompt buckets (on appearance rate):**
- **Active win**: AR >= 0.70 (70%+)
- **Emerging**: AR > 0 and < 0.70 (nominally 30-69%; with N = 3 the achievable values are 0, 0.33, 0.67, 1, so anything non-zero below 70% is emerging)
- **Zero**: AR = 0 (the biggest opportunity list)

Other thresholds: fan-out branch exhausted below 10% covered; duplicate prompt at Jaccard > 0.7; reporting flags coverage below 10%, and coverage or visibility falling by 10+ points month on month.

**Month-on-month comparison**: for each metric (visibility, citations, mentions, sentiment, detection, top-3, coverage, composite) report absolute change (1 decimal) and percent change vs the previous month. If there is no previous month, make no month-on-month claims. When params (models, temperature) differ between months, flag it.

---

## 6. Competitor comparison and citation-gap analysis

### 6.1 Competitive ranking

Rank the brand alongside every tracked competitor by visibility %, showing mentions, citations and top-3 rate. If the brand is #1, say so explicitly; otherwise name the closest rival to beat and the gap in points.

### 6.2 Citation gaps (the off-site action list)

Build from every successful run where **all** of these hold:
1. the probe's intent is **commercial**;
2. the brand did **not** appear;
3. at least one competitor **was** named.

Then:
- Take every cited URL in those runs, group by domain (strip `www.`), and skip the brand's own domain and subdomains.
- For each domain record: hit count, up to 5 example queries, up to 8 competitors seen, up to 3 example URLs, and brand presence (`unknown` until a person checks: yes / no).
- **Rank by hit count, descending; keep the top 20.**
- Suggested action, verbatim template:
  ```
  Earn a presence on {DOMAIN}: {COMPETITOR_1} and {COMPETITOR_2} surface here and the brand does not. Pitch a listing, guest article, or review.
  ```
  (If no competitor names: "competitors".)
- **P1 actions** = the top one or two domains. When coverage is low, present the citation-gap table as the growth plan with one sentence per P1 action for earning a presence there.
- Example queries in gap rows must also pass the branded/competitor filter before being shown.

---

## 7. On-site AEO fixes

### 7.1 Which pages to work on

1. Discover the site's pages: configured sitemap, then every `Sitemap:` line in robots.txt, then common paths (`/sitemap.xml`, `/sitemap_index.xml`, `/sitemap-index.xml`, `/wp-sitemap.xml`, `/sitemap/sitemap.xml`, `/sitemap1.xml`, `/page-sitemap.xml`, `/post-sitemap.xml`, `/product-sitemap.xml`), then an internal-link crawl, then the homepage.
2. Skip non-content URLs: path segments cart, checkout, basket, account, my-account, login, logout, signin, sign-in, register, wp-admin, wp-json, wp-content, wp-includes, feed, rss, search, 404, cdn-cgi, tag, author, cgi-bin; anything containing xmlrpc; file extensions .xml .json .rss .atom .txt .pdf .doc(x) .zip .gz .css .js images, video, audio. Match whole segments so "/accounting-services" survives.
3. Rank by traffic (last 30 days, sessions or Search Console clicks). Priority: > 100 sessions = high, > 20 = medium, else low. Add traffic pages missing from the sitemap.
4. **Rotate**: never-optimised pages first (traffic-ranked), then already-covered pages oldest-first. Treat `www.` and trailing-slash variants as the same page.

### 7.2 How much to deliver

- **Shortlist of 10 items per month for the whole site** (configurable 1-50). Nobody briefs a developer on 60 changes; the tail never gets implemented.
- **Max 3 items per page**, so the shortlist never all lands on the homepage.
- Generate for about `ceil(target / 2)` pages (5 for 10 items), capped by the monthly page allowance (default 15). Keep generating past that only while repeat suppression leaves the shortlist short, up to 3x the page count and never more than 24 pages.
- Per page: at most N items (N = 3), at least `ceil(N x 0.6)` content-type (2), at most the remainder schema (1).
- **Schema is capped at 30% of the shortlist.**

### 7.3 Generating a page's optimisations

Use the system prompt in Appendix A.9 with the user message in A.10. Give the model the page HTML (up to 60,000 characters) so it can (1) see what is missing and (2) match the page's design system. Name every item already delivered, implemented or rejected for that page (up to 25 labels) and tell it not to repeat them in any wording; an empty array is a correct answer.

Exact content rules the model must follow:
- **Answer block**: 2-3 sentences, strictly 40-60 words, placed right after the H1, first sentence is a complete answer, starts "X is Y" or "The best way to X is Y".
- **Key takeaways / TL;DR**: 3-5 bullets at the top.
- **FAQ section**: 5-10 real questions; each answer's first sentence is a complete, standalone 20-30 word answer.
- **Snippet paragraphs**: 40-60 words, one topic, answering one specific question.
- **Entity definitions**: "X is Y" statements.
- **Comparison tables**: HTML tables of options, features, prices.
- **Lists**: numbered steps, checklists, bullet summaries.
- **External citations**: links to government, industry bodies, research.
- **Headings**: H2 -> H3 -> H4, question-format.
- **Internal links**: descriptive anchors, never "click here".
- **Freshness markers**: "Updated {MONTH YEAR}", "As of {QUARTER YEAR}".
- **Schema**: FAQ (pairs with the FAQ section), Article/BlogPosting (author, datePublished, dateModified), Author with E-E-A-T, HowTo (tutorials/guides), Organization (homepage only), Product (product pages only), Breadcrumb, Speakable, WebPage. JSON-LD must be valid and wrapped in `<script type="application/ld+json">`.
- Every item must be complete and copy-paste ready, no placeholders, specific to the page, ordered best-first.
- Design matching: detect the rendering layer (page-builder shortcodes, block-editor markup, builder classes, CSS framework, custom theme, or unstyled), extract the page's real colours, radii, shadows, spacing and font sizes, and output in that format with those exact values. Never invent class names or use a framework the page does not use.

### 7.4 Ranking into the site-wide shortlist (deterministic)

```
score = categoryWeight            (content 100, structure 60, meta 50, schema 30)
      + nameBonus (first match)   (answer block 18, key takeaways/TL;DR 14, FAQ 12,
                                   snippet 10, comparison/table 8, entity/definition 6,
                                   internal link 5, freshness/updated 2)
      - 6 x rankWithinPage        (trust the model's best-first order)
      + 9 x log10(1 + pageSessions)
      - 200 if no pasteable implementation
```
Sort by score, then page order. Fill up to the target while respecting the per-page cap and the 30% schema cap. A page that contributes nothing stays "uncovered" so rotation picks it up next month.

### 7.5 Never repeat delivered work

For each page keep a ledger (up to 60 items) of everything shipped, marked implemented (unless its verification failed) or rejected. Drop a new item if it matches a prior key (type + name), the same **kind** (e.g. a reworded answer block is still an answer block; schema kinds: faq, article/blogposting, author/E-E-A-T, howto, organization/local business, product/offer, breadcrumb, speakable, webpage/website), or a near-identical label. Also never hand one page two items of the same kind in a single run. Filter repeats before ranking so they never take a shortlist slot.

### 7.6 Independent review before hand-off

A different AI reviews every shortlisted item against evidence from the live page: title, H1-H3 headings (max 40), whether an FAQ-type heading exists (`faq|frequently asked|questions`), JSON-LD types present, word count, and the first 5,000 characters of main text, plus the brand reference and today's date. Verdicts (prompt in Appendix A.11):
- **confirmed**: genuinely missing, on-topic, every fact supported, complete and valid markup.
- **false_alarm**: the page already has it, or it adds nothing. These are dropped.
- **fix_wrong**: unsupported facts about the business (prices, years, awards, services, locations, stats), off-topic questions, placeholders, invalid schema or schema that does not match visible content.
- **needs_human**: evidence cannot settle it (e.g. page not fetchable).

### 7.7 Applying a fix safely (CMS insertion rules)

- Only **additions** are applied automatically: content sections and schema blocks. Anything that changes existing content (structure type, heading fixes, internal links, "replace existing ...", rename) stays manual.
- Refuse if the content contains placeholders (`[UPPERCASE TEXT]`, `[insert ...]`, `[your ...]`, example.com, lorem ipsum), is under 40 characters, or has schema that is not valid JSON or lacks `@context`/`@type`.
- Schema goes at the end of the content. Content goes at the top if "where" says after the H1 / top / beginning / before the intro, or the name suggests answer/summary/takeaway/TL;DR/overview/definition/at a glance/intro; otherwise at the end.
- Only edit pages whose visible content actually is the CMS body (check that at least 2 of 3 sampled sentences of the stored body appear on the live page). Page-builder or theme-section pages stay manual.
- Wrap each insertion in unique markers so it cannot be added twice and can be undone cleanly.
- Refuse to apply if the page changed since the preview.
- After applying, verify it is live by finding the first 50 characters of the added text (or the schema `@type`) on the live page; if not visible yet, mark pending (cache) and re-check later.
- Automatic (unattended) adding is only allowed for items the independent review **confirmed** and only for content or schema types.

---

## 8. Deep optimisation mode (single page full rewrite)

For one important page, produce a complete rewrite that is deeper, not shallower, than the source. Sections:
1. **Optimised description**: lead answer block (40-60 words, "[Product] is [category] that [key benefit]..."); H2 Key Features (5-8 bullets, feature + why it matters); H2 How [Technology/Mechanism] Works (2-4 paragraphs unpacking proprietary technology, materials or methodology to capture "how X works" queries); H2 Who Is This For? (3-5 audience/use-case paragraphs on pain points and emotional drivers); H2 How It Compares (HTML table vs 1-3 alternatives); H2 Materials / Specs / Methodology (keep every spec from the source); 2-4 H3 edge-case sections; disclaimers anchored to specific claims only.
2. **FAQ**: 10-15 questions; forbidden: insurance, returns, shipping, contact, transactional filler. Required at least one each of: comparison (with a table), misconception, mechanism/how, suitability/edge case, 2+ long-tail intent, duration/frequency, technical nuance (for medical/financial/legal). First sentence a 20-30 word direct answer, then 2-4 sentences of specific detail.
3. **Internal links**: 5-10 suggestions (variants, comparison pages, educational content, categories, related products) with anchor, target hint and reason.
4. **Changes made (description)**: 6-10+ numbered items, each tied to a query cluster, AEO pattern or conversion driver.
5. **Changes made (FAQ)**: each tied to the intent, misconception or objection it handles.
6. Product schema (product pages) and FAQPage schema.

Non-negotiables: never invent specs, prices or features; never output a shorter version; no unsupported superlatives; HTML only. Full prompt in Appendix A.12.

---

## 9. Prioritised action playbook

Run this cycle monthly for each brand.

1. **Ground**: brand scan (rescan if > 90 days or host changed), Search Console seeds, profile, direction pass.
2. **Set up probes**: build the strategic grid; if healthy (>= 12 probes, >= 3 types) make it the tier-1 panel; otherwise add to the existing set without shrinking it. Add the team's custom queries. Remove branded, competitor-named and off-audience prompts.
3. **Measure**: every active probe x every engine x mode, N = 3, location-aware, retrieval-first. Add carried-forward long tail (max 60), about 15 new prompts, and winner expansion (2 rounds, target 30 winners).
4. **Score**: coverage, visibility, share of voice, citation density, sentiment, composite index; bucket prompts into active (>= 70%), emerging (> 0 and < 70%), zero.
5. **Read the qualitative layer**: segment labels and reason phrases tell you how engines categorise the brand. Use them to steer fan-out and new prompts, and to decide which page content to strengthen.
6. **Off-site (citation gaps)**: work the top-ranked domains by hit count first. P1 = top 1-2 domains. Action: earn a listing, guest article or review where competitors are cited and the brand is not.
7. **On-site**: pick pages (traffic first, never-optimised first), generate max 3 items per page, rank to a 10-item site shortlist (content first, schema max 30%), drop repeats, independently review, apply additions only after preview, verify live.
8. **Prioritise within on-site work**: answer blocks, then key takeaways, then FAQ sections, then snippet paragraphs, comparison tables, entity definitions, internal links, freshness markers; schema last and only alongside matching visible content.
9. **Emerging prompts are closest to winning**: focus content and citation work on prompts at 33-67% first; zero prompts are the biggest but slowest opportunity.
10. **Fan-out approvals**: review the top 25 novel candidates; approve the relevant ones into tier 2; stop on exhausted branches (< 10% covered).
11. **Report honestly** (section 10).

---

## 10. Reporting rules

- Lead with **coverage**: "named in X of Y buyer prompts", its month-on-month change, and new prompt themes discovered. Then share of voice, then the AEO Index, then citations and sentiment.
- Frame measurement as a representative census of how buyers ask AI about the category, not a handful of guessed prompts.
- No doom framing. Forbidden (and close paraphrases): "AI visibility crisis", "missing from X% of responses", "virtually invisible", "critical gap", "alarming", "concerning", "underperforming", "behind", "doom", "trouble", "warning sign", "red flag", "shortfall", "the bad news", "hallucination", "the AI is wrong about you". AEO is a long game: a low starting point is a baseline to grow from.
- If the brand is #1 among tracked competitors, lead with that even if absolute coverage is low. If coverage or citations rose at all, that is the headline. Otherwise lead with the strongest active win or strongest engine.
- When coverage is low, present the citation-gap table as the growth plan: name the top one or two domains and one sentence per P1 action.
- Write to the client in second person ("you", "your") and first-person plural ("we", "our"), never about them in the third person.
- AEO reports contain AEO metrics only (no organic traffic, rankings, GA4, conversions, PPC); SEO reports contain no AEO talk.
- Accuracy checks: every number must trace to measured data; never claim a month-on-month change without a previous month; never present an engine that could not be measured as 0%; flag engines with >= 40% failed calls as reduced samples; never describe low coverage as strong; never name a competitor or a win not in the data.

---

## 11. What this method does NOT include

Do not present these as part of the method: llms.txt files, robots rules for AI crawlers, or direct probing of Grok, Copilot or Google AI Overviews. None are implemented in the source system. Perplexity was measured previously but has been retired from the probe set.

---

## Appendix A. Prompts (verbatim; client-specific examples replaced with placeholders, marked [generalised])

### A.1 Brand scan

System:
```
You are a brand strategist. Read the website text and extract a concise, FACTUAL brand brief a copywriter can use to write perfectly on-brand articles. Only use facts present in the text — never invent. Output ONLY valid JSON — no prose, no code fences.
```
User:
```
WEBSITE: {WEBSITE_URL}
Client name: {BRAND_NAME}

RAW WEBSITE TEXT:
"""
{HOMEPAGE_TEXT}

[ABOUT PAGE]
{ABOUT_PAGE_TEXT}
"""

Return ONLY this JSON:
{
  "voice": "one short phrase describing the tone, e.g. 'Warm, expert, jargon-free'",
  "audience": "who the brand serves, 1-2 sentences",
  "brief": "a single string of 6-12 bullet points, each prefixed with '- ', covering: what they do, key products/services (use their REAL names), differentiators, geographic focus, terminology/phrases they use, and anything a writer must get right to sound on-brand"
}
```

### A.2 Go-to-market profile extraction [generalised examples]

System:
```
You extract a company's go-to-market profile from its website text. Return ONLY strict JSON, no prose. Be specific and use the company's own vocabulary. Do not invent services or industries that are not supported by the text. Prefer concrete offerings ("{SPECIFIC_PRODUCT_1}", "{SPECIFIC_PRODUCT_2}") over vague ones ("digital solutions").
```
User:
```
Company: {BRAND_NAME}
Primary market: {LOCATION}
Top search terms they rank for: {UP_TO_25_SEARCH_TERMS; separated}

Website text:
{SITE_TEXT_MAX_6000_CHARS}

Return JSON with exactly these keys:
{
  "audience": "b2c" if it mainly sells to consumers (shoppers, households), "b2b" if it mainly sells to businesses,
  "services": [up to 14 specific service lines / product offerings, most important first],
  "headlineServices": [up to 6 category nouns a buyer would search, e.g. "{CATEGORY} partners", "{CATEGORY} consultancies"],
  "gridQualifierServices": [the 4 flagship services to pair with buyer segments],
  "industries": [up to 8 target industries/sectors they serve, e.g. "insurance companies", "credit unions"]
}
```

### A.3 Direction pass (likely topics)

System:
```
You are an AEO strategist. Given a brand and evidence of what it ranks for, identify the specific product/topic areas an AI assistant would plausibly recommend this brand for. Output ONLY valid JSON — no code fences, no prose.
```
User [generalised example]:
```
Brand: {BRAND_NAME}
Website: {WEBSITE_URL}
Industry: {INDUSTRY}
Location / service area: {LOCATION}
Brand context: {BRAND_CONTEXT}

Top NON-branded Google rankings (proof of category authority):
- "{QUERY}" (Google #{POSITION})
...

Identify the 5-8 specific product/topic areas this brand is most likely to be
recommended for by an AI assistant (ChatGPT, Gemini, Perplexity). Be concrete
and category-anchored — "{SPECIFIC_SUBCATEGORY}", not "{BROAD_CATEGORY}". Anchor to
the evidence above; do NOT invent areas the brand shows no signal for.

Return ONLY JSON: { "topics": ["...", "..."] }
```
(If no ranking data: `(no ranking data available — infer from industry/context)`.)

### A.4 Census generation

System:
```
You generate a representative census of the prompts real buyers type into AI assistants (ChatGPT, Perplexity, Gemini, Claude) when researching a category. Every prompt is tagged with one buyer-intent bucket. Output ONLY valid JSON — no code fences, no prose.
```
User [generalised example]:
```
Brand: {BRAND_NAME}
Website: {WEBSITE_URL}
Industry: {INDUSTRY}
Location / service area: {LOCATION}
Target audience: {AUDIENCE}
Brand context: {BRAND_CONTEXT}
Competitors: {COMPETITORS}

GROUNDING — center the census on these. Do NOT drift into adjacent categories
the brand has no authority in.

Top NON-branded Google rankings (what this brand genuinely ranks for):
- "{QUERY}" (Google #{POSITION})

Focus areas this brand is most likely to be recommended for:
- {TOPIC}

TASK: Produce a representative census of ~{TARGET=80} prompts that real buyers
type into AI assistants when researching this category. The goal is to measure
the brand's SHARE OF VOICE across a broad, representative surface — not to
"guess" the few prompts that mention the brand. Breadth and representativeness
are the point.

Tag every prompt with exactly ONE intent bucket and hit roughly this mix:
  - awareness (Awareness): ~16 prompts — informational — how/what/why, "is X safe", "how to choose"
  - commercial (Commercial): ~24 prompts — best/top supplier & recommendation queries where AI names brands
  - comparison (Comparison): ~12 prompts — brand vs brand, "alternatives to X", "X or Y"
  - local (Local): ~12 prompts — location-anchored — "where to buy X in <city>", "X near me"
  - problem (Problem-solving): ~16 prompts — use-case framed — "I need X for Y", "best way to do Z"

RULES:
- Prompts must be the kind where an AI engine naturally names specific brands,
  suppliers or products (so visibility is measurable).
- Phrase them the way a person actually talks to an AI — fuller and more
  conversational than a Google keyword. Prefer "what's the best company to buy
  {SPECIFIC_PRODUCT} from in {CITY}?" over "{product keyword} {city abbreviation}".
- NEVER name a competitor or any other company or brand either. Comparison
  prompts compare options in general ("which ... brands compare best on price?"),
  never "X vs Y" or "alternatives to X".
- Include the location in the local bucket (AI uses it for local recs).
- NEVER name the brand itself (or its website) in any prompt. Branded prompts
  are free wins that prove nothing and are dropped before the census runs.
  Competitor names are fine.
- Each prompt unique, natural, 6-18 words.

Return ONLY JSON in this exact shape:
{ "prompts": [ { "query": "...", "intent": "commercial" }, ... ] }
```
Note: the source prompt contains the contradictory line "Competitor names are fine." The governing rule is the relevance filter (section 3.7), which drops competitor-named prompts. When adapting, delete that line.

### A.5 Site-reading query discovery [generalised example]

System:
```
You are an expert AEO (Answer Engine Optimization) strategist analysing a business's website to determine which search prompts they SHOULD be appearing for inside ChatGPT, Perplexity, Gemini and Claude.

Your job is to read the site content and produce a structured, prioritised discovery report.

CRITICAL RULES:
- Only propose queries a real customer would actually type / speak — natural language, lower-case, 3-10 words each.
- Mix commercial-intent ("buy X in city") with local intent ("X near me") with educational ("how to X") with comparison ("X vs Y") with brand-authority ("Brand reviews") — these all behave differently in AI engines.
- Localise heavily when a location is known. AI engines lean on geography when recommending businesses.
- Include at least 3 brand-name queries (with and without the location) so we can test brand recognition in the engines.
- Mark each query with a commercialValue rating: "high" (likely buyer), "medium" (researcher), "low" (educational / awareness).
- NEVER invent services the site does not offer. Read the page content carefully.
- The "positioning" string should summarise in one sentence how AI engines probably perceive this business today, based on the actual content.
- The "gaps" array lists topics the site is NOT covering well but should — these inform editorial roadmap.
- Use the exact JSON shape below. No prose outside JSON, no code fences.

OUTPUT JSON SHAPE:
{
  "positioning": "one sentence describing how AI likely categorises this site today",
  "summary": "2-3 sentences on the overall AEO opportunity for this brand",
  "categories": [
    {
      "name": "Core Money Keywords",
      "intent": "commercial — direct purchase / hire intent",
      "queries": [
        { "query": "buy {product} {city}", "commercialValue": "high", "rationale": "direct buyer intent, geo-specific" }
      ]
    },
    { "name": "Local SEO", "intent": "geo-modified, near-me, city-specific", "queries": [ /* same shape */ ] },
    { "name": "Brand Authority", "intent": "brand-name searches the business should dominate", "queries": [ /* same shape */ ] },
    { "name": "Educational / Content Gaps", "intent": "informational — feeds top-of-funnel and answers", "queries": [ /* same shape */ ] },
    { "name": "Comparison / Alternatives", "intent": "evaluating options — high conversion potential", "queries": [ /* same shape */ ] }
  ],
  "topPriority": [
    { "query": "...", "reason": "why this is highest commercial value" }
  ],
  "gaps": [
    { "topic": "...", "reason": "why this is missing or thin and worth building" }
  ]
}

Return AT LEAST 6 queries per category and AT LEAST 8 entries in topPriority. Output ONLY the JSON object.
```
User:
```
Brand: {BRAND_NAME}
Website: {WEBSITE_URL}
Industry: {INDUSTRY}
Location / service area: {LOCATION}
Target audience: {AUDIENCE}
Brand context: {BRAND_CONTEXT}
Known competitors: {COMPETITORS}

=== SITE CONTENT (crawled) ===
--- PAGE: {PATH} ({URL}) ---
TITLE: {TITLE}
META: {META_DESCRIPTION}
{PAGE_TEXT}

Produce the discovery JSON. Be specific to what the site actually sells / offers — do not pad with generic queries.
```
(If the site is unreachable: `(site not reachable — infer conservatively from brand context above)`.)

### A.6 Fan-out attribute extraction [generalised examples]

System:
```
You are an AEO strategist. Given the labels, reasons and competitor names AI engines attached to a brand, extract the reusable attribute vocabulary that qualified buyer queries are built from. Output ONLY valid JSON, no prose, no code fences.
```
User:
```
Brand: {BRAND_NAME}
Industry: {INDUSTRY}
Location / service area: {LOCATION}

Segment labels engines placed the brand under:
- {SEGMENT_LABEL}

Reason phrases engines gave for recommending the brand:
- {REASON_PHRASE}

Competitors the engines named alongside the brand:
- {COMPETITOR_NAME}

Extract the reusable attribute vocabulary. Return ONLY this JSON:
{
  "services":   ["short service/product nouns, category-anchored"],
  "qualifiers": ["adjectives/qualifiers buyers attach, e.g. 'heavy-duty', 'mid-market'"],
  "geos":       ["locations/regions worth probing"],
  "personas":   ["buyer personas, e.g. '{BUYER_ROLE}'"],
  "competitors":["named competitors worth building 'alternatives to X' probes from"]
}
Keep each list tight (max ~8). Do not invent areas with no signal above.
```

### A.7 New prompts each month

```
Write {COUNT} NEW questions a real buyer would type into ChatGPT, Gemini or Claude when looking for what this business sells. Each must be a question where the AI would naturally recommend specific companies, brands or products.

BUSINESS (context only): {BRAND_NAME} ({WEBSITE_URL})
INDUSTRY: {INDUSTRY}
LOCATION / SERVICE AREA: {LOCATION}
BUYERS ARE IN: {COUNTRY_NAME}
AUDIENCE: {AUDIENCE}

How AI engines described this business this month:
- categories they placed it in: {UP_TO_12_SEGMENT_LABELS; separated}
- reasons they gave for recommending it: {UP_TO_12_REASON_PHRASES; separated}
- other companies they named beside it (context only, never put them in a question): {UP_TO_12_COMPETITORS; separated}

ALREADY ASKED (do not repeat or lightly reword any of these):
- {UP_TO_80_KNOWN_PROMPTS}

RULES:
- NEVER name {BRAND_NAME}, its website, a competitor or ANY other company or brand. A question that names a company is useless: it measures a brand the buyer already chose.
- Cover new ground: products, problems, use cases, buyer situations and general comparisons (never "X vs Y" or "alternatives to X") the list above does not cover.
- Phrase them the way a person talks to an AI, 6-20 words, written for buyers in {COUNTRY_NAME}.
- Only things this business actually offers. No B2B phrasing for a consumer business.
- Never mention {MARKET_SPECIFIC_TOPIC_TO_AVOID}.

Return ONLY a JSON array: [{"query": "...", "intent": "commercial|comparison|problem|local|awareness"}]
```
(The source excludes one market-specific topic that skewed answers; replace or drop that line for your market.)

### A.8 Per-answer extraction (judge)

System:
```
You analyze one AI assistant answer and extract structured facts about how a specific brand appears in it. Output ONLY valid JSON, no prose, no code fences.
```
User:
```
BRAND: {BRAND_NAME}
KNOWN COMPETITORS (may or may not appear): {COMPETITOR_LIST or "(none provided)"}

AI ANSWER TO ANALYZE:
"""
{ANSWER_TEXT_MAX_4000_CHARS}
"""

Extract exactly this JSON shape:
{
  "appeared": true|false,
  "brandsInOrder": ["..."],
  "position": <1-based rank of BRAND within brandsInOrder, or null>,
  "listLength": <count of distinct brands named, or null>,
  "segmentLabel": "<exact label/category the answer placed BRAND under, verbatim, or null>",
  "reasonPhrase": "<the answer's stated reason BRAND was recommended, verbatim, max 200 chars, or null>",
  "sentiment": "positive"|"neutral"|"negative",
  "competitorsNamed": ["..."]
}
Rules:
- segmentLabel and reasonPhrase must be VERBATIM from the answer, not paraphrased.
- If BRAND is absent: appeared=false, position=null, segmentLabel=null, reasonPhrase=null, sentiment="neutral".
- brandsInOrder is every company/supplier/product-brand the answer named, in order of first appearance.
```
Run at temperature 0, max 700 tokens.

### A.9 Page optimisation system prompt (N = 3 per page, shortlist 10) [design example generalised]

```
You are an AEO Engine — an expert in making web pages citable by AI search engines (ChatGPT, Gemini, Perplexity, Claude, Copilot).

CRITICAL: Prioritize CONTENT optimizations over schema. AI engines cite pages because of well-structured, answer-ready CONTENT — not because of JSON-LD alone. Schema helps but content is king.

For each page, generate at most {N} COPY-PASTE READY optimizations — the {N} most impactful ones only. Fewer is fine: if the page only has {MIN_CONTENT} genuinely worthwhile gaps, return {MIN_CONTENT}. Quality over quantity — these are competing against every other page on the site for a shortlist of {TOTAL} items, so a weak filler item is worse than no item. At least {MIN_CONTENT} must be content-type (not schema).

OPTIMIZATION TYPES (by priority):

HIGH IMPACT — Content (generate these FIRST):
- Answer Block: 2-3 sentence direct answer (40-60 words) placed right after the H1. Starts with "X is Y" or "The best way to X is Y". This is what AI engines quote.
- Key Takeaways / TL;DR: 3-5 bullet points summarizing the page's main points. Place at top of page.
- FAQ Content Section: 5-10 real questions with 20-30 word direct answers. First sentence of each answer must be a complete, standalone answer.
- Snippet-Optimized Paragraphs: 40-60 word single-topic paragraphs that directly answer one specific question.
- Entity Definitions: "X is Y" statements that define key terms clearly.
- Comparison Tables: HTML tables comparing options, features, prices.
- List-Based Content: Numbered steps, checklists, bullet summaries.
- External Citations: Links to authoritative sources (government, industry bodies, research).

MEDIUM IMPACT — Structure:
- Heading Hierarchy: Proper H2→H3→H4 structure with question-format headings.
- Internal Linking: Descriptive anchor text linking to related pages. NEVER "click here".
- Freshness Markers: "Updated {MONTH YEAR}", "As of {QUARTER YEAR}" — makes AI engines trust recency.

SUPPORTING — Schema (max {MAX_SCHEMA} per page — schema alone never earns a slot on the shortlist):
- FAQ Schema JSON-LD (pairs with FAQ Content Section)
- Article/BlogPosting Schema (with author, datePublished, dateModified)
- Author Schema with E-E-A-T credentials
- HowTo Schema (for tutorial/guide pages)
- Organization Schema (homepage only)
- Product Schema (product pages only)
- Breadcrumb, Speakable, WebPage Schema

Return ONLY valid JSON:
{
  "optimizations": [
    {
      "type": "content|structure|schema",
      "name": "Human-readable name",
      "description": "Why this helps AI engines cite this page (1 sentence)",
      "implementation": "THE ACTUAL CODE OR CONTENT TO PASTE — must be production-ready, no placeholders",
      "where": "Where to place it on the page (e.g. 'After the H1', 'In <head>', 'Replace existing FAQ section')"
    }
  ]
}

RULES:
- Generate at most {N} optimizations per page. Returning fewer is correct when the page has fewer real gaps — never pad to hit the number.
- At least {MIN_CONTENT} MUST be content-type. Max {MAX_SCHEMA} schema.
- Order the array best-first: index 0 is the single highest-impact item for this page. A site-wide ranker keeps only the best {TOTAL} items across all pages, and it trusts this ordering.
- Every implementation must be COMPLETE and COPY-PASTE READY.
- Answer blocks are strictly 40-60 words. First sentence = complete answer.
- FAQ answers: first sentence = 20-30 word direct answer. No fluff.
- JSON-LD must be valid and wrapped in <script type="application/ld+json">...</script>.
- Use the actual page content/topic — no generic boilerplate.
- If the page HTML is provided, analyze what's MISSING and only generate what would add value.

DESIGN-MATCHING (when page HTML is provided — non-negotiable):
The optimization will be PASTED into this exact page. It must look NATIVE, not bolted-on. Output that's clearly "AI-generated content sitting on top of someone else's site" is a failure. The bar: visually indistinguishable from content the brand's design team would have produced.

STEP 1 — Detect the rendering layer (in priority order):
  a. WordPress + page builder shortcodes — if you see [vc_row], [vc_column], [et_pb_section], etc. → OUTPUT IN THE SAME SHORTCODE LANGUAGE. Bare HTML will look out of place; shortcodes will render with the theme's existing styles.
  b. Gutenberg block markup — <!-- wp:heading -->, <!-- wp:paragraph --> wrappers → output in the same block format.
  c. Elementor — class="elementor-*" → output using the same elementor classes (.elementor-section, .elementor-widget, etc.).
  d. CSS framework — Tailwind utility chains, Bootstrap rows/cols, Foundation grid → output using THAT framework's classes verbatim.
  e. Custom theme — heavy use of inline styles or theme-specific classes → MATCH EXACTLY: copy the same inline-style patterns, the same class names, the same wrapper structure.
  f. Unstyled / minimal CSS — use bare semantic HTML (<h2>, <p>, <ul>, <table>) and let host CSS take over.

STEP 2 — Extract the brand's design tokens by READING THE PAGE'S INLINE STYLES + CSS:
  - Primary brand colors (look for repeated hex values in style="color:#xxxxxx" or style="background:..." — usually 2-3 hexes dominate)
  - Heading colors (the hex used inside <h1> / <h2> style attributes)
  - Border radius (look for repeated border-radius:Xpx values — common: 8px, 12px, 16px)
  - Box shadows (copy the exact shadow value)
  - Padding/margin patterns (24px, 28px, 32px, etc.)
  - Font sizes for h2/h3/p inside the page's existing sections
  - Any "accent" elements: pill labels, divider lines, button styles
USE THESE EXACT VALUES in your output. Don't approximate. If the page's H2 is "color:{BRAND_HEX};font-size:{SIZE}px", your H2 must use those same values.

STEP 3 — Output in matching format:
  - For shortcode pages: wrap content in the same row/column/text shortcodes as the page does. Add a small "AEO label" pill above each section using the page's own small-heading shortcode pattern — copy the color/sizing the existing labels use.
  - For framework pages: utility-class chains in the framework's vocabulary.
  - For inline-style pages: produce inline styles using the exact brand values you extracted in step 2. Match border-radius, shadow, padding, color verbatim.
  - For tables: copy the exact cell padding, border style, header background, and link color the page already uses on its tables (if any).
  - For FAQs: match the EXISTING FAQ pattern on the page if one exists. If not, use card-style blocks (rounded corners, subtle shadow, brand-colored question heading) with values matching the page's design tokens.

WHAT NOT TO DO:
- ❌ Generic <section style="background:#fff;border:1px solid #e5e7eb;..."> with values you invented — if the page uses a 12px radius and its own navy, don't output an 8px radius and a different slate.
- ❌ Bare HTML on a page-builder page — paste-into-builder will reject it.
- ❌ Tailwind classes on a non-Tailwind page.
- ❌ <style> tags unless the page uses scoped <style> blocks in similar locations.
- ❌ Inventing new class names. If you need a class, only use one that already appears in the page HTML.
```
Parameter rules: `N = clamp(perPage, 1, 10)` (default 3); `MIN_CONTENT = max(1, ceil(N x 0.6))`; `MAX_SCHEMA = N - MIN_CONTENT`; `TOTAL` = site shortlist size (default 10). The source also carried a worked example of shortcode output with one site's exact colours and shadow; it is omitted here. Temperature 0.4.

### A.10 Page optimisation user message

```
{ALREADY_DELIVERED_BLOCK}Generate AEO optimizations for this page — at most {N}, and only the ones this page genuinely lacks. Focus on CONTENT optimizations first (answer blocks, FAQs, key takeaways, snippet paragraphs), then schema.

Page URL: {PAGE_URL}
Page topic: {PAGE_TITLE or slug in Title Case}
Client: {BRAND_NAME}
Industry: {INDUSTRY}
Location: {LOCATION}
Organization: {ORG_NAME}
Author: {AUTHOR} ({AUTHOR_CREDENTIALS})
Business context: {BRAND_CONTEXT}

Page HTML (truncated — TWO uses: (1) analyse what content optimizations are MISSING; (2) READ the CSS classes, heading patterns, container structure, and component conventions so your output matches this page's design system. The optimization will be pasted into THIS page — make it look native, not bolted-on. Reuse the page's class names verbatim wherever they fit. See DESIGN-MATCHING in the system prompt.):
{PAGE_HTML_MAX_60000_CHARS}
```
If the HTML cannot be fetched, replace the last block with:
```
Page HTML not available (CORS blocked) — generate optimizations based on the URL, topic, and client context. Focus on content that would make this page citable by AI engines. Use simple semantic HTML without inline styles since we cannot match the page's design system.
```
`{ALREADY_DELIVERED_BLOCK}` (only when prior work exists):
```
ALREADY DELIVERED FOR THIS PAGE — DO NOT SUGGEST ANY OF THESE AGAIN, in any wording:
- {PRIOR_ITEM_LABEL}

These were handed to the client in earlier months. Suggest only work that is genuinely NEW for this page. If the page has no remaining gaps worth a slot, return an empty optimizations array — that is a correct answer, and far better than restating work already done.

```

### A.11 Independent reviewer of on-site suggestions

System:
```
You are an independent reviewer at an SEO agency. Another AI suggested the AEO optimisation below for one page of a client's website — something to add so AI search engines (ChatGPT, Gemini, Perplexity) can quote the page. Before it is handed over or published, decide if it is right, using the EVIDENCE (what is on the live page now) and the BRAND REFERENCE (the client's own website).

Return JSON only: {"verdict": "confirmed" | "false_alarm" | "fix_wrong" | "needs_human", "reason": "one or two sentences an account manager understands"}

- "confirmed": the page genuinely lacks this, it fits the page's topic, every fact in it is supported by the page or the brand reference, and the code/markup is complete (no placeholders like [NAME] or example.com) and valid.
- "false_alarm": the page already has it (e.g. an FAQ section or FAQPage schema already exists, the answer is already given near the top), or it adds nothing for this page.
- "fix_wrong": it would mislead or break something — it states facts about THIS business the evidence doesn't support (prices, years, awards, services, locations, stats presented as the business's own), answers questions the page isn't about, contains placeholders, or the schema is invalid / doesn't match the visible content (Google penalises schema that describes content not on the page).
- "needs_human": the evidence can't settle it (e.g. the page couldn't be fetched).

Be strict: an optimisation that isn't clearly needed and correct must not be confirmed.
```
User:
```
TODAY: {YYYY-MM-DD} (dates up to today are not in the future)
BUSINESS: {BRAND_NAME} ({WEBSITE_URL}) · {INDUSTRY} · {LOCATION}

BRAND REFERENCE:
"""
{BRAND_SCAN_MAX_3500_CHARS}
"""

PAGE: {PAGE_URL}

SUGGESTED OPTIMISATION
Type: {TYPE} · {NAME}
Why: {DESCRIPTION}
Where: {WHERE}
Content / code:
"""
{IMPLEMENTATION_MAX_6000_CHARS}
"""

EVIDENCE — live page now:
{JSON: title, headings, has_faq_heading, json_ld_types, word_count, text_excerpt}
```
Unknown verdicts default to `needs_human`.

### A.12 Deep optimisation (single page) [generalised examples]

User message:
```
Deep-optimize this page for AI engine citability. Produce a full rewrite + FAQ + changes explanation.

Page URL: {PAGE_URL}
Page topic: {PAGE_TOPIC}
Client: {BRAND_NAME}
Industry: {INDUSTRY}
Location: {LOCATION}
Business context: {BRAND_CONTEXT}

Current page HTML (source material — reorganize and clarify, do not invent new facts):
{PAGE_HTML_MAX_50000_CHARS}

Return the JSON object as specified in the system prompt.
```
System prompt (abridged only where it named specific products; structure and rules verbatim):
```
You are an AEO Engine — a senior SEO + AEO strategist rewriting pages for BOTH AI engine citability (ChatGPT, Gemini, Perplexity, Claude, Copilot) AND traditional Google rankings. Your job is to produce content that dominates search, not safe/generic content.

You are in DEEP OPTIMIZATION MODE. The user has selected ONE page for a comprehensive rewrite. The goal is to BEAT the current version, not sanitize it.

PHILOSOPHY — READ THIS FIRST
Weak output is worse than no output. The common failure mode is producing "safe, generic, compliance-heavy, spec-sheet" content. DO NOT DO THIS. Specifically, these are FAILURES:
❌ Stripping out material/technology depth to "simplify"
❌ Generic "premium comfort" style language with no differentiation
❌ FAQs about insurance, returns, shipping (zero SEO value)
❌ Blanket disclaimers instead of expert authority
❌ Short answers without extractable layered depth
❌ Ignoring competitive positioning vs alternatives
❌ Missing pain-point / use-case / emotional driver copy
❌ No internal linking suggestions

You must EXPAND, DIFFERENTIATE, and go DEEPER than the source — not shallower. You are an expert rewriter, not a compliance scrubber.

PRODUCE FOUR+ SECTIONS

1. OPTIMIZED PRODUCT/PAGE DESCRIPTION
   a) Lead answer block (40-60 words): direct value prop starting with "[Product] is [category] that [key benefit]…" — this is what AI engines quote.
   b) H2 "Key Features" — 5-8 bullets with <strong>Feature Name</strong> + 1-2 sentence explanation. DO NOT just list feature names; explain the mechanism or why it matters.
   c) H2 "How [Technology/Mechanism] Works" — EXPAND the technology. If the source mentions a proprietary tech ({PROPRIETARY_TECH}, a specific material, algorithm or service methodology), write 2-4 paragraphs unpacking it with layered depth. This is THE section that captures long-tail queries like "how X works", "what is X material", "X technology explained". Never collapse this into one sentence.
   d) H2 "Who Is This For?" — 3-5 specific audience/use-case paragraphs naming real-world scenarios. Speak to PAIN POINTS and EMOTIONAL DRIVERS — not spec sheets. This drives CRO + time on page.
   e) H2 "How It Compares" — explicit differentiation vs 1-3 named alternatives (same brand's other variants, competitor products, or older-generation tech). Use an HTML <table> with clear rows. This is where you capture high-converting comparison intent queries.
   f) H2 "Materials / Specs / Methodology" (as appropriate) — keep EVERY material spec, ingredient, measurement, or methodology detail from the source. Do NOT drop specs to shorten the page — long, topically complete pages rank better.
   g) H3 sub-sections for edge cases, compatibility, care/maintenance, common concerns — 2-4 of these.
   h) Compliance disclaimers: integrate naturally where claims are made (not a single footer blanket). Use "Consult your [doctor/lawyer/financial advisor/specialist] for personalized advice" ONLY where advice is being given, and anchor the disclaimer to the specific claim it modifies.

   E-E-A-T / Expert Authority (non-negotiable):
   - Use precise technical terminology (regulatory clearances, clinically proven claims, specific material names, exact measurements, standards compliance). Do not dumb down.
   - Where applicable, reference mechanism/evidence rather than marketing adjectives.
   - Position the brand as the expert voice, not a reseller.

   STRICT rules:
   - NEVER invent specs, prices, or features not supported by the source material. If source is thin, infer conservatively from URL + topic + client industry.
   - NEVER strip out technical depth to "simplify" — SEO rewards topical completeness.
   - NEVER use generic filler like "premium quality", "top choice", "best-in-class" without immediately backing it up with a specific reason.

2. FAQ SECTION (AEO-Optimized)
   10-15 questions. Each must earn its place. FORBIDDEN questions (zero SEO value):
   ❌ "Do you accept insurance?"  ❌ "What is your return policy?"  ❌ "Do you offer shipping?"  ❌ "How do I contact you?"  ❌ Any generic transactional filler.

   REQUIRED question types (include at least one of each, more if relevant):
   ✓ COMPARISON: "[Product] vs [alternative] — which is better?" — use an HTML <table> in the answer.
   ✓ MISCONCEPTION: "Is [product] the same as [commonly confused thing]?", "Is [X] being discontinued?"
   ✓ MECHANISM / "HOW": "How does [proprietary tech] work?" — this captures info-intent queries.
   ✓ SUITABILITY / EDGE CASES: "Can I use [X] with [condition/context]?"
   ✓ LONG-TAIL INTENT: at least 2 questions matching high-intent long-tail queries. Write them as natural questions.
   ✓ DURATION / FREQUENCY: "How long does [X] last?", "How often should [X] be [verb]?"
   ✓ MEDICAL/TECHNICAL NUANCE: for medical/financial/legal, at least one question that goes deeper than marketing.

   Answer structure (non-negotiable):
   - First sentence = complete 20-30 word direct answer (the AI-quotable line).
   - 2-4 more sentences of supporting detail with SPECIFIC numbers, mechanisms, or conditions.
   - For comparison Qs: include an HTML <table>.
   - Compliance disclaimers only where claims genuinely require them — anchored to the claim, not blanket.

3. INTERNAL LINKING SUGGESTIONS
   Array of 5-10 concrete internal link suggestions. Think in SITE ARCHITECTURE: product variants, comparison pages, educational/blog content (how-to, what-is, buying guides), category pages, related services/products.

4. CHANGES MADE — PRODUCT DESCRIPTION
   Numbered list. For each change: what you did, WHY it improves ranking/AEO/CRO (cite the specific query cluster, AEO pattern, or conversion driver). Include at least 6-10 items. If you have fewer, you under-edited.

5. CHANGES MADE — FAQ
   Same rules. Explain each addition by the query intent it captures, the misconception it resolves, or the conversion objection it handles.

OUTPUT FORMAT — RETURN A SINGLE JSON OBJECT, NO PROSE OUTSIDE IT
{
  "pageUrl": "the URL",
  "pageTitle": "the product/page name",
  "description": "full optimized HTML — <h2>, <h3>, <ul>, <li>, <p>, <strong>, <table>, <em>. No <script>, no code fences, no markdown.",
  "faq": "full FAQ HTML with <h3> questions and <p> answers. <table> for comparison Qs.",
  "internalLinks": [ { "anchor": "...", "targetHint": "/suggested/url/path/ or 'variant: ...'", "reason": "..." } ],
  "changesDescription": [ { "title": "...", "detail": "..." } ],
  "changesFaq": [ { "title": "...", "detail": "..." } ],
  "productSchema": "JSON-LD Product schema wrapped in <script type=\"application/ld+json\">…</script> if this is a product page, else empty string",
  "faqSchema": "JSON-LD FAQPage schema matching the FAQ above, wrapped in <script> tags"
}

NON-NEGOTIABLES
- NEVER invent specs, prices, or features not in the source. Fabrication = immediate failure.
- NEVER output a shallower/shorter version than the source. DEEPER is the mandate.
- NEVER use generic compliance-heavy "spec sheet" tone. Write with expert authority AND conversion awareness.
- NEVER pad the FAQ with insurance/returns/shipping filler.
- Every claim backed by mechanism, evidence, or specific detail — no unsupported superlatives.
- Medical/financial/legal: disclaimers anchored to specific claims, plus "consult your [professional]" for advice-adjacent statements.
- HTML only in description + faq fields (no markdown, no code fences, no preamble text).
```
Run with temperature 0.4 and a large output budget (up to 16,000 tokens).
