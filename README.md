# ClaudeMind

A local, animated view of what Claude Code is doing in your project: which tools it calls and which files it touches.

## Replay your last session

```sh
npx github:manvendrasingh9299-del/claudemind
```

No setup: it reads the newest Claude Code transcript on your machine, plays it back, ends on a summary and saves a video. File names are hidden unless you turn them on. Only tool names, file names, timing and failures are read into the page. From a clone, use `npm run replay`.

## Live view

Requires Node.js 18 or later. There are no runtime dependencies.

```sh
git clone https://github.com/manvendrasingh9299-del/claudemind.git
cd claudemind
npm start
```

## Quick start

Requires Node.js 18 or later. There are no runtime dependencies.

```sh
git clone https://github.com/manvendrasingh9299-del/claudemind.git
cd claudemind
npm start
```


Open http://127.0.0.1:4174. A sample workflow plays until there is real activity.

## Connect Claude Code

Run `npm run hooks`, then merge the printed `hooks` entries into `~/.claude/settings.json` without replacing your other settings. Restart Claude Code.

## Using it

- Seven views: Neural, Orbit, Timeline, Flow, Clusters, Radial and Spikes.
- In Neural and Orbit, move the cursor toward an edge to rotate. Scroll to zoom in any view.
- Click a label to see details. Choose Project maps the files in a folder you pick.
- Keys: `1`–`7` switch views, `Space` pauses, `F` is full screen, `S` saves an image.

## Privacy

The bridge listens on loopback only. Prompt text, tool arguments and tool results are not kept. Live events stay in memory; session summaries are stored in your browser for 30 days by default and can be deleted from Session History. Project files are read in the browser and are not uploaded. ClaudeMind shows observable activity, not Claude's private reasoning.

## Development

`npm test` runs syntax checks, a UI wiring test and a server smoke test. Pushing to `main` deploys `public/` to GitHub Pages as a demo with sample data (enable Pages with source "GitHub Actions").

ClaudeMind is an independent project, not affiliated with Anthropic.

## License

MIT
