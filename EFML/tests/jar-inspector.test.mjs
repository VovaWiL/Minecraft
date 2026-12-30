import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../efml.js", import.meta.url), "utf8");
const start = source.indexOf("const decoder=");
const end = source.indexOf("\nfunction el(", start);
assert.ok(start >= 0 && end > start, "could not isolate the JAR inspector");
const inspectorSource = source.slice(start, end);
const inspect = new Function("window", inspectorSource + "\nreturn inspect;")({});

function crc32() { return 0; }
function makeZip(files) {
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const n = enc.encode(name);
    const d = enc.encode(content);
    const local = new Uint8Array(30 + n.length + d.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc32(), true);
    lv.setUint32(18, d.length, true);
    lv.setUint32(22, d.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    local.set(d, 30 + n.length);
    locals.push(local);

    const central = new Uint8Array(46 + n.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc32(), true);
    cv.setUint32(20, d.length, true);
    cv.setUint32(24, d.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    central.set(n, 46);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((sum, item) => sum + item.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...locals, ...centrals, end]);
}

test("inspects Forge mcmod.info, class files, assets and coremod markers", async () => {
  const jar = makeZip({
    "mcmod.info": JSON.stringify([{ modid: "examplemod", name: "Example Mod", version: "1.0" }]),
    "META-INF/MANIFEST.MF": "Manifest-Version: 1.0\nFMLCorePlugin: example.CorePlugin\n",
    "example/Example.class": "bytecode",
    "assets/examplemod/textures/item/example.png": "png"
  });
  const result = await inspect(jar);
  assert.equal(result.kind, "Forge/FML mod (Java bytecode)");
  assert.equal(result.mods[0].modid, "examplemod");
  assert.equal(result.classes, 1);
  assert.equal(result.assets, 1);
  assert.ok(result.flags.includes("Coremod"));
  assert.equal(result.entrypoints.corePlugin, "example.CorePlugin");
});

test("reads modern Forge mods.toml metadata", async () => {
  const jar = makeZip({
    "META-INF/mods.toml": 'modLoader="javafml"\n[[mods]]\nmodId="sample"\ndisplayName="Sample Mod"\nversion="2.0"\n[[dependencies.sample]]\nmodId="library"\nmandatory=true\nversionRange="[1,2)"\nside="BOTH"\n'
  });
  const result = await inspect(jar);
  assert.equal(result.mods[0].modid, "sample");
  assert.equal(result.mods[0].name, "Sample Mod");
  assert.equal(result.mods[0].version, "2.0");\n  assert.equal(result.dependencies[0].dependency, "library");\n  assert.equal(result.dependencies[0].side, "BOTH");
});

test("rejects malformed archives", async () => {
  await assert.rejects(() => inspect(new Blob(["not a zip"])), /Повреждённый или неподдерживаемый JAR/);
});
