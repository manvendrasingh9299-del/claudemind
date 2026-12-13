# ClaudeMind

An immersive project observability interface concept. The central canvas renders a living, rotatable 3D-style graph of project modules with active, context, changed, and tool nodes. The side panels show the project tree, current work summary, and chronological event stream.

## Run

Open `index.html` in a browser. The graph is drawn on Canvas and needs no build step or dependencies.

## Live Claude Code integration

The current screen uses illustrative sample events. To make it reflect a real session, connect Claude Code lifecycle hooks and local file watching to an event service, then stream tool, file, and progress events into the UI. Claude Code does not expose private internal reasoning; show concise user-facing summaries and observable work instead.
