/* EFML browser-side mod library. Forge Java bytecode is inspected and stored, not executed. */
(() => {
"use strict";
const decoder=new TextDecoder(), max=64*1024*1024, DB="efml-mod-library", STORE="mods", CLIENTS="clients", JSMODS="jsmods";
const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
function openDB(){return new Promise((ok,no)=>{const q=indexedDB.open(DB,3);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE,{keyPath:"id"});if(!q.result.objectStoreNames.contains(CLIENTS))q.result.createObjectStore(CLIENTS,{keyPath:"id"});if(!q.result.objectStoreNames.contains(JSMODS))q.result.createObjectStore(JSMODS,{keyPath:"id"});};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});}
async function dbop(mode,fn,store=STORE){const db=await openDB();return new Promise((ok,no)=>{const tx=db.transaction(store,mode),s=tx.objectStore(store);let result;try{result=fn(s);}catch(e){no(e);return;}tx.oncomplete=()=>{db.close();ok(result?.result);};tx.onerror=()=>{db.close();no(tx.error);};});}
async function allMods(store=STORE){const db=await openDB();return new Promise((ok,no)=>{const q=db.transaction(store).objectStore(store).getAll();q.onsuccess=()=>{db.close();ok(q.result||[])};q.onerror=()=>{db.close();no(q.error)}});}
async function inspect(file){
 if(file.size>max)throw Error("JAR больше 64 МБ");
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);let e=-1;
 for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(p+22<=b.length&&u32(v,p)===0x06054b50&&p+22+u16(v,p+20)===b.length){e=p;break;}
 if(e<0||u16(v,e+4)||u16(v,e+6)||u16(v,e+8)!==u16(v,e+10))throw Error("Повреждённый или неподдерживаемый JAR");
 const count=u16(v,e+10),end=u32(v,e+12)+u32(v,e+16),entries=new Map();if(end>e)throw Error("Повреждённый каталог ZIP");
 let p=u32(v,e+16);
 for(let i=0;i<count;i++){if(p+46>end||u32(v,p)!==0x02014b50)throw Error("Повреждённая запись ZIP");const nl=u16(v,p+28),xl=u16(v,p+30),cl=u16(v,p+32);if(p+46+nl+xl+cl>end)throw Error("Неверная длина ZIP");const name=decoder.decode(b.subarray(p+46,p+46+nl));entries.set(name,{method:u16(v,p+10),flags:u16(v,p+8),compressed:u32(v,p+20),size:u32(v,p+24),offset:u32(v,p+42)});p+=46+nl+xl+cl;}
 async function read(a){if(a.size>max||(a.flags&1))throw Error("Слишком большой или зашифрованный файл");const p=a.offset;if(p+30>b.length||u32(v,p)!==0x04034b50)throw Error("Повреждённый ZIP");const start=p+30+u16(v,p+26)+u16(v,p+28),stop=start+a.compressed;if(stop>b.length)throw Error("Файл обрезан");const data=b.slice(start,stop);if(a.method===0)return data;if(a.method!==8||!window.DecompressionStream)throw Error("Нет поддержки распаковки ZIP");const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(),chunks=[];let size=0;try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>a.size||size>max)throw Error("Превышен размер распаковки");chunks.push(x.value);}}finally{reader.releaseLock();}if(size!==a.size)throw Error("Неверный размер распаковки");const out=new Uint8Array(size);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;}
 const meta=entries.get("mcmod.info"),fabricMeta=entries.get("fabric.mod.json"),forgeMeta=entries.get("META-INF/mods.toml")||entries.get("META-INF/neoforge.mods.toml"),manifestEntry=entries.get("META-INF/MANIFEST.MF");
 let mods=[],manifest="",fabric=null,forgeToml="";
 if(meta){const m=JSON.parse(decoder.decode(await read(meta)));mods=Array.isArray(m)?m:Array.isArray(m.modList)?m.modList:[];}
 if(manifestEntry)manifest=decoder.decode(await read(manifestEntry));
 if(fabricMeta){try{fabric=JSON.parse(decoder.decode(await read(fabricMeta)));}catch(_){}}
 if(forgeMeta)forgeToml=decoder.decode(await read(forgeMeta));
 const names=[...entries.keys()],classes=names.filter(x=>x.endsWith(".class")).length;
 const kind=fabricMeta?"Fabric mod (не совместим с Forge без портирования)":(meta||forgeMeta?"Forge/FML mod (Java bytecode)": "Java archive — формат мода не подтверждён");
 const flags=[];
 if(/FMLCorePlugin/i.test(manifest))flags.push("Coremod");
 if(/FMLAT:/i.test(manifest)||names.some(x=>/\.cfg$/i.test(x)&&x.toLowerCase().includes("at")))flags.push("Access Transformer");
 if(names.some(x=>/mixins.*\.json$/i.test(x)))flags.push("Mixin config");
 if(names.some(x=>x.startsWith("META-INF/services/")))flags.push("Java Service Provider");
 const tomlMods=forgeToml.split("[[mods]]").slice(1).map((section)=>{const value=(key)=>{const line=section.split("\n").find(x=>x.includes("=")&&x.slice(0,x.indexOf("=")).trim()===key);if(!line)return "";const raw=line.slice(line.indexOf("=")+1).trim();return raw.startsWith('"')||raw.startsWith("'")?raw.slice(1,-1):raw;};return {modid:value("modId"),name:value("displayName")||value("modId"),version:value("version")};}).filter(x=>x.modid||x.name);
 const detected=fabric?[{name:fabric.name||fabric.id||"Fabric mod",modid:fabric.id||"",version:fabric.version||"unknown"}]:(tomlMods.length?tomlMods:mods);
 const tomlDependencies=forgeToml.split("[[dependencies.").slice(1).map((section)=>{const end=section.indexOf("]]");if(end<0)return null;const modid=section.slice(0,end).trim();const body=section.slice(end+2);const value=(key)=>{const line=body.split("\\n").find(x=>x.includes("=")&&x.slice(0,x.indexOf("=")).trim()===key);if(!line)return "";const raw=line.slice(line.indexOf("=")+1).trim();return raw.startsWith('"')||raw.startsWith("'")?raw.slice(1,-1):raw;};return {modid,dependency:value("modId"),versionRange:value("versionRange"),mandatory:value("mandatory"),side:value("side"),ordering:value("ordering")};}).filter(Boolean);
 const manifestValue=(key)=>{const m=manifest.match(new RegExp("^"+key+"\\s*:\\s*(.+)$","im"));return m?m[1].trim():null;};
 const entrypoints={mainClass:manifestValue("Main-Class"),corePlugin:manifestValue("FMLCorePlugin"),tweakClass:manifestValue("TweakClass"),fabricEntrypoints:fabric?.entrypoints||null};
 const packages={};for(const name of names){if(!name.endsWith(".class"))continue;const pkg=name.slice(0,name.lastIndexOf("/")).replaceAll("/",".");if(pkg)packages[pkg]=(packages[pkg]||0)+1;}
 const assetFiles=names.filter(x=>x.startsWith("assets/")&&!x.endsWith("/"));
 const mixinFiles=names.filter(x=>/^.*mixins.*\\.json$/i.test(x));
 const resourceTypes={};for(const name of assetFiles){const ext=(name.split(".").pop()||"unknown").toLowerCase();resourceTypes[ext]=(resourceTypes[ext]||0)+1;}
 return {mods:detected,kind,flags,classes,assets:assetFiles.length,assetFiles:assetFiles.slice(0,250),resourceTypes,packages:Object.entries(packages).sort((a,b)=>b[1]-a[1]).slice(0,30),entrypoints,mixinFiles,dependencies:fabric?.depends||(tomlDependencies.length?tomlDependencies:null),forgeToml:forgeToml.slice(0,1200),manifest:manifest.slice(0,1200)};
}
function el(tag,props={},parent){const n=document.createElement(tag);Object.assign(n,props);if(parent)parent.append(n);return n;}
function init(){
 const style=el("style");style.textContent="#efml-brand{position:fixed;left:12px;bottom:9px;z-index:9998;color:#fff;background:#111c;padding:6px 10px;border:1px solid #777;border-radius:4px;font:12px Arial;pointer-events:none}#efml-open{position:fixed;right:12px;top:12px;z-index:9998;padding:9px 16px;background:#222;color:#fff;border:1px solid #aaa;border-radius:5px;cursor:pointer}#efml-panel{position:fixed;inset:0;z-index:99999;background:#171717;color:#eee;padding:28px;overflow:auto;font:15px Arial}#efml-panel button,#efml-panel input{margin:8px;padding:8px}#efml-panel .efml-card{border:1px solid #555;padding:12px;margin:10px 0;max-width:700px}#efml-panel small{color:#aaa}";document.head.append(style);
 const brand=el("div",{id:"efml-brand",textContent:"Eaglercraft Forge Mod Loader (EFML)"},document.body);
 const button=el("button",{id:"efml-open",textContent:"EFML"},document.body);
 const panel=el("section",{id:"efml-panel",hidden:true},document.body);
 el("h1",{textContent:"EFML — Eaglercraft Forge Mod Loader"},panel);
 el("p",{textContent:"Библиотека JAR-модов: добавляй файлы, смотри их состав и храни их в браузере."},panel);
 const input=el("input",{type:"file",accept:".jar,application/java-archive"},panel);
 const clientTitle=el("h2",{textContent:"EaglerForge — клиент с ModAPI"},panel);
 const clientInfo=el("p",{textContent:"Загрузи HTML-клиент, уже обработанный EaglerForge Injector. Он сохранится в браузере и будет запускаться вместо стандартного клиента."},panel);
 const injectorLink=el("a",{textContent:"Открыть EaglerForge Injector",href:"https://eaglerforge.github.io/EaglerForgeInjector/",target:"_blank",rel:"noopener noreferrer"},panel);
 const sourceLink=el("a",{textContent:"Скачать исходный unminified-клиент 1.8",href:"https://github.com/Eaglercraft-Archive/unminified-eaglercraft-builds/releases/latest",target:"_blank",rel:"noopener noreferrer"},panel);
 const steps=el("p",{textContent:"Порядок: скачай unminified HTML → открой Injector → загрузи файл → Make modded client → импортируй полученный HTML ниже → Запустить импортированный клиент."},panel);


 const modTitle=el("h2",{textContent:"JavaScript-моды EaglerForge"},panel);
 const modDescription=el("p",{textContent:"Загружай .js-моды, созданные для EaglerForge ModAPI. Они будут сохранены локально и переданы в обработанный клиент при запуске. Forge .jar здесь не исполняются."},panel);
 const sampleButton=el("button",{textContent:"Добавить тестовый мод"},panel);
 sampleButton.onclick=async()=>{const code='(function(){if(!globalThis.ModAPI){console.error("EFML test mod: ModAPI is missing");return;}ModAPI.addEventListener("load",function(){ModAPI.displayToChat({msg:"EFML: EaglerForge ModAPI работает!"});});})();';await dbop("readwrite",st=>st.put({id:"efml-test-mod",filename:"efml-test-mod.js",size:code.length,code,added:Date.now()}),JSMODS);jsStatus.textContent="Тестовый мод добавлен. Запусти обработанный EaglerForge-клиент.";await renderJsMods();};
 const jsInput=el("input",{type:"file",accept:".js,text/javascript"},panel);
 const jsStatus=el("p",{textContent:"JS-моды ещё не добавлены."},panel);
 const jsList=el("div",{},panel);
 async function renderJsMods(){
   jsList.replaceChildren();
   const mods=await allMods(JSMODS);
   if(!mods.length){el("p",{textContent:"Список пуст."},jsList);return;}
   for(const mod of mods){
     const card=el("div",{className:"efml-card"},jsList);
     el("strong",{textContent:mod.filename},card);
     el("div",{textContent:(mod.size/1024).toFixed(1)+" КБ · сохранён локально"},card);
     const del=el("button",{textContent:"Удалить"},card);
     del.onclick=async()=>{await dbop("readwrite",st=>st.delete(mod.id),JSMODS);await renderJsMods();jsStatus.textContent="Мод удалён из библиотеки. Перезапусти клиент, чтобы изменения вступили в силу.";};
   }
 }
 jsInput.onchange=async()=>{
   const file=jsInput.files?.[0];if(!file)return;
   try{
     if(!file.name.toLowerCase().endsWith(".js"))throw Error("Нужен файл .js");
     if(file.size>5*1024*1024)throw Error("JS-мод больше 5 МБ");
     const code=await file.text();
     if(!code.trim())throw Error("Файл пустой");
     const record={id:crypto.randomUUID(),filename:file.name,size:file.size,code,added:Date.now()};
     await dbop("readwrite",st=>st.put(record),JSMODS);
     jsStatus.textContent="Мод сохранён. Он будет установлен в EaglerForge-клиент при следующем запуске.";
     await renderJsMods();
   }catch(e){jsStatus.textContent="Ошибка: "+e.message;}
   jsInput.value="";
 };
 renderJsMods().catch(e=>jsStatus.textContent="Ошибка хранилища: "+e.message);

 const clientInput=el("input",{type:"file",accept:".html,.htm,text/html"},panel);
 const clientStatus=el("p",{textContent:"Совместимый клиент ещё не импортирован."},panel);
 const launch=el("button",{textContent:"Запустить импортированный клиент"},panel);
 const defaultLaunch=el("button",{textContent:"Вернуться к стандартному клиенту"},panel);
 let activeUrl=null;
 async function getClient(){const a=await allMods(CLIENTS);return a[0]||null;}
 async function applyClient(useImported){
   const frame=document.querySelector("iframe");if(!frame)return;
   if(activeUrl){URL.revokeObjectURL(activeUrl);activeUrl=null;}
   if(useImported){
     const item=await getClient();if(!item){clientStatus.textContent="Сначала импортируй обработанный HTML-клиент.";return;}
     const html=await item.blob.text();
     frame.onload=null;
     clientStatus.textContent="Запускаю импортированный EaglerForge-клиент: "+item.filename;
     frame.addEventListener("load",async function installLocalMods(){
       frame.removeEventListener("load",installLocalMods);
       clientStatus.textContent="Импортированный клиент запущен: "+item.filename;
       const mods=await allMods(JSMODS);if(!mods.length)return;
       const win=frame.contentWindow;
       let ready=false;
       for(let i=0;i<60;i++){try{if(typeof win.addFileMod==="function"){ready=true;break;}}catch(_){} await new Promise(r=>setTimeout(r,500));}
       if(!ready){jsStatus.textContent="Клиент запущен, но EaglerForge ModAPI/загрузчик не обнаружен. Проверь, что HTML действительно обработан Injector.";return;}
       try{
         let changed=false;for(const mod of mods){const current=await win.getMods();const index=current.indexOf(mod.filename);const oldCode=index>=0?await win.getMod(mod.filename):null;if(oldCode===mod.code)continue;if(index>=0)await win.removeMod(index);await win.addFileMod(mod.filename,mod.code);changed=true;}
         if(changed){jsStatus.textContent="Установлено/обновлено JS-модов: "+mods.length+". Перезагружаю игру…";frame.onload=null;frame.srcdoc=html;}else{jsStatus.textContent="JS-моды уже установлены и загружаются клиентом: "+mods.length+".";}
       }catch(e){jsStatus.textContent="Ошибка передачи модов в EaglerForge: "+e.message;}
     },{once:true});
     frame.srcdoc=html;
   }else{frame.onload=null;frame.src="./client.html";clientStatus.textContent="Запущен стандартный клиент. Для ModAPI нужен импортированный EaglerForge-клиент.";}
 }
 clientInput.onchange=async()=>{const file=clientInput.files?.[0];if(!file)return;if(file.size>100*1024*1024){clientStatus.textContent="Файл больше 100 МБ.";clientInput.value="";return;}if(!file.name.toLowerCase().endsWith(".html")&&!file.name.toLowerCase().endsWith(".htm")){clientStatus.textContent="Нужен HTML-файл клиента.";return;}clientStatus.textContent="Проверяю HTML-клиент…";try{const head=(await file.slice(0,2*1024*1024).text()).toLowerCase();if(!head.includes("<html")||(!head.includes("eaglercraft")&&!head.includes("teavm")&&!head.includes("minecraft"))){throw Error("Файл не похож на HTML-клиент Eaglercraft.");}const record={id:"active",filename:file.name,size:file.size,blob:file,added:Date.now()};await dbop("readwrite",s=>s.put(record),CLIENTS);clientStatus.textContent="Клиент сохранён ("+(file.size/1024/1024).toFixed(1)+" МБ). Можно запускать.";}catch(e){clientStatus.textContent="Ошибка импорта: "+e.message;}clientInput.value="";};
 launch.onclick=()=>applyClient(true).catch(e=>clientStatus.textContent="Не удалось запустить: "+e.message);
 defaultLaunch.onclick=()=>applyClient(false).catch(e=>clientStatus.textContent="Ошибка: "+e.message);
 getClient().then(c=>{if(c)clientStatus.textContent="Сохранён клиент: "+c.filename+" ("+(c.size/1024/1024).toFixed(1)+" МБ).";}).catch(e=>clientStatus.textContent="Хранилище клиента недоступно: "+e.message);

 const status=el("p",{textContent:"Выбери .jar файл для проверки и сохранения."},panel);
 const list=el("div",{},panel);
 const note=el("p",{innerText:"Важно: обычные Minecraft Forge .jar здесь не запускаются. Для моддинга нужен EaglerForge-клиент и JavaScript-моды под ModAPI. Загружай HTML только из доверенных источников: моды выполняют код в браузере."},panel);
 const close=el("button",{textContent:"Закрыть"},panel);
 async function render(){list.replaceChildren();let items;try{items=await allMods();}catch(e){status.textContent="Хранилище недоступно: "+e.message;return;}if(!items.length){el("p",{textContent:"Пока нет добавленных JAR-модов."},list);return;}for(const item of items){const card=el("div",{className:"efml-card"},list);el("strong",{textContent:item.name},card);el("div",{textContent:item.filename+" · "+(item.size/1024/1024).toFixed(2)+" МБ"},card);el("small",{textContent:item.details},card);el("div",{textContent:"Состояние: сохранён в библиотеке (не загружается в игру)."},card);
 if(item.report){const r=item.report;const report=el("details",{},card);el("summary",{textContent:"Подробный отчёт совместимости"},report);el("pre",{textContent:JSON.stringify({kind:r.kind,flags:r.flags,entrypoints:r.entrypoints,dependencies:r.dependencies,classes:r.classes,assets:r.assets,assetFiles:r.assetFiles,resourceTypes:r.resourceTypes,packages:r.packages,mixinFiles:r.mixinFiles,forgeToml:r.forgeToml,manifest:r.manifest},null,2)},report);const exportReport=el("button",{textContent:"Скачать отчёт JSON"},card);exportReport.onclick=()=>{const payload={filename:item.filename,size:item.size,analyzedAt:new Date(item.added).toISOString(),...r};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));const a=el("a",{href:url,download:item.filename.replace(/\\.jar$/i,"")+".efml-report.json"});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const scaffold=el("button",{textContent:"Создать JS-шаблон портирования"},card);scaffold.onclick=async()=>{const modid=(r.mods[0]?.modid||r.mods[0]?.modId||item.name||"ported-mod").toString().toLowerCase().replace(/[^a-z0-9_-]+/g,"-");const safeName=modid||"ported-mod";const code=["// EFML porting scaffold — NOT an automatic Forge-to-JavaScript conversion","// Source archive: "+item.filename,"// Detected format: "+r.kind,"// Java classes: "+r.classes+"; assets: "+r.assets,"// Unsupported Forge entry points must be reimplemented using EaglerForge ModAPI.","(function(){","  if(!globalThis.ModAPI){console.error("+JSON.stringify(safeName+": EaglerForge ModAPI is unavailable")+");return;}","  ModAPI.addEventListener(\"load\",function(){","    ModAPI.displayToChat({msg:"+JSON.stringify(safeName+": портированный мод загружен (шаблон)")+"});","  });","  // TODO: Reimplement the original mod behavior here.","})();"].join("\n")+"\n";await dbop("readwrite",st=>st.put({id:crypto.randomUUID(),filename:safeName+"-port-template.js",size:code.length,code,added:Date.now()}),JSMODS);jsStatus.textContent="Шаблон портирования создан. Это стартовый JS-каркас, а не автоматический перенос Java-кода.";await renderJsMods();};}
 const remove=el("button",{textContent:"Удалить"},card);remove.onclick=async()=>{await dbop("readwrite",s=>s.delete(item.id));render();};}}
 button.onclick=()=>{panel.hidden=false;render();};close.onclick=()=>panel.hidden=true;
 input.onchange=async()=>{const file=input.files?.[0];if(!file)return;status.textContent="Проверяю JAR…";try{const r=await inspect(file);const first=r.mods[0]||{};const name=first.name||first.modid||file.name;const details=r.kind+"; Java-классов: "+r.classes+"; ресурсов: "+r.assets+"; обнаружено записей модов: "+r.mods.length+(r.flags.length?"; признаки: "+r.flags.join(", "):"");const record={id:crypto.randomUUID(),filename:file.name,name,size:file.size,details,report:r,blob:file,added:Date.now()};await dbop("readwrite",s=>s.put(record));status.textContent="JAR проверен и сохранён в библиотеке. Обнаружено модов: "+r.mods.length+". Java-код не запускается; создан отчёт совместимости.";await render();}catch(e){status.textContent="Ошибка: "+e.message;}input.value="";};
 // Hide an offline-download promo if the client ever inserts one; leave all game controls untouched.
 function removeOfflinePromo(){const frame=document.querySelector("iframe");try{const doc=frame?.contentDocument;if(!doc)return;for(const n of doc.querySelectorAll("a,button")){const t=(n.innerText||n.textContent||"").trim().toLowerCase();if(/download\s+offline|скачать\s+офлайн|скачать\s+оффлайн/.test(t))n.remove();}}catch(_){}}
 const frame=document.querySelector("iframe");if(frame){frame.addEventListener("load",()=>{removeOfflinePromo();try{const doc=frame.contentDocument;new MutationObserver(removeOfflinePromo).observe(doc.body,{childList:true,subtree:true});}catch(_){}});setInterval(removeOfflinePromo,1500);}
 window.EFML={inspect,allMods};
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();