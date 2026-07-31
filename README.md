# Kelivo Chat History Manager

A local-first web tool to **browse, organize, and round-trip** chat backups from the [Kelivo](https://github.com/) chat client. Pure frontend, zero backend: all data stays in your browser's IndexedDB — **nothing is uploaded to any server**.

> Live instance: https://km.iriz.top (data stays in each visitor's own browser)

## Features

- **Import** a Kelivo backup zip (or a bare `chats.json`) with a progress bar
- **Browse & search**: conversation list + chat bubble view, full-text search (titles + message content), filter by provider / model / date range / pinned
- **Organize**: rename, pin, and delete conversations; edit or delete individual messages; batch-delete messages; batch-export conversations
- **Stats dashboard**: conversations / messages / tokens / active days, 30-day message volume, top models and providers
- **Round-trip export**: produces a **complete Kelivo backup zip** (`chats.json` + `settings.json` + assets) that the Kelivo app's "restore backup" accepts, with zero field loss (guaranteed by tests)
- **Per-conversation export** as Markdown / JSON / HTML
- **Change summary**: a list of your edits shown before export

## Tech Stack

Vite · React 18 · TypeScript · Dexie (IndexedDB) · fflate · react-markdown · recharts · vitest

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 60+ tests incl. round-trip fidelity
npm run build    # outputs to dist/
```

## Deploy (Cloudflare Pages)

```bash
npm run build
npx wrangler pages deploy dist --project-name <name> --branch main
```

Fully static — no environment variables, no bindings. You can also upload `dist/` to any static host.

## Data Safety

- All data lives in the browser's IndexedDB; the server holds zero data
- Export a backup before clearing browser data
- Your original backup zip is the safest fallback — re-import it any time to restore
- `test/fixtures/sample-chats.json` is **sanitized synthetic test data** — it contains no real conversations

## Tests

Round-trip fidelity is the core promise: `npm test` covers parser validation, rebuild byte-fidelity (fixture + real backup), export-zip restorability, and how edits/deletes/renames affect exports. The real-backup round-trip test auto-runs when a local backup is present and otherwise skips.

## License

[MIT](LICENSE)
