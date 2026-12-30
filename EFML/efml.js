/* EFML prototype: Forge 1.8.9 JAR metadata inspector. Does not execute Java. */
(() => {
"use strict";
const decoder=new TextDecoder(), max=64*1024*1024;
const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
async function inspect(file){
 if(file.size>max)throw Error("JAR больше 64 МБ");
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);
 let e=-1;
 for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(u32(v,p)===0x06054b50&&p+22+u16(v,p+20)===b.length){e=p;break;}
 if(e<0||u16(v,e+4)||u16(v,e+6)||u16(v,e+8)!==u16(v,e+10))throw Error("Повреждённый или неподдерживаемый JAR");
 const count=u16(v,e+10),end=u32(v,e+12)+u32(v,e+16),entries=new Map();
 if(end>e)throw Error("Повреждённый каталог ZIP");
 let p=u32(v,e+16);
 for(let i=0;i<count;i++){
  if(p+46>end||u32(v,p)!==0x02014b50)throw Error("Повреждённая запись ZIP");
  const nl=u16(v,p+28),xl=u16(v,p+30),cl=u16(v,p+32);
  if(p+46+nl+xl+cl>end)throw Error("Неверная длина записи ZIP");
  const name=decoder.decode(b.subarray(p+46,p+46+nl));
  if(entries.has(name))throw Error("Повторяющийся файл: "+name);
  entries.set(name,{method:u16(v,p+10),flags:u16(v,p+8),compressed:u32(v,p+20),size:u32(v,p+24),offset:u32(v,p+42)});
  p+=46+nl+xl+cl;
 }
 async function read(a){
  if(a.size>max||(a.flags&1))throw Error("Слишком большой или зашифрованный файл");
  const p=a.offset;
  if(p+30>b.length||u32(v,p)!==0x04034b50)throw Error("Повреждённый файл ZIP");
  const start=p+30+u16(v,p+26)+u16(v,p+28),end=start+a.compressed;
  if(end>b.length)throw Error("Файл ZIP обрезан");
  const data=b.slice(start,end);
  if(a.method===0){if(data.length!==a.size)throw Error("Неверный размер файла");return data;}
  if(a.method!==8||typeof DecompressionStream==="undefined")throw Error("Браузер не поддерживает распаковку JAR");
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(),chunks=[];
  let size=0;
  try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>a.size||size>max)throw Error("Превышен размер файла");chunks.push(x.value);}}
  finally{reader.releaseLock();}
  if(size!==a.size)throw Error("Неверный размер распакованного файла");
  const out=new Uint8Array(size);let pos=0;for(const c of chunks){out.set(c,pos);pos+=c.length;}return out;
 }
 const meta=entries.get("mcmod.info");let mods=[];
 if(meta){const m=JSON.parse(decoder.decode(await read(meta)));mods=Array.isArray(m)?m:Array.isArray(m.modList)?m.modList:[];}
 return {mods,metadata:!!meta,classes:[...entries.keys()].filter(x=>x.endsWith(".class")).length,assets:[...entries.keys()].filter(x=>x.startsWith("assets/")).length};
}
function init(){
 const button=document.createElement("button");
 button.textContent="EFML";Object.assign(button.style,{position:"fixed",right:"12px",top:"12px",zIndex:9998});
 const panel=document.createElement("section");panel.hidden=true;
 Object.assign(panel.style,{position:"fixed",inset:"0",zIndex:9999,background:"#222",color:"white",padding:"32px",overflow:"auto",font:"16px sans-serif"});
 const heading=document.createElement("h1");heading.textContent="EFML — Eaglercraft Forge Mod Loader";
 const input=document.createElement("input");input.type="file";input.accept=".jar";
 const log=document.createElement("pre");log.textContent="Выбери Forge 1.8.9 JAR";
 const close=document.createElement("button");close.textContent="Закрыть";
 panel.append(heading,input,log,close);document.body.append(button,panel);
 button.onclick=()=>{panel.hidden=false;};close.onclick=()=>{panel.hidden=true;};
 input.onchange=async()=>{const f=input.files[0];if(!f)return;log.textContent="Проверка…";try{
  const r=await inspect(f),lines=["Файл: "+f.name,"Java-классов: "+r.classes,"Ресурсов: "+r.assets];
  for(const m of r.mods)lines.push("Мод: "+(m.name||m.modid||"?")+" ("+(m.modid||"?")+")","Версия: "+(m.version||"?"),"Minecraft: "+(m.mcversion||"?"),"Зависимости: "+(Array.isArray(m.dependencies)?m.dependencies.join(", ")||"нет":m.dependencies||"нет"));
  if(!r.mods.length)lines.push(r.metadata?"mcmod.info не содержит списка модов":"mcmod.info не найден");
  lines.push("Анализ завершён. Запуск Java-кода пока не реализован.");log.textContent=lines.join("\n");
 }catch(e){log.textContent="Ошибка: "+e.message;}};
}
window.EFML={inspect};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
