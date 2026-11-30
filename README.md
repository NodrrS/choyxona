# choyxona 🫖

An 8-bit Uzbek teahouse in your terminal. Every Claude Code session you're running becomes a guest sitting on a *tapchan*, drinking tea under the domes of Samarkand.

A *choyxona* is a traditional Uzbek teahouse-restaurant: guests sit cross-legged on raised wooden platforms (*tapchans*) around a low table (*xontaxta*) loaded with plov, *non* and tea.

![choyxona screenshot](docs/screenshot.png)

*(Image mode with the optional Shinobi sprite pack. In the terminal, plov and tea steam, lanterns flicker, stars twinkle and waiters walk past the tables.)*

## What you see

- Turquoise domes, minarets and a tiled entrance arch (*peshtoq*) under a night sky with a crescent moon
- A wall of blue and white tiles with hanging lanterns, a copper samovar, a cauldron of plov and a clay *tandir* oven
- Six *tapchans* with carved railings and ikat-covered decks. Each has a red-clothed *xontaxta* set with a plate of plov, a teapot, a *piyola*, *non* and fruit
- One guest for each Claude Code session: samurai, shinobi and fighter characters if you install the sprite pack, or small built-in guests in *doppi* skullcaps and striped *chopon* robes

| Guest | State | Means |
|---|---|---|
| sitting at the xontaxta, plov and tea steaming | ● **ishlayapti** (working) | session active in the last 90 s |
| sitting at the xontaxta, food cooled down | ● **choy ichyapti** (drinking tea) | active in the last 15 min |
| walking past the tables like a waiter | ● **sayr qilyapti** (taking a stroll) | active in the last 6 h |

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

## Characters (optional sprite pack)

The detailed characters come from CraftPix's free **Shinobi** sprite pack. Its license doesn't allow redistributing the files, so the pack isn't in this repo; download it yourself:

1. Get the zip from [craftpix.net/freebies/free-shinobi-sprites-pixel-art](https://craftpix.net/freebies/free-shinobi-sprites-pixel-art/).
2. Install it:
   ```bash
   choyxona --install-sprites=~/Downloads/craftpix-net-453698-free-shinobi-sprites-pixel-art.zip
   ```
   This copies the Samurai, Shinobi and Fighter folders to `~/.choyxona/sprites`.

Without the pack, choyxona uses its built-in guests. Use `--classic` to show the built-in guests even when the pack is installed.

## Image mode (full sprite detail)

Normal terminal text can only show two pixels per character, so in macOS Terminal the characters are small:

![choyxona in half-block mode](docs/screenshot-blocks.png)

In **Ghostty, kitty, iTerm2 or WezTerm**, choyxona automatically sends each frame as a real image instead. The scene is drawn 6× larger and the characters keep their detail, like the screenshot at the top. To force a mode, use `--mode=kitty` (Ghostty, kitty), `--mode=iterm` (iTerm2, WezTerm) or `--mode=blocks`.

In Terminal.app you can get more detail by making the font smaller (⌘ −) with the window maximised.

## Options

| Flag | What it does |
|---|---|
| `--demo` | Show sample guests instead of your real sessions |
| `--hd` | Smooth full-colour mode instead of 8-bit |
| `--classic` | Built-in guests instead of the sprite pack |
| `--mode=blocks\|kitty\|iterm` | Force how frames are drawn (detected automatically) |
| `--scale=6` | Image mode only: image pixels per scene pixel |
| `--sprites=dir` | Load the sprite pack from another folder |
| `--install-sprites=pack.zip` | Unpack the sprite pack into `~/.choyxona/sprites` |
| `--png=file.png --size=124x37` | Save one frame as a PNG and exit (no terminal needed) |

## Tips

- Use a terminal with **truecolor** support: iTerm2, Ghostty, WezTerm, Kitty, Alacritty or the VS Code terminal. Recent versions of macOS Terminal also work.
- Make the window large, at least **120×35**. Bigger windows show longer names and leave more room for the scene.
- It resizes when you resize the window.

## 8-bit mode

By default everything is drawn with a 54-colour NES-style palette: the sky is dithered instead of a smooth gradient, animation steps at 6 frames a second like an old console, and text is in capitals. Run `choyxona --hd` for the smooth full-colour version (shown here with the built-in guests):

![choyxona in HD mode](docs/screenshot-hd.png)

## How it works

The terminal can't draw pixels, but every character cell can have a foreground and a background colour. The program draws the half-block character `▀`, so the foreground colour paints the top pixel and the background colour paints the bottom one. That makes each character cell two pixels tall.

The scene is drawn into a pixel buffer (sky, domes, tile patterns) about 12 times a second. The character sprites are decoded from PNG, cropped and scaled to fit, then drawn on top. In half-block mode the result is written with 24-bit ANSI colour codes. In image mode it's encoded as a PNG and sent with the kitty or iTerm2 graphics protocol, and text is drawn with a tiny built-in 3×5 pixel font. It's all in one file, [`choyxona.js`](choyxona.js).

## Uninstall

```bash
npm uninstall -g choyxona
```

## License

MIT for the code. The Shinobi sprite pack is © CraftPix and follows [their license](https://craftpix.net/file-licenses/); it's not included here.
