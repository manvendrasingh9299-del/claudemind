# ClaudeMind

ClaudeMind is a local workbench for observing Claude Code activity. Its interactive 3D graph is built from imports in the selected project and highlights files seen in live hook events. A node inspector, live activity feed, session signals, filterable project file list, and local session replay give the graph useful context.

## Start the local bridge

Requires Node.js 18 or later. Install the pinned dependencies, then start the local bridge:

```sh
npm install
npm start
```

Open [http://127.0.0.1:4174](http://127.0.0.1:4174). The bridge listens on loopback only and keeps the latest 250 events in memory. It does not persist event data.

## Select a project

Choose **Choose Project** in the app and pick a folder. ClaudeMind reads that selected directory in the browser, skips common dependency/build folders, and builds a file and import map for supported JavaScript, TypeScript, Python, Go, Rust, Java, PHP, Ruby, Vue, and Svelte files. The graph caps the scan at 1,500 files and shows an accessible, filterable file list as a 2D alternative.

The browser remembers the selected folder handle in IndexedDB. It asks for folder access again if the browser permission expires. Browsers without the File System Access API can use the directory upload picker; that fallback must be selected again after a reload.

Git branch information comes from the selected folder's .git/HEAD file. Working tree counts compare file sizes and modification times to the Git index. They are a local summary and may differ from git status for staged changes or ignored files.

## Connect Claude Code

1. Copy the hook entries from `claude-hooks.example.json` into the `hooks` object in your Claude Code user settings at `~/.claude/settings.json`. Merge them with existing settings; do not replace the whole file.
2. Replace `/ABSOLUTE/PATH/TO/ClaudeMind` in each command's `args` with the full path to this checkout.
3. Restart Claude Code or start a new session. Open ClaudeMind in the browser while the bridge is running.

The hooks run asynchronously so they do not block Claude Code. They observe session start/end, prompt submission (without its text), tool start/completion/failure, and turn completion. The bridge keeps only safe summaries, event type, tool name, file basename, session ID, and project path. Prompt text, tool arguments, and tool results are not sent to the browser or retained.

The project picker and hook events can be used independently. The 3D force graph maps detected source imports, colors clusters by folder, and highlights files seen in hook activity. Drag to rotate, scroll to zoom, select a node to inspect its imports, and use the filterable project file map as a keyboard-accessible alternative. Reduced-motion preferences disable the graph's moving particles and ambient rotation. Very large import maps keep the graph readable by limiting particles.

The visualization uses [3d-force-graph](https://github.com/vasturiano/3d-force-graph), an MIT-licensed open-source library. Its browser bundle is served from the local installation, so the visualization does not depend on a third-party CDN. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and license details.

If the bridge is stopped, the hook sender quietly drops the event and Claude Code continues normally. The session panel will show the bridge as offline and reconnect automatically when it returns.

Claude Code hooks are documented in the [official hooks reference](https://code.claude.com/docs/en/hooks).

## Session history and privacy

Session summaries are stored in this browser's IndexedDB, with 30-day retention by default. Change retention or delete all saved sessions from **Session History**. Each session keeps up to 5,000 minimized events. The server's live event buffer remains in memory and clears when the bridge restarts.

The service accepts requests only over localhost. Project files are read only from the folder selected in the browser and are not uploaded to a remote service. ClaudeMind surfaces observable work and user-facing event summaries; it does not expose Claude's private internal reasoning.
