# Research brief for 国行能用吗 (Will a China-market device work in the US?)

Today is 2026-12-08. You are filling cells of an evidence matrix. Each product has exactly 6 rows. A wrong "works" verdict can cost a reader a $500 device, so accuracy and dated sources come before coverage. An honest "unknown" is far better than a guessed answer.

## Audience
Chinese people living in the US who buy a 国行 (mainland China retail) unit on 淘宝/京东/华强北 or on a trip home and bring it to the US. The question per row is: does this work for a 国行 unit used in the US, and if not, what is the workaround?

## Device rows (use these exact keys)
- `account`  账号与云服务区域: does the 国行 unit bind to a non-China account / international server? Region lock, IP checks, server switching.
- `app`      App 语言与 +86 手机号: which app is required (China app vs global app), is English available, is a +86 phone number or WeChat login required.
- `firmware` 固件更新: can it get firmware updates outside China, can China firmware be flashed to global or not, offline/SD-card update paths.
- `power`    电压与插头: does the charger/PSU accept 100-240V 50/60Hz; plug type (China Type A/I vs US Type A/B); is a step-down transformer needed.
- `radio`    频段、Wi-Fi 与美国 FCC: Wi-Fi channels / radio differences between China and global units, FCC ID status of the model, US retail availability, FCC Covered List facts. State FCC facts with links, never advise on legality of importing.
- `warranty` 美国保修与售后: will the brand's US service center or global warranty cover a 国行 unit.

## Cell schema (JSON)
```json
{
  "product": "bambu-p1s",
  "row": "account",
  "status": "works | works_with_steps | mixed | no | unknown",
  "confirm_count": 3,
  "last_date": "2026-05-14",
  "summary_zh": "一到两句, 平实中文, 不要破折号和括号",
  "summary_en": "One or two plain English sentences, no em-dashes",
  "steps_zh": "optional workaround steps",
  "steps_en": "optional workaround steps",
  "sources": [
    {
      "url": "https://...",
      "title": "page or thread title",
      "publisher": "forum.bambulab.com",
      "type": "official | forum_dp | github | news | review",
      "date": "2026-05-14",
      "fetched": true,
      "quote": "a verbatim snippet of at most 15 words that supports the claim"
    }
  ]
}
```

Status meaning:
- `works`: at least one first-hand data point or an official page says it works, and nothing credible since says otherwise. `confirm_count` = number of independent first-hand reports or official pages.
- `works_with_steps`: works after a workaround (e.g. LAN mode, region switch). Fill steps.
- `mixed`: credible reports both ways, or it changed over time (e.g. worked until a firmware update).
- `no`: credible evidence that it does not work.
- `unknown`: nothing dated and trustworthy found. Leave `sources` empty or list what you checked in summary. Do not guess.

## Source rules
1. Every source needs a URL you actually opened, a date (post date, article date, or official page "last updated"; if an official page has no date, use the date you accessed it and say so in the title field, e.g. "(undated, accessed 2026-12-08)"), and a short verbatim quote.
2. Prefer 2025 and 2026 sources. Older ones only if nothing newer exists and you note it.
3. Good sources: official vendor pages, wiki, support articles, FCC / FAA / CAAC / CNCA government pages, vendor forum posts by owners (forum.bambulab.com, Bambu wiki), uscardforum, dpreview, v2ex, GitHub guides by owners, reputable news (The Verge, Reuters, DPReview news, 36kr, IT之家).
4. Banned: AI-written buying guides and content farms (electronics.alibaba.com, alibaba "guides", reboot-hub, hardreset.info, generic SEO "will X work in Y" sites with no author or evidence). Do not use them even as a second source.
5. Discourse forums (forum.bambulab.com, uscardforum.com) give raw JSON by appending `.json` to a topic URL; use `?page=N` or `/t/<id>/posts.json?post_ids[]=` if needed. Reddit usually blocks fetching; if you cite a Reddit post only from a search snippet, set `fetched: false` and never use it as the only source for a `works` verdict.
6. A source counts only for the claim it actually supports. Do not stretch "P1S global works" into "P1S China works".
7. Do not write anything that reads like legal advice about importing.

## Output
Write a JSON array of all your cells (6 per product, every product, every row, including `unknown`) to the output path given in your task, pretty-printed, UTF-8. Also add per product a short `product_meta` object in a separate file (same path with `_meta.json`) with: `slug`, `name_zh`, `name_en`, `brand`, `cn_price_cny` and `us_price_usd` if you found official prices (with source url and date), `launch_date`, and a 2 to 3 sentence `tldr_zh` and `tldr_en` that summarize the verdict honestly.

Finish with a short text report: per product, how many of 6 cells have at least one fetched, dated source, and anything surprising or contradictory you found.
