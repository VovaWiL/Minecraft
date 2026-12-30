# EFML — Eaglercraft Mod Loader

EFML is a browser-side manager for Eaglercraft clients and EaglerForge JavaScript mods.

## What works

- Stores uploaded EaglerForge-compatible `.js` mods in the browser's IndexedDB.
- Transfers those mods into an imported EaglerForge client using its `addFileMod` / `getMods` / `getMod` / `removeMod` API.
- Includes a small test mod that prints a chat message when the ModAPI `load` event fires.
- Reloads the imported client after installing mods so the EaglerForge mod loader can load them on startup.
- Keeps the original client available as a fallback.
- Inspects JAR metadata, entry points, class packages, resource paths, and compatibility flags; reports can be downloaded as JSON.\n- Generates a starter EaglerForge JavaScript porting template from a JAR analysis (not an automatic conversion).\n- Stores Forge `.jar` files as archives for reference.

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


## Compatibility strategy (EFML roadmap)

EFML deliberately separates the game runtime from mod formats. A mod archive is not executable merely because it has a `.jar` extension.

### Runtime backends

| Backend | Intended content | Notes |
| --- | --- | --- |
| EaglercraftX 1.8 + EaglerForge Injector | EaglerForge JavaScript mods | Current target. Uses the ModAPI and its IndexedDB mod loader. |
| EaglercraftX + EaglerFabric injector | Mods written for that injector's API | A separate injector/API; do not assume EaglerForge mods are binary-compatible. |
| Newer Eaglercraft Zeus runtime | Zeus Lua mods and supported WebAssembly mods | Separate game/runtime line; not a drop-in replacement for the existing 1.8 client. |
| Build-time Fabric modpack pipeline | Fabric mods built for the exact target Minecraft version | Mods are applied before the browser client is compiled. This is not live Forge JAR loading. |

### JAR inspection

EFML inspects archive metadata such as `mcmod.info`, `fabric.mod.json`, Forge `mods.toml`, manifest entries, class files, assets, coremod markers, access transformers and Mixin configuration. This helps identify what a mod expects; it does not prove that the mod can run in Eaglercraft.

### What can realistically be supported

1. **Direct support:** EaglerForge JavaScript mods in an Injector-processed client.
2. **Compatibility adapters:** selected JavaScript mod APIs can be mapped to EFML/ModAPI when their behavior exists in the browser client.
3. **Porting:** a Java Forge mod can be recreated as a JavaScript ModAPI mod, or as a Fabric mod for a compatible Eaglercraft build, when its features and assets can be mapped.
4. **Build-time integration:** compatible Fabric mods may be integrated into a separately compiled Eaglercraft client if the exact game version and build pipeline support them.
5. **Not a realistic drop-in feature:** arbitrary Forge 1.8.9 JARs, FML coremods, ASM transformers, Java reflection assumptions, native libraries and server-side Forge code cannot be made universally compatible by a browser-side loader.

### Recommended conversion pipeline

1. Inspect the JAR and list metadata, dependencies, entry points, assets, mixins and coremod hooks.
2. Classify each dependency as available, replaceable, or unsupported in the target client.
3. Extract textures, models, sounds, language files and other assets where licensing permits.
4. Port the mod's behavior to the target API, replacing Forge events, registries, rendering hooks and networking with supported ModAPI/Zeus equivalents.
5. Run a small compatibility test client and verify the feature in-game before marking the mod as supported.

### Research references

- [EaglerForge ModAPI](https://eaglerforge.github.io/apidocs/)
- [EaglerForge mod installation guide](https://eaglerforge.github.io/guide/how-to-install-mods.html)
- [EaglerForge Injector source and architecture](https://github.com/eaglerforge/EaglerForgeInjector)
- [EaglerFabric injector](https://github.com/eaglerfabric/EaglerFabric)
- [Eaglercraft modding / Zeus documentation](https://eaglercraft.com/docs/modding)
- [Eaglercraft 26.2 build-time Fabric mod loader example](https://github.com/omigabeta/eagler-modloader-26.2)

\n\n## Porting a JAR\n\nSee [PORTING.md](./PORTING.md) for the analyzer report fields, compatibility classification, ModAPI starter example, and a practical porting/testing workflow.\n