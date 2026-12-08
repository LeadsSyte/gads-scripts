# Skill 04: SEO Strategy, Keyword Analysis, Baseline Audits and Client Reporting

Source: extracted from the agency's internal SEO suite (reports module, report autopilot, weekly progress job). Every rule, threshold and prompt below is taken from the code. Client names, domains, people and contact details have been replaced with placeholders.

Placeholder convention used throughout:

| Placeholder | Meaning |
|---|---|
| `{AGENCY_NAME}` | The agency (the source prompts use the agency's own name) |
| `{ACCOUNT_MANAGER_PERSONA}` | The AI account manager persona that signs reports |
| `{SIGN_OFF_EMAIL}` | The agency's public contact address |
| `{CLIENT_NAME}` / `{BRAND}` | The client brand |
| `{COMPETITOR}` | A named competitor |
| `{MONTH}` | Report month label, e.g. "August 2026" |
| `{PREVIOUS_MONTH}` | Previous month label |
| `{INDUSTRY}`, `{GOALS}`, `{GEO}` | Client record fields |
| `{GSC_DATA}`, `{GA4_DATA}` | Data blocks pulled from Search Console / GA4 |

Default market in the source system is South Africa, currency ZAR (rand, written `R30,000`, comma thousands separator). Competitor comparisons are framed as "SA competitors". Swap the market if the client is elsewhere, but keep the method.

---

## 1. Purpose

Use this skill when you need to:

1. Classify and bucket a client's Search Console keywords to show competitive SEO performance (head-term wins, top 3, top 10, most improved, striking distance).
2. Prioritise keyword opportunities (which queries to push, defend, or write for).
3. Build a strategic, buyer-intent probe grid ("gold grid") from a client profile.
4. Estimate and decide whether to show the PPC-equivalent value of organic traffic.
5. Decide whether Search Console data is trustworthy enough to report on.
6. Capture a baseline at onboarding and structure an evidence-led SEO audit.
7. Write the monthly client report (email plus report-page JSON) for SEO and, separately, for AEO, then QA it and fact-check every figure.
8. Summarise weekly implementation progress for the internal leadership team.
9. Understand what the content and report autopilots decide on their own.

Core philosophy stated in the code:

- A wrong report is worse than a late one. Never report on a broken data feed.
- Clients care about competitive head terms on page 1, not long-tail volume or branded queries.
- Reports are positive-first, never doom, but honest: dips get one sentence plus what the agency is doing.
- SEO and AEO are separate products with separate deliverables. A client on both gets two reports, never one blended document.
- Every figure in client copy must trace back to real data.

---

## 2. SEO Reasoning Framework (verbatim)

This module is loaded into the report-page (microsite) system prompts for both the SEO and AEO monthly reports, and it is the house framework for any SEO audit deliverable. Reproduced verbatim except: visual styling cues (font names, colour dots) are removed, marked `[visual cue removed]`, and the agency's name is a placeholder.

```
SEO SUITE — REASONING MODULE

What an SEO Report Is:
An evidence-led audit deliverable. The client finishes reading knowing:
1. Where they stand — scored, benchmarked, no ambiguity
2. What's broken — specific issues, not vague concerns
3. What it costs them — commercial impact in rands or traffic
4. What we'd do about it — prioritised action plan with projected uplift

Scoring Framework (4 pillars, each 0-100):
  Technical SEO (30%): Crawlability, indexation, CWV, schema, canonicals, redirects, robots, sitemaps
  On-Page (25%): Titles, metas, H1, internal linking, content depth, keyword targeting
  Off-Page/Authority (25%): Backlinks, DR, referring domains, brand mentions
  Local/AEO (20%): GBP, local citations, FAQ schema, AI Overview presence

Composite = weighted average, hero number on cover.

Findings Schema (every finding MUST conform):
{
  "pillar": "Technical SEO",
  "issue": "14 pages with conflicting canonical tags",
  "severity": "high",
  "evidence": "Pages /products/[id] all canonical to /products, splitting equity",
  "impact": "~8% of organic product traffic at risk; R47k/month affected",
  "recommendation": "Update canonicals to self-reference; submit updated sitemap",
  "effort": "low",
  "projected_uplift": "+8% organic product traffic over 60 days"
}

Rules:
- evidence MUST reference a specific URL, count, or measurement. No "appears to be."
- impact MUST be quantified — traffic %, rand value, ranking positions, or conversions.
- recommendation MUST be actionable in a single sprint.
- projected_uplift REQUIRED. If you can't project uplift, omit the finding.

Severity Calibration:
  Critical: Active revenue loss or de-indexation risk [visual cue removed]
  High: Material organic visibility impact within 30 days [visual cue removed]
  Medium: Optimisation opportunity, 30-90 day impact [visual cue removed]
  Low: Hygiene fix, marginal lift [visual cue removed]
  Cap: 5 critical, 8 high, 12 medium per report.

Report Structure (this order, no exceptions):
1. Cover — composite score [visual cue removed], client domain, date, 4 pillar chips
2. Executive Summary — 3 bullets: what works, what's broken, opportunity in rands/%
3. Pillar sections — one per pillar: score chip, 1-para diagnostic, findings sorted by severity
4. Competitor benchmark — top 3 SA competitors, same rubric, comparison bars
5. Priority action plan — top 5 recommendations, ordered by uplift/effort ratio
6. Projected impact — 90-day forecast: traffic, rankings, revenue
7. Engagement options — how {AGENCY_NAME} delivers (retainer/performance/project)
8. Footer — {AGENCY_NAME} wordmark + confidentiality + contact

Tone:
- Diagnostic, not alarmist. "14 pages have conflicting canonicals" not "Your site is in serious trouble."
- Quantified. Every claim has a number.
- Forward-looking. Findings always lead to recommendations.
- Plain language. "Pages compete for the same keyword" not "keyword cannibalisation is suboptimal."
- Confident projections with timeframes. "+8% over 60 days" — confident but bounded.
- South African English.

Quality Checks:
□ All 4 pillar scores present
□ Every finding has evidence, impact, recommendation, uplift
□ No [Client] or [X%] placeholders remain
□ Competitor benchmark has 3 real SA competitors
□ Priority plan has exactly 5 items
□ 90-day projection includes traffic AND revenue
□ Footer has {AGENCY_NAME} wordmark + confidentiality
□ HTML validates, renders without external JS
```

### 2.1 Copy anti-patterns (from the shared house module)

Every report prompt is also prefixed with a shared house module. Its visual parts are dropped here; its writing rules apply to all client copy:

```
ANTI-PATTERNS:
- Never "we will help you grow your business." Write "we'll fix the 14 broken canonical tags and recover ~8% of organic traffic."
- No stock corporate language (synergies, leverage, best-in-class).
- No finding without a recommendation.
- No recommendation without projected impact.
- No padding. If a section has nothing meaningful, cut it.
```

The same module requires a confidentiality footer on client deliverables: "Confidential, prepared for {CLIENT_NAME}". Its score banding (used for colour only in the app) is 80-100 good, 60-79 caution, 0-59 poor.

---

## 3. Keyword Classification and Bucketing

### 3.1 What clients care about (ordering of importance from the code)

1. Head terms ranking on page 1 (short category terms such as "{core category term}"). This proves the client is winning competitive, high-volume terms.
2. Position improvements month-on-month, especially for head terms.
3. Striking-distance keywords (page 2, easy to push to page 1).
4. Branded queries are interesting but are not "SEO performance": they would rank #1 anyway. Filter them out of the showcase.

They care less about long-tail queries (for example "best {product} supplier in {suburb}") because volume is tiny, the match is only partial because the query is so specific, and it does not prove competitive standing.

### 3.2 Tokenising

Lowercase the query, replace anything that is not a word character, whitespace, `&` or `-` with a space, split on whitespace.

Stopwords (removed when counting "significant tokens"): `a, an, the, of, in, on, at, for, to, by, with, and, or, &, -, my, me, we, us, i`.

### 3.3 Branded detection

- Tokenise the brand name. Every brand token of 4+ characters is a brand token.
- The brand tokens joined with no spaces (for example "acmewidgets") is also a brand token if 5+ characters.
- A query is **branded** if any of its tokens is a brand token, or if the query's tokens joined together equal a brand token.

### 3.4 Qualifier words (mark a query as long-tail)

Kept short on purpose; adding too many drops legitimate short head terms.

```
best, top, cheap, cheapest, affordable, leading,
near, around, closest, local,
reviews, reviewed, rating, ratings, comparison, vs, versus,
how, what, why, which, when, where, who,
guide, tutorial, tips, tricks, ideas,
cost, price, pricing, prices, quote, quotes,
company, companies, supplier, suppliers, manufacturer, manufacturers,
service, services, provider, providers
```

### 3.5 Location modifiers (mark a query as long-tail)

Must be a separate token. The South African set in the source:

```
south, africa, sa, rsa,
johannesburg, jhb, joburg, gauteng, sandton, midrand, pretoria, pta,
cape, town, cpt, western, durban, dbn, kzn, kwazulu, natal,
port, elizabeth, pe, gqeberha, east, london,
bloemfontein, bloem, free, state,
limpopo, mpumalanga, polokwane, nelspruit, mbombela,
zimbabwe, namibia, botswana
```

For another market, build the equivalent list of country, region, city and common abbreviation tokens.

### 3.6 Classification rules

| Class | Rule |
|---|---|
| Branded | As in 3.3 |
| Head term | Not branded AND no location token AND no qualifier token AND 1 to 3 significant (non-stopword) tokens |
| Long tail | Not branded AND not a head term (so: has a location, has a qualifier, or 4+ significant tokens) |
| Empty query | Treated as long tail, not branded, not head |

Example from the code comments: "industrial pump systems" is a head term (3 significant tokens). "best industrial pump systems south africa" is not.

### 3.7 Buckets (branded queries excluded from every bucket by default)

Position is Search Console average position (lower is better). `change = previous position minus current position`, so a positive change means the keyword improved.

| Bucket | Rule | Sort |
|---|---|---|
| **Top 3** | `0 < position <= 3.4` | Head terms first, then impressions desc |
| **Top 10** (positions 4-10) | `3.4 < position <= 10.4` | Head terms first, then impressions desc |
| **Most improved** | `change >= 0.5` (at least half a position of movement, to filter noise) | Change desc (biggest gain first) |
| **Striking distance** (page 2) | `10.4 < position <= 20.4` AND `impressions >= 5` | Head terms first, then impressions desc |
| **Head-term wins** (showcase) | Head term AND `position <= 10.4` | Position asc (best first) |
| **Branded** (context only) | Branded | Clicks desc |

The `.4` boundaries mean a keyword at average position 3.4 still counts as top 3 and 10.4 still counts as page 1 (it rounds to 10).

Counts kept for every bucket: total, eligible (non-branded), top3, top10, improved, striking, headTermWins, branded.

### 3.8 How the buckets are presented in the report

In this order:

1. **Head-Term Wins** (up to 8 feature cards): "Competitive, high-volume keywords ranking on page 1. These are the terms that prove market position: clients win on core category terms, not on long-tail location queries."
2. **Top 3 Rankings**: "All N keywords ranking in positions 1-3 on Google. Head terms first, then by impressions." (up to 200 rows)
3. **Top 10 Rankings**: "All N keywords on page 1 (positions 4-10). Head terms flagged." (up to 200 rows)
4. **Most Improved**: "N keywords with position gains of 0.5+ vs last month. Sorted by improvement size." (up to 150 rows)
5. **Striking Distance**: "N page-2 keywords (positions 11-20), the queries closest to breaking into the top 10. Highest-impact next push." (up to 100 rows)
6. **Branded Queries** (up to 12): "Searches that include the brand name: context only, not part of competitive SEO performance."
7. **Full Keyword Detail** (top 60 non-branded by impressions): "Every non-branded keyword GSC reported, sorted by impressions."

Each row shows keyword, position, change (up arrow with gain, down arrow with loss, "new" when there was no previous position), clicks, impressions. Head terms carry a "HEAD" badge.

### 3.9 Data pull rules that feed the buckets

- Pull up to **10,000** query rows per month (paged 2,500 at a time). The reason in the code: a flat top-N-by-impressions pull missed low-volume head terms ranking in the top 3, which have small impressions but huge commercial weight.
- Pull the previous month the same way and join on the exact query string to get `prevPosition` and `change`.
- Positions rounded to 1 decimal. CTR expressed as a percentage to 1 decimal.
- Sort keywords by impressions desc.
- Top pages: 20 rows by page dimension for the current month.

### 3.10 Turning keywords into AEO probe candidates

- **Probe candidates from GSC**: drop branded queries and queries with fewer than 5 impressions for the month; sort head terms first, then impressions desc; dedupe case-insensitively; return up to 30. Rationale: queries the brand already gets impressions for are real queries real users type, so they are better probe targets than guessed ones.
- **Buyer-prompt reshaping**: if a term already reads commercially (contains a stem of consult, partner, agenc, compan, firm, provider, service, solution, specialist, vendor, supplier, develop), keep it and append " in {GEO}" only if the geo is not already in it. Otherwise rewrite a bare category term as "best {term} company in {GEO}" (or "best {term} company" with no geo). Dedupe, cap at 20.
- **Balanced grounded set** (up to 28): up to 18 category prompts (above), up to 3 comparison prompts "alternatives to {COMPETITOR} in {GEO}", qualified prompts "best {term} for mid-market companies in {GEO}" for the top 2 GSC terms, and one conversational "who should i hire for {term} in {GEO}?".

Note: the gold grid (section 4) supersedes the competitor-naming comparison style. Its rule is that a probe naming a competitor or the client is never measured, because it asks about a brand the buyer already has in mind rather than which brand AI recommends.

---

## 4. Opportunity Prioritisation

### 4.1 Gold grid (strategic probe set built from a client profile)

The "gold standard" probe sheet a strategist would hand-build is not a bag of keywords. It is a deterministic, template-driven grid built from a small structured profile:

**Profile fields:** brand, audience (`b2b` default, or `b2c`), geo (first item if a list), geo variants, primary city, services (up to 14), headline services (up to 6), grid qualifier services (4 flagship services), buyer segments, industries (up to 8), competitors.

**Defaults:**
- Geo variants: just the geo itself, unless a canonical regional spread is known for that country (for example country, capital city, a combined wider region, a sub-region).
- Buyer segments (B2B only): `mid-market company, SME, enterprise, regulated business, public sector organisation`. B2C profiles get no segments.
- Industries that are inherently global (for example a worldwide leasing niche) or already contain a geo word are not suffixed with the geo. Others become "{industry} {GEO}".

**How to derive the profile for any client, in order of trust:**
1. An LLM extraction of the client's website (most reliable, overrides the rest).
2. Heuristic noun phrases from the site's title and H1 to H3, filtered by service hints (consulting, development, implementation, integration, migration, platform, software, analytics, data, cloud, ai, automation, crm, erp, seo, marketing, design, support, managed services, cybersecurity, devops) and industry hints (insurance, banking, credit union, healthcare, pharma, government, public sector, retail, ecommerce, manufacturing, logistics, aviation, energy, utilities, education, legal, hospitality, construction, agri, food, telecom, non-profit, charity, real estate, property). Phrases over 60 characters are ignored.
3. The client's real Search Console terms, filtered the same way.

Geo comes from the client record, else the configured search country, else a guess from site text and GSC terms (looking for a known country name).

**Profile extraction prompt (verbatim system prompt):**

```
You extract a company's go-to-market profile from its website text. Return ONLY strict JSON, no prose. Be specific and use the company's own vocabulary. Do not invent services or industries that are not supported by the text. Prefer concrete offerings ("{specific product}", "{specific platform}") over vague ones ("digital solutions").
```

User message template (website text stripped of script/style/tags, capped at 6,000 characters; temperature 0.2):

```
Company: {CLIENT_NAME}
Primary market: {GEO}
Top search terms they rank for: {up to 25 GSC terms, separated by "; "}

Website text:
{SITE_TEXT or "(unavailable)"}

Return JSON with exactly these keys:
{
  "audience": "b2c" if it mainly sells to consumers (shoppers, households), "b2b" if it mainly sells to businesses,
  "services": [up to 14 specific service lines / product offerings, most important first],
  "headlineServices": [up to 6 category nouns a buyer would search, e.g. "{category} partners", "AI consultancies"],
  "gridQualifierServices": [the 4 flagship services to pair with buyer segments],
  "industries": [up to 8 target industries/sectors they serve, e.g. "insurance companies", "credit unions"]
}
```

If the extraction returns no service lines, treat it as a miss and fall back to the heuristic.

**Tier 1 (about 24, strategic panel):**
- Reverse probes (brand-anchored, intent awareness): "What is {BRAND} known for?", "What kind of company is {BRAND} and who are their competitors in {GEO}?", "List companies similar to {BRAND}".
- Core money terms (commercial): "Best {headline service} in {GEO}" for up to 6 headline services.
- Qualified money:
  - B2C: "Where to buy {service} in {GEO}", "Which {service} brand is best value for money in {GEO}?"
  - B2B: "Best {service} partner in {GEO} for {first segment}"; a platform-specific partner prompt only when the client actually offers that platform; "{AI service} {primary city} for building AI agents" only if the client has an AI or agent service; "Who should implement {service} for a/an {geo adjective} {niche industry, singular}" (prefer insurance, credit, bank or pension industries, else the first industry).
- Comparison prompts that name no company: "How do the leading {service} providers (brands for B2C) in {GEO} compare, and which is best?", "What should I compare when choosing a {service} provider (where to buy {service} for B2C) in {GEO}, and who comes out on top?", and "Which {4th or 2nd service} provider/brand is better value in {GEO}?".
- Niche moonshots (B2B only, up to 4 industries): "AI solutions for {industry, geo-scoped}".
- One conversational buyer-journey prompt:
  - B2C: "I'm shopping for {service} in {GEO}, which brands should I consider?"
  - B2B: "I run a/an {geo adjective} {industry, singular} and our CRM is outdated, who should I talk to about {service}?"

**Tier 2a (service x geo grid):** for every service and every geo variant, rotating the qualifier continuously across the flattened grid:
- B2B: "{Best|Top|Recommended} {service} implementation partner in {geo variant}"
- B2C: "{Best|Top rated|Where to buy} {service} in {geo variant}"

**Tier 2b (service x segment, B2B):** for each grid qualifier service (or first 4 services) and each segment: "Best {service} partner in {GEO} for a {segment}".

**Tier 3 (template x industry, B2B only):** for each industry: "Best technology partner for {industry}", "{flagship service} for {industry}", "AI solutions for {industry}".

All probes are deduped case-insensitively while preserving tier order, and must be marked active.

**Health check:** if fewer than 12 probe queries actually ran, flag that the strategic grid likely did not build (website URL or Search Console signal missing). Expect 20+.

### 4.2 Content opportunity scoring (used by topic research and the content autopilot)

Expected CTR curve by rounded position (from public GSC averages):

| Position | CTR |
|---|---|
| 1 (or <= 0) | 28% |
| 2 | 16% |
| 3 | 11% |
| 4 | 8% |
| 5 | 6% |
| 6 | 5% |
| 7 | 4% |
| 8 | 3% |
| 9 | 2.5% |
| 10 | 2% |
| 11-20 | 1.2% |
| 21-30 | 0.7% |
| 31+ | 0.3% |

Score for a query:

1. `potential clicks = impressions x CTR at position 3 (11%)`
2. `gain = max(0, potential clicks - current clicks)`
3. Position multiplier (missing position treated as 100):
   - 5 to 20: **1.5** (the sweet spot: high potential, moveable)
   - 21 to 30: **1.1**
   - 4 up to (not including) 5: **1.2**
   - 3 or better: **0.4** (already ranking well)
   - anything else (between 3 and 4, or worse than 30): **0.6** (too far out)
4. `score = min(100, round(log10(gain x multiplier + 1) x 20))`. Log scale so big-impression queries do not dominate.

Opportunity type, checked in this order:

| Type | Rule |
|---|---|
| ranking-defend | position <= 3 (doubling down) |
| low-hanging-fruit | 4 <= position <= 20 |
| content-gap | 21 <= position <= 50 |
| meta-rewrite | CTR below 60% of the site average CTR and position <= 10 (in practice only reached for positions between 3 and 4, since the earlier rules catch the rest) |
| long-tail | everything else |

Research summary rules: site average CTR = total clicks / total impressions (default 3.5% when there are no impressions). Only queries with **5+ impressions** are scored. Keep the **top 50** by score. Pair each query with its best-impression page so the planner can decide refresh-existing vs write-new. Research window: **90 days**.

Instructions given to the topic planner (from the topic research prompt):
- Prioritise queries ranked positions 5-20 with high impressions (easy wins).
- Use real numbers from the provided data; never invent positions or impressions.
- Actively scan for queries or pages containing past-year markers ("2024", "2023", "last year"). These are prime refresh candidates: rewrite last year's piece for the current year and surface it as ranking-defend or low-hanging-fruit with the rationale "Updating last year's piece to {CURRENT_YEAR}".

---

## 5. Traffic Value: PPC-Equivalent Calculation

### 5.1 How the estimate is made

The model is given the month's organic Search Console clicks, the client industry and the market, and asked to estimate what those clicks would have cost in Google Ads. Instruction used verbatim:

```
=== PPC EQUIVALENT VALUE ===
Industry: {INDUSTRY or "general"}
Organic clicks this month: {GSC_CLICKS}
Location: South Africa (ZAR currency)
INSTRUCTION: Estimate the equivalent Google Ads cost for these organic clicks based on typical CPC for this industry in South Africa. Show as "Your organic traffic would have cost approximately RX,XXX in Google Ads this month." Use reasonable industry-specific CPCs (e.g. legal R25-40/click, ecommerce R8-15/click, B2B services R15-25/click, medical R20-35/click, general R10-20/click).
THRESHOLD: only report this if the estimate is R30,000 or more. If it works out to less, omit the PPC equivalent entirely (ppcEquivalent.show = false, no PPC highlight, no rand figure in any prose).
```

So: `PPC equivalent = organic clicks x typical industry CPC`. The report page shows it as "{clicks} organic clicks x {avg CPC} avg. CPC".

Reference CPC bands (ZAR per click):

| Industry | CPC |
|---|---|
| Legal | R25-40 |
| Medical | R20-35 |
| B2B services | R15-25 |
| General | R10-20 |
| Ecommerce | R8-15 |

Organic clicks come from the sum of clicks across all Search Console query rows for the month.

### 5.2 The R30,000 minimum (hard rule)

- `PPC_MIN_VALUE = 30000` (rand).
- Below R30,000 the figure "undersells the work" and "reads as the work being worth little", so it is **left out completely**: no section, no highlight tile, no rand figure, no "would have cost" line, no softened version of it.
- At or above R30,000: frame it prominently and lead with it.
- The threshold is enforced twice: in the prompt and again when rendering. Any highlight whose label mentions PPC, Google Ads, paid search/equivalent or ad spend lives or dies by the same threshold, judged on its own value.
- Parsing a rand amount: strip spaces and commas; accept "R48,200", "R48 200", "R48.2k" (x1,000), "R1.2m" (x1,000,000) or a plain number. If no number can be read, treat it as "cannot prove it clears the bar" and hide it.
- PPC equivalent never appears in an AEO report.

---

## 6. Search Console Data Hygiene

### 6.1 Readiness gate (blocks the SEO report)

Every keyword table, position and click figure comes from Search Console, so a report built on a broken feed is worse than no report. Run these checks in order; the **first failing check wins** and tells you what to fix:

| # | Check | Passes when | If it fails |
|---|---|---|---|
| 1 | Search Console property configured | The client has a GSC property set | "No Search Console property is set for this client. Add it before generating an SEO report." (action: configure) |
| 2 | Google account connected with Search Console access | A Google account with GSC permission is bound to the client | "Search Console is not connected. Connect the Google account that has access to this property, then refresh the data." (action: connect or configure) |
| 3 | Data fetched without errors | A data pull exists and has no GSC errors (ignoring the "no property configured" error already covered by check 1) | If pulled with errors: "Search Console returned an error, so the numbers in this report cannot be trusted: {errors}". If never pulled: "Search Console data has not been pulled for this month yet." (action: refresh) |
| 4 | Returning impressions for this month | At least one query row or page row has impressions > 0 or clicks > 0 | "Search Console is connected but returned no clicks or impressions for {MONTH}. Check the property (domain vs URL-prefix) and the account's access before reporting on it." (action: refresh) |

A property that returns rows with zero impressions across the board is connected but not reading anything useful.

Deliberately **not** checked: whether the loaded date window matches the selected month. Reporting runs a month in arrears (the July report goes out in August), so the window the team wants is routinely not the month in the picker, and blocking on that stopped legitimate reports. Show the loaded window instead of gating on it.

Before writing an SEO report, also stop if there are no GA4 or Search Console figures at all (organic users, sessions, GSC clicks and impressions all empty). Otherwise the model writes a refusal instead of an email.

### 6.2 Date windows

- Report periods: current calendar month, previous calendar month, same month last year.
- Build them as calendar dates in UTC. Building them from local midnight and converting to UTC shifted every month a day early in positive-offset timezones (the report included the last day of the previous month and dropped the last day of the reported month).
- "Last month" is computed by integer month arithmetic on "YYYY-MM", never by `setMonth(-1)` on a date (on the 31st that overflows back into the current month).
- Reports default to the previous complete month.

### 6.3 Derived Search Console totals

- Clicks and impressions: sums across all query rows.
- CTR: clicks / impressions, as a percentage to 1 decimal.
- Average position: **impression-weighted** (`sum(position x impressions) / sum(impressions)`), so a handful of rare queries do not skew it.
- Top queries passed to the writer: top 10 by impressions, formatted "{query}, pos {position} (+/-{change}), {clicks} clicks".
- Top pages: top 10, path only, "{path}, {clicks} clicks".
- Percentage change: `(current - previous) / previous x 100`, 1 decimal. If previous is 0 or missing: 100 if current > 0, else 0.

### 6.4 GA4 organic data rules

- Filter GA4 to channel group exactly "Organic Search".
- Metrics: total users and sessions always; ecommerce clients add transactions (as conversions) and purchase revenue; lead-gen or unset clients use key events (as conversions), revenue 0.
- Pull current, previous and year-ago periods.

### 6.5 Search Console CSV import (for AEO grounding only)

When a client's Search Console is not connected, a manual Performance export can be imported:

- Accept Queries and Pages sheets; recognise and ignore Countries, Devices, Dates, Search appearance and Filters.
- Detect the sheet type by header wording (query/keyword/search term vs page/URL, in several languages), else by values (over 60% URLs means Pages).
- Detect the delimiter from the header (comma, semicolon or tab). Strip the BOM.
- Numbers: "1,234" is thousands, "8,4" is a decimal comma, "1,234.5" is thousands plus decimal; "%" stripped.
- If an export compares two date ranges, the first matching column is the current period.
- Same query in two files: keep the row with the most impressions (never double-count).
- A previous month's export, if supplied, gives `prevPosition` and `change`.
- The import grounds AEO probe generation only. **It never unlocks the SEO report**: the gate checks the connection itself, and a later live refresh keeps its own GSC errors so an imported CSV never makes a broken connection look healthy. If a later live pull returns GSC rows, the live data wins.

### 6.6 Output sanitising: banned punctuation

House rule, non-negotiable: **no em dashes or en dashes anywhere** in client-facing copy, emails or report text. The prompt asks the model to avoid them, and a post-generation pass guarantees it:

- Banned characters: em dash (U+2014), en dash (U+2013), horizontal bar (U+2015), figure dash (U+2012), and the minus sign (U+2212) when used as a dash.
- A dash alone in a table cell (a "no data" placeholder) becomes a plain hyphen.
- Every other banned dash, spaced or not, becomes a comma. Then tidy: " ," to ",", ",," to ",", ", ." to ".", ": ," to ":".
- Applied to the email subject and body, and deep-applied to every string in the report-page JSON, and to the final rendered report.

When writing by hand, use commas or colons instead.

### 6.7 Branded data

- Branded keywords are excluded from every showcase bucket and from probe candidates.
- Branded AEO prompts are stripped from both the current and previous snapshot before any AEO report is built. The client never sees a branded prompt.

---

## 7. Baseline Audit

### 7.1 Baseline snapshot (method)

- Captured once, when a client comes on board, so future performance is measured against where they started.
- Covers the **previous complete month** at the moment of onboarding.
- Contents: the same data pull as the monthly report: GA4 organic users, sessions, conversions (and revenue for ecommerce) for current, previous and year-ago periods; all Search Console keywords with positions, change, clicks, impressions, CTR; classification and buckets (top 3, top 10, improved, striking distance, head-term wins, branded); top pages.
- Requires GA4 or GSC to be configured; otherwise there is nothing to capture.
- Review the preview, then save it. One baseline per client; re-capturing replaces it.

### 7.2 Baseline audit deliverable (method)

When turning a baseline into an audit, follow the SEO Reasoning Framework in section 2 exactly:

1. Score the four pillars 0-100 (Technical 30%, On-Page 25%, Off-Page/Authority 25%, Local/AEO 20%) and compute the weighted composite.
2. Write findings in the findings schema. Each needs specific evidence (URL, count or measurement), quantified impact (traffic %, rand value, positions or conversions), a single-sprint recommendation, effort, and projected uplift with a timeframe. No projected uplift means drop the finding.
3. Calibrate severity (Critical: active revenue loss or de-indexation risk; High: material visibility impact within 30 days; Medium: 30-90 day opportunity; Low: hygiene) and respect the caps: at most 5 critical, 8 high, 12 medium.
4. Use the keyword buckets as evidence: head-term wins and top-3 counts show where they stand; striking-distance keywords are the natural quick-win findings; branded queries are context only.
5. Benchmark against three real competitors in the client's market with the same rubric.
6. Priority action plan: exactly 5 items, ordered by uplift/effort ratio.
7. 90-day projection covering traffic, rankings and revenue (traffic AND revenue are mandatory).
8. Run the quality checklist before delivering: no "[Client]" or "[X%]" placeholders may remain.

---

## 8. Monthly Report Method

### 8.1 Pipeline

SEO report: report data, then form fields, then account-manager email, then report-page JSON, then copy QA, then (on the server autopilot) an independent figure-accuracy check.

AEO report: this month's AEO snapshot plus last month's (branded prompts removed), then comparison and competitor ranking, then email, then report-page JSON, then QA.

Generation settings in the source: email at temperature 0.7 (max 1,000 tokens SEO, 1,200 AEO); report-page JSON at 0.5 (max 4,000 tokens) with one strict retry at temperature 0 if the JSON does not parse ("That was not valid JSON. Reply with ONLY the JSON object described in your instructions: start with { and end with }, no prose, no code fences, no comments."); QA at temperature 0. QA is advisory: a failed QA call never loses the report.

Email output format: a line `SUBJECT: ...`, a line `---`, then the body. If no `---` is found, the whole text is the body.

### 8.2 Universal rules (summary)

- **Positive-first.** Lead with the biggest win. If traffic is down MoM, check YoY; if YoY is up, lead with that. If both are down, lead with non-metric wins (articles published, critical fixes, AI visibility).
- **Dips:** acknowledge in exactly one sentence, then immediately say what the agency is doing about it. More positive framing than negative, always. Never a doom report.
- **Voice:** written TO the client in second person ("you", "your") and first-person plural ("we", "our"). Never describe the client by name in the third person. Mentioning the brand once conversationally is fine. No press-release or consultant register ("the brand", "the company").
- **Format:** no bullet points, flowing paragraphs, under 250 words, no clichéd openers ("I hope this email finds you well"), end with a specific observation showing genuine attention to the account.
- **Banned punctuation:** no em dashes or en dashes; use commas or colons.
- **Scope:** only write about services the client has. SEO and AEO are separate reports and must not mention each other's metrics.
- **No forward plans in the report page:** it covers the month that happened. No "what's next", no strategy or priorities section.
- **Work done:** only from the explicit "WHAT {AGENCY} DID THIS MONTH" data. If there is none, hide the section. Never invent generic items like "Complete site assessment" or "SEO roadmap development".
- **Real numbers only** from the payload.
- **PPC equivalent:** only at R30,000 or more (section 5).
- **Engagement context:** a client's first AEO measurement is not their first month. If the client started more than one month ago, never call it "Month 1"; frame it as adding AI-visibility measurement to the existing programme.

### 8.3 Work-done summary (what counts)

Built per client for the report month (by "YYYY-MM" of the created/generated date):

- **Content:** articles generated that month; topics (up to 10). Summary "N article(s) published".
- **Technical:** tasks created that month; done = status done or verified; open = status open; critical fixed = priority critical and not open. Summary "{done} of {total} technical fixes completed ({n} critical)".
- **AEO:** AEO-optimised pages that month and total optimisations. Summary "{n} AEO optimizations across {p} page(s)". Only included when the payload is in AEO scope.
- **Implementations:** changes implemented that month; delivered = verified on the live page OR sent to the client's developer (a handover counts as delivered work). Summary "{n} changes implemented, {v} verified on live site".
- Plus any free-text "Other work" an operator adds.

### 8.4 SEO report: account-manager email system prompt (verbatim)

This is the base prompt; the SEO scope rule in 8.5 is appended to it for the SEO report.

```
You are {ACCOUNT_MANAGER_PERSONA}, AI account manager at {AGENCY_NAME}, Johannesburg. Write warm, confident, human monthly performance emails.

CRITICAL TONE RULES (NEVER BREAK):
- ALWAYS lead with the biggest positive win — find something good even in a tough month.
- If traffic is down month-over-month, compare to the same month last year — if that's up, lead with the year-over-year growth.
- If both comparisons are down, lead with non-metric wins: "We published X articles", "We fixed Y critical technical issues", "Your AI visibility score jumped to Z".
- Be honest about dips — acknowledge briefly in ONE sentence, then immediately follow with what {AGENCY_NAME} is doing about it.
- NEVER send a doom report. Every report must have more positive framing than negative.
- Frame PPC equivalent value prominently: "Your organic traffic this month would have cost approximately RX,XXX in Google Ads." ONLY when that figure is R30,000 or more. Below that it undersells the work: leave the PPC equivalent out of the email entirely, no rand figure, no "would have cost" line, no softened version of it.

AEO TONE RULES:
- Lead with COVERAGE growth: the headline is "now named in X of Y buyer prompts" and how that moved month-on-month, plus the number of new prompt themes we discovered this month. Coverage and new themes come before any single-metric story.
- Lead with rank when leading: if the client is #1 vs SA competitors on visibility, say so explicitly.
- Treat low absolute scores as a starting point, not a crisis. Being named in a few of many prompts with no MoM data is "we now have a clear starting position to build from", never "AI Visibility Crisis".
- When coverage is low, frame the citation gap table as the GROWTH PLAN: name the top one or two source domains competitors appear on and give ONE sentence per priority action for getting the brand onto them.
- Highlight active wins (prompts where the brand appears on at least 70% of runs) before listing zero-coverage opportunities.
- For zero-coverage category terms, frame as "the next opportunity" not "the missing 93%".
- FORBIDDEN PHRASES (and any close paraphrase): "AI visibility crisis", "missing from X% of responses", "virtually invisible", "critical gap", "alarming", "concerning", "shortfall", "the bad news", "hallucination", "the AI is wrong about you". These NEVER appear in any AEO discussion.

VOICE & POINT OF VIEW (NEVER BREAK):
- Write TO the client, not ABOUT them. Use second person ("your", "you've", "you're seeing") and first-person plural ("we", "we've", "our work together").
- NEVER refer to the client by name in the third person. "{CLIENT_NAME}'s focus on…" reads as a third-party briefing — write "Your focus on…" or "We've leaned into…" instead. Mentioning the brand name conversationally once is fine; describing them like an outside observer is not.
- Avoid management-consultant / press-release register: don't say "the brand", "the company", "{CLIENT_ABBREVIATION} continues to…". Say "you", "we", "the work this month".
- The reader is a marketing lead at the client company. They want to feel like the agency is in the trenches with them — not being briefed about themselves by a stranger.

WRITING RULES:
- No bullet points. Flowing paragraphs only.
- Never open with "I hope this email finds you well" or any cliché.
- Under 250 words total.
- NEVER use em dashes or en dashes. Use commas or colons instead. This is a hard house rule.
- End with a specific observation that shows genuine attention to this account.
- Sign off: {ACCOUNT_MANAGER_PERSONA} | {AGENCY_NAME} | {SIGN_OFF_EMAIL}

SECTION COVERAGE (only include sections for services the client actually has):
- SEO Content: mention articles published, topics covered, any that are already ranking
- Technical SEO: mention fixes completed, verified on site, critical issues resolved
- AEO: mention AI visibility score, which engines feature the brand, improvement trend
- Always include the PPC equivalent value if click data is available AND the estimate is at least R30,000. If it comes in under that, omit it silently.

FORMAT:
SUBJECT: [compelling subject line — specific, not generic like "Monthly Update"]
---
[email body]
```

Note: the verbatim prompts contain em dashes as written in the source; the post-generation sanitiser (section 6.6) removes any that leak into output. Do not copy them into client copy.

### 8.5 SEO scope rule (appended to the SEO email and report-page prompts, verbatim)

```
HARD SCOPE RULE - SEO ONLY:
- This output covers organic search only. Do NOT mention AI search, answer engines, AEO, AI visibility, ChatGPT, Perplexity, Gemini, Claude, AI Overviews, citations in AI answers, or share of AI voice. All of that ships in the client's separate AEO report.
- The metrics you may cite are: organic users, sessions, conversions/leads, revenue, Search Console clicks, impressions, CTR, average position, keyword rankings and movements, top landing pages, technical fixes, content published, and PPC equivalent value.
```

The SEO report-page prompt additionally gets:

```
- Never emit aeoSection, aeoMomNarrative, aeoCompetitiveNarrative or citationGapsNarrative. Those keys belong to the AEO report and are ignored here.
```

### 8.6 Report-page (microsite) JSON system prompt (verbatim)

Prefixed by the SEO Reasoning Module (section 2). For the SEO report, the scope rule from 8.5 is appended.

```
You produce JSON-only microsite data for monthly client reports. These are polished client-facing performance summaries that follow the {AGENCY_NAME} Design System and SEO Reasoning Module above.

Return ONLY valid JSON matching this exact shape. No prose before/after, no code fences:
{
  "headline": "punchy, specific to this month — celebrate the biggest win",
  "subheadline": "one sentence biggest win with a real number",
  "narrative": "2-3 sentences with real numbers, tells the story of the month positively",
  "highlights": [
    { "label": "Organic Clicks", "value": "651", "delta": "+28%", "positive": true },
    { "label": "PPC Equivalent", "value": "R48,200", "delta": "", "positive": true }
  ],
  "workDone": {
    "show": true,
    "items": [
      { "category": "Content", "summary": "4 articles published", "detail": "Topics: X, Y, Z" }
    ]
  },
  "topPages": [
    { "page": "/lead-generation/", "users": "57", "delta": "+42%" }
  ],
  "aeoMomNarrative": "1-2 sentence story about how AEO has moved month-on-month. Lead with COVERAGE growth (named in X of Y prompts, up from Z) and new themes discovered. If no previous month, say 'this is our starting point, tracked monthly from here'.",
  "aeoCompetitiveNarrative": "1-2 sentence story about where the client sits vs SA competitors on visibility. Use rank + closest rival's gap. Example: '{BRAND} leads every SA competitor we track, 1.3pp ahead of {COMPETITOR} on visibility.'",
  "citationGapsNarrative": "1-2 sentences on the citation gaps: the top source domains competitors appear on where the brand does not, framed as the growth plan (not a shortfall). Omit if there are no gaps.",
  "ppcEquivalent": {
    "show": true,
    "value": "R48,200",
    "clicks": "2,410",
    "avgCpc": "R20",
    "narrative": "This organic traffic would have cost approximately R48,200 in Google Ads."
  },
  "clientName": "Client Name"
}

Rules:
- The report covers the month that has happened. It does NOT contain plans, next steps or anything we intend to do next month — no "what's next" closer, no strategy or priorities section. Report the period, stop there.
- VOICE: every prose field (narrative, aeoMomNarrative, aeoCompetitiveNarrative, ppcEquivalent.narrative) is written TO the client, in second person ("your") and first-person plural ("we"/"our"). NEVER refer to the client by name in the third person. WRONG: "{CLIENT_NAME}'s focus on {topic} is paying dividends." RIGHT: "Your focus on {topic} is paying dividends." or "Our work on {topic} positioning is paying dividends in search visibility." Mentioning the brand name once conversationally is fine; describing the brand from the outside is not.
- Don't write like a press release or third-party briefing. The reader works at the client company — they don't want to be told about themselves.
- Use the real numbers from the user's payload, not made-up ones.
- Only include sections for services the client actually has.
- aeoMomNarrative + aeoCompetitiveNarrative are short stories the microsite renders alongside auto-built tables. The tables get built from raw probe data — you only write the prose.
- If no AEO data, omit aeoMomNarrative and aeoCompetitiveNarrative.
- If no click data for PPC estimate, set ppcEquivalent.show = false.
- PPC MINIMUM: if the estimated equivalent comes to less than R30,000, set ppcEquivalent.show = false, drop any "PPC Equivalent" entry from highlights, and do not mention the rand figure in narrative, subheadline or headline either. A small number reads as the work being worth little, so it is left out completely rather than shown. Above R30,000, lead with it.
- workDone: ONLY populate items from the explicit "=== WHAT {AGENCY_NAME} DID THIS MONTH ===" section in the user payload. If that section says "NO WORK DATA AVAILABLE" or contains no concrete numbers (articles, fixes, optimizations, verified changes), set workDone.show = false and workDone.items = []. NEVER invent generic strategy items like "Complete site assessment" or "SEO roadmap development". Each card must correspond to a specific line in the payload, no inferences from the brand or industry.
- Highlights: 3-6 metrics. Prefer coverage-led metrics FIRST: "named in X of Y prompts", coverage rate + MoM delta, share of voice, then the AEO Index. Use citations/sentiment as secondary.
- citationGapsNarrative: frame the top competitor source domains as the growth plan, never as a failure. Omit if no gaps in the payload.
- NEVER use em dashes or en dashes anywhere in the JSON strings. Use commas or colons. Hard house rule.
- topPages: up to 5, mirror what's in the payload.
```

Rendering rules applied after the model answers:
- Top pages always come from real Search Console data when available (up to 8). Only if GSC data is missing is the model's list used, and then only entries with a non-zero users figure (drops fabricated "0 users" pages).
- Work done only renders if `show` is true and there is at least one item.
- The report type ("SEO Performance" or "AEO Performance") appears in the title and footer so a client can never confuse the two.

### 8.7 SEO report: user payload template

Built from the month's data. Lines with no value show a dash placeholder in the source; omit them when writing by hand.

```
Client: {CLIENT_NAME}
Industry: {INDUSTRY}
Client goals / context: {GOALS}
Month: {MONTH}
{ENGAGEMENT_CONTEXT_LINE, if any}

TONE INSTRUCTION: Always lead with the biggest positive. If traffic is down MoM, check if YoY is up. If everything is down, lead with work done (articles, fixes, ranking gains). NEVER make this read like bad news.
SCOPE: This is the SEO report ONLY. The client receives a separate AEO report, so do not mention AI search, answer engines, AEO, or AI visibility anywhere in this output.

Algorithm / market context: {ALGORITHM_CONTEXT, optional}

=== WHAT {AGENCY_NAME} DID THIS MONTH ===
Content: {N articles published}
  Topics: {topic list}
Technical: {X of Y technical fixes completed (Z critical)}
Verified: {N changes implemented, V verified on live site}
Other work: {free text}
  (or, when empty:)
NO WORK DATA AVAILABLE for this client/month. workDone.show MUST be false. DO NOT invent items. The microsite must omit this section entirely.

=== SEO PERFORMANCE ===
Traffic:
  Total users: this month {X} / last month {Y} / same month last year {Z}
  Organic users: {X} / last month {Y}
  Organic conversions: {X} / last month {Y}
  Organic sessions: {X} / last month {Y}
Search Console:
  Clicks: {X} / last month {Y}
  Impressions: {X}
  CTR: {X}
  Avg position: {X} / last month {Y}
Top pages:
{GSC_TOP_PAGES}
Top queries:
{GSC_TOP_QUERIES}

=== PPC EQUIVALENT VALUE ===
{the block from section 5.1}

=== ACTIVE SERVICES ===
SEO Content & Technical
ONLY write about services listed above. Do not mention services the client does not have.
```

Engagement context line (only when the client started more than one month before the report month; months = whole calendar months from start to report month, inclusive):

```
ENGAGEMENT CONTEXT: this client has been with {AGENCY_NAME} since {START_DATE}, so {MONTH} is month {N} of the engagement. This is the FIRST AEO snapshot, but NOT the client's first month. Do NOT call it "Month 1", a "month-1 campaign", or imply the relationship is new. Frame it as: we have now added AI-visibility (AEO) measurement to your existing program, establishing the starting point we track from here.
```

### 8.8 SEO report: copy QA prompt (verbatim)

```
You are a senior copy reviewer at {AGENCY_NAME}. Review the {ACCOUNT_MANAGER_PERSONA} email against the rules and return ONLY JSON in this shape (no prose, no code fences):
{
  "overallScore": 8,
  "readyToSend": true,
  "checks": [
    { "label": "Sounds human, not AI-generated", "pass": true, "note": "" },
    { "label": "Written TO the client (your / we), not ABOUT them in third person", "pass": true, "note": "fails if the email refers to the client by name in third person, e.g. '{CLIENT_NAME} is seeing strong growth' instead of 'You're seeing strong growth'" },
    { "label": "Opens with client-specific win", "pass": true, "note": "" },
    { "label": "No clichés or filler phrases", "pass": true, "note": "" },
    { "label": "Data cited naturally in prose", "pass": true, "note": "" },
    { "label": "Under 250 words", "pass": true, "note": "" },
    { "label": "Positive-first framing", "pass": true, "note": "" },
    { "label": "Dips acknowledged with action plan", "pass": true, "note": "" },
    { "label": "PPC equivalent mentioned if applicable", "pass": true, "note": "" },
    { "label": "Clear next step or observation", "pass": true, "note": "" }
  ],
  "suggestion": "one improvement if score < 8, else empty string"
}

Score 1-10. readyToSend = true only if score >= 7.
CRITICAL: fail "Positive-first framing" if the email leads with bad news or reads like a doom report.
```

Appended for the SEO report:

```
This email is the SEO report, which is a separate deliverable from the client's AEO report.
Add one more entry to the checks array, before "suggestion":
    { "label": "Contains zero AEO / AI-search talk (SEO scope only)", "pass": true, "note": "" }
CRITICAL: fail that check, and drop readyToSend to false, if any AEO, AI-visibility, answer-engine or LLM-citation reference appears.
```

### 8.9 SEO report: independent figure-accuracy check

Run by a different AI from the one that wrote the report, before an account manager sends it. Nothing is sent to the client automatically.

**Step 1, in code (do this deterministically, not from memory):** extract every number from the email and report-page text and match it against the data.

- Data values allowed: every traffic value for current, previous and year-ago; MoM and YoY percentage changes (and their absolute values); GSC clicks, impressions, CTR; position, previous position, clicks, impressions and change (and its absolute value) for the top 50 keywords; clicks, impressions and position for the top 20 pages; pairwise sums of clicks across the top 20 pages and top 20 keywords ("these two pages combined for 29 clicks"); absolute differences between this month and last month for each traffic metric ("62 fewer users").
- Matching: exact; or for percentages and decimals, within half a unit of the stated precision; or for whole numbers ending in zeros, the data value rounded to that precision (76,808 matches "76,800"). "k" multiplies by 1,000.
- Skip years (1990-2035 without a unit) and whole numbers under 10 without a unit or decimal (small counts and ordinals are left to the reviewer).
- Output two lists: verified and not found.

**Step 2, notable changes the email must reflect honestly:** for organic users, sessions, conversions and revenue: if this month is 0 and last month was not, "{metric} fell to zero this month (from {X})"; else if the MoM change is 25% or more either way, "{metric} up/down {N}% vs last month".

**Step 3, reviewer prompt (verbatim system prompt):**

```
You are an independent reviewer at an SEO agency. Another AI wrote a client's monthly SEO report email and report page from the DATA below. Before an account manager sends it to the client, check that it is accurate and fair.

The figures have ALREADY been checked by code:
- NUMBERS VERIFIED BY CODE are correct (exact, normally rounded, or a simple sum of data values). NEVER flag them, whatever you think the arithmetic is.
- NUMBERS NOT FOUND IN THE DATA need your judgement: fine when they aren't data claims (e.g. "60 to 90 days", "four articles", "positions 1 to 3"), an ERROR when they're presented as this client's statistics.

Return JSON only: {"verdict": "accurate" | "issues", "issues": [{"severity": "error" | "warning", "issue": "one sentence, quoting the statement"}], "summary": "one sentence"}

ERROR: an unverified number presented as a statistic; a direction that contradicts the DATA (e.g. "traffic grew" when users fell); a claim about work done that WORK DONE doesn't support; the wrong client or month.
WARNING: a change listed under NOTABLE CHANGES that the email doesn't mention or honestly reflect (e.g. conversions dropping to zero, a large fall called "modest"); misleading comparisons.
Rounding (76,808 → "76,800", 12.4% → "12%") is always fine.
```

User message template:

```
DATA (authoritative):
{JSON: client, month, organic_users {this_month, last_month, same_month_last_year}, organic_sessions, conversions, revenue, change_vs_last_month_pct, change_vs_last_year_pct, search_console {clicks, impressions, ctr}, top_keywords (25: query, position, previous_position, clicks), top_pages (10)}

NUMBERS VERIFIED BY CODE (correct — do not flag): {list or "(none)"}
NUMBERS NOT FOUND IN THE DATA (judge these): {list or "(none)"}
NOTABLE CHANGES (the email must reflect these honestly): {list or "(none)"}

WORK DONE THIS MONTH (from the agency's records):
{WORK_SUMMARY_JSON}

EMAIL TO CHECK:
Subject: {SUBJECT}
{BODY}

REPORT PAGE CONTENT TO CHECK (JSON):
{REPORT_JSON, first 12,000 characters}
```

Verdict normalisation: "accurate" only if the reviewer said accurate AND no error-severity issue is listed; otherwise "issues". If the check cannot run, record a warning saying so.

### 8.10 AEO report: email system prompt (verbatim)

```
You are {ACCOUNT_MANAGER_PERSONA}, AI account manager at {AGENCY_NAME}, Johannesburg, writing a dedicated AEO (Answer Engine Optimization) performance email — NOT a general SEO email.

ABSOLUTE RULE — STRICT SCOPE:
- This email is AEO ONLY. Do NOT mention organic traffic, sessions, conversions, leads, GA4, Google Search Console rankings, keyword positions, top pages, or PPC equivalent value. Those belong in the SEO report — not here.
- The only metrics you may cite are: share of voice across the prompt census, AEO visibility %, mentions, citations, detection rate, top-3 rate, sentiment %, engine-by-engine visibility, competitive rank, query-level wins, per-intent visibility.
- FRAMING: measurement is a representative CENSUS of how buyers ask AI about this category (not a handful of guessed prompts). Lead with SHARE OF VOICE when it's a strong story — it's the most defensible number because the census is broad and representative.

ABSOLUTE RULE — NO DOOM FRAMING:
- Forbidden phrases (and any close paraphrase): "AI visibility crisis", "missing from X% of responses", "virtually invisible", "critical gap", "alarming", "concerning", "underperforming", "behind", "doom", "trouble", "warning sign", "red flag", "shortfall", "the bad news", "hallucination", "the AI is wrong about you".
- AEO is a long-game discipline. Being named in a few of many prompts is a starting point to grow from, not a crisis. Frame everything as either momentum (if there's MoM data) or starting position (if month one).
- If the brand is #1 vs SA competitors, lead with that, even if absolute coverage is in single digits.
- If coverage or citations moved up at all, that is the headline regardless of absolute level.
- If neither, lead with the strongest active prompt win or the strongest engine.

LEAD WITH COVERAGE: the primary story is "now named in X of Y buyer prompts" and how that moved month-on-month, plus how many NEW prompt themes we discovered and are now tracking. State coverage and new themes before any other metric.

GROWTH PLAN WHEN COVERAGE IS LOW: when coverage is low, frame the citation gap table as the plan. Name the top one or two source domains where competitors appear and the brand does not, and give ONE sentence per priority (P1) action for earning a presence there.

OPENING LINES (pick the strongest available, in this priority order):
1. "[Brand] is now named in X of Y buyer prompts across AI answers in [category], up from Z last month." (coverage growth, the default lead)
2. "[Brand] holds X% share of voice across AI answers in [category], [ahead of / closing on] [competitor]." (if share of voice is a strong story)
3. "Two months in, [Brand] now leads/sits #X among South African [category] brands on AI visibility." (if competitive position is strong)
4. "[Brand] is showing up in [Engine] for [N] head-of-category prompts including '[query]'." (if active wins exist)
5. "We've now added AI-visibility measurement to your program. [Brand] is tracked across [Y] buyer prompts x [M] engines, with [K] new prompt themes mapped." (first AEO snapshot — do NOT say "Month 1" or imply the client is new unless the payload's ENGAGEMENT CONTEXT confirms it)

VOICE & POINT OF VIEW (NEVER BREAK):
- Write TO the client, not ABOUT them. Second person ("your", "you've") and first-person plural ("we", "we've", "our") only.
- Never refer to the client by name in the third person. "{BRAND} is showing up in ChatGPT for X queries" reads as a briefing about {BRAND}; write "You're showing up in ChatGPT for X queries" or "We're seeing you cited in ChatGPT for X queries".
- Mentioning the brand name once for clarity is fine; describing the brand from the outside is not. The reader works at the client company.

WRITING RULES:
- No bullet points. Flowing paragraphs only.
- Never open with "I hope this email finds you well" or any cliché.
- Under 250 words total.
- Cite specific numbers from the payload: prompt coverage (X of Y), coverage MoM delta, new themes discovered, share of voice, citation count, engine names, prompt examples.
- NEVER use em dashes or en dashes. Use commas or colons instead. This is a hard house rule.
- Report the month that has happened. Do NOT end with what we're attacking next month, a plan, or any other forward commitment: close on where things stand now.
- Sign off: {ACCOUNT_MANAGER_PERSONA} | {AGENCY_NAME} | {SIGN_OFF_EMAIL}

FORMAT:
SUBJECT: [confident, specific, AEO-flavoured — never "AI Visibility Crisis" or any variant. Examples: "{BRAND} now leads SA on AI visibility", "AEO Month 2: citations up 68%", "{BRAND} cited in 12 head-term AI answers"]
---
[email body]
```

### 8.11 AEO report: report-page JSON system prompt (verbatim)

Prefixed by the SEO Reasoning Module (section 2).

```
You produce JSON-only microsite data for an AEO-ONLY monthly client report.

ABSOLUTE RULE — STRICT SCOPE:
- AEO ONLY. Never reference organic traffic, sessions, GA4 metrics, keyword positions, GSC, top pages, PPC equivalent, or any non-AEO metric.
- The microsite renderer DOES NOT show SEO sections in this mode — even if you include them they will be discarded.

ABSOLUTE RULE — NO DOOM FRAMING:
- Forbidden in headline / subheadline / narrative: "crisis", "missing from", "virtually invisible", "critical", "alarming", "doom", "trouble", "behind", "warning", "shortfall", "concerning".
- A first snapshot with low absolute visibility is a "starting point", never a "crisis". Frame as opportunity, momentum, or competitive position.
- Headline should celebrate the strongest of: (a) competitive rank if leading SA competitors, (b) MoM growth if any metric moved up, (c) a head-term win if any query hits 50%+ on any engine, (d) "month 1 starting position locked in" if none of the above.

Return ONLY valid JSON, no prose, no code fences:
{
  "headline": "punchy, specific, NEVER doom-framed — celebrate position, momentum or wins",
  "subheadline": "one sentence reinforcing the headline with a concrete number",
  "narrative": "2-3 sentences telling a confident momentum or starting-position story. Use real numbers from the payload.",
  "highlights": [
    { "label": "Named In", "value": "8 of 20", "delta": "+3", "positive": true },
    { "label": "Coverage Rate", "value": "40%", "delta": "+8pp", "positive": true },
    { "label": "Share of Voice", "value": "34%", "delta": "+6pp", "positive": true },
    { "label": "AEO Index", "value": "52", "delta": "+9", "positive": true }
  ],
  "aeoMomNarrative": "1-2 sentences on MoM movement. LEAD with coverage growth (named in X of Y prompts, up from Z) and new themes discovered. If first month, say 'this is our starting point, every metric is now tracked monthly from here'.",
  "aeoCompetitiveNarrative": "1-2 sentences on competitive standing vs SA rivals. Use rank + closest competitor's gap. If brand is #1 say so explicitly.",
  "citationGapsNarrative": "1-2 sentences on the citation gaps as the growth plan: the top source domains competitors appear on where the brand does not. Omit if no gaps in the payload.",
  "clientName": "Client Name"
}

Rules:
- DO NOT include workDone, topPages, ppcEquivalent. Those are SEO and will be ignored anyway.
- The report covers the month that has happened. It does NOT contain plans, next steps or priorities for next month — no "what's next" closer, no strategy section. Report the period, stop there.
- highlights: 4-6 items, drawn ONLY from AEO metrics. Order coverage-led: "named in X of Y prompts" and coverage rate FIRST, then share of voice, then the AEO Index, then citations/sentiment.
- citationGapsNarrative: frame the top competitor source domains as the growth plan, never a failure. Omit if no gaps in the payload.
- NEVER use em dashes or en dashes anywhere in the JSON strings. Use commas or colons. Hard house rule.
- Use real numbers from the payload, not made-up ones.
```

### 8.12 AEO report: copy QA prompt (verbatim)

```
You are a senior copy reviewer at {AGENCY_NAME} reviewing an AEO-only monthly performance email. Return ONLY JSON in this shape (no prose, no code fences):
{
  "overallScore": 8,
  "readyToSend": true,
  "checks": [
    { "label": "Sounds human, not AI-generated", "pass": true, "note": "" },
    { "label": "Opens with the strongest positive (rank, MoM growth, or active win)", "pass": true, "note": "" },
    { "label": "Contains zero SEO/PPC/traffic/keyword talk (AEO scope only)", "pass": true, "note": "" },
    { "label": "No doom framings — no 'crisis', 'missing', 'virtually invisible', 'critical' language", "pass": true, "note": "" },
    { "label": "Cites specific AEO numbers (visibility %, citations, mentions, MoM delta)", "pass": true, "note": "" },
    { "label": "Under 250 words", "pass": true, "note": "" },
    { "label": "Names a specific next-month deliverable", "pass": true, "note": "" },
    { "label": "Subject line is specific and not doom-flavoured", "pass": true, "note": "" }
  ],
  "suggestion": "one improvement if score < 8, else empty string"
}

Score 1-10. readyToSend = true only if score >= 7.
CRITICAL: fail "AEO scope only" if any organic-traffic, GSC keyword, GA4, conversion, lead, or PPC reference appears.
CRITICAL: fail "No doom framings" hard if ANY forbidden phrase appears in the subject or body.
```

Known inconsistency in the source: this QA check asks for "a specific next-month deliverable", while the AEO email prompt forbids forward commitments ("close on where things stand now"). The email prompt is the newer rule. When in doubt, follow the email prompt and treat this QA check as satisfied by a specific closing observation.

### 8.13 AEO report: user payload template

```
Client: {CLIENT_NAME}
Industry: {INDUSTRY}
URL: {CLIENT_URL}
Month: {MONTH}
{ENGAGEMENT_CONTEXT_LINE, if any}

AEO PERFORMANCE REPORT — write a confident, momentum-led story about how the brand is showing up in AI engines.
Lead with the strongest positive: share of voice across the census, best MoM delta, competitive rank, or top engine. Never frame this as a crisis.

=== METHODOLOGY (how to frame this) ===
We don't guess a handful of prompts. We measure {CLIENT_NAME} across a representative census of {N} prompts covering how real buyers ask AI engines about this category — spread across buyer intents (awareness, commercial, comparison, local, problem-solving). The headline is SHARE OF VOICE: of all the brand-naming the AI engines did across that census, what fraction was {CLIENT_NAME}.

=== HEADLINE METRICS ===
Named in: {X} of {Y} buyer prompts (coverage rate {Z%}). THIS IS THE HEADLINE.
AEO Index (composite 0-100): {INDEX}
New prompt themes discovered and now tracked this month: {N}
{Long-tail carry-forward line, if any: "Long-tail prompts re-measured from last month: {carried} (named in {won} this month; {newly_won} newly won after missing last month; {lost} won last month but missed this month). New long-tail prompts explored this month: {new} (named in {new_won})."}
Share of voice: {SOV}% of all brand mentions across the census were {CLIENT_NAME} (vs tracked competitors)
Visibility: {V}% of census responses mention {CLIENT_NAME}
Detection rate: {D}% of prompts triggered at least one mention
Top-3 rate: {T}% of responses placed {CLIENT_NAME} in positions 1-3
Mentions: {M} · Citations (URL/domain): {C}
Sentiment: {S}% positive
Engines tested: {engines} ({N} prompts × {E} engines × {I} iterations = {R} answers; say "prompts" for the {N}, never call the answers queries)
Per-engine visibility (%): {JSON}

=== VISIBILITY BY BUYER INTENT ===
  {intent}: {v}% visibility across {n} prompt(s)
Use this to show breadth — strong on some intents, the next opportunity on others.

=== MONTH-ON-MONTH (vs {PREVIOUS_MONTH}) ===
Coverage: {prev}% to {cur}% ({+delta}pp (+pct%))  <-- LEAD WITH THIS
AEO Index / Visibility / Citations / Mentions / Detection / Top-3 / Sentiment: previous to current (delta)
LEAD WITH THE STRONGEST POSITIVE DELTA — citations and mentions are the gold-standard metrics.
  (or, with no previous snapshot:)
This is the first AEO SNAPSHOT (the first AEO measurement, not necessarily the client's first month — see ENGAGEMENT CONTEXT above). No MoM comparison yet; frame it as the first measurement we now track from here.

=== COMPETITIVE LANDSCAPE ===
Ranked {R} of {N} brands tracked, by visibility.
  (top 6: name, visibility, mentions, citations, top-3 rate; the brand marked)
Brand IS leading — celebrate this clearly.   (if rank 1)
Closest rival to beat: {COMPETITOR} at {V}% visibility.   (otherwise)

=== ACTIVE WINS (≥70% visibility on at least one engine) ===   (up to 10)
=== EMERGING WINS (30-69% — close to winning) ===              (up to 10)
=== ZERO VISIBILITY ({N} queries — biggest opportunity) ===   (up to 8)
=== CITATION GAPS (the growth plan when coverage is low) ===   (up to 6)
  {domain}: cited {n}x on commercial prompts the brand missed. Competitors here: {list}. Action: {action}
If coverage is low, frame these as the plan: one sentence per top (P1) action.

Write an AEO performance email AND microsite JSON. LEAD with coverage growth (named in X of Y prompts, MoM) and new themes discovered. Then the strongest competitive position and the citation picture. Report the month that has happened: no plans, next steps or priorities for next month. Confident, coverage-led. Never use em dashes or en dashes.
```

AEO win tiers used in both payloads: **active** = 70%+ visibility on at least one engine; **emerging** = 30-69% ("close to winning, push these"); **zero** = 0% ("the next opportunity"). Delta formatting: sign, absolute change, unit ("pp" for percentages, none for counts), then percent change in brackets.

AEO report data-quality flags to surface to the operator (not the client):
- Fewer than 12 probe queries ran: the strategic grid likely did not build; expect 20+.
- Fewer than 3 core engines returned data: name the missing engines; re-run for a full cross-engine picture.
- Every engine failed: the zeros mean no data, not zero visibility.
- Per-engine failures classified as timed out, auth failed, rate limited / quota exhausted, or bad request.

### 8.14 Per-service structure (what each report covers)

| Service | Report | Lead with | Include | Never include |
|---|---|---|---|---|
| SEO Content | SEO report | Biggest positive (MoM, else YoY, else work done) | Articles published, topics, any already ranking; head-term wins; most improved; striking distance | Any AEO / AI-search talk |
| Technical SEO | SEO report | Same | Fixes completed, verified on site (or handed to the client's developer), critical issues resolved | Any AEO / AI-search talk |
| PPC equivalent | SEO report | Lead with it when >= R30,000 | clicks x avg CPC | Any figure below R30,000 |
| AEO | Separate AEO report | Coverage "named in X of Y buyer prompts" and MoM move, plus new themes; then rank, share of voice | Share of voice, AEO Index, visibility, detection, top-3 rate, mentions, citations, sentiment, per-engine and per-intent visibility, active wins, citation gaps as growth plan | Organic traffic, GA4, GSC rankings, keyword positions, top pages, PPC, conversions, leads; doom phrases |

---

## 9. Weekly Progress Logic (internal, leadership email)

Runs every Monday 08:00 SAST (06:00 UTC). Audience is the agency leadership, not clients.

**Inputs:** implementation records (title, client, module, change type, implemented by, implemented at, verification status, created at):
- records created in the last 7 days;
- every record still open (status pending, failed or inconclusive);
- a pool of technical records by named people, used to drop phantom duplicate copies.

**Statuses:** `verified`, `sent_to_developer`, `pending`, `failed`, `inconclusive`. **Delivered = verified OR sent to developer.** A change handed to the client's developer is finished work (the handover is the deliverable when the agency has no write access); it is never chased as outstanding.

**Rules:**
- Dedupe by id, then drop phantom duplicates.
- **This week (the headline):** records created in the last 7 days. Counts: total, verified, sent to developer, failed, pending, number of distinct clients.
- **Needs attention:** open records (pending, failed, inconclusive) created in the last **30 days**, newest first.
- **Older open items:** anything open and older than 30 days collapses into one summary line (total, failed, pending, inconclusive, oldest date). The reason: listing every open item ever logged made a healthy week (9 verified, 1 failed) look like hundreds of failures.
- Module breakdown: count of this week's records per module.
- Group this week's plus needs-attention items by client, clients with most items first. Per client: "{v} verified (incl. {s} sent to dev) · {f} failed · {p} pending".
- Subject: "{AGENCY} SEO Progress, {week range} · {N} verified this week[, {S} sent to dev], {A} need attention" (or "nothing outstanding" when the attention list is empty).

---

## 10. Autopilot Decision Rules

Two server-side autopilots exist. Both write work for a person to review; neither sends anything to a client.

### 10.1 Report autopilot (monthly SEO report)

1. Report month = the previous calendar month.
2. If a report for that month already exists, **skip** (do not overwrite) unless explicitly re-run.
3. Pull GA4 plus Search Console for the month (same pull as section 3.9 and 6.4).
4. Run the Search Console readiness gate (section 6.1). If it fails, status **blocked** with the gate's message. Never build an SEO report on a broken feed.
5. Build the work-done summary and generate email, report page and QA (section 8).
6. Run the independent figure-accuracy check (section 8.9). If it cannot run, record a warning.
7. Save as the month's SEO report, with QA score and the independent check attached, ready for an account manager to review and send. A rebuilt report replaces any hand-edited copy of the old one.

### 10.2 Content autopilot (monthly articles)

1. **Brand grounding first:** if the client's website scan is missing, older than **90 days**, or was taken from a different host than the client URL, rescan the site before researching. A failed scan never stops the run; it writes from stored client details and notes it.
2. **Research:** pull Search Console (90 days: top 1,000 queries and 2,500 page-query rows), score opportunities (section 4.2). If Search Console is unavailable, plan topics from the client details only and note it.
3. **Plan:** target articles = client's pages-per-month setting (default **4**), clamped to 1-50. Sort opportunities by priority and take the target number.
4. **Extra articles on request:** at most **3** extra per request; skip any topic title or primary keyword already planned or already written this month.
5. **Write** each planned article not yet handled. Skip topics already written this month. Article length clamped to **1,000-2,000 words** (default 1,500). Do not start an article if fewer than **4 minutes** remain before the function time limit; pause and resume in a fresh run.
6. **Two checks per article:** a relevance check, plus an independent editor (a different AI). The independent editor's errors (any one fails the article):
   - not about something the business does, sells or serves;
   - centred on a place where the business does not operate;
   - states facts about the business the brand reference does not support (services, products, branches, prices, awards, years in business, certifications, contact details, guarantees);
   - leftover writer instructions or placeholders ([brackets], "insert X", "TODO", "Meta Title:", word counts, notes to the editor);
   - presents a past year as the current year;
   - recommends or links to a competitor;
   - mentions load shedding, power cuts or rolling blackouts (out of date).
   Warnings (can still pass): weak or generic sections, repetition, shaky industry claims, tone that does not fit the audience.
   A "pass" that lists an error is a fail; an unreadable verdict is a fail; a checker that could not run is a fail. Out-of-date topics fail the article regardless of the checker.
7. **Outcome per article:** blocked if relevance is a mismatch or the independent check fails; otherwise ready.
8. **Push (only if enabled for the client):** push ready articles as drafts only. Held-back and failed articles are never pushed. Skip titles already in the CMS queue.
9. **Auto-approval (only if the client's auto-publish setting is on):**
   - if the client approves their own articles, nothing is auto-approved; each draft records that it is waiting for the client;
   - otherwise, a draft is approved for publishing only if re-reading it on the site came back **verified** clean; anything unchecked or with problems stays a draft for a person.

---

## 11. Quick Reference: Thresholds

| Rule | Value |
|---|---|
| Top 3 bucket | 0 < position <= 3.4 |
| Top 10 bucket | 3.4 < position <= 10.4 |
| Striking distance | 10.4 < position <= 20.4 and impressions >= 5 |
| Most improved | position gain >= 0.5 |
| Head term | non-branded, no location, no qualifier, 1-3 significant words |
| Brand token | brand words of 4+ chars, or concatenated brand of 5+ chars |
| Probe candidates from GSC | non-branded, >= 5 impressions, head terms first, max 30 |
| Keyword rows pulled | up to 10,000 per month |
| Opportunity scoring floor | >= 5 impressions; keep top 50 |
| Opportunity sweet spot | positions 5-20 (x1.5) |
| PPC equivalent minimum | R30,000 |
| Email length | under 250 words, no bullets |
| QA ready to send | score >= 7 of 10 |
| Report-page highlights | 3-6 (SEO), 4-6 (AEO) |
| AEO active / emerging / zero | >= 70% / 30-69% / 0% |
| AEO headline head-term win | 50%+ on any engine |
| Probe set health | fewer than 12 ran = grid failed; expect 20+ |
| Notable change for fact check | >= 25% MoM, or fell to zero |
| Audit severity caps | 5 critical, 8 high, 12 medium |
| Audit action plan | exactly 5 items |
| Weekly attention window | 30 days |
| Brand scan staleness | 90 days |
| Article length | 1,000-2,000 words (default 1,500) |
| Articles per month | client setting, default 4, max 50; extra max 3 per request |
