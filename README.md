# Map Story Kit

Write a story as a short text file. Get an animated map video: camera moves, routes, pins, highlighted countries, numbers, bars and subtitles.

Every scene that shows a figure must name its source. The kit refuses to render without it.

## Install

You need Node.js 20+ and [ffmpeg](https://ffmpeg.org/download.html). macOS and Linux; on Windows use WSL.

```sh
./setup.sh
```

## Use with Claude Code

Open this folder in Claude Code and write:

> Make a one-minute map story that answers: why is so much oil shipped past Singapore?

Claude looks up the facts, writes the story file, checks how every scene looks and renders the video.

## Use by hand

```sh
./mapstory check  examples/chokepoints.json          # find mistakes, show scene times
./mapstory sheet  examples/chokepoints.json          # one picture with every scene
./mapstory render examples/chokepoints.json --draft  # quick preview
./mapstory render examples/chokepoints.json          # 1920x1080, 30 fps
./mapstory render examples/chokepoints.json --audio voice.mp3
```

Results go to `out/<story>/`: the video, `subtitles.srt`, `narration.txt` to record from, and `sources.txt` for your description. There is no built-in voice: record `narration.txt` yourself or use a voice you have the rights to.

## The story file

```json
{
  "places": { "Hormuz": [56.5, 26.55] },
  "scenes": [
    {
      "say": "At its narrowest it is 21 miles wide.",
      "heading": "Strait of Hormuz",
      "view": { "center": "Hormuz", "width_km": 620 },
      "highlight": ["Iran", "Oman"],
      "number": { "value": 21, "suffix": " mi", "label": "across at the narrowest point" },
      "source": "U.S. EIA, Today in Energy"
    }
  ]
}
```

Points are `[longitude, latitude]` or a name from `places`. Longitude comes first.

| Key | What it does |
|---|---|
| `say` | Narration. Shown as subtitles and sets the scene length |
| `seconds` | Fixed length, for example to match your voice recording |
| `view` | `"world"` or `{ "center", "width_km" }`. Left out: the camera stays |
| `heading` | Title at the top left |
| `highlight` | Countries to colour. `./mapstory countries ira` finds names |
| `labels` | `[{ "at", "text" }]`, plain text on the map |
| `pins` | Place names, or `[{ "at", "label", "side": "left" }]` |
| `lines` | `[{ "through": [points], "dashed": true }]`, routes that draw themselves |
| `number` | `{ "value", "from", "prefix", "suffix", "decimals", "label" }`, counts up |
| `bars` | `[{ "label", "value", "show" }]` |
| `source` | Required when the scene shows a figure |

Top level: `subtitles: false` hides subtitles, `wordsPerMinute` changes the pace (165).

## Limits

Borders are present-day and simplified ([Natural Earth](https://www.naturalearthdata.com), public domain, through [world-atlas](https://github.com/topojson/world-atlas)). Disputed borders follow Natural Earth's choices. Historical borders are not included. Routes are drawn by hand from your points, so call them approximate.

MIT licence. Font: Archivo (SIL Open Font License). Made by [Measured Viral](https://measuredviral.vercel.app).
