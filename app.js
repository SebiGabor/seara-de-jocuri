const $=s=>document.querySelector(s),app=$('#app');
const h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>crypto.randomUUID().replace(/-/g,'').slice(0,16);
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
const toast=m=>{const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(t.x);t.x=setTimeout(()=>t.style.display='none',3500)};
const store={get:k=>{try{return localStorage[k]}catch{}},set:(k,v)=>{try{localStorage[k]=v}catch{}}};

/* Turso prin HTTP; fiecare apel este o tranzacție */
async function tx(list){
  if(!CFG.TURSO_URL)throw Error('Completează datele Turso în config.js (vezi GHID.md).');
  const all=[['BEGIN'],...list,['COMMIT']];
  const steps=all.map(([sql,...a],i)=>({stmt:{sql,args:a.map(v=>v==null?{type:'null'}:typeof v=='number'?{type:'integer',value:String(v)}:{type:'text',value:String(v)})},...(i&&{condition:{type:'ok',step:i-1}})}));
  let j;
  try{const r=await fetch(CFG.TURSO_URL.replace('libsql://','https://')+'/v2/pipeline',{method:'POST',headers:{Authorization:'Bearer '+CFG.TURSO_TOKEN},body:JSON.stringify({requests:[{type:'batch',batch:{steps}},{type:'close'}]})});
    if(!r.ok)throw 0;j=await r.json()}catch{throw Error('Nu am putut ajunge la baza de date. Verifică internetul și configurarea, apoi încearcă din nou.')}
  const res=j.results[0].response?.result;
  if(!res||res.step_errors.some(Boolean))throw Error('Operația nu a reușit. Reîncearcă.');
  return res.step_results.slice(1,-1).map(x=>x.rows.map(r=>Object.fromEntries(r.map((c,i)=>[x.cols[i].name,c.type=='integer'?+c.value:c.value??'']))));
}
const q=async(...s)=>(await tx([s]))[0];
const F=['name','players','age','type','lang','link','played'],L=['Nume','Nr. jucători','Vârstă','Tip','Limbă','Link','Jucat'];
const SEC={host:'Jocurile gazdei',own:'Propuneri – am jocul',noown:'Propuneri – nu am jocul',top:'Clasament'};
const init=()=>tx([['CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,name TEXT,open INT,own INT,noown INT,created TEXT)'],['CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY,sid TEXT,name TEXT,norm TEXT,UNIQUE(sid,norm))'],['CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY,sid TEXT,section TEXT,name TEXT,players TEXT,age TEXT,type TEXT,lang TEXT,link TEXT,played TEXT,owner TEXT,claimed INT)'],['CREATE TABLE IF NOT EXISTS votes(gid TEXT,pid TEXT,PRIMARY KEY(gid,pid))']]);
const link=id=>location.href.split('#')[0]+'#/s/'+id;
const copy=async t=>{try{await navigator.clipboard.writeText(t);toast('Copiat!')}catch{prompt('Copiază manual:',t)}};
const load=async id=>{const [s,people,games,votes]=await tx([['SELECT * FROM sessions WHERE id=?',id],['SELECT * FROM people WHERE sid=? ORDER BY norm',id],['SELECT * FROM games WHERE sid=? ORDER BY rowid',id],['SELECT v.* FROM votes v JOIN games g ON g.id=v.gid WHERE g.sid=?',id]]);return{s:s[0],people,games,votes}};

let D,me,tab='host',F1={},shown=new Set,admin=false,parsed=null;
const who=id=>D.people.find(p=>p.id==id)?.name||'';
const voters=g=>D.votes.filter(v=>v.gid==g.id).map(v=>who(v.pid));
const ins=(sid,sec,g,owner='')=>['INSERT INTO games VALUES(?,?,?,?,?,?,?,?,?,?,?,0)',uid(),sid,sec,...F.map(f=>g[f]||''),owner];
const safe=u=>/^https?:\/\//i.test(u)?u:'';
function pic(g){const u=safe(g.link);const src=!u?'':/\.(png|jpe?g|webp|gif)(\?|$)/i.test(u)?u:'https://api.microlink.io/?embed=image.url&url='+encodeURIComponent(u);
  return `<div class="img">♟${src?`<img src="${h(src)}" alt="" loading="lazy" onerror="this.remove()">`:''}</div>`}
function fits(t,n){return (t.match(/\d+\s*(?:[-–]\s*\d+|\+)?/g)||[]).some(p=>{const [a,b]=p.match(/\d+/g);return n>=+a&&n<=(p.includes('+')?99:+(b||a))})}

function table(list){
  if(!list.length)return '<p class="box">Niciun joc aici deocamdată.</p>';
  return `<table><thead><tr><th>Poză${L.map(x=>'<th>'+x).join('')}<th>Vot</thead><tbody>`+list.map(g=>{const v=voters(g),mine=D.votes.some(x=>x.gid==g.id&&x.pid==me),b=(a,t,c='')=>`<button data-a="${a}" data-id="${g.id}" class="${c}">${t}</button>`;
  return `<tr class="${mine?'mine':''}"><td>${pic(g)}<td><b>${h(g.name)}</b><div class="mut">${tab=='top'?SEC[g.section]:''} ${g.owner?'· '+h(who(g.owner)):''}</div>`+
  F.slice(1).map((f,i)=>`<td data-l="${L[i+1]}">${f=='link'?(safe(g.link)?`<a href="${h(g.link)}" target="_blank" rel="noopener">Deschide</a>`:'–'):h(g[f])||'–'}`).join('')+
  `<td>${D.s.open&&!admin?b('vote',mine?'✓ Da':'Nu (apasă pentru Da)',mine?'yes':''):''} ${b('who',v.length+(v.length==1?' vot':' voturi'))}${shown.has(g.id)?`<div>${v.map(h).join(', ')||'Nimeni încă'}</div>`:''}`+
  (D.s.open&&!admin&&g.section=='noown'?b('claim','Îl am eu!'):'')+(D.s.open&&!admin&&g.claimed&&g.owner==me?b('unclaim','Anulează „Îl am”'):'')+
  (admin&&g.section!='host'?b('gedit','Editează')+b('gdel','Șterge'):'')}).join('')+'</tbody></table>'}
const ranked=()=>D.games.filter(g=>voters(g).length).sort((a,b)=>voters(b).length-voters(a).length);
function list(){const f=F1;let l=tab=='top'?ranked():D.games.filter(g=>g.section==tab);
  l=l.filter(g=>norm(g.name).includes(norm(f.q))&&(!f.n||fits(g.players,+f.n))&&['type','lang','played'].every(k=>!f[k]||g[k]==f[k]));
  $('#list').innerHTML=!l.length&&Object.values(f).some(Boolean)?'<p class="box">Niciun joc nu se potrivește. Încearcă să resetezi filtrele.</p>':!l.length&&tab=='top'?'<p class="box">Încă nu s-a votat nimic. Primul vot deschide clasamentul.</p>':table(l)}
function view(){
  const s=D.s,tabs=Object.keys(SEC).filter(k=>k=='host'||k=='top'||s[k]||D.games.some(g=>g.section==k));
  const sel=(k,t)=>`<select data-f="${k}"><option value="">${t}</option>${[...new Set(D.games.map(g=>g[k]).filter(Boolean))].map(v=>`<option ${F1[k]==v?'selected':''}>${h(v)}</option>`).join('')}</select>`;
  app.innerHTML=`<h1>${h(s.name)}</h1>${s.open?'':'<p class="box"><b>Votarea s-a încheiat.</b> Poți consulta rezultatele.</p>'}
  <div class="row">${admin?`<button data-a="back">Înapoi la sesiuni</button>`:`<span>Votezi ca <b>${h(who(me))}</b></span><button data-a="leave">Schimbă numele</button>`}<button data-a="refresh">Actualizează</button></div>
  ${admin?panel():''}<nav class="row">${tabs.map(k=>`<button data-a="tab" data-id="${k}" class="${tab==k?'on':''}">${SEC[k]}</button>`).join('')}</nav>
  <div class="row"><input data-f="q" placeholder="Caută după nume" value="${h(F1.q)}"><input data-f="n" type="number" min="1" placeholder="Nr. jucători" value="${h(F1.n)}">${sel('type','Orice tip')}${sel('lang','Orice limbă')}${sel('played','Jucat: oricare')}<button data-a="reset">Resetează filtrele</button></div>
  ${s.open&&!admin&&(tab=='own'&&s.own||tab=='noown'&&s.noown)?`<details class="box"><summary>Propune un joc</summary><div class="row">${F.map((f,i)=>`<input id="n_${f}" placeholder="${L[i]}${i?'':' (obligatoriu)'}">`).join('')}<button class="p" data-a="add">Adaugă jocul</button></div></details>`:''}<div id="list"></div>`;list()}
const panel=()=>`<div class="box"><div class="row"><button data-a="share">Copiază linkul</button><button data-a="sum">Copiază rezumatul</button><button data-a="toggle">${D.s.open?'Închide votarea':'Redeschide votarea'}</button><button data-a="rename">Redenumește</button><button data-a="sec" data-id="own">${D.s.own?'Dezactivează':'Activează'} „am jocul”</button><button data-a="sec" data-id="noown">${D.s.noown?'Dezactivează':'Activează'} „nu am jocul”</button></div>
 <details><summary>Participanți (${D.people.length})</summary>${D.people.map(p=>`<div class="row">${h(p.name)}<button data-a="pedit" data-id="${p.id}">Editează / unifică</button><button data-a="pdel" data-id="${p.id}">Șterge</button></div>`).join('')}</details>
 <details><summary>Actualizează lista gazdei</summary>${importer()}<button data-a="reimport" class="p">Confirmă importul</button></details></div>`;
const importer=()=>`<div class="row"><input type="file" id="file" accept=".csv,.xlsx,.xls"></div><div class="row"><input id="gs" placeholder="sau link Google Sheets"><button data-a="gs">Citește linkul</button></div><div id="prev" class="mut"></div>`;

function preview(wb,sheet){
  const ws=wb.Sheets[sheet],rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false,blankrows:true});
  const key=s=>norm(s).replace(/[^a-z]/g,''),head=(rows[0]||[]).map(key);
  const names=[['nume'],['nrjcatori','nrjucatori'],['varsta'],['tip'],['limba'],['link'],['jucat']],idx=names.map(a=>head.findIndex(x=>a.includes(x)));
  if(idx[0]<0){parsed=null;throw Error('Lipsește coloana „Nume” de pe primul rând.')}
  let empty=0,dup=0;const seen=new Set;parsed=[];
  rows.slice(1).forEach((r,n)=>{const g=Object.fromEntries(F.map((f,i)=>[f,String(r[idx[i]]??'').trim()]));
    const c=idx[5]>=0&&ws[XLSX.utils.encode_cell({r:n+1,c:idx[5]})];if(c?.l?.Target)g.link=c.l.Target;
    if(!g.name)empty++;else if(seen.has(norm(g.name)))dup++;else{seen.add(norm(g.name));parsed.push(g)}});
  const miss=L.filter((_,i)=>idx[i]<0);
  $('#prev').innerHTML=`<p><b>${parsed.length} jocuri găsite.</b> ${empty?empty+' rânduri fără nume ignorate. ':''}${dup?dup+' duplicate ignorate. ':''}${miss.length?'Coloane lipsă: '+miss.join(', '):''}</p>${parsed.slice(0,4).map(g=>h(F.map(f=>g[f]).filter(Boolean).join(' | '))).join('<br>')}`}
async function sheets(url){
  const id=url.match(/\/d\/([\w-]+)/)?.[1];if(!id)throw Error('Link Google Sheets invalid.');
  const base='https://docs.google.com/spreadsheets/d/'+id;let wb;
  try{const r=await fetch(base+'/export?format=xlsx');if(!r.ok)throw 0;wb=XLSX.read(await r.arrayBuffer())}catch{
    const r=await fetch(base+'/gviz/tq?tqx=out:csv&sheet=Actuale').catch(()=>0);
    const t=r&&r.ok?await r.text():'<';if(t[0]=='<')throw Error('Nu pot citi foaia. Setează accesul „Oricine are linkul” sau încarcă fișierul .xlsx.');
    preview(XLSX.read(t,{type:'string',raw:true}),'Sheet1');$('#prev').innerHTML+='<p>Verifică jocurile: dacă foaia „Actuale” nu există, Google trimite prima foaie.</p>';return}
  const n=wb.SheetNames.find(x=>norm(x)=='actuale');if(!n)throw Error('Nu există foaia „Actuale”.');preview(wb,n)}

async function home(){
  if(!admin){app.innerHTML=`<div class="box"><h1>Bine ai venit</h1><p>Intră pe linkul primit de la gazdă.</p><details><summary>Administrare</summary><div class="row"><input id="u" placeholder="Utilizator"><input id="pw" type="password" placeholder="Parolă"><button data-a="login" class="p">Intră</button></div></details></div>`;return}
  const l=await q('SELECT s.*,(SELECT COUNT(*) FROM people WHERE sid=s.id) np,(SELECT COUNT(*) FROM games WHERE sid=s.id) ng,(SELECT COUNT(*) FROM votes v JOIN games g ON g.id=v.gid WHERE g.sid=s.id) nv FROM sessions s ORDER BY open DESC,created DESC');
  parsed=null;app.innerHTML=`<h1>Sesiuni</h1>${l.map(s=>`<div class="box"><b>${h(s.name)}</b> <span class="mut">${s.open?'deschisă':'închisă'} · ${s.np} participanți · ${s.ng} jocuri · ${s.nv} voturi</span><div class="row"><button data-a="open" data-id="${s.id}">Administrează</button><button data-a="share" data-id="${s.id}">Copiază linkul</button></div></div>`).join('')||'<p class="box">Nu există sesiuni. Creează prima mai jos.</p>'}
  <div class="box"><h2>Sesiune nouă</h2><input id="sn" placeholder="Numele sesiunii"><div class="row"><label><input type="checkbox" id="own" checked> Propuneri: am jocul</label><label><input type="checkbox" id="noown" checked> Propuneri: nu am jocul</label></div><h3>Jocurile pe care le am deja (obligatoriu)</h3>${importer()}<button data-a="create" class="p">Creează sesiunea</button></div>`}
async function route(){
  const id=location.hash.match(/^#\/s\/(\w+)/)?.[1];
  if(!id){D=null;return home()}
  D=await load(id);if(!D.s){app.innerHTML='<p class="box">Sesiunea nu există. Cere gazdei linkul corect.</p>';return}
  me=store.get('me_'+id);if(admin||D.people.some(p=>p.id==me))return view();
  app.innerHTML=`<h1>${h(D.s.name)}</h1><h2>Cine ești?</h2><div class="row">${D.people.map(p=>`<button data-a="pick" data-id="${p.id}">${h(p.name)}</button>`).join('')}</div>${D.s.open?'<div class="row"><input id="nm" maxlength="60" placeholder="Numele tău"><button data-a="join" class="p">Intră</button></div>':'<p>Votarea s-a încheiat.</p><button data-a="pick" data-id="guest">Vezi rezultatele</button>'}`;
  if(me=='guest'&&!D.s.open)view()}
const pick=id=>{me=id;store.set('me_'+D.s.id,id);view()};
const near=(a,b)=>{if(a.startsWith(b+' ')||b.startsWith(a+' '))return true;if(Math.abs(a.length-b.length)>1||Math.min(a.length,b.length)<4)return a==b;let i=0;while(a[i]&&a[i]==b[i])i++;return a.slice(i+1)==b.slice(i+1)||a.slice(i)==b.slice(i+1)||a.slice(i+1)==b.slice(i)};
const OPEN=' AND EXISTS(SELECT 1 FROM sessions s WHERE s.id=games.sid AND s.open=1)';

const act={
 async login(){if($('#u').value!=CFG.ADMIN_USER||$('#pw').value!=CFG.ADMIN_PASS)throw Error('Utilizator sau parolă greșită.');await init();admin=true;await home()},
 async gs(){$('#prev').textContent='Se citește…';await sheets($('#gs').value)},
 async create(){const n=$('#sn').value.trim();if(!n||!parsed?.length)throw Error('Adaugă un nume și importă lista de jocuri.');const id=uid();
   await tx([['INSERT INTO sessions VALUES(?,?,1,?,?,?)',id,n,+$('#own').checked,+$('#noown').checked,new Date().toISOString()],...parsed.map(g=>ins(id,'host',g))]);await home();await copy(link(id));toast('Sesiune creată. Link: '+link(id))},
 open(id){location.hash='#/s/'+id},back(){location.hash='#/'},
 share(id){return copy(link(id||D.s.id))},
 async join(){const n=$('#nm').value.trim().replace(/\s+/g,' ');if(!n)throw Error('Scrie-ți numele.');const s=D.people.find(p=>near(p.norm,norm(n)));
   if(s&&(s.norm==norm(n)||confirm(`Există deja „${s.name}”. Ești tu? (OK = da)`)))return pick(s.id);
   const id=uid();await q('INSERT OR IGNORE INTO people VALUES(?,?,?,?)',id,D.s.id,n,norm(n));D=await load(D.s.id);pick(D.people.find(p=>p.norm==norm(n)).id)},
 pick,leave(){store.set('me_'+D.s.id,'');return route()},
 tab(id){tab=id;view()},reset(){F1={};view()},who(id){shown.has(id)?shown.delete(id):shown.add(id);list()},
 async refresh(){await route();toast('Date actualizate.')},
 async vote(id){const mine=D.votes.some(v=>v.gid==id&&v.pid==me);
   await q(mine?'DELETE FROM votes WHERE gid=? AND pid=? AND EXISTS(SELECT 1 FROM games WHERE id=votes.gid'+OPEN+')':'INSERT OR IGNORE INTO votes SELECT id,? FROM games WHERE id=?'+OPEN,...(mine?[id,me]:[me,id]));await done('Vot salvat.')},
 async add(){const g=Object.fromEntries(F.map(f=>[f,$('#n_'+f).value.trim()]));if(!g.name)throw Error('Numele jocului este obligatoriu.');
   if(D.games.some(x=>norm(x.name)==norm(g.name))&&!confirm('Jocul pare să fie deja în listă. Îl adaugi totuși?'))return;
   const s=ins(D.s.id,tab,g,me);await q(s[0].replace('VALUES(?,?,?,?,?,?,?,?,?,?,?,0)','SELECT ?,?,?,?,?,?,?,?,?,?,?,0 WHERE EXISTS(SELECT 1 FROM sessions WHERE id=? AND open=1)'),...s.slice(1),D.s.id);await done('Joc propus.')},
 async claim(id){await q("UPDATE games SET section='own',owner=?,claimed=1 WHERE id=? AND section='noown'"+OPEN,me,id);await done('Jocul e acum la „am jocul”. Poți anula de acolo.')},
 async unclaim(id){await q("UPDATE games SET section='noown',owner='',claimed=0 WHERE id=? AND owner=?"+OPEN,id,me);await done('Marcare retrasă.')},
 async toggle(){await q('UPDATE sessions SET open=1-open WHERE id=?',D.s.id);await done('Starea votării a fost schimbată.')},
 async sec(k){await q(`UPDATE sessions SET ${k=='own'?'own':'noown'}=1-${k=='own'?'own':'noown'} WHERE id=?`,D.s.id);await done('Secțiune actualizată.')},
 async rename(){const n=prompt('Nume nou:',D.s.name)?.trim();if(n){await q('UPDATE sessions SET name=? WHERE id=?',n,D.s.id);await done('Salvat.')}},
 async gedit(id){const g=D.games.find(x=>x.id==id),v=[];for(let i=0;i<F.length;i++){const x=prompt(L[i],g[F[i]]);if(x==null)return;v.push(x.trim())}if(!v[0])throw Error('Numele nu poate fi gol.');await q(`UPDATE games SET ${F.map(f=>f+'=?')} WHERE id=?`,...v,id);await done('Joc actualizat.')},
 async gdel(id){if(confirm('Ștergi jocul și voturile lui?')){await tx([['DELETE FROM votes WHERE gid=?',id],['DELETE FROM games WHERE id=?',id]]);await done('Șters.')}},
 async pedit(id){const n=prompt('Nume (scrie numele altui participant ca să-i unifici):',who(id))?.trim();if(!n)return;const t=D.people.find(p=>p.norm==norm(n)&&p.id!=id);
   if(!t)await q('UPDATE people SET name=?,norm=? WHERE id=?',n,norm(n),id);
   else{if(!confirm(`Unifici cu „${t.name}”?`))return;await tx([['INSERT OR IGNORE INTO votes SELECT gid,? FROM votes WHERE pid=?',t.id,id],['DELETE FROM votes WHERE pid=?',id],['UPDATE games SET owner=? WHERE owner=?',t.id,id],['DELETE FROM people WHERE id=?',id]])}await done('Participant actualizat.')},
 async pdel(id){if(confirm('Ștergi participantul și voturile lui?')){await tx([['DELETE FROM votes WHERE pid=?',id],["UPDATE games SET owner='' WHERE owner=?",id],['DELETE FROM people WHERE id=?',id]]);await done('Șters.')}},
 async reimport(){if(!parsed?.length)throw Error('Alege mai întâi lista.');const old=D.games.filter(g=>g.section=='host'),keep=new Set;
   const s=parsed.map(g=>{const o=old.find(x=>norm(x.name)==norm(g.name));if(!o)return ins(D.s.id,'host',g);keep.add(o.id);return[`UPDATE games SET ${F.map(f=>f+'=?')} WHERE id=?`,...F.map(f=>g[f]),o.id]});
   const gone=old.filter(g=>!keep.has(g.id));if(gone.length&&!confirm(`${gone.length} jocuri nu mai sunt în listă și vor fi șterse cu voturile lor. Continui?`))return;
   gone.forEach(g=>s.push(['DELETE FROM votes WHERE gid=?',g.id],['DELETE FROM games WHERE id=?',g.id]));await tx(s);parsed=null;await done('Listă importată.')},
 sum(){return copy(`*${D.s.name}*${D.s.open?'':' (votare încheiată)'}\n\n`+(ranked().map((g,i)=>`${i+1}. *${g.name}*: ${voters(g).length} ${voters(g).length==1?'vot':'voturi'} (${SEC[g.section]}${g.owner?', '+(g.section=='noown'?'propus de ':'îl aduce ')+who(g.owner):''})`).join('\n')||'Încă nu sunt voturi.'))}
};
async function done(m){D=await load(D.s.id);view();toast(m)}
const run=async f=>{try{await f()}catch(e){toast(e.message)}};
app.onclick=e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled)return;b.disabled=true;run(()=>act[b.dataset.a](b.dataset.id)).finally(()=>b.disabled=false)};
app.oninput=e=>{const k=e.target.dataset.f;if(k){F1[k]=e.target.value;list()}};
app.onchange=e=>{const f=e.target.id=='file'&&e.target.files[0];if(f)run(async()=>{parsed=null;const wb=/\.csv$/i.test(f.name)?XLSX.read(await f.text(),{type:'string',raw:true}):XLSX.read(await f.arrayBuffer());preview(wb,wb.SheetNames.find(x=>norm(x)=='actuale')||wb.SheetNames[0])})};
const theme=t=>document.documentElement.dataset.theme=t;
theme(store.get('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
$('#theme').onclick=()=>{const t=document.documentElement.dataset.theme=='dark'?'light':'dark';theme(t);store.set('theme',t)};
onhashchange=()=>{tab='host';F1={};parsed=null;run(route)};
setInterval(()=>{if(D?.s&&!admin&&me&&!document.hidden&&!app.querySelector('details[open]')&&!['INPUT','SELECT'].includes(document.activeElement.tagName))run(async()=>{D=await load(D.s.id);view()})},20000);
run(route);
