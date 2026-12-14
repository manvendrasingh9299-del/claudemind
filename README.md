# ClaudeMind

ClaudeMind is a local workbench for observing Claude Code activity. The neural operations view presents animated workflow filaments, live session signals, recent activity, and compact project telemetry. The filament map is illustrative; session data comes from real Claude Code hooks.

## Start the local bridge

Requires Node.js 18 or later. From this directory run:

```sh
npm start
```

Open [http://127.0.0.1:4174](http://127.0.0.1:4174). The bridge listens on loopback only and keeps the latest 250 events in memory. It does not persist event data.

## Connect Claude Code

1. Copy the hook entries from `claude-hooks.example.json` into the `hooks` object in your Claude Code user settings at `~/.claude/settings.json`. Merge them with existing settings; do not replace the whole file.
2. Replace `/ABSOLUTE/PATH/TO/ClaudeMind` in each command's `args` with the full path to this checkout.
3. Restart Claude Code or start a new session. Open ClaudeMind in the browser while the bridge is running.

The hooks run asynchronously so they do not block Claude Code. They observe session start/end, prompt submission (without its text), tool start/completion/failure, and turn completion. The bridge keeps only safe summaries, event type, tool name, file basename, session ID, and project path. Prompt text, tool arguments, and tool results are not sent to the browser or retained.

If the bridge is stopped, the hook sender quietly drops the event and Claude Code continues normally. The session panel will show the bridge as offline and reconnect automatically when it returns.

Claude Code hooks are documented in the [official hooks reference](https://code.claude.com/docs/en/hooks).

## Privacy and scope

The service accepts requests only over localhost and keeps event history in memory. The example file tree and 3D graph are illustrative until the real project graph is implemented. ClaudeMind surfaces observable work and user-facing event summaries; it does not expose Claude's private internal reasoning.
