# choyxona 🫖

An 8-bit Uzbek teahouse in your terminal. Every Claude Code session you're running becomes a guest sitting on a *tapchan*, drinking tea under the domes of Samarkand.

![choyxona screenshot](docs/screenshot.png)

*(The screenshot shows a static frame. In the terminal, tea steams, stars twinkle and guests walk around.)*

## What you see

- Turquoise domes, minarets and a tiled entrance arch (*peshtoq*) under a night sky with a crescent moon
- A wall of blue and white tiles, a copper samovar and a cauldron of plov
- Six *tapchans* with ikat mattresses and low tables (*xontaxta*) set with a teapot, a *piyola*, a loaf of *non* and a pomegranate
- Guests in *doppi* skullcaps and striped *chopon* robes, one for each Claude Code session

| Guest | State | Means |
|---|---|---|
| sitting, teapot steaming | ● **ishlayapti** (working) | session active in the last 90 s |
| sitting | ● **choy ichyapti** (drinking tea) | active in the last 15 min |
| walking around | ● **sayr qilyapti** (taking a stroll) | active in the last 6 h |

It reads session files from `~/.claude/projects` (only file times and the project folder name) and checks for changes every 5 seconds. Nothing is sent anywhere.

## Install

You need [Node.js](https://nodejs.org) 16 or newer. There are no other dependencies.

```bash
npm install -g github:NodrrS/choyxona
```

Then, in any terminal:

```bash
choyxona
```

Press `q` to quit.

### Or run it without installing

```bash
npx github:NodrrS/choyxona
```

### Or from a clone

```bash
git clone https://github.com/NodrrS/choyxona.git
cd choyxona
npm link        # now `choyxona` works everywhere
```

## Options

| Flag | What it does |
|---|---|
| `--demo` | Show sample guests instead of your real sessions |
| `--hd` | Smooth full-colour mode instead of 8-bit |
| `--ppm=file.ppm --size=124x37` | Save one frame as an image and exit (no terminal needed) |

## Tips

- Use a terminal with **truecolor** support: iTerm2, Ghostty, WezTerm, Kitty, Alacritty or the VS Code terminal. Recent versions of macOS Terminal also work.
- Make the window large, at least **120×35**. Bigger windows show longer names and leave more room for the scene.
- It resizes when you resize the window.

## 8-bit mode

By default everything is drawn with a 54-colour NES-style palette: the sky is dithered instead of a smooth gradient, animation steps at 6 frames a second like an old console, and text is in capitals. Run `choyxona --hd` for the smooth full-colour version:

![choyxona in HD mode](docs/screenshot-hd.png)

## How it works

The terminal can't draw pixels, but every character cell can have a foreground and a background colour. The program draws the half-block character `▀`, so the foreground colour paints the top pixel and the background colour paints the bottom one. That makes each character cell two pixels tall.

The scene is drawn into a pixel buffer (sky, domes, tile patterns, sprites) about 12 times a second and then written to the screen with 24-bit ANSI colour codes. It's all in one file, [`choyxona.js`](choyxona.js).

## Uninstall

```bash
npm uninstall -g choyxona
```

## License

MIT
