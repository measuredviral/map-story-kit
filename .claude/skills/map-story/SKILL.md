---
name: map-story
description: Make an animated map video from a question or topic with this kit. Use when the user asks for a map video, map story, route animation or explainer on a map.
---

# Map story

1. **Pick the question.** Finish two sentences and show them to the user: "People are already asking…" and "After this video they never have to look it up again." If either is weak, suggest a better angle.
2. **Collect facts first.** Look every figure up in a primary source (statistics office, agency, UN body). Note publisher, edition and period. If you cannot find a source, leave the figure out. Never fill a gap from memory.
3. **Write `stories/<name>.json`.** Read the table in `README.md` and `examples/chokepoints.json`.
   - 6 to 9 scenes a minute, one idea each. Short spoken sentences.
   - Scene 1 shows the question. The answer comes near the end.
   - Coordinates are `[longitude, latitude]`. Straits need `width_km` of about 300 to 2000, countries 1500 to 5000, continents 9000 to 18000.
   - Routes must stay on water or land as they do in reality: add points around capes.
   - In disputed or sensitive topics, say who claims what.
4. **Check and look.** Run `./mapstory check <file>` and then `./mapstory sheet <file>`. Open `sheet.png` and fix labels that are covered by the card, heading or subtitles, and routes that cross land. Repeat until every scene is clean.
5. **Render** with `--draft`, then without it. Tell the user where the video is, list the sources, and name anything you were unsure about.
