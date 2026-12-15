# Doomsday Spoiler Shield

A browser extension that hides likely *Avengers: Doomsday* spoilers on YouTube and X. Spoiler text turns into redaction bars, spoiler images are blurred, and everything else is left alone. Click a covered item twice to show it.

## Install

1. Download this repository (**Code › Download ZIP**) and unzip it somewhere it can stay.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Press **Load unpacked** and choose the `extension` folder.

Other Chromium browsers work much the same way. No build step is needed.

## How it decides

- **Always covered:** posts and videos that mention the film, such as "Doomsday" or "Avengers".
- **Covered if they also sound like a spoiler:** broader words such as "Thor" or "Marvel", next to words like "dies", "cameo" or "ending".
- **Image only:** vague posts such as "that ending…" keep their text, but their image is blurred.

You can edit both word lists in the extension's popup, or switch to covering text only when it sounds like a spoiler.

## Optional image check

Keywords can't see what is in a picture. If you add your own [Anthropic API key](https://platform.claude.com/) in the popup and press **Save**, the extension tries the key once and tells you whether it works. Claude then checks the text and image of posts and uncovers the harmless ones. It is off by default.

When it is on, the text and images of checked posts are sent to Anthropic, including posts from private accounts you follow, and you pay for the usage. Your key is kept in the browser's extension storage and is sent only to Anthropic. With the check off, the extension sends nothing anywhere.

## What it does not cover

The video player and its end screen, the full-screen Shorts player, search suggestions, notifications, browser tab titles, and the phone apps. No filter catches everything.

## Development

The page code is in `extension/content.js` and `extension/rules.js`. Only the image check needs building, after a change to `src/background.js`:

```bash
npm install
npm run build
```

---

A fan project, not affiliated with or endorsed by Marvel or Disney.
