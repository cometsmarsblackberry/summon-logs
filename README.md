# summon-logs

A small website that stores and shows match logs from TF2 servers. It
handles MGE duel logs: one log per 1v1 or 2v2 duel, as written by the
[mge_logs](https://github.com/mgetf/mge-logs) SourceMod plugin.

Regular match logs are better served by [logs.tf](https://logs.tf), and this
site does not replace it. The database and URLs are laid out so that other kinds
of logs can be added later.

The log page is adapted from [mge.tf](https://mge.tf)'s match log page, and logs
are parsed with [mge-logs-parser](https://github.com/mgetf/mge-logs-parser). See
[Credits](#credits).

## How it works

1. A game server runs MGEMod, mge_logs, and ideally F2's `supstats2` and
   `medicstats` for damage, accuracy and airshot data.
2. When a duel ends, mge_logs posts the duel's log to
   `/api/v1/logs/upload`. The request is the same one mge.tf accepts, so the
   plugin needs no changes.
3. The site removes player IP addresses and chat from the log, parses it, and stores the
   log and the parsed result in SQLite. It replies with the log's URL, which
   mge_logs shows in chat and opens with `!log`.

Uploading the same duel again returns the same URL. A log that cannot be parsed
is answered with an error, and the rejection is remembered so mge_logs' retries
are answered without parsing it again.

## Setting up a game server

Install [mge_logs](https://github.com/mgetf/mge-logs) and
[sm-ripext](https://github.com/ErikMinekus/sm-ripext), then set:

```
mge_logs_upload 1
mge_logs_upload_url "https://logs.example.com/api/v1/logs/upload"
mge_logs_apikey "<one of the keys in UPLOAD_KEYS>"
```

mge_logs sends the key to whatever `mge_logs_upload_url` says, so don't let
untrusted people change these ConVars.

## HTTP API

### `POST /api/v1/logs/upload`

Requires `Authorization: Bearer <key>`. Body (JSON):

| Field      | Type   | Notes                                          |
| ---------- | ------ | ---------------------------------------------- |
| `matchid`  | string | mge_logs' match ID: 1–64 of `A-Z a-z 0-9 _ -` |
| `log`      | string | The log file, at most 600 KB                   |
| `hostname` | string | Optional; shown on the log page                |

| Status | Body                                  | Meaning                                        |
| ------ | ------------------------------------- | ---------------------------------------------- |
| 200    | `{ "success": true, "url": "..." }`   | Stored, or already stored under this `matchid` |
| 400    | `{ "success": false, "error": "..." }` | Malformed request                              |
| 401    | `{ "success": false, "error": "..." }` | Missing or unknown key                         |
| 413    | `{ "success": false, "error": "..." }` | Log larger than 600 KB                         |
| 422    | `{ "success": false, "error": "..." }` | The log could not be parsed                    |
| 429    | `{ "success": false, "error": "..." }` | Too many uploads from this key                 |

mge_logs shows the `error` text of a 4xx reply to the players in chat.

### `GET /api/v1/logs/<id>`

A public summary of one log: map, arena, game mode, format, times, and each
player's SteamID, name, team, class, score and result. Other sites can use it
to describe a log they link to.

### `GET /<id>/raw`

The stored log as plain text.

### `GET /<id>/preview.png`

The log's image for link previews; see [Link previews](#link-previews).

### `GET /health`

`{ "ok": true }` when the site can read its database.

## Link previews

When a log page is shared in Discord, Slack, on social sites and so on, the
preview shows the result as its title, such as "SoldierBoy defeated QuickScout
20–5", and the format, game mode, map, arena, duration and date as its
description. Its image, at `/<id>/preview.png`, shows the score in the team
colours and the players with their classes, as the top of the log page does.
The match details are left to the description, which most apps print next to
the image. Other pages use `OG_IMAGE_URL`.

The image is drawn the first time it is asked for, in the site's own dark
colours whatever the [theme](#theming), and is the same for every visitor, so
its few words, such as "Aborted", are in English (your
[wording](#changing-the-wording) included). It is served with a day's
`Cache-Control`, so a CDN can keep it. Player names in Latin, Cyrillic, Greek,
Vietnamese, Japanese, Chinese, Korean and Thai script are drawn, as are most
symbols, emoji and the mathematical letters some names use. Right-to-left
scripts such as Arabic and Hebrew are not.


Set these as environment variables. When running from a checkout, Bun also
reads them from `.env`; see [`.env.example`](.env.example).

| Variable            | Default                         | Description                                                           |
| ------------------- | ------------------------------- | --------------------------------------------------------------------- |
| `PUBLIC_URL`        | (required)                      | Public base URL for log links and social previews                    |
| `UPLOAD_KEYS`       | (none)                          | Comma-separated `name:key` pairs; keys need at least 32 characters    |
| `DATABASE_PATH`     | `./data/logs.db`                | SQLite database file                                                  |
| `PRIVACY_DIR`       | `./privacy`                     | Your privacy policy, shown at `/privacy`; see [Privacy](#privacy)     |
| `PRIVACY_URL`       | (none)                          | Your privacy policy on another site, instead of `PRIVACY_DIR`         |
| `STRINGS_DIR`       | `./strings`                     | Your own wording for some of the site's text; see [Changing the wording](#changing-the-wording) |
| `THEME_DIR`         | `./theme`                       | Your own stylesheet, fonts and images; see [Theming](#theming)        |
| `UPLOAD_RATE_LIMIT` | `300`                           | Uploads per minute per key                                            |
| `SITE_NAME`         | `Summon Logs`                   | Name in the header and page titles                                    |
| `LOGO_URL`          | (none)                          | Image displayed beside the site name in the header                    |
| `FAVICON_URL`       | (none)                          | Browser tab icon                                                      |
| `OG_IMAGE_URL`      | (none)                          | Image for link previews of pages other than logs                      |
| `HOME_URL`          | (none)                          | Summon instance linked from the header                                 |
| `DISCORD_URL`       | (none)                          | Community Discord invite linked from the footer                        |
| `SOURCE_URL`        | this repository                 | Link to the source code in the footer; required by the AGPL, see below |
| `PORT`              | `3000`                          | Port of the production server                                         |
| `BODY_SIZE_LIMIT`   | `512K` (`1M` in the Docker image) | Largest request body; must allow a 600 KB log plus JSON escaping      |

Branding images can use absolute HTTP(S) URLs or paths starting with `/`.
Paths are resolved against `PUBLIC_URL`.

Each upload key has a name, which is stored with every log it uploads, so one
key per group of servers shows where a log came from and lets you revoke one
group's key without touching the others.

Behind a reverse proxy, also set adapter-node's `ORIGIN` (or
`PROTOCOL_HEADER` and `HOST_HEADER`) as described in the
[SvelteKit docs](https://svelte.dev/docs/kit/adapter-node#Environment-variables).

## Languages

The site is translated into the same languages as
[Summon](https://github.com/cometsmarsblackberry/summon): English, Spanish,
Filipino, Malay, Portuguese, Finnish, Swedish, Vietnamese, Japanese, Korean and
Thai. Visitors pick one from the menu in the footer, which is remembered in a
`lang` cookie; without one, the browser's `Accept-Language` decides. Dates and
numbers follow the chosen language.

The strings are in [`src/lib/i18n/locales/`](src/lib/i18n/locales/), one JSON
file per language. Every file must have the same keys and `{placeholders}` as
`en.json`; `bun test` checks this. Weapon names, class names, map names and
player names are not translated. The upload API's error messages stay in
English, because mge_logs shows them in game chat.

### Changing the wording

To word some of the text differently on your site without changing the
repository, put files in `STRINGS_DIR`, one per language and named like the
files in `src/lib/i18n/locales/`. Each holds only the strings to change, under
the same keys. For example, to describe your Summon instance in the header
link, `strings/en.json` could contain:

```json
{
  "nav": {
    "reserve_server": "Free TF2 servers"
  }
}
```

A language without a file keeps the site's own wording, so English text
doesn't replace other languages' translations; add `fi.json`, `ja.json` and so
on for those. A string must keep the original's `{placeholders}`, and a key
the site doesn't have stops it from starting, so a typo can't go unnoticed.
The files are read at startup; restart the site after changing them. In
Docker, mount the directory at `/app/strings`, e.g.
`-v ./strings:/app/strings:ro`.

## Theming

To restyle the site without changing the repository, put a `theme.css` in
`THEME_DIR`. Every page loads it after the site's own styles. Put the fonts and
images it uses in the same directory, in folders if you like, and refer to
them with relative URLs such as `url('fonts/inter.woff2')`. The site serves
the directory's `.css`, `.woff2`, `.woff`, `.ttf`, `.otf`, `.svg`, `.png`,
`.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.ico` and `.txt` files, up to
32 MB in all, and leaves out other files and hidden ones. They are served under
`/theme/<version>/`, where the version changes whenever a file does, so
browsers keep them until the theme changes.

The files are read at startup; restart the site after changing them. In
Docker, mount the directory at `/app/theme`, e.g.
`-v ./theme:/app/theme:ro`. Only the operator should be able to write to it.

With a theme, the site doesn't load its own web font, Inter for the site name
in the header, from Bunny Fonts. Put the fonts your theme uses in the
directory.

The site's own styles are all in
[cascade layers](https://developer.mozilla.org/en-US/docs/Web/CSS/@layer), so
any rule in `theme.css` that is not in a layer overrides them, whatever its
selector. Styles set on the elements themselves still win: the team colours
around the scores and player names on a log page, and the widths of table
columns and stat bars, need `!important` to change.

### Colours and fonts

Most colours come from these custom properties. Set them on `:root`:

| Property                 | Used for                                             |
| ------------------------ | ---------------------------------------------------- |
| `--color-surface-page`   | Page background                                      |
| `--color-surface-card`   | Boxes and tables                                     |
| `--color-surface-input`  | Buttons and highlighted rows                         |
| `--color-surface-hover`  | Hovered buttons, and grey labels                     |
| `--color-border-default` | Borders, and lines between rows                      |
| `--color-border-input`   | Borders of buttons                                   |
| `--color-text-heading`   | Headings, player names and scores                    |
| `--color-text-body`      | Text                                                 |
| `--color-text-label`     | Table headings, and the losing side's name and score |
| `--color-text-muted`     | Secondary text                                       |
| `--color-primary-ink`    | Hovered links, and focus outlines                    |
| `--font-sans`            | Text, apart from the site name                       |
| `--font-mono`            | Times and other monospaced text                      |

The site follows the visitor's light or dark system setting unless they pick
one with the button in the header, which sets `data-theme="light"` or
`data-theme="dark"` on `<html>`. Use
[`light-dark()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark)
for colours that differ between the two, as `src/app.css` does.

### Class names

These class names are meant for themes and are kept when the pages change.
Don't rely on the Tailwind classes beside them, which change without notice.

| Class                                                   | Element                                                               |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| `site-header`, `site-header-content`                    | The header, and the block inside it as wide as the page               |
| `site-logo`, `site-title`                               | The `LOGO_URL` image and the `SITE_NAME`                              |
| `site-title-tld`                                        | The end of a `SITE_NAME` such as `logs.example.com`, from the last dot |
| `site-nav`, `site-home-link`, `site-theme-toggle`       | The header's links, its `HOME_URL` link, and the light or dark button |
| `site-main`                                             | Everything between the header and the footer                          |
| `site-footer`, `site-footer-content`                    | The footer, and the block inside it as wide as the page               |
| `site-footer-links`, `site-language`, `language-select` | The footer's links, and the language form and its menu                |
| `site-credits`                                          | The credits under the footer's links                                  |
| `log-list`, `log-filter`                                | The list of logs, and the player it is filtered by                    |
| `log-page`, `log-section`                               | A log page, and its Kill Events and Chat Log sections                 |
| `privacy-page`, `policy`                                | The privacy page, and the policy from `PRIVACY_DIR`                   |
| `error-page`                                            | The page shown for an error, such as a log that doesn't exist         |
| `card`                                                  | A box, such as the match result on a log page                         |
| `data-table`                                            | A table, with the box around it                                       |
| `paginator`                                             | The page buttons under a table                                        |
| `button`                                                | A button, or a link shown as one                                      |
| `badge`                                                 | A label, such as 1v1 or Aborted                                       |

For example, a theme with its own font, colours, and tables without a box
around them:

```css
@font-face {
  font-family: 'Inter';
  font-weight: 400 700;
  font-display: swap;
  src: url('fonts/InterVariable.woff2') format('woff2');
}

:root {
  --font-sans: Inter, sans-serif;
  --color-surface-page: light-dark(#f3f6f8, #000000);
  --color-primary-ink: light-dark(#0284c7, #38bdf8);
}

.site-title {
  font-family: inherit;
  font-weight: 700;
}

.data-table {
  background: none;
  border-width: 0 0 1px;
  border-radius: 0;
}
```

## Development

Requires [Bun](https://bun.com).

```bash
bun install            # includes about 230 MB of fonts for the preview images
cp .env.example .env   # then set UPLOAD_KEYS
bun run dev            # http://localhost:5173
bun test
bun run check          # svelte-check and TypeScript
```

[GitHub Actions](.github/workflows/ci.yml) runs the checks and tests on pull
requests and pushes to `main`, builds the Docker image, and verifies that the
running container passes its `/health` check. You can also run it manually
from the Actions tab.

To try the page with real-looking data, post logs from the parser's
[`docs/example-logs`](https://github.com/mgetf/mge-logs-parser/tree/master/docs/example-logs)
to the upload endpoint.

## Deployment

After a successful push or manual workflow run on `main`, GitHub Actions
publishes the tested image to GitHub Container Registry. Use `latest` for
the most recent build or `sha-<full commit SHA>` to select a specific commit.
Pull requests only run checks.

```bash
docker pull ghcr.io/cometsmarsblackberry/summon-logs:latest
docker run -d -p 3000:3000 -v summon-logs-data:/data \
  -e PUBLIC_URL=https://logs.example.com \
  -e UPLOAD_KEYS="servers:$(openssl rand -hex 32)" \
  ghcr.io/cometsmarsblackberry/summon-logs:latest
```

To build locally, run `docker build -t summon-logs .` and use `summon-logs`
as the image in the run command.

The database is a single SQLite file in `/data`; back up that volume.

## Privacy

Logs are public, so two things are taken out of a log before it is parsed or
stored:

- IP addresses. TF2 logs a player's IP address when they connect, and such a
  line can end up in a duel's log. Every `connected, address "..."` value is
  replaced with `redacted`.
- Chat. mge_logs puts a duel player's `say` and `say_team` lines into the
  duel's log. These lines are dropped, so chat appears neither on the log page
  nor in the raw log.

### Privacy policy page

The site has no privacy policy of its own, because what it should say depends
on who runs it. To publish yours, put it in `PRIVACY_DIR` as HTML fragments,
one file per language: `en.html`, and optionally `fi.html`, `ja.html` and so
on, named after the [language codes](src/lib/i18n/index.ts). The site then
links "Privacy" from the footer and shows the policy at `/privacy` under a
translated "Privacy policy" heading, in the visitor's language or else in
English with a note saying so.

A fragment holds the policy's body only: `<h2>`, `<h3>`, `<p>`, lists, links
and tables, without `<html>` or `<body>`. It is inserted as is, so only the
operator should be able to write to the directory. The files are read at
startup; restart the site after changing them. In Docker, mount the directory
at `/app/privacy`, e.g. `-v ./privacy:/app/privacy:ro`.

If your policy is on another site, such as the main site of the community the
logs belong to, set `PRIVACY_URL` to it instead. The footer's "Privacy" link
then goes there, and `/privacy` redirects to it. The site won't start with a
policy in both places.

Things the policy may want to cover: the player names and Steam IDs in public
logs and on each player's page, that IP addresses and chat are removed, how
long logs are kept and how to ask for one to be removed, the `lang` cookie, the
light or dark mode choice kept in the browser's local storage, and, unless you
use a [theme](#theming), the web font loaded from [Bunny Fonts](https://fonts.bunny.net).

## Credits

- The log page, the log list, their UI components and helpers, the upload
  endpoint and the storage code are adapted from mge.tf's
  [website-next](https://github.com/mgetf/website-next), Copyright (C) 2026
  mge.tf contributors, under AGPL-3.0-or-later. Each of those files says where
  it came from and whether it was changed.
- `src/lib/server/parsers/mge/` and `tests/fixtures/mge/` are from
  [mge-logs-parser](https://github.com/mgetf/mge-logs-parser), Copyright (c)
  2026 mgetf, under the MIT License ([`licenses/mge-logs-parser.txt`](licenses/mge-logs-parser.txt)).
  The parser is changed to also read class changes during a duel; its files say
  what changed.
- The class icons in `src/lib/assets/icons/tf/` come from website-next. Team
  Fortress 2 and its artwork belong to Valve.
- The preview images are drawn with Inter, Copyright (c) 2016 The Inter
  Project Authors, and Noto Sans JP, SC, KR, Thai, Math, Symbols, Symbols 2
  and Noto Emoji, Copyright Google, under the SIL Open Font License 1.1,
  from [Fontsource](https://fontsource.org). The Docker image carries each
  font's licence in `node_modules/@fontsource/<font>/LICENSE`.

## License

Copyright (C) 2026 cometsmarsblackberry. Portions copyright (C) 2026 mge.tf
contributors.

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option) any
later version. See [LICENSE](LICENSE).

If you run a modified version of this site for other people, the AGPL requires
you to offer them its source code. Point `SOURCE_URL` at your version's source.
