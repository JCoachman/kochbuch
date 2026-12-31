'use strict';
const $=id=>document.getElementById(id);
function h(tag,attrs,...kids){const e=document.createElement(tag);for(const[k,v]of Object.entries(attrs||{})){if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(v!==false&&v!=null)e.setAttribute(k,v===true?'':v)}for(const c of kids.flat(Infinity)){if(c!=null&&c!==false)e.append(c)}return e}
const S={recipes:null,shop:null,tab:'list',open:null,n:0,q:'',cat:'Alle',draft:null,editId:null,done:new Set(),added:new Set(),confirm:null,busy:false,msg:'',rtab:'ing',cook:null,chipX:0,fav:loadFav()};
function loadFav(){try{return new Set(JSON.parse(localStorage.getItem('kb-fav'))||[])}catch(e){return new Set()}}
let db=null,me=null,toastT;
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,2600)}
async function write(fn){try{await fn();return true}catch(e){console.error(e);toast('Speichern hat nicht geklappt. Prüfe deine Verbindung.');return false}}

/* Mengen */
function fmt(v,u){if(v==null)return u||'';let s;
 if((u==='g'||u==='ml')&&v>=10)s=String(Math.round(v));
 else{const r=Math.max(.25,Math.round(v*4)/4),w=Math.floor(r),f={0.25:'¼',0.5:'½',0.75:'¾'}[r-w];s=f?(w||'')+f:String(r).replace('.',',')}
 return u?s+' '+u:s}
const UNITS=['g','kg','ml','l','TL','EL','Prise','Dose','Bund','Zweig','Handvoll','Scheiben','Pck','Päckchen','Würfel','Msp','Becher','Glas','Tasse','Stück'];
function parseLine(line){let t=line.trim().replace(/^[-•*▪]\s*/,'');let a=null,u='';
 const m=t.match(/^(\d+\s*[½¼¾]|[½¼¾]|\d+\/\d+|\d+(?:[.,]\d+)?)\s*/);
 if(m){const x=m[1];const fr={'½':.5,'¼':.25,'¾':.75};
  if(/\//.test(x)){const[p,q]=x.split('/');a=p/q}else if(/[½¼¾]/.test(x))a=(parseFloat(x)||0)+fr[x.slice(-1)];else a=parseFloat(x.replace(',','.'));
  t=t.slice(m[0].length);const um=t.match(/^([A-Za-zÄÖÜäöü]+)\.?\s+/);if(um){const hit=UNITS.find(k=>k.toLowerCase()===um[1].toLowerCase());if(hit){u=hit;t=t.slice(um[0].length)}}}
 return{a,u,n:t}}
const ingLine=i=>[i.a==null?'':String(i.a).replace('.',','),i.u,i.n].filter(Boolean).join(' ');
const shopName=n=>n.replace(/\s*\([^)]*\)/g,'').split(',')[0].trim()||n;

/* Einkauf */
function addItem(name,a,u,from){return write(()=>db.collection('shop').add({name,a:a??null,u:u||'',from:from||'',done:false,ts:Date.now()}))}
function groups(){const m=new Map();for(const it of [...S.shop].sort((x,y)=>x.ts-y.ts)){const k=[it.name.toLowerCase(),it.u,it.done].join('|');let g=m.get(k);if(!g){g={name:it.name,u:it.u,done:it.done,a:null,ids:[],from:new Set()};m.set(k,g)}if(it.a!=null)g.a=(g.a||0)+it.a;g.ids.push(it.id);if(it.from)g.from.add(it.from)}return[...m.values()].sort((a,b)=>a.done-b.done)}

/* Bilder: eigene Fotos (Supabase) oder freie Bilder (Wikimedia Commons) */
const commonsUrl=(c,w)=>'https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(c)+'?width='+w;
const imgSrc=(r,small)=>r.img?(r.img.c?commonsUrl(r.img.c,small?500:960):small?r.img.small:r.img.big):null;
const picture=(src,cls,alt)=>h('img',{class:cls,src,alt,loading:'lazy',onerror:e=>e.target.classList.add('broken')});
const ICONS={cup:'<path d="M14 36h52l-7 30H21z"/><ellipse cx="40" cy="34" rx="28" ry="8"/>',
 bowl:'<path d="M8 38h64a32 28 0 0 1-64 0z"/><path d="M26 28c-6-8 6-10 0-18M44 28c-6-8 6-10 0-18M60 28c-6-8 6-10 0-18" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
 pan:'<circle cx="32" cy="40" r="26" fill="none" stroke="currentColor" stroke-width="7"/><path d="M58 40h18" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><circle cx="24" cy="36" r="6"/><circle cx="40" cy="48" r="7"/>'};
ICONS.loaf='<path d="M10 34c0-12 14-18 30-18s30 6 30 18c0 5-3 8-6 9v18a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3V43c-3-1-6-4-6-9z"/>';
const LOOK={'Hackfleisch':['pan',3],'Pute & Gans':['pan',0],'Fisch':['pan',2],'Wild & Lamm':['pan',4],'Brot':['loaf',1],'Dips':['cup',4],'Beilagen':['pan',2],'Süßes':['cup',1],'Kuchen & Torten':['loaf',3],'Gebäck':['loaf',4],'Pizza':['pan',1],'Snacks':['loaf',0],'Salate':['bowl',4],'Eingemachtes':['cup',0],'Antipasti':['bowl',1],'Suppen':['bowl',0],'Crêpes':['pan',1],'Kartoffeln & Gemüse':['pan',2],'Pasta':['bowl',2],'Saucen':['cup',5],'Rind':['pan',3],'Schwein':['pan',4],'Hähnchen':['pan',0]};
function tile(r,small,cls){const cat=r.cat||'Sonstiges',[icon,tone]=LOOK[cat]||['bowl',[...cat].reduce((n,c)=>n+c.charCodeAt(0),0)%6];
 const box=h('span',{class:cls+' tile tone'+tone});box.innerHTML=`<svg viewBox="0 0 80 80" fill="currentColor" aria-hidden="true">${ICONS[icon]}</svg>`;
 const src=imgSrc(r,small);if(src)box.append(picture(src,'',small?'':r.title));return box}
const heart=r=>{const on=S.fav.has(r.id);return h('button',{class:'round heart','aria-pressed':String(on),'aria-label':r.title+' als Favorit',onclick:()=>{on?S.fav.delete(r.id):S.fav.add(r.id);try{localStorage.setItem('kb-fav',JSON.stringify([...S.fav]))}catch(e){}render()}},on?'♥':'♡')};
const credit=r=>r.img&&r.img.c?h('p',{class:'credit'},'Beispielbild: '+(r.img.by?r.img.by+', ':''),h('a',{href:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(r.img.c),target:'_blank',rel:'noopener'},'Wikimedia Commons (Lizenz)')):null;
const photoButtons=r=>r.own?h('div',{class:'row'},h('label',{class:'filebtn'},S.busy?'Lädt …':r.img?'Eigenes Foto einsetzen':'Foto hinzufügen',h('input',{type:'file',accept:'image/*',class:'sr',disabled:S.busy,onchange:e=>savePhoto(r,e.target.files[0])})),
  r.img?h('button',{class:S.confirm==='img'?'confirm':'',disabled:S.busy,onclick:async()=>{if(S.confirm!=='img'){S.confirm='img';render();return}S.confirm=null;const old=r.img;if(await write(()=>setImg(r,null)))removeFiles(old)}},S.confirm==='img'?'Wirklich entfernen?':'Bild entfernen'):null):null;
async function scale(file,max){const b=await createImageBitmap(file,{imageOrientation:'from-image'}),s=Math.min(1,max/Math.max(b.width,b.height)),c=document.createElement('canvas');
 c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);
 return new Promise((ok,no)=>c.toBlob(x=>x?ok(x):no(new Error('Bild')),'image/jpeg',.82))}
async function savePhoto(r,file){if(!file||S.busy)return;S.busy=true;render();
 try{const big=await scale(file,1280),small=await scale(file,480);const old=r.img;await setImg(r,await db.upload(big,small));removeFiles(old);toast('Foto gespeichert')}
 catch(e){console.error(e);toast('Das Foto konnte nicht gespeichert werden.')}
 S.busy=false;render()}
async function setImg(r,img){const{id,own,img:_,...data}=r;await db.doc('recipes/'+r.id).set(img?{...data,img}:data)}
function removeFiles(img){if(img&&img.path)db.removeFiles(img.path).catch(console.error)}

/* Ansichten */
const duration=m=>!m?null:m<100?`ca. ${m} Min.`:`ca. ${String(Math.round(m/30)/2).replace('.',',')} Std.`;
function openRecipe(r){S.open=r.id;S.n=r.base;S.rtab='ing';S.cook=null;S.done.clear();S.added.clear();S.confirm=null;render();scrollTo(0,0)}
/* Suche: Umlaute egal, Vorschläge beim Tippen, Tippfehler werden korrigiert */
const norm=t=>String(t).toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ae/g,'a').replace(/oe/g,'o').replace(/ue/g,'u');
const terms=t=>norm(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
let idxFor,idx;
function searchIndex(){if(idxFor===S.recipes)return idx;idxFor=S.recipes;
 const vocab=new Map(),add=(text,w)=>{for(const o of String(text).split(/[^\p{L}]+/u)){const k=norm(o);if(k.length<3)continue;const v=vocab.get(k)||{word:o,n:0};v.n+=w;vocab.set(k,v)}};
 const list=(S.recipes||[]).map(r=>{add(r.title,3);r.ing.forEach(i=>add(i.n,1));return{r,title:norm(r.title),all:norm(r.title+' '+r.ing.map(i=>i.n).join(' ')+' '+(r.cat||''))}});
 return idx={list,vocab}}
/* Abstand zweier Wörter, vertauschte Nachbarbuchstaben zählen als ein Fehler */
function distance(a,b){let p2=[],p=Array.from({length:b.length+1},(_,j)=>j);
 for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));
  if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])c[j]=Math.min(c[j],p2[j-2]+1)}p2=p;p=c}return p[b.length]}
function correct(t,x){if(t.length<4||x.list.some(e=>e.all.includes(t)))return null;
 const max=t.length<6?1:2;let best=null;
 for(const[k,v]of x.vocab){let d=Infinity,cut=k;
  if(Math.abs(k.length-t.length)<=max)d=distance(t,k);
  if(d>max)for(let n=t.length-1;n<=t.length+1;n++){if(n>=k.length)continue;const e=distance(t,k.slice(0,n))+.5;if(e<d){d=e;cut=k.slice(0,n)}}
  if(d<=max+.5&&(!best||d<best.d||(d===best.d&&v.n>best.n)))best={d,n:v.n,key:cut,word:cut===k?v.word:v.word.slice(0,cut.length)}}
 return best}
function search(q,pool){const x=searchIndex(),ids=new Set(pool.map(r=>r.id));let t=terms(q),fixed=null;
 const find=t=>x.list.filter(e=>ids.has(e.r.id)&&t.every(w=>e.all.includes(w)));
 let hit=find(t);
 if(!hit.length){const c=t.map(w=>correct(w,x));if(c.some(Boolean)){const t2=t.map((w,i)=>c[i]?c[i].key:w);hit=find(t2);if(hit.length){fixed=t.map((w,i)=>c[i]?c[i].word:w).join(' ');t=t2}}}
 const rank=e=>e.title.startsWith(t.join(' '))?0:t.every(w=>e.title.includes(w))?1:t.some(w=>e.title.includes(w))?2:3;
 return{fixed,hit:hit.sort((a,b)=>rank(a)-rank(b)||a.r.title.localeCompare(b.r.title,'de')).map(e=>e.r)}}
/* Vorschläge: zuerst Wörter zum Vervollständigen, dann passende Gerichte */
function suggestions(q){const x=searchIndex(),t=terms(q),last=t[t.length-1];if(!last||last.length<2)return{words:[],titles:[]};
 const before=q.replace(/[\p{L}\p{N}]+[^\p{L}\p{N}]*$/u,'');
 const words=[...x.vocab].filter(([k])=>k.startsWith(last)&&k!==last).sort((a,b)=>b[1].n-a[1].n).slice(0,4).map(([,v])=>before+v.word);
 const titles=x.list.filter(e=>t.every(w=>e.title.includes(w))).sort((a,b)=>(b.title.startsWith(last)-a.title.startsWith(last))||a.title.length-b.title.length).slice(0,4).map(e=>e.r);
 return{words,titles}}
function viewList(){
 const box=h('div',{class:'grid',id:'results'});
 const tips=h('div',{id:'suggest'});
 const setQuery=v=>{S.q=v;const i=document.getElementById('search');i.value=v;fill()};
 const fill=()=>{box.replaceChildren();tips.replaceChildren();if(!S.recipes){box.append(h('p',{class:'mute wide'},'Rezepte werden geladen …'));return}
  const q=S.q.trim();
  const pool=S.recipes.filter(r=>S.cat==='Alle'||(S.cat==='fav'?S.fav.has(r.id):r.cat===S.cat));
  const found=q?search(q,pool):{hit:pool.sort((a,b)=>a.title.localeCompare(b.title,'de'))},hit=found.hit;
  if(q&&document.activeElement?.id==='search'){const s=suggestions(S.q);
   if(s.words.length)tips.append(h('div',{class:'words'},s.words.map(w=>h('button',{onmousedown:e=>e.preventDefault(),onclick:()=>setQuery(w)},w))));
   if(s.titles.length)tips.append(h('ul',{},s.titles.map(r=>h('li',{},h('button',{onmousedown:e=>e.preventDefault(),onclick:()=>openRecipe(r)},r.title)))))}
  if(found.fixed)box.append(h('p',{class:'wide'},'Meintest du ',h('button',{class:'fix',onclick:()=>setQuery(found.fixed)},found.fixed),'?'));
  if(!hit.length)box.append(h('p',{class:'mute wide'},S.cat==='fav'&&!q?'Noch keine Favoriten. Tippe bei einem Rezept auf das Herz.':S.recipes.length?'Nichts gefunden.':'Noch keine Rezepte. Lege unter „Neu“ eins an.'));
  for(const r of hit)box.append(h('article',{class:'card'},h('button',{class:'open',onclick:()=>openRecipe(r)},tile(r,true,'pic'),h('span',{class:'txt'},h('b',{},r.title),h('span',{class:'mute'},[r.cat||'Sonstiges',duration(r.time)].filter(Boolean).join(' · ')))),heart(r)))};
 const cats=[['Alle','Alle'],['fav','♥ Favoriten'],...[...new Set((S.recipes||[]).map(r=>r.cat||'Sonstiges'))].sort((a,b)=>a.localeCompare(b,'de')).map(c=>[c,c])];
 fill();
 const chips=h('div',{class:'chips',onscroll:e=>S.chipX=e.target.scrollLeft},cats.map(([v,l])=>h('button',{'aria-pressed':String(S.cat===v),onclick:()=>{S.cat=v;render()}},l)));
 requestAnimationFrame(()=>chips.scrollLeft=S.chipX);
 return[h('h1',{},'Was kochen wir?'),h('input',{id:'search',type:'search',placeholder:'Gericht oder Zutat suchen','aria-label':'Suchen',value:S.q,onfocus:()=>fill(),onblur:()=>setTimeout(()=>tips.replaceChildren(),150),onkeydown:e=>{if(e.key==='Enter'){e.target.blur();tips.replaceChildren()}},autocomplete:'off',oninput:e=>{S.q=e.target.value;if(S.q&&S.cat!=='Alle'){S.cat='Alle';[...chips.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(!i)));chips.scrollLeft=S.chipX=0}fill()}}),
  tips,chips,box,
  S.recipes?.length?h('button',{class:'full',onclick:exportAll},'Alle Rezepte sichern (JSON)'):null,
  h('button',{class:'full',onclick:async()=>{await db.signOut()}},'Abmelden')]}

function shareText(r,n){
 const f=n/r.base,out=[r.title,[`${n} ${unitName(n,r.unit)}`,duration(r.time)].filter(Boolean).join(' · '),'','Zutaten:'];
 let g='';for(const i of r.ing){const k=i.g||'';if(k!==g){g=k;if(k)out.push('',k+':')}out.push('- '+[fmt(i.a==null?null:i.a*f,i.u),i.n].filter(Boolean).join(' '))}
 if(r.steps.length){out.push('','Zubereitung:');r.steps.forEach((x,k)=>out.push(`${k+1}. ${x.t?x.t+': ':''}${x.c}`))}
 if(r.notes)out.push('',r.notes);if(r.source)out.push('','Quelle: '+r.source);
 return out.join('\n')}
async function shareRecipe(r,n){const text=shareText(r,n);
 try{if(navigator.share)await navigator.share({title:r.title,text});else{await navigator.clipboard.writeText(text);toast('Rezept kopiert')}}
 catch(e){if(e.name!=='AbortError')toast('Teilen hat nicht geklappt.')}}
function viewRecipe(r){
 const f=S.n/r.base;
 const amount=i=>i.a==null?null:i.a*f;
 const add=async(i,k)=>{if(S.added.has(k))return;S.added.add(k);render();if(await addItem(shopName(i.n),amount(i),i.u,r.title))toast(shopName(i.n)+' steht auf dem Zettel');else{S.added.delete(k);render()}};
 const grouped=new Map();r.ing.forEach((i,k)=>{const g=i.g||'';if(!grouped.has(g))grouped.set(g,[]);grouped.get(g).push([i,k])});
 const tab=(v,l)=>h('button',{role:'tab','aria-selected':String(S.rtab===v),onclick:()=>{S.rtab=v;render()}},l);
 const ingredients=[h('p',{class:'mute'},'Mit + kommt eine Zutat auf den Einkaufszettel.'),
  [...grouped].map(([g,list])=>[g?h('h3',{},g):null,h('ul',{class:'ing'},list.map(([i,k])=>h('li',{},h('span',{class:'q'},fmt(amount(i),i.u)),h('span',{class:'n'},i.n),h('button',{class:S.added.has(k)?'added':'','aria-label':i.n+' auf den Einkaufszettel',onclick:()=>add(i,k)},S.added.has(k)?'✓':'+'))))]),
  h('button',{class:'full',onclick:async()=>{for(const[k,i]of r.ing.entries()){if(!/^((lauwarmes|warmes|kaltes|kochendes) )?(wasser|nudelwasser|eiswasser)\b/i.test(i.n))await add(i,k)}}},'Alle Zutaten auf den Zettel')];
 const steps=[h('ol',{class:'steps'},r.steps.map((s,k)=>h('li',{class:S.done.has(k)?'done':''},h('b',{},`${k+1}. ${s.t||''}`),h('p',{},s.c),h('div',{class:'row'},h('button',{onclick:()=>{S.done.has(k)?S.done.delete(k):S.done.add(k);render()}},S.done.has(k)?'Wieder offen':'Erledigt'),s.min?h('button',{onclick:()=>startTimer(s.min,s.t,r.id+':'+k)},`Timer ${s.min} Min.`):null))))];
 return[h('div',{class:'cover'},tile(r,false,'hero'),h('button',{class:'round back','aria-label':'Alle Rezepte',onclick:()=>{S.open=null;render()}},'←'),heart(r)),
  h('div',{class:'sheet'},credit(r),h('h1',{},r.title),
  h('div',{class:'facts'},duration(r.time)?h('span',{class:'pill'},duration(r.time)):null,
   h('span',{class:'pill stepper'},h('button',{'aria-label':'Weniger',onclick:()=>{S.n=Math.max(1,S.n-1);S.added.clear();render()}},'−'),h('output',{},`${S.n} ${unitName(S.n,r.unit)}`),h('button',{'aria-label':'Mehr',onclick:()=>{S.n=Math.min(60,S.n+1);S.added.clear();render()}},'+')),
   h('span',{class:'pill'},r.cat||'Sonstiges'),
   h('button',{class:'pill share',onclick:()=>shareRecipe(r,S.n)},'↗ Teilen')),
  h('div',{class:'tabs',role:'tablist'},tab('ing','Zutaten'),tab('steps','Zubereitung')),
  S.rtab==='ing'?ingredients:steps,
  r.notes?h('p',{class:'mute'},r.notes):null,
  r.source?h('p',{class:'mute'},'Quelle: '+r.source):null,
  photoButtons(r),
  r.own&&h('div',{class:'row'},h('button',{onclick:()=>{S.editId=r.id;S.draft=toDraft(r);S.open=null;S.tab='new';S.msg='';render();scrollTo(0,0)}},'Bearbeiten'),
   h('button',{class:S.confirm===r.id?'confirm':'',onclick:async()=>{if(S.confirm!==r.id){S.confirm=r.id;render();return}if(await write(()=>db.doc('recipes/'+r.id).delete())){removeFiles(r.img);S.open=null;render()}}},S.confirm===r.id?'Wirklich löschen?':'Löschen'))),
  r.steps.length?h('button',{class:'pri start',onclick:()=>{S.cook=0;render()}},'Kochen starten'):null]}

const ONE={Portionen:'Portion',Brote:'Brot',Stangen:'Stange',Gläser:'Glas','Hälften':'Hälfte',Stücke:'Stück',Muffins:'Muffin',Bleche:'Blech',Pizzen:'Pizza'};
const unitName=(n,u)=>n===1&&ONE[u]||u||'Portionen';

/* Kochmodus */
let wake=null;
async function stayAwake(on){try{if(on&&!wake&&navigator.wakeLock){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>wake=null)}else if(!on&&wake){await wake.release();wake=null}}catch(e){wake=null}}
const clock=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
function viewCook(r){
 const n=r.steps.length,k=Math.min(S.cook,n-1),s=r.steps[k],f=S.n/r.base,key=r.id+':'+k;
 const go=v=>{S.cook=v;render();$('cook').scrollTop=0};
 const bar=h('div',{class:'bar'},h('div',{}));bar.firstChild.style.width=(k+1)/n*100+'%';
 return[h('div',{class:'cookhead'},h('button',{onclick:()=>go(null)},'✕ Beenden'),h('span',{},`Schritt ${k+1} von ${n}`)),bar,
  h('h2',{},s.t||''),h('p',{class:'big'},s.c),
  s.min?h('button',{class:'ring',onclick:()=>{if(timer&&timer.key===key){stopTimer()}else startTimer(s.min,s.t,key);render()}},h('b',{id:'cooktime'},clock(s.min*60)),h('span',{id:'cookhint'},'Timer starten')):null,
  h('p',{id:'cookother',class:'mute'}),
  h('details',{},h('summary',{},'Zutaten ansehen'),h('ul',{},r.ing.map(i=>h('li',{},[fmt(i.a==null?null:i.a*f,i.u),i.n,i.g?`(${i.g})`:''].filter(Boolean).join(' '))))),
  h('div',{class:'cooknav'},h('button',{disabled:k===0,onclick:()=>go(k-1)},'Zurück'),h('button',{class:'pri',onclick:()=>go(k===n-1?null:k+1)},k===n-1?'Fertig':'Weiter'))]}

function viewShop(){
 const input=h('input',{id:'item',placeholder:'z. B. 2 l Milch','aria-label':'Neuer Eintrag',enterkeyhint:'done',autocomplete:'off'});
 const form=h('form',{class:'row',style:'flex-wrap:nowrap;margin-bottom:12px',onsubmit:e=>{e.preventDefault();const v=input.value.trim();if(!v||!db)return;const p=parseLine(v);input.value='';addItem(p.n||v,p.a,p.u)}},input,h('button',{class:'pri'},'Dazu'));
 if(!S.shop)return[h('h1',{},'Einkaufszettel'),form,h('p',{class:'mute'},'Zettel wird geladen …')];
 const g=groups(),done=S.shop.filter(i=>i.done);
 return[h('h1',{},'Einkaufszettel'),form,
  h('div',{class:'bon'},h('h2',{},`${g.filter(x=>!x.done).length} OFFEN`),g.length?h('ul',{},g.map(x=>h('li',{class:x.done?'done':''},h('button',{'aria-pressed':String(x.done),title:[...x.from].join(', '),onclick:()=>write(()=>Promise.all(x.ids.map(id=>db.doc('shop/'+id).update({done:!x.done}))))},h('span',{},x.done?'[x]':'[ ]'),h('span',{class:'n'},x.name),h('span',{class:'dots'}),h('span',{class:'q'},fmt(x.a,x.u)))))):h('p',{style:'text-align:center'},'Der Zettel ist leer.')),
  done.length?h('button',{class:S.confirm==='clear'?'confirm':'',style:'margin-top:14px;width:100%',onclick:async()=>{if(S.confirm!=='clear'){S.confirm='clear';render();return}S.confirm=null;await write(()=>Promise.all(done.map(i=>db.doc('shop/'+i.id).delete())));render()}},S.confirm==='clear'?`Wirklich ${done.length} erledigte entfernen?`:'Erledigte entfernen'):null]}

const emptyDraft=()=>({title:'',cat:'',base:'4',time:'',source:'',ing:'',steps:'',notes:''});
const toDraft=r=>({title:r.title,cat:r.cat||'',base:String(r.base),time:r.time?String(r.time):'',source:r.source||'',ing:r.ing.flatMap((i,k)=>(i.g||'')!==(r.ing[k-1]?.g||'')?[(i.g||'Außerdem')+':',ingLine(i)]:[ingLine(i)]).join('\n'),steps:r.steps.map(s=>(s.t?s.t+': ':'')+s.c+(s.min?` [${s.min} Min]`:'')).join('\n'),notes:r.notes||''});
function parseIngredients(text){let g='';const out=[];for(const l of text.split('\n')){const t=l.trim();if(!t)continue;const m=t.match(/^([^\d:][^:]{0,39}):$/);if(m){g=m[1];continue}const i=parseLine(t);out.push(g?{...i,g}:i)}return out}
function fromDraft(d){return{title:d.title.trim(),cat:d.cat.trim()||'Sonstiges',base:Math.max(1,parseInt(d.base)||4),unit:'Portionen',source:d.source.trim(),notes:d.notes.trim(),
 time:Math.max(0,parseInt(d.time)||0),
 ing:parseIngredients(d.ing),
 steps:d.steps.split('\n').filter(l=>l.trim()).map(l=>{let c=l.trim(),min=0,t='';const m=c.match(/\s*\[(\d+)\s*Min\.?\]$/i);if(m){min=+m[1];c=c.slice(0,m.index)}const p=c.match(/^([^:.]{2,30}):\s+(.*)$/);if(p){t=p[1];c=p[2]}return{t,c,min}})}}

function exportAll(){const out=S.recipes.map(({id,own,...r})=>r);
 const u=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));
 const a=h('a',{href:u,download:'rezepte.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000)}
const str=(v,n)=>String(v??'').slice(0,n);
const commonsImg=i=>i&&typeof i.c==='string'&&i.c?{img:{c:str(i.c,250),by:str(i.by,100)}}:{};
function clean(r){return{...commonsImg(r.img),title:str(r.title,200).trim(),cat:str(r.cat,40)||'Sonstiges',base:Math.max(1,parseInt(r.base)||4),time:Math.max(0,parseInt(r.time)||0),unit:str(r.unit,20)||'Portionen',source:str(r.source,200),notes:str(r.notes,4000),
 ing:(Array.isArray(r.ing)?r.ing:[]).map(i=>({a:typeof i.a==='number'?i.a:null,u:str(i.u,20),n:str(i.n,200),...(i.g?{g:str(i.g,40)}:{})})).filter(i=>i.n),
 steps:(Array.isArray(r.steps)?r.steps:[]).map(s=>({t:str(s.t,60),c:str(s.c,4000),min:Math.max(0,parseInt(s.min)||0)}))}}
async function importFile(file){if(!file||S.busy)return;S.busy=true;S.msg='Import läuft …';render();
 try{let list=JSON.parse(await file.text());if(!Array.isArray(list))list=[list];
  const have=new Set((S.recipes||[]).map(r=>r.title.toLowerCase()));
  const neu=[];for(const r of list.map(x=>clean(x||{}))){const k=r.title.toLowerCase();if(r.title&&r.ing.length&&!have.has(k)){have.add(k);neu.push(r)}}
  if(neu.length)await db.addRecipes(neu);
  S.msg=`${neu.length} Rezepte importiert, ${list.length-neu.length} übersprungen (schon vorhanden oder unvollständig).`}
 catch(e){console.error(e);S.msg='Die Datei konnte nicht importiert werden. Ist es eine JSON-Datei mit Rezepten?'}
 S.busy=false;render()}

function viewNew(){
 const d=S.draft||(S.draft=emptyDraft());
 const field=(key,label,area,ph)=>[h('label',{for:'f-'+key},label),(()=>{const e=h(area?'textarea':'input',{id:'f-'+key,rows:area||null,placeholder:ph||null,inputmode:key==='base'||key==='time'?'numeric':null,oninput:ev=>d[key]=ev.target.value});e.value=d[key];return e})()];
 return[h('h1',{},S.editId?'Rezept bearbeiten':'Neues Rezept'),
  !S.editId?[h('label',{for:'import'},'Rezeptdatei importieren (JSON)'),h('input',{id:'import',type:'file',accept:'.json,application/json',disabled:S.busy,onchange:e=>importFile(e.target.files[0])}),h('p',{class:'mute'},'Oder unten selbst eintippen.')]:null,
  S.msg?h('p',{role:'status'},S.msg):null,
  field('title','Name'),field('cat','Kategorie',0,'z. B. Pasta'),field('base','Portionen'),field('time','Zeit in Minuten (optional)'),field('source','Quelle',0,'Buch und Seite'),
  field('ing','Zutaten, eine pro Zeile. Eine Zeile wie „Sauce:“ beginnt eine Gruppe.',8,'Teig:\n200 g Mehl\n2 Eier'),field('steps','Zubereitung, ein Schritt pro Zeile',8,'Teig: Alles verrühren.\nBacken: In den Ofen. [20 Min]'),field('notes','Notizen',3),
  h('div',{class:'row',style:'margin-top:14px'},h('button',{class:'pri',disabled:S.busy,onclick:async()=>{const r=fromDraft(d);if(!r.title||!r.ing.length){toast('Name und mindestens eine Zutat fehlen noch.');return}    if(S.editId){const old=S.recipes.find(x=>x.id===S.editId);if(old){r.unit=old.unit||r.unit;if(old.img)r.img=old.img}}
    const id=S.editId;if(await write(()=>id?db.doc('recipes/'+id).set(r):db.collection('recipes').add(r))){S.draft=null;S.editId=null;S.msg='';S.tab='list';render();toast('Gespeichert')}}},'Rezept speichern'),
   h('button',{onclick:()=>{S.draft=null;S.editId=null;S.msg='';S.tab='list';render()}},'Verwerfen'))]}

function render(){
 if(!me)return;
 const r=S.tab==='list'&&S.open&&S.recipes?.find(x=>x.id===S.open);
 const a=document.activeElement,keep=a&&a.id&&$('view').contains(a)?{id:a.id,v:a.value,s:a.selectionStart}:null;
 const nodes=S.tab==='shop'?viewShop():S.tab==='new'?viewNew():r?viewRecipe(r):viewList();
 $('view').replaceChildren(...nodes.flat(4).filter(Boolean));
 const cooking=!!(r&&S.cook!=null&&r.steps.length);if(!cooking)S.cook=null;
 const open_=$('cook').querySelector('details')?.open;$('cook').hidden=!cooking;$('cook').replaceChildren(...(cooking?viewCook(r).filter(Boolean):[]));if(cooking&&open_)$('cook').querySelector('details').open=true;
 document.body.classList.toggle('cooking',cooking);document.body.classList.toggle('recipe',!!r);stayAwake(cooking);if(cooking)tick();
 if(keep){const e=$(keep.id);if(e&&e.type!=='file'){if(keep.id==='item')e.value=keep.v;e.focus({preventScroll:true});try{e.setSelectionRange(keep.s,keep.s)}catch(_){}}}
 for(const t of['list','shop','new']){const b=$('t-'+t);S.tab===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')}
 badge();
}
for(const t of['list','shop','new'])$('t-'+t).addEventListener('click',()=>{if(t==='list'&&S.tab==='list')S.open=null;S.tab=t;S.cook=null;S.confirm=null;render();scrollTo(0,0)});

/* Timer */
let timer=null,ac=null;
function startTimer(min,name,key){try{ac=ac||new AudioContext();ac.resume()}catch(e){}timer={end:Date.now()+min*60000,name,key,rang:false};tick()}
function stopTimer(){timer=null;$('timer').hidden=true}
function tick(){if(!timer)return;const s=Math.max(0,Math.round((timer.end-Date.now())/1000)),text=s?`${timer.name}: ${clock(s)}`:`${timer.name}: fertig!`;$('timer').hidden=false;
 $('timertext').textContent=text;
 if(S.cook!=null&&$('cooktime')&&timer.key===S.open+':'+S.cook){$('cooktime').textContent=s?clock(s):'Fertig!';$('cookhint').textContent=s?'Zum Stoppen tippen':'Timer beenden';$('cookother').textContent=''}
 else if($('cookother'))$('cookother').textContent='Läuft: '+text;
 if(!s&&!timer.rang){timer.rang=true;try{for(let i=0;i<3;i++){const o=ac.createOscillator();o.frequency.value=880;o.connect(ac.destination);o.start(ac.currentTime+i*.5);o.stop(ac.currentTime+i*.5+.25)}}catch(e){}}}
setInterval(tick,500);
$('timerstop').addEventListener('click',()=>{stopTimer();render()});

/* Daten (Supabase) */
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const ok=({data,error})=>{if(error)throw error;return data};
const cache={get(k){try{return JSON.parse(localStorage.getItem('kb-'+k))}catch(e){return null}},set(k,v){try{localStorage.setItem('kb-'+k,JSON.stringify(v))}catch(e){}},clear(){try{for(const k of['recipes','shop','home'])localStorage.removeItem('kb-'+k)}catch(e){}}};

function badge(){const o=(S.shop||[]).filter(i=>!i.done).length;$('count').textContent=o||'';$('count').hidden=!o}
async function loadRecipes(){const rows=ok(await sb.from('recipes').select('id,household_id,data').limit(1000));
 const paths=rows.map(x=>x.data.img&&x.data.img.path).filter(Boolean);let urls={};
 if(paths.length){const{data}=await sb.storage.from('bilder').createSignedUrls(paths.flatMap(p=>[p+'.jpg',p+'_s.jpg']),604800);for(const u of data||[])urls[u.path]=u.signedUrl}
 S.recipes=rows.map(x=>{const p=x.data.img&&x.data.img.path;return{...clean(x.data),...(p?{img:{path:p,big:urls[p+'.jpg'],small:urls[p+'_s.jpg']}}:{}),id:x.id,own:x.household_id===me.home}});cache.set('recipes',S.recipes);if(S.tab==='list')render()}
async function loadShop(){const rows=ok(await sb.from('shop_items').select('*').order('created_at').limit(1000));
 S.shop=rows.map(x=>({id:x.id,name:x.name,a:x.amount==null?null:Number(x.amount),u:x.unit,from:x.recipe,done:x.done,ts:Date.parse(x.created_at)}));cache.set('shop',S.shop);if(S.tab==='shop')render();else badge()}
const offline=()=>toast('Keine Verbindung. Du siehst den letzten Stand.');
const refresh=()=>{if(me)Promise.all([loadRecipes(),loadShop()]).catch(e=>{console.error(e);offline()})};
const timers={};
const soon=fn=>{clearTimeout(timers[fn.name]);timers[fn.name]=setTimeout(()=>{if(me)fn().catch(offline)},150)};

/* kleine Schreib-Schicht, die die Ansichten benutzen */
db={
 collection:name=>({add:async v=>{if(name==='shop'){ok(await sb.from('shop_items').insert({name:v.name.slice(0,200),amount:Number.isFinite(v.a)?v.a:null,unit:v.u.slice(0,20),recipe:v.from.slice(0,200)}));soon(loadShop)}else{ok(await sb.from('recipes').insert({data:v}));soon(loadRecipes)}}}),
 doc:path=>{const[name,id]=path.split('/'),table=name==='shop'?'shop_items':'recipes',load=name==='shop'?loadShop:loadRecipes;return{
  set:async v=>{if(v.img&&v.img.path)v={...v,img:{path:v.img.path}};ok(await sb.from(table).update({data:v}).eq('id',id).select('id').single());soon(load)},
  update:async v=>{ok(await sb.from(table).update(v).eq('id',id));soon(load)},
  delete:async()=>{ok(await sb.from(table).delete().eq('id',id));soon(load)}}},
 upload:async(big,small)=>{const path=me.home+'/'+crypto.randomUUID(),o={contentType:'image/jpeg',cacheControl:'31536000'};
  ok(await sb.storage.from('bilder').upload(path+'.jpg',big,o));ok(await sb.storage.from('bilder').upload(path+'_s.jpg',small,o));return{path}},
 removeFiles:async path=>{ok(await sb.storage.from('bilder').remove([path+'.jpg',path+'_s.jpg']))},
 addRecipes:async list=>{ok(await sb.from('recipes').insert(list.map(data=>({data}))));await loadRecipes()},
 signOut:async()=>{await sb.auth.signOut({scope:'local'})}
};

/* Anmeldung */
function screen(...nodes){document.querySelector('nav').hidden=true;$('view').replaceChildren(...nodes)}
function viewLogin(msg){
 const mail=h('input',{id:'mail',type:'email',autocomplete:'username',required:true}),pw=h('input',{id:'pw',type:'password',autocomplete:'current-password',required:true}),info=h('p',{role:'status'},msg||''),btn=h('button',{class:'pri'},'Anmelden');
 screen(h('h1',{},'Kochbuch'),h('form',{id:'login',onsubmit:async e=>{e.preventDefault();btn.disabled=true;info.textContent='';
   const{error}=await sb.auth.signInWithPassword({email:mail.value.trim(),password:pw.value});
   btn.disabled=false;if(error)info.textContent=error.status===400?'E-Mail oder Passwort stimmt nicht.':'Anmelden klappt gerade nicht. Prüfe deine Verbindung.'}},
  h('label',{for:'mail'},'E-Mail'),mail,h('label',{for:'pw'},'Passwort'),pw,btn,info),
  h('p',{class:'mute'},'Ein Konto bekommst du von der Person, die diese App verwaltet.'))}

let channel=null,current=null;
async function enter(user){
 let home=null;
 try{const m=ok(await sb.from('members').select('household_id').maybeSingle());home=m&&m.household_id;cache.set('home',{user:user.id,home})}
 catch(e){const c=cache.get('home');if(c&&c.user===user.id)home=c.home;else{current=null;screen(h('h1',{},'Keine Verbindung'),h('button',{onclick:()=>location.reload()},'Neu versuchen'));return}}
 if(!home){screen(h('h1',{},'Fast fertig'),h('p',{},'Dein Konto ist noch keinem Haushalt zugeordnet. Sag der Person Bescheid, die die App verwaltet.'),h('button',{onclick:()=>location.reload()},'Neu laden'),h('button',{onclick:()=>db.signOut()},'Abmelden'));return}
 me={id:user.id,home};S.recipes=cache.get('recipes');S.shop=cache.get('shop');
 document.querySelector('nav').hidden=false;render();badge();refresh();
 channel=sb.channel('kb').on('postgres_changes',{event:'*',schema:'public',table:'shop_items'},()=>soon(loadShop))
  .on('postgres_changes',{event:'*',schema:'public',table:'recipes'},()=>soon(loadRecipes)).subscribe(s=>{if(s==='SUBSCRIBED')refresh()});
}
function leave(){if(channel){sb.removeChannel(channel);channel=null}me=null;current=null;cache.clear();
 Object.assign(S,{recipes:null,shop:null,tab:'list',open:null,draft:null,editId:null,msg:'',q:'',cat:'Alle',cook:null});$('cook').hidden=true;document.body.classList.remove('cooking','recipe');stayAwake(false);stopTimer();badge();viewLogin()}
sb.auth.onAuthStateChange((event,session)=>{setTimeout(()=>{
 const user=session&&session.user;
 if(!user){if(current||event==='INITIAL_SESSION')leave();return}
 if(current!==user.id){current=user.id;enter(user)}},0)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();if(S.cook!=null)stayAwake(true)}});
addEventListener('online',refresh);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
