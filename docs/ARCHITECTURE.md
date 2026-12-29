# Architecture

A static Qwik City site, organised by subject rather than by file type. `platform/` (kernel,
design, ui, scenery, seo, build plugins) imports only itself; `modules/` (career, showcase,
services, activity, blog) import `platform`, and each other only through `~/modules/<x>`; `app/` (routes,
pages, shell) imports everything through those public APIs. ESLint enforces this
(`no-restricted-imports` in `eslint.config.js`). `worker/` is the one piece of code that runs on a
server: the Cloudflare Worker that serves the built site, recounts its live dates, reads the
weather for the meadow and records interactions; from `src/` it imports only
`platform/kernel/live.ts`, so it counts dates the way the build does.

## A module

```
modules/<name>/
  index.ts        public API; the only path other code may import
  model.ts        Valibot schemas + inferred types
  content/        the records, checked against the model during the build
  queries.ts      pure functions over the content (tested)
  adapter.ts      only when the outside world is involved (activity: GitHub)
  loader.ts       only when a page needs build-time data (re-exported by the route)
  repository.ts   only when the content is files (blog: the posts)
  ui/  pages/
```

**Validation runs at build time.** Each `content/index.ts` runs its schemas under
`import.meta.env.SSR`, so a bad record fails the build and names the field, and Valibot is
tree-shaken out of the client. The blog does the same for every post's frontmatter.

**Routes are a manifest.** A route file is one line,
`export { WorkPage as default, workHead as head } from "~/modules/career";`. Qwik City still runs a
`routeLoader$`, `onGet`, `onStaticGenerate` or `head` declared in a module, as long as the route
re-exports it.

**Anything derivable is derived.** Organisations are described once and referenced by `OrgId`. The
"Right now" tile, the project count, a post's slug and its colour are computed at build time. The
values that would go stale between pushes (the years of experience, the current role's duration,
the copyright year, which conference balloons still show) are rendered with a `data-live-*`
attribute (`platform/kernel/live.ts`) and recounted by the Worker on every request, so nothing
rebuilds just to keep a date right. Scheduled posts are the exception: a post is only generated
once a build runs on or after its date.

## The meadow

The scene at `/meadow/` is drawn by marsam, an engine of my own in another repository. Its
`just export-site` fills `public/meadow/` and stamps the two addresses in `MeadowPage.tsx`; those
files are never edited here. A new stamp makes a browser fetch the new files, but the server answers
any stamp with what it has, so browsers keep them for days and not for good (`public/_headers`).

- **A still first.** There is a picture of the scene for each season and light. The Worker puts the
  one of now into the page (`data-live-still`), so the first paint is already of the right hour. The
  season is the one whose picture is nearest to the scene's own year, which goes by the sun and not
  by the month (`platform/kernel/daylight.ts`). The still is also all that a visitor gets with
  reduced motion, with Save-Data or without WebGPU; the engine and its paint, about 7 MB, are not
  fetched then.
- **The real sky.** `GET /api/sky` is the weather of now and `GET /api/sky/weeks` that of the last
  85 days, from which the scene knows whether snow lies (`worker/sky.ts`, `worker/weeks.ts`). No
  visitor's data is sent for either. The edge keeps a reading for twenty minutes and for an hour,
  and a failed one for a minute; the page asks past the browser's cache. Told nothing of the weeks,
  the scene would lie under snow all winter, so when they cannot be read the page tells it a dry
  day (`weather.ts` beside the page) and asks again after a minute, then after longer.
- **One scene at a time.** It holds a quarter of a gigabyte on the graphics card, and the site's own
  links do not reload the page, so the page ends the scene when the visitor leaves.
- **The portraits and the wallpapers** are frames of the scene, drawn again by
  `bun src/app/pages/meadow/pictures.ts <the marsam folder>`.

## Design system

- **Tokens** (`theme.css`) are the only palette; `--color-*: initial` removes Tailwind's defaults so
  nothing off-brand can be used. Each token names its afternoon and its dusk value with
  `light-dark()`, so the page follows the system's appearance; `color-scheme` on `<html>` (set by
  `data-theme`, from the nav's switch via `localStorage`) picks one. A `dusk:` variant exists for
  the few things that are not a colour (the switch's icons). The closing scene and the code wells
  are dark at both hours, so their tokens (`dusk-*`, `well`) only deepen. `lime` belongs to the logo
  mark alone, which sits on a well for the same reason.
- **Tones.** Each organisation, field, project and tag carries one of five tones, applied once with
  `data-tone="teal"`; everything inside uses `bg-tone`, `text-tone-ink`, `bg-tone-tint`. No lookup
  tables, and class names stay static for Tailwind to scan.
- **Motion** (`motion.css`) is only ever used under `motion-safe:`. Colours that keyframes animate
  are computed outside them in plain variables, because Lightning CSS silently drops a `@keyframes`
  block containing `color-mix()`.

## Quirks

- `platform/build/fresh-image-cache.ts` empties vite-imagetools' cache before each build: restored
  images re-encode with a different hash, so the SSR HTML would point at files the client build
  never emitted.
- Dates are formatted by hand (`platform/kernel/dates.ts`), not with `Intl`, whose output depends
  on the runtime's ICU data ("Sept" on some). Every date is counted in UTC, because a local build
  after midnight in Zurich once mixed two days.

## Decisions

| Decision                              | Why                                                                                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stay on Qwik City                     | Markdown, frontmatter, headings, highlighting and SSG are built in. Astro was rejected: it centralises pages the same way and would mean redrawing the scenery                                  |
| Routes as re-exports                  | File-based routing wants to own pages; the manifest keeps each page with its module. If `[slug]` pages ever fight the framework, posts can move under `app/routes/blog/` and the rest stays put |
| Global CSS inlined into each page     | One fewer render-blocking request; revisit when the blog multiplies pages, after measuring                                                                                                      |
| Posts are `.md` folders named by slug | The folder is the URL, so renaming after publishing is deliberate; images beside the post, never in `public/`, so they go through the image pipeline                                            |
| No pagination, no comments            | Paginate past ~20 posts; the closing card already routes conversation to LinkedIn                                                                                                               |
| Projects are records with a story     | A project's page is rendered from `showcase/content/projects.ts`, not a markdown file: the same record feeds the card, the page and the sitemap, and the build checks that inside links resolve |
