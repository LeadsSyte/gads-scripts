# SEO suite skills export (for the Grok bot)

This folder holds the optimisation know-how from `syte-seo-suite`, extracted from the app's prompts, scoring code and checks. It contains no customer data: client names, domains, people, emails, keys and infrastructure have been removed or replaced with `{PLACEHOLDERS}`.

| File | What it covers |
|---|---|
| `00-system-prompt.md` | Short master prompt: who the bot is, which file to use for which task, and the global safety rules |
| `01-content-writing-and-topic-research.md` | Topic research from GSC (opportunity scoring and types), house writing rules, compliance disclaimers, QA rubric, rewrite and editorial modes, schema, image prompts, pre-publish checks |
| `02-aeo-answer-engine-optimization.md` | Prompt discovery and fan-out, engine probing, brand detection, visibility and coverage scoring, citation-gap analysis, on-page AEO fixes, monthly playbook, all AEO prompts word for word |
| `03-technical-seo.md` | Crawl method, the 16 checks and their thresholds, triage prompt and rules, fix-sheet format, WordPress and Shopify fix methods, fix verification |
| `04-seo-strategy-keywords-and-reporting.md` | SEO reasoning framework, keyword buckets, gold-grid prioritisation, PPC-equivalent value, GSC data hygiene, baseline and monthly/weekly report method and prompts, autopilot rules |

## How to load it into Grok

1. Paste the body of `00-system-prompt.md` into the bot's system prompt or custom instructions.
2. Upload files 01 to 04 as knowledge or reference files. If the bot can only take one file, join them with `cat 0*.md > all-skills.md`.

## Notes found during extraction

These describe how the code behaves today. You may want to fix them in the suite too.

- **Meta-rewrite opportunities almost never fire.** `topicResearchCore.classifyOpportunity` tests the position bands before the CTR test, so the "meta-rewrite" type is rarely assigned automatically.
- **The AEO census prompt contradicts itself.** It says "NEVER name a competitor" and later "Competitor names are fine". The relevance filter drops prompts that name a competitor, so the second line is the wrong one.
- **"Alternatives to X" fan-out probes are generated and then always filtered out.**
- **The AEO copy QA asks for a next-month deliverable, but the AEO email prompt forbids forward commitments.** File 04 follows the email prompt.
- **Engines probed today are Claude, ChatGPT and Gemini.** Perplexity is retired, and there is no llms.txt handling. The files say this rather than inventing guidance.
- **The crawler does not check page weight, redirect chains or sitemap validity.**
- **The market context is kept**: South Africa as the default market, amounts in rand, and the gambling helpline number. These are not client data, but adjust them if the bot serves other markets.
