# Scrollback

Your TikTok year, wrapped. Drop in the data file TikTok gives you and swipe through what you watched, when you watched it and how long you were gone.

Your file is read inside the browser. It is never uploaded or saved.

## Get your TikTok file

1. In the TikTok app, open **Settings and privacy**, then **Account**, then **Download your data**.
2. Choose **All data** and the **JSON** format, then request it. It can take a few days.
3. Open Scrollback and choose the zip. There is no need to unzip it.

TikTok's file does not say how long each video was watched, so hours are estimated from the time between videos.

## Work on it

Plain HTML, CSS and JavaScript with no build step.

- `node serve.js` opens a local copy at http://localhost:4173
- `node test.js` runs the tests

A fan-made tool, not connected to TikTok or Spotify.
