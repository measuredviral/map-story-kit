# Map Story Kit

`mapstory` → `src/cli.js` (commands, parallel rendering), `story.js` (reads and checks the story file), `geo.js` (map data), `draw.js` (one frame).

- To make a video, follow `.claude/skills/map-story/SKILL.md`.
- After changing `src/`: `npm test`, then look at `./mapstory sheet examples/chokepoints.json`.
- Keep the rule that a figure without a source is an error.
- `out/` and `stories/` are not in git.
