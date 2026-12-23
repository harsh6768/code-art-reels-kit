# Start from zero

This page is for a computer that has nothing installed yet. It takes about 15 minutes, plus the first render.

## 1. Install Node.js (this also gives you npm and npx)

Remotion runs on Node.js. You need version 18 or newer. Get the LTS version.

**Mac**
- Easiest: download the macOS installer from [nodejs.org](https://nodejs.org) and run it.
- Or, with Homebrew: `brew install node`

**Windows**
- Download the Windows installer from [nodejs.org](https://nodejs.org) and run it. Keep "Add to PATH" ticked.
- Or: `winget install OpenJS.NodeJS.LTS`

**Linux (Ubuntu/Debian)**
```
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt-get install -y nodejs
```

Close the terminal, open a new one, and check:
```
node -v    # v18 or higher
npm -v
```

## 2. Install git

- **Mac:** run `git --version`. If git is missing, macOS offers to install it. Say yes.
- **Windows:** download from [git-scm.com](https://git-scm.com), or `winget install Git.Git`
- **Linux:** `sudo apt-get install -y git`

## 3. Install an AI tool that can run commands (optional)

The skill works best with one, and Claude Code is used as the example here. You need a Claude subscription or an API key for it.
```
npm install -g @anthropic-ai/claude-code
claude
```
Cursor, GitHub Copilot (agent mode), Codex, Gemini CLI, Windsurf and OpenCode work too. See the table in the [README](../README.md#install).

You can skip this step and use the kit by hand. The commands are in step 6.

## 4. Get the kit and install Remotion

Remotion and everything else the kit needs are installed by `npm install`, at the exact version the examples were made with (Remotion 4.0.549). You don't install Remotion separately.

```
git clone https://github.com/harsh6768/code-art-reels-kit ~/.claude/skills/code-art-reel
cd ~/.claude/skills/code-art-reel
npm install
```
(For other AI tools, use `~/.agents/skills/code-art-reel` instead.)

The first render downloads Remotion's own headless Chrome (about 100 MB). You don't need Chrome, ffmpeg or Python on your computer.

## 5. Check that it works

Render one of the included Reels. It takes about 2 minutes:
```
npx remotion render src/index.ts Eyes out/eyes.mp4
npm run check -- out/eyes.mp4
```
Open `out/eyes.mp4`. It should match [examples/eyes/v5-final.mp4](../examples/eyes/v5-final.mp4), and the check should say no bad frames.

To watch and scrub every Reel live in your browser:
```
npm run studio
```

## 6. Make your own Reel

**With an AI tool:** open a new chat in agent mode and type:
```
/code-art-reel a lighthouse in a storm, line: "I'll keep the light on."
```
It shows you a plan first. Say "go", or ask for changes. The finished video lands in `out/`.

**By hand:**
1. Paste Prompt 1 from [PROMPTS.md](../PROMPTS.md) into any chatbot to plan the shots.
2. Copy the example closest to your idea, for example `src/reels/Solitude.tsx` to `src/reels/Lighthouse.tsx`, and rename the export.
3. Register it in `src/Root.tsx`, the same way as the others.
4. Paste Prompt 2 plus the plan into your chatbot, and put the scene code it writes into the new file.
5. Preview with `npm run studio`, then render:
   ```
   npx remotion render src/index.ts Lighthouse out/lighthouse.mp4
   npm run check -- out/lighthouse.mp4 --fix Lighthouse
   ```

## Starting a blank Remotion project instead

If you'd rather start with an empty Remotion project and copy in only the template:
```
npx create-video@latest
```
Pick the blank template. Then copy `src/template/` and one file from `src/reels/` into it, and register that composition in its `Root.tsx` at 1080x1920, 30 fps, 450 frames. The kit already contains all of this, so for most people step 4 is quicker.

## If something goes wrong

| Problem | Fix |
|---|---|
| `node: command not found` | Open a new terminal after installing Node. On Windows, restart. |
| `npm install` fails with EACCES on Mac or Linux | Don't use sudo with npm. Clone into a folder you own, such as your home folder. |
| The render hangs at "Getting composition" | The first run is downloading Chrome. Wait, and check your internet. |
| Fonts look plain | The fonts come from Google Fonts. Render once while online. |
| Black squares in the code panel | Run `npm run check -- out/x.mp4 --fix <Name>`. The kit renders on one thread to keep these rare. |
| Your own Chrome or Chromium should be used | Set `CODEART_CHROME=/path/to/chrome` before rendering. |
