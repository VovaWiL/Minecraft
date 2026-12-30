# EFML — Eaglercraft Mod Loader

EFML is a browser-side manager for Eaglercraft clients and EaglerForge JavaScript mods.

## What works

- Stores uploaded EaglerForge-compatible `.js` mods in the browser's IndexedDB.
- Transfers those mods into an imported EaglerForge client using its `addFileMod` / `getMods` / `getMod` / `removeMod` API.
- Includes a small test mod that prints a chat message when the ModAPI `load` event fires.
- Reloads the imported client after installing mods so the EaglerForge mod loader can load them on startup.
- Keeps the original client available as a fallback.
- Can inspect and store Forge `.jar` files as archives for reference.

## Important compatibility limits

EFML does **not** execute Java bytecode and does **not** turn normal Forge 1.8.9 `.jar` mods into browser mods. Eaglercraft runs a TeaVM-compiled JavaScript client with browser-specific rendering and input layers. A normal Forge mod expects the Java/Forge runtime and APIs, which are not present in the browser client.

For in-game mods, use JavaScript mods written for the EaglerForge ModAPI and an Eaglercraft build that has been processed by EaglerForge Injector.

## Preparing an EaglerForge client

1. Download an **unminified, unobfuscated, unsigned** EaglercraftX 1.8 offline HTML build from the [unminified build releases](https://github.com/Eaglercraft-Archive/unminified-eaglercraft-builds/releases/latest).
2. Open [EaglerForge Injector](https://eaglerforge.github.io/EaglerForgeInjector/).
3. Select the downloaded HTML file and run **Make modded client** with EaglerForge enabled.
4. Save the generated HTML file.
5. Open EFML, import that generated HTML under the EaglerForge client section, then choose **Launch imported client**.
6. Upload compatible `.js` mods in the JavaScript mods section. Restart the imported client after changing mods.

The injector documentation describes the ModAPI, hooks, exposed Minecraft classes, events, and mod-loading API:
https://eaglerforge.github.io/EaglerForgeInjector/docs/

## Security

A JavaScript mod executes code in the game page. Only import mods from sources you trust. A malicious mod can access data available to that page and make network requests.

## Troubleshooting

- If the JS mod section reports that `addFileMod` is missing, the imported HTML was not successfully processed by EaglerForge Injector, or it is not a compatible build.
- If a mod is saved but does not work, verify that it was written for the same EaglerForge ModAPI/client version. A Forge `.jar` is not a compatible substitute.
- If controls or pointer lock fail, test the client on the hosted EFML page after a hard refresh. Browser fullscreen and pointer lock are subject to browser permissions and user gestures.
- Use the **standard client** fallback if the imported client fails to start.

## Current limitation

The repository's bundled `client.html` remains the original client. EFML does not replace it automatically with an injector-generated build; the processed HTML must be imported by the user. This avoids silently replacing a working client with an unverified binary.
