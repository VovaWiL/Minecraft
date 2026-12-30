# EFML JAR porting workflow

This guide explains what EFML can infer from a Java archive and how to turn that information into a real EaglerForge mod.

## 1. Inspect before attempting a port

Upload a \`.jar\` in EFML. The analyzer reads ZIP metadata and reports:

- \`mcmod.info\`, Fabric metadata, Forge \`mods.toml\` / NeoForge metadata and manifest fields;
- Java class count and the largest class packages;
- assets under \`assets/\`, including a bounded list of paths and resource extensions;
- likely entry points such as \`Main-Class\`, \`FMLCorePlugin\`, and Fabric entrypoints;
- coremod, access-transformer, Mixin and Java service-provider markers.

The report is heuristic. It does not decompile Java bytecode, resolve the complete dependency graph, or prove runtime compatibility. A missing marker does not mean a mod is safe or portable.

Use **Download JSON report** to keep the analyzer output with the source archive.

## 2. Compatibility classification

| Finding | What it means | Porting effort |
| --- | --- | --- |
| Textures, language JSON, sounds, simple data files | Potentially reusable assets | Low to medium; paths and formats may need adaptation |
| Client-side HUD or keybind behavior | May map to ModAPI events and drawing methods | Medium; implement and test in-game |
| Client-side player/world logic | May map to exposed Minecraft classes and events | Medium to high; Java/TeaVM references differ |
| Forge registries, capabilities, event bus | No drop-in Forge runtime in Eaglercraft | High; rewrite against target API |
| FML coremod, ASM transformer, Mixin injection | Depends on changing compiled Java code | Usually very high; requires a supported build-time patch |
| Server-side Forge logic | Not a client-side mod | Requires a compatible server implementation |
| Native libraries or JVM-specific APIs | Not available in a browser sandbox | Usually unsupported |

## 3. Create a starting JavaScript mod

Use **Create JS porting template** on a JAR card. EFML adds a starter \`.js\` file to the JavaScript mod library. The template only verifies that ModAPI exists and prints a message. It does not reproduce the original mod.

The Injector ModAPI is available as \`globalThis.ModAPI\`. A minimal mod:

\`\`\`js
(function () {
  if (!globalThis.ModAPI) return;

  ModAPI.addEventListener("load", function () {
    ModAPI.displayToChat("My ported mod loaded");
  });
})();
\`\`\`

Useful documented concepts:

- \`ModAPI.addEventListener("load", callback)\` and other game events;
- \`ModAPI.require("player")\`, \`ModAPI.require("world")\`, and \`ModAPI.require("network")\` for optional data modules;
- \`ModAPI.hooks.methods\` for carefully chosen method hooks;
- \`ModAPI.util.str(text)\` when passing Java strings into Java methods;
- \`getRef()\` when an API expects the underlying Java object rather than a ModAPI proxy.

Read the exact API documentation for the target Injector/client version before using a method. ModAPI is not the same as Forge's event bus.

## 4. Test and package

1. Work on a copy of the source JAR; never execute unknown Java archives in the browser.
2. Identify the original mod's actual client-side features and their Forge entry points.
3. Reimplement one feature at a time in JavaScript.
4. Test on an Injector-processed EaglercraftX build matching the target version.
5. Check browser console errors, in-game behavior, reload behavior, and multiplayer behavior where relevant.
6. Only mark a port compatible after testing it in the real client.

## 5. Security and limits

JavaScript mods execute with the privileges of the game page. A malicious mod can inspect page-accessible data and make network requests. Import only trusted mods.

EFML intentionally does not evaluate Java bytecode. Arbitrary Forge JAR execution would require a compatible JVM/Forge runtime or a full build-time port of the relevant APIs and transformers; a file picker and a browser-side loader cannot supply that runtime.
