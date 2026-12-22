# Articles and guides

One `<slug>.json` per guide, validated at build time by `src/lib/articles.ts` (zod, strict). The build fails on any unknown field, an em or en dash, a chapter time that is not a real chapter of the source episode, a topic that is not a hub in `src/lib/topics.ts`, or a guest who is not on the source episode.

Rules:

- Ground every sentence in the source episode's verified show notes in `src/content/episodes/ep-XX.json` (summary, takeaways, chapters). No quotes, no metrics and no bios that are not in those notes or in `src/data.ts`.
- Never paste transcripts. There is no transcript field and paragraphs are capped at 900 characters.
- UK English, no em or en dashes.

Hero image (optional):

- `hero_image`: { `src`: `/articles/images/<slug>.webp`, `alt`: `...`, `width`: 1600, `height`: 900 }`. `src` must be a file directly under `public/articles/images/` (webp, png, jpg or avif, lowercase file name), `alt` is required, `width` and `height` are optional. The build fails if the file is missing.
- When set, the image is shown on the article page under the dek, used as the article's thumbnail on `/articles/`, used as `og:image`, `twitter:image` and the JSON-LD image, and listed for the article in `sitemap-images.xml`. Articles without `hero_image` render exactly as before.

Publishing:

- `"status": "draft"` (with `"published": null`): not built, not listed, not in the sitemap, llms.txt or IndexNow. To review drafts locally, run `CR2_PREVIEW_DRAFTS=1 npm run build && npm run preview`; drafts then build with `noindex` and a draft banner. Never set this variable in CI or deploys.
- `"status": "published"` with a `"published": "YYYY-MM-DD"` date: built at `/articles/<slug>/`, listed on `/articles/`, added to `sitemap-pages.xml`, `llms.txt`, `llms-full.txt`, the footer links and the related episode, guest and topic pages. `/articles/` itself becomes indexable once the first guide is published.
- IndexNow is automatic: after each production deploy, `.github/workflows/astro.yml` compares the new `sitemap-pages.xml` with the live one and pings every new or changed page (the guide, `/articles/`, the guest and topic hubs that link it, `/episodes/` and the homepage). Drafts are never in the sitemap, so they are never sent. To ping by hand: `npm run build && node scripts/indexnow.mjs --dist dist --since <publish date>`.
