/* EFML browser-side mod library. Forge Java bytecode is inspected and stored, not executed. */
(() => {
"use strict";
const decoder=new TextDecoder(), max=64*1024*1024, DB="efml-mod-library", STORE="mods";
const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
function openDB(){return new Promise((ok,no)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>q.result.createObjectStore(STORE,{keyPath:"id"});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});}
async function dbop(mode,fn){const db=await openDB();return new Promise((ok,no)=>{const tx=db.transaction(STORE,mode),s=tx.objectStore(STORE);let result;try{result=fn(s);}catch(e){no(e);return;}tx.oncomplete=()=>{db.close();ok(result?.result);};tx.onerror=()=>{db.close();no(tx.error);};});}
async function allMods(){const db=await openDB();return new Promise((ok,no)=>{const q=db.transaction(STORE).objectStore(STORE).getAll();q.onsuccess=()=>{db.close();ok(q.result||[])};q.onerror=()=>{db.close();no(q.error)}});}
async function inspect(file){
 if(file.size>max)throw Error("JAR больше 64 МБ");
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);let e=-1;
 for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(p+22<=b.length&&u32(v,p)===0x06054b50&&p+22+u16(v,p+20)===b.length){e=p;break;}
 if(e<0||u16(v,e+4)||u16(v,e+6)||u16(v,e+8)!==u16(v,e+10))throw Error("Повреждённый или неподдерживаемый JAR");
 const count=u16(v,e+10),end=u32(v,e+12)+u32(v,e+16),entries=new Map();if(end>e)throw Error("Повреждённый каталог ZIP");
 let p=u32(v,e+16);
 for(let i=0;i<count;i++){if(p+46>end||u32(v,p)!==0x02014b50)throw Error("Повреждённая запись ZIP");const nl=u16(v,p+28),xl=u16(v,p+30),cl=u16(v,p+32);if(p+46+nl+xl+cl>end)throw Error("Неверная длина ZIP");const name=decoder.decode(b.subarray(p+46,p+46+nl));entries.set(name,{method:u16(v,p+10),flags:u16(v,p+8),compressed:u32(v,p+20),size:u32(v,p+24),offset:u32(v,p+42)});p+=46+nl+xl+cl;}
 async function read(a){if(a.size>max||(a.flags&1))throw Error("Слишком большой или зашифрованный файл");const p=a.offset;if(p+30>b.length||u32(v,p)!==0x04034b50)throw Error("Повреждённый ZIP");const start=p+30+u16(v,p+26)+u16(v,p+28),stop=start+a.compressed;if(stop>b.length)throw Error("Файл обрезан");const data=b.slice(start,stop);if(a.method===0)return data;if(a.method!==8||!window.DecompressionStream)throw Error("Нет поддержки распаковки ZIP");const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(),chunks=[];let size=0;try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>a.size||size>max)throw Error("Превышен размер распаковки");chunks.push(x.value);}}finally{reader.releaseLock();}if(size!==a.size)throw Error("Неверный размер распаковки");const out=new Uint8Array(size);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;}
 const meta=entries.get("mcmod.info");let mods=[];if(meta){const m=JSON.parse(decoder.decode(await read(meta)));mods=Array.isArray(m)?m:Array.isArray(m.modList)?m.modList:[];}
 return {mods,classes:[...entries.keys()].filter(x=>x.endsWith(".class")).length,assets:[...entries.keys()].filter(x=>x.startsWith("assets/")).length};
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
 const status=el("p",{textContent:"Выбери .jar файл для проверки и сохранения."},panel);
 const list=el("div",{},panel);
 const note=el("p",{innerText:"Важно: это пока менеджер и анализатор JAR. Обычные Forge-моды с Java-кодом ещё не запускаются в Eaglercraft; переключатель ниже хранит состояние, но не включает Java-код."},panel);
 const close=el("button",{textContent:"Закрыть"},panel);
 async function render(){list.replaceChildren();let items;try{items=await allMods();}catch(e){status.textContent="Хранилище недоступно: "+e.message;return;}if(!items.length){el("p",{textContent:"Пока нет добавленных JAR-модов."},list);return;}for(const item of items){const card=el("div",{className:"efml-card"},list);el("strong",{textContent:item.name},card);el("div",{textContent:item.filename+" · "+(item.size/1024/1024).toFixed(2)+" МБ"},card);el("small",{textContent:item.details},card);el("div",{textContent:"Состояние: сохранён в библиотеке (не загружается в игру)."},card);const remove=el("button",{textContent:"Удалить"},card);remove.onclick=async()=>{await dbop("readwrite",s=>s.delete(item.id));render();};}}
 button.onclick=()=>{panel.hidden=false;render();};close.onclick=()=>panel.hidden=true;
 input.onchange=async()=>{const file=input.files?.[0];if(!file)return;status.textContent="Проверяю JAR…";try{const r=await inspect(file);const first=r.mods[0]||{};const name=first.name||first.modid||file.name;const details="Java-классов: "+r.classes+"; ресурсов: "+r.assets+"; модов в mcmod.info: "+r.mods.length;const record={id:crypto.randomUUID(),filename:file.name,name,size:file.size,details,blob:file,added:Date.now()};await dbop("readwrite",s=>s.put(record));status.textContent="JAR проверен и сохранён в библиотеке. Обнаружено модов: "+r.mods.length+". Но Java-код не запускается.";await render();}catch(e){status.textContent="Ошибка: "+e.message;}input.value="";};
 // Hide an offline-download promo if the client ever inserts one; leave all game controls untouched.
 function removeOfflinePromo(){const frame=document.querySelector("iframe");try{const doc=frame?.contentDocument;if(!doc)return;for(const n of doc.querySelectorAll("a,button")){const t=(n.innerText||n.textContent||"").trim().toLowerCase();if(/download\s+offline|скачать\s+офлайн|скачать\s+оффлайн/.test(t))n.remove();}}catch(_){}}
 const frame=document.querySelector("iframe");if(frame){frame.addEventListener("load",()=>{removeOfflinePromo();try{const doc=frame.contentDocument;new MutationObserver(removeOfflinePromo).observe(doc.body,{childList:true,subtree:true});}catch(_){}});setInterval(removeOfflinePromo,1500);}
 window.EFML={inspect,allMods};
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();