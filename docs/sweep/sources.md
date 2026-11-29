# The sweep's sources: terms check

Checked on 2026-11-29 for the Saturday sweep (spec: `docs/superpowers/specs/2026-11-28-saturday-sweep-design.md`).

**The rule.** A site is `enabled` only when both its robots.txt and its terms of use were actually read, and neither forbids automated reading of the pages the sweep uses (list pages and venue pages, read-only, no login). Anything else is not enabled:
- `dropped: <reason>`: robots.txt or the terms forbid it. A clause is quoted briefly.
- `unverified: <what couldn't be read>`: a page could not be fetched or found. Not enabled. A later check can turn it into `enabled` or `dropped`.

**How it was read.** Each page was fetched read-only (no login, no form, no workaround) through a page-reading tool that returns a model's summary and quotes of the page, not the raw bytes. So a quote below is that tool's quote. Re-read the page before relying on a verdict for anything riskier than reading a list page.

**Where the code reads this.** `ENABLED_SOURCE_HOSTS` in `supabase/functions/admin/sweepFinds.ts` lists the hosts of the `enabled` rows, and the door refuses a find from any other host (`That source isn't enabled`). When a row below changes to `enabled`, add its key and host there in the same commit, with a test.

**Keys** are the keys of `SOURCE_NAMES` in `src/app/admin/catalogueView.ts`. They are also the keys of the finish call's `sources` object.

## Verdicts

| Key | Name | Site read | robots.txt (read 2026-11-29) | Terms of use | Verdict |
|---|---|---|---|---|---|
| `timeout` | Time Out Dubai | https://www.timeoutdubai.com/ (`/dubai` on timeout.com redirects here) | `https://www.timeout.com/robots.txt` was read: `User-agent: *` blocks only technical paths, nothing under `/dubai`. `https://www.timeoutdubai.com/robots.txt` returned HTTP 403, and that is the host the sweep would read. | No terms page could be fetched (`https://www.timeout.com/about/terms-of-use` returned 404). | `unverified: robots.txt of timeoutdubai.com returned 403 and no terms page was found` |
| `squaremeal` | SquareMeal | https://www.squaremeal.ae/ | `https://www.squaremeal.ae/robots.txt`: `User-agent: *` with `Allow: /`; blocks only account, API and `/restaurants/*/map` paths. No Claude group. Allows. | `https://www.squaremeal.co.uk/terms-and-conditions` and `https://www.squaremeal.ae/terms-and-conditions` both returned 404. The home page returned 403. | `unverified: terms of use could not be fetched (404 / 403)` |
| `michelin` | Michelin Guide | https://guide.michelin.com/ae/en/dubai | `https://guide.michelin.com/robots.txt`: names `User-agent: ClaudeBot` with `Disallow: /`. Forbids. The page also carries a legal notice against crawlers and automated browsing. | Not needed: robots.txt already forbids it. | `dropped: robots.txt disallows ClaudeBot (Disallow: /)` |
| `fresha` | Fresha | https://www.fresha.com/ | `https://www.fresha.com/robots.txt`: `User-agent: *` blocks only `/pba`, `/invoice`, `/search*`, `/maintenance`, `/plumbus/`. Allows listing pages. | `/terms-of-service` returned 403 and `/terms-of-use` returned 410; the home page footer link could not be read. | `unverified: terms of use could not be fetched (403 / 410)` |
| `bookbeauty` | BookBeauty | https://www.bookbeauty.com/ | Could not be fetched (DNS error on `www.bookbeauty.com` and `bookbeauty.com`, tried twice). | Not read. | `unverified: the site could not be reached (DNS error), so neither robots.txt nor terms were read` |
| `privilee` | Privilee | https://privilee.ae/ | `https://www.privilee.ae/robots.txt`: `User-agent: *` with an empty `Disallow:`. Allows everything. | `https://privilee.ae/terms`, section 9: only "Creating accounts by automated means" is prohibited. No clause on reading, scraping or crawling. | `enabled` (host `privilee.ae`) |
| `bookretreats` | BookRetreats | https://bookretreats.com/ | `https://www.bookretreats.com/robots.txt`: `User-agent: *` disallows `/retreat`, `/a/`, `/book/` and others. Partly restricts. | `https://bookretreats.com/terms`, section 12(i): "use any robot, spider, scraper, crawler or other automated means to access, copy or extract content". Forbids. | `dropped: terms 12(i) forbid robots, spiders, scrapers and crawlers` |
| `wellbeingvoice` | The Wellbeing Voice | https://thewellbeingvoice.com/ (directory at `/directory`) | `https://thewellbeingvoice.com/robots.txt`: `*` and a `ClaudeBot` group disallow only `/admin/`, `/install/`, `/config/`, `/search` (and for `*` a few internal folders). `/directory` is allowed. | `https://thewellbeingvoice.com/terms` (Terms of Use): no clause about scraping, crawling or automated access. Section 9 allows sharing links and downloading Quick Guides for personal use. | `enabled` (host `thewellbeingvoice.com`) |
| `beutics` | Beutics | https://www.beutics.com/ | `https://www.beutics.com/robots.txt`: `*`, `ClaudeBot` and others have `Allow: /`. Allows. | No terms page was found: the footer link could not be read and `/terms-and-conditions` is a booking page, not a terms page. | `unverified: no terms of use page could be found` |
| `mindbody` | Mindbody | https://www.mindbodyonline.com/explore | `https://www.mindbodyonline.com/robots.txt`: `User-agent: *` does not block `/explore`. Allows. | `https://www.mindbodyonline.com/company/legal/terms-of-service`, 3.4(10): "use any robot, spider, site search/retrieval application or other manual or automatic device to retrieve". Forbids. | `dropped: terms 3.4(10) forbid robots, spiders and automatic retrieval` |
| `bodify` | Bodify | https://bodify.ae/ | `https://www.bodify.ae/robots.txt`: `User-agent: *` with `Allow: /`. Allows. | The site has no terms of use page: the footer links only a cancellation policy and a privacy policy. | `unverified: no terms of use page exists to read` |
| `reshape` | Reshape | https://www.reshape.ae/ | Could not be fetched (DNS error on `www.reshape.ae` and `reshape.ae`, tried twice). | Not read. | `unverified: the site could not be reached (DNS error), so neither robots.txt nor terms were read` |
| `getfit` | GetFit DXB | https://getfitdxb.com/ | `https://getfitdxb.com/robots.txt`: `*`, `ClaudeBot` and `anthropic-ai` allow listing pages (blocks only `/app/`, `/admin/`, `/api/` and a few pages). Allows. | `https://getfitdxb.com/pages/terms`, section 7: "Scrape, crawl, or systematically extract data from the Platform without permission." Forbids. | `dropped: terms 7 forbid scraping and crawling without permission` |
| `platinumlist` | Platinumlist | https://dubai.platinumlist.net/ | `https://dubai.platinumlist.net/robots.txt`: `User-agent: *` blocks only payment, account and paginated (`page=`) paths. No Claude group. Allows the first page of event lists. | Only the customer terms and privacy policy page was read, in full (`/terms-and-conditions/TermsandConditionsCustomers`): no clause about automated access. The site's own terms of use page was not found. | `unverified: the website terms of use page could not be found (only the customer terms were read)` |
| `visitdubai` | Visit Dubai | https://www.visitdubai.com/en | `https://www.visitdubai.com/robots.txt`: the `ClaudeBot` and `anthropic-ai` group has only `Allow` lines; `*` blocks `/admin/`, `/sitecore/`, `/en-us/`. Allows `/en/whats-on`. | No terms page could be fetched (`/en/terms-and-conditions` returned 410, `/en/legal/terms-and-conditions` was a "Page not found" page, and the home page text had no footer). | `unverified: no terms of use page could be found` |
| `happening` | Happening.ae | https://happening.ae/ | `https://happening.ae/robots.txt`: `User-agent: *`, `Allow: /`, `Disallow: /admin`. Allows. | `https://happening.ae/terms` returned only the page title; no terms text. | `unverified: the terms page returned no text` |
| `dubainight` | Dubai Night | https://dubainight.com/ | `https://dubainight.com/robots.txt`: `User-agent: *` with `Allow: /`. Allows. | `https://dubainight.com/terms-and-conditions` ("Terms & privacy" in the footer) returned a page with no terms text. | `unverified: the terms page returned no text` |
| `zomato` | Zomato | https://www.zomato.com/ | robots.txt disallows all (as decided 2026-11-28; not read again). | Not needed. | `dropped: robots.txt disallows all` |

## Summary

- **Enabled (2):** `privilee`, `wellbeingvoice`.
- **Dropped (5):** `michelin`, `bookretreats`, `mindbody`, `getfit`, `zomato`.
- **Unverified (11):** `timeout`, `squaremeal`, `fresha`, `bookbeauty`, `beutics`, `bodify`, `reshape`, `platinumlist`, `visitdubai`, `happening`, `dubainight`.

Khairul's list has 17 sites, and Zomato makes 18 rows. Of the 17: 2 enabled, 4 dropped, 11 unverified.

## What this means for the run

- Both enabled sources are wellness directories. **There is no enabled events source and no enabled place-to-eat source yet,** so a run today can find wellness places only, plus the approved-place refresh and the content refresh. Turning more sites on means reading their terms again and adding them above and in `ENABLED_SOURCE_HOSTS`.
- The hosts for `bodify`, `getfit`, `happening`, `dubainight` and `wellbeingvoice` were taken from the site names and checked against what the pages said they were. Khairul should confirm them before he relies on any of them.
