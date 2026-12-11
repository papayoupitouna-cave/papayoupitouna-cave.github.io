/* Mon négoce, nouvelle version : trois registres séparés (ventes, achats, stock).
   Règles : une vente = un document, un achat = un document, un mouvement de stock = un document.
   Le stock n'est jamais un compteur : il est recalculé à chaque fois à partir des mouvements.
   Chaque enregistrement est une seule action, bloquée pendant l'écriture, inscrite dans l'historique et annulable. */
{
const $=s=>document.querySelector('#n '+s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=x=>Math.round((+x||0)*100)/100;
const eur=x=>(x==null||x===''||isNaN(x))?'—':(+x).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
const nb=x=>(+x||0).toLocaleString('fr-FR',{maximumFractionDigits:2});
const num=x=>{const v=parseFloat(String(x??'').replace(',','.').replace(/\s/g,''));return isNaN(v)?null:v};
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const fd=d=>d?new Date(d+'T12:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'}):'—';
const MOISC=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const MOISL=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const kOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}`;
const kAdd=(k,n)=>kOf(new Date(+k.slice(0,4),+k.slice(5)-1+n,1));
const mLong=k=>{const t=MOISL[+k.slice(5)-1]+' '+k.slice(0,4);return t[0].toUpperCase()+t.slice(1)};
const up=x=>String(x||'').trim().toUpperCase();
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[«»"'’.,\-()]/g,' ')
  .split(/\s+/).filter(w=>w&&!['CHATEAU','CH','DOMAINE','LA','LE','LES','DE','DU','DES','D','L','BY','CUVEE','ET','AND','THE'].includes(w)).join(' ');
const PETITS=new Set(['de','du','des','la','le','les','et','en','au','aux','à','sur','by','of','the','and']);
const joli=x=>{const t=String(x??'').trim();if(!t)return t;
  let r=t.toLowerCase().split(/(\s+)/).map((w,i)=>/^\s+$/.test(w)||(i>0&&PETITS.has(w))?w:w.replace(/(^|[-«"(/])(\p{L})/gu,(a,b,c)=>b+c.toUpperCase())).join('');
  return r.replace(/(^|\s)([dl])'(\p{L})/giu,(a,b,c,d)=>b+(b?c.toLowerCase():c.toUpperCase())+"'"+d.toUpperCase()).replace(/\b(Aoc|Igp|Aop)\b/g,w=>w.toUpperCase()).replace(/\bChateau\b/g,'Château')};
const plur=(n,s)=>`${nb(n)} ${s}${Math.abs(n)>1?'s':''}`;

/* ---------- données ---------- */
const COL={ventes:'n_ventes',achats:'n_achats',stock:'n_stock',vins:'n_vins',journal:'n_journal',meta:'n_meta'};
const N={ventes:[],achats:[],stock:[],vins:[],journal:[],meta:[]};const pret={};
let db=null,vue='accueil',mSel=null,grV='mois',grA='liste',qV='',qS='',qW='',ouvC=null,zeros=false;
const meta=id=>N.meta.find(x=>x.id===id);
const trouve=(k,id)=>N[k].find(x=>x.id===id);
const strip=o=>{if(!o)return null;const {id,...r}=o;return r};

/* ---------- calculs ---------- */
/* une ligne de vente : au carton (q cartons × pv) ou à la bouteille (bt bouteilles × pvb) ; le coût reste celui du carton (pa) */
const estB=l=>l.u==='b';
const aBt=l=>l.bt!=null&&l.bt!==''&&!isNaN(+l.bt);
const btL=l=>estB(l)?(+l.bt||0):aBt(l)?+l.bt:(+l.q||0)*(+l.b||6);
/* saisie en bouteilles (au carton) : le montant se calcule en bouteilles exactes, jamais sur un carton arrondi (4 blles à 90 € le carton = 60 €, pas 60,30 €) */
const lt=l=>{const b=+l.b||6;if(estB(l)){const bt=+l.bt||0;return{q:bt/b,v:bt*(+l.pvb||0),a:bt*(+l.pa||0)/b}}if(aBt(l)){const bt=+l.bt;return{q:bt/b,v:bt*(+l.pv||0)/b,a:bt*(+l.pa||0)/b}}const q=+l.q||0;return{q,v:q*(+l.pv||0),a:q*(+l.pa||0)}};
const totV=v=>{let ve=0,a=0,q=0;for(const l of v.lignes||[]){const t=lt(l);q+=t.q;ve+=t.v;a+=t.a}return{v:r2(ve),a:r2(a),m:r2(ve-a),q:r2(q)}};
const totA=x=>{let a=0,q=0;for(const l of x.lignes||[]){const t=lt(l);q+=t.q;a+=t.a}return{a:r2(a),q:r2(q)}};
const tri=L=>L.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.cree||'').localeCompare(a.cree||''));
function statsMois(k){let v=0,a=0,q=0,n=0;const cl=new Set();for(const x of N.ventes)if((x.date||'').slice(0,7)===k){const t=totV(x);v+=t.v;a+=t.a;q+=t.q;n++;cl.add(up(x.client))}
  let ach=0;for(const x of N.achats)if((x.date||'').slice(0,7)===k)ach+=totA(x).a;
  return{k,v:r2(v),m:r2(v-a),q:r2(q),n,nc:cl.size,ach:r2(ach),taux:v?(v-a)/v:0}}
const vinPar=(nom,mill)=>{const n=norm(nom);if(!n)return null;const m=String(mill||'');const L=N.vins.filter(w=>norm(w.nom)===n);return L.find(w=>String(w.mill||'')===m)||L[0]||null};
const cleVin=m=>m.vinId&&trouve('vins',m.vinId)?'i:'+m.vinId:'n:'+norm(m.vin)+'|'+String(m.mill||'');
function stocks(){const M=new Map();
  for(const m of N.stock){const k=cleVin(m);let s=M.get(k);if(!s){const w=m.vinId&&trouve('vins',m.vinId)||vinPar(m.vin,m.mill);s={k,w,nom:w?w.nom:m.vin,mill:w?w.mill:m.mill,b:w?.b||6,bt:0,mv:[],pa:null};M.set(k,s)}
    s.bt=r2(s.bt+(+m.bt||0));s.mv.push(m);if(m.pa&&!s.pa)s.pa=+m.pa}
  for(const s of M.values()){s.paC=s.w?.pa??s.pa??null;s.pvC=s.w?.pv??null;s.pub=s.w?.public??null}
  return [...M.values()].sort((a,b)=>joli(a.nom).localeCompare(joli(b.nom)))}
function valeurStock(){let va=0,vv=0,bt=0,n=0;const sansPa=[],sansPv=[];for(const s of stocks()){if(s.bt<=0)continue;n++;bt+=s.bt;const b=s.b||6;
  if(s.paC)va+=s.bt/b*s.paC;else sansPa.push(s);if(s.pvC)vv+=s.bt/b*s.pvC;else sansPv.push(s)}return{va:r2(va),vv:r2(vv),bt,n,sansPa,sansPv}}
const clients=()=>[...new Set(N.ventes.map(v=>up(v.client)).filter(Boolean))].sort();
const fourns=()=>[...new Set([...N.achats.map(a=>a.fournisseur),...N.vins.map(w=>w.fourn)].filter(Boolean))].sort();

/* ---------- boîte de question (confirm() ne marche pas dans l'appli) ---------- */
function demander(texte,{ok='Oui',non='Non',danger=false,case:cs=null}={}){return new Promise(res=>{const d=$('#nDl');
  d.innerHTML=`<div class="dlin" role="alertdialog" aria-modal="true"><p style="margin-top:0">${esc(texte)}</p>${cs?`<label class="chk"><input type="checkbox" id="nDlC" ${cs.v?'checked':''}><span>${esc(cs.t)}</span></label>`:''}<div class="row" style="justify-content:flex-end"><button class="btn" id="nDlN">${esc(non)}</button><button class="btn p" id="nDlO" ${danger?'style="background:#b3261e;border-color:#b3261e"':''}>${esc(ok)}</button></div></div>`;
  d.hidden=false;const fin=v=>{d.hidden=true;d.innerHTML='';res(v)};
  $('#nDlO').onclick=()=>fin(cs?{ok:true,c:$('#nDlC').checked}:true);$('#nDlN').onclick=()=>fin(cs?{ok:false}:false);d.onclick=e=>{if(e.target===d)fin(cs?{ok:false}:false)};setTimeout(()=>$('#nDlO')?.focus(),30)})}
function toast(t,jid){const e=$('#nT');e.innerHTML=`<span>${esc(t)}</span>${jid?'<button id="nTU">Annuler</button>':''}`;e.classList.add('on');
  if(jid)$('#nTU').onclick=()=>{e.classList.remove('on');defaire(jid)};clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),jid?7000:2600)}

/* ---------- écriture : une action = un verrou + un historique ---------- */
let occupe=false;
const loc=(k,id,data)=>{const L=N[k].filter(x=>x.id!==id);if(data)L.push({id,...data});N[k]=L};
async function poser(k,id,data){const ref=db.doc(COL[k]+'/'+id);if(data===null){await ref.delete()}else{await ref.set(data)}loc(k,id,data)}
/* ops : [{k,id,data}] ; data null = supprimer. Tout ou rien n'est pas garanti par la base : on écrit dans l'ordre et on signale l'arrêt. */
async function faire(texte,ops,{journal=true}={}){if(!db){toast('Hors connexion : rien n’a été enregistré');return null}
  if(occupe){toast('Un enregistrement est déjà en cours…');return null}
  occupe=true;document.documentElement.classList.add('n-occ');const fait=[];const maj=new Date().toISOString();
  try{for(const o of ops){const avant=strip(trouve(o.k,o.id));const apres=o.data===null?null:{...o.data,maj};await poser(o.k,o.id,apres);fait.push({k:o.k,id:o.id,avant,apres})}
    let jid=null;if(journal&&fait.length){jid=nid();try{await poser('journal',jid,{quand:maj,texte,ops:fait})}catch{jid=null}}
    toast(texte,jid);return jid||true}
  catch(err){toast('Erreur, enregistrement interrompu : '+(err?.message||err));if(fait.length&&journal){try{await poser('journal',nid(),{quand:maj,texte:texte+' (interrompu)',ops:fait})}catch{}}return null}
  finally{occupe=false;document.documentElement.classList.remove('n-occ');rendre()}}
async function defaire(jid){const j=trouve('journal',jid);if(!j||occupe)return;occupe=true;
  try{for(const o of [...j.ops].reverse())await poser(o.k,o.id,o.avant);await poser('journal',jid,{...strip(j),defait:true});toast('« '+j.texte+' » annulé')}
  catch(err){toast('Impossible d’annuler : '+(err?.message||err))}finally{occupe=false;rendre()}}
async function refaire(jid){const j=trouve('journal',jid);if(!j||occupe)return;occupe=true;
  try{for(const o of j.ops)await poser(o.k,o.id,o.apres);await poser('journal',jid,{...strip(j),defait:false});toast('« '+j.texte+' » refait')}
  catch(err){toast('Impossible de refaire : '+(err?.message||err))}finally{occupe=false;rendre()}}

/* ---------- volet de saisie (jamais redessiné par les mises à jour : rien ne se perd pendant la saisie) ---------- */
const KB='negoce2-saisie';
let F=null;
const garder=()=>{try{F?localStorage.setItem(KB,JSON.stringify(F)):localStorage.removeItem(KB)}catch{}};
function ouvrir(f){F=f;garder();$('#nV').hidden=false;dessinerF();try{history.pushState({nv:1,vol:1},'')}catch{}}
function fermer(){F=null;garder();$('#nV').hidden=true;$('#nVi').innerHTML='';rendre()}
addEventListener('popstate',()=>{if(!$('#nV').hidden&&document.documentElement.classList.contains('nv')){F=null;garder();$('#nV').hidden=true;rendre()}});
const listeVins=()=>`<datalist id="nWl">${N.vins.slice().sort((a,b)=>a.nom.localeCompare(b.nom)).map(w=>`<option value="${esc(joli(w.nom)+(w.mill?' '+w.mill:''))}">`).join('')}</datalist>`;
/* « Château X 2022 » tapé ou choisi → la fiche du vin */
const vinDeSaisie=t=>{const s=String(t||'').trim();if(!s)return null;const m=/\s((?:19|20)\d\d(?:\/(?:19|20)?\d\d)?)$/.exec(s);
  const nom=m?s.slice(0,m.index):s,mill=m?m[1]:'';const ex=N.vins.find(w=>norm(w.nom)===norm(nom)&&String(w.mill||'')===mill);return ex||(!mill&&vinPar(nom,''))||null};
const nomSaisi=l=>l.vinId&&trouve('vins',l.vinId)?joli(trouve('vins',l.vinId).nom)+(l.mill?' '+l.mill:''):joli(l.vin)+(l.mill?' '+l.mill:'');

function dessinerF(){const f=F,z=$('#nVi');if(!f)return;
  if(f.t==='vente'||f.t==='achat')return formCmd(z,f);
  if(f.t==='mvt')return formMvt(z,f);
  if(f.t==='vin')return formVin(z,f);
  if(f.t==='stockvin')return ficheStock(z,f)}

/* ---- vente / achat ---- */
function nouvelleVente(){ouvrir({t:'vente',date:today(),client:'',paye:true,lignes:[{vin:'',q:1,b:6,pv:null,pa:null}],stock:true,note:''})}
function nouvelAchat(){ouvrir({t:'achat',date:today(),fournisseur:fourns()[0]||'',paye:true,mode:'',lignes:[{vin:'',q:1,b:6,pa:null}],stock:true,note:''})}
const lies=(t,id)=>N.stock.filter(m=>m.lien===(t==='vente'?'v:':'a:')+id);
function modifier(t,x){const L=lies(t,x.id);ouvrir({t,id:x.id,date:x.date,client:x.client,fournisseur:x.fournisseur,paye:x.paye!==false,mode:x.mode||'',note:x.note||'',lignes:(x.lignes||[]).map(l=>({...l})),stock:L.length>0,avaitStock:L.length})}
function formCmd(z,f){const V=f.t==='vente';
  const T=V?totV(f):{...totA(f),v:0,m:0};
  z.innerHTML=`<div class="hd"><h2>${f.id?(V?'Modifier la vente':'Modifier l’achat'):(V?'Nouvelle vente':'Nouvel achat')}</h2><button class="lnk" id="fX">Fermer</button></div>
   <div class="f2"><div><label for="fD">Date</label><input id="fD" type="date" value="${esc(f.date)}"></div>
   <div><label for="fT">${V?'Client':'Fournisseur'}</label><input id="fT" list="fTl" autocomplete="off" value="${esc(V?f.client:f.fournisseur)}"><datalist id="fTl">${(V?clients():fourns()).map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div></div>
   <label style="margin-top:10px">${V?'Le client a payé ?':'Vous avez payé le fournisseur ?'}</label>
   <div class="chips" id="fP"><button type="button" data-p="1" aria-pressed="${f.paye}">✓ Payé</button><button type="button" data-p="0" aria-pressed="${!f.paye}">● À ${V?'encaisser':'régler'}</button></div>
   ${V?'':`<label for="fM">Mode de règlement (facultatif)</label><input id="fM" value="${esc(f.mode)}" placeholder="espèces, virement…" style="margin-bottom:8px">`}
   <h3>Vins</h3>${listeVins()}
   <div id="fL">${f.lignes.map((l,i)=>`<div class="lg" data-i="${i}"><div class="hd"><b class="m">Vin ${i+1}</b>${f.lignes.length>1?`<button class="lnk" data-rm="${i}">Retirer</button>`:''}</div>
     <input list="nWl" data-k="vin" value="${esc(l.vin?nomSaisi(l):'')}" placeholder="Nom du vin (choisir ou taper)" aria-label="Vin" autocomplete="off">
     ${V?`<div class="chips" style="margin:8px 0 0"><button type="button" data-u="c" aria-pressed="${!estB(l)}">Au carton</button><button type="button" data-u="b" aria-pressed="${estB(l)}">À la bouteille</button></div>`:''}
     ${estB(l)?`<div class="f3" style="margin-top:8px"><div><label>Bouteilles</label><div class="q"><button type="button" data-d="-1" aria-label="Une bouteille de moins">−</button><input data-k="bt" inputmode="decimal" value="${nb(l.bt)}" aria-label="Bouteilles"><button type="button" data-d="1" aria-label="Une bouteille de plus">+</button></div></div>
      <div><label>Prix vente bouteille</label><input data-k="pvb" inputmode="decimal" value="${l.pvb??''}"></div>
      <div><label>Coût carton TTC</label><input data-k="pa" inputmode="decimal" value="${l.pa??''}"></div></div>`
     :`<div class="f3" style="margin-top:8px"><div><label>Cartons</label><div class="q"><button type="button" data-d="-1" aria-label="Un carton de moins">−</button><input data-k="q" inputmode="decimal" value="${nb(r2(l.q))}" aria-label="Cartons"><button type="button" data-d="1" aria-label="Un carton de plus">+</button></div></div>
      ${V?'':`<div><label>Bouteilles</label><input data-k="btc" inputmode="decimal" value="${nb(aBt(l)?+l.bt:r2((+l.q||0)*(+l.b||6)))}" aria-label="Bouteilles"></div>`}
      ${V?`<div><label>Prix vente carton</label><input data-k="pv" inputmode="decimal" value="${l.pv??''}"></div>`:''}
      <div><label>Coût carton TTC</label><input data-k="pa" inputmode="decimal" value="${l.pa??''}"></div></div>`}
     <div class="m" data-s="${i}" style="margin-top:6px">${ligneTxt(l,V)}</div></div>`).join('')}</div>
   <button class="btn" id="fAdd" style="width:100%">+ Ajouter un vin</button>
   <div class="somme"><span>${V?'Total de la vente':'Total de l’achat'}</span><b id="fTot">${eur(V?T.v:T.a)}</b></div>
   ${V?`<div class="m" id="fMg">${marTxt(T)}</div>`:''}
   <label class="chk"><input type="checkbox" id="fS" ${f.stock?'checked':''}><span>${V?(f.avaitStock?'Mettre à jour la sortie de stock liée à cette vente':'Sortir ces bouteilles du stock'):(f.avaitStock?'Mettre à jour l’entrée en stock liée à cet achat':'Entrer ces bouteilles dans le stock')}<br><span class="m">${f.avaitStock&&!f.stock?'Décoché : le mouvement de stock déjà fait reste tel quel.':'Un mouvement de stock séparé, que vous pourrez modifier ou supprimer dans Stock.'}</span></span></label>
   <label for="fN">Note (facultatif)</label><input id="fN" value="${esc(f.note)}">
   <div class="act">${f.id?'<button class="btn d" id="fDel">Supprimer</button>':''}<button class="btn p" id="fOk">${f.id?'Enregistrer les changements':(V?'Enregistrer la vente':'Enregistrer l’achat')}</button></div>`;
  const lire=()=>{f.date=$('#fD').value;const t=$('#fT').value.trim();if(V)f.client=up(t);else f.fournisseur=t;if(!V)f.mode=$('#fM').value.trim();f.note=$('#fN').value.trim();f.stock=$('#fS').checked;garder()};
  const maj=()=>{const T=V?totV(f):totA(f);$('#fTot').textContent=eur(V?T.v:T.a);if(V)$('#fMg').textContent=marTxt(T);f.lignes.forEach((l,i)=>{const s=z.querySelector(`[data-s="${i}"]`);if(s)s.textContent=ligneTxt(l,V)});garder()};
  ['#fD','#fT','#fN','#fM','#fS'].forEach(s=>{const e=$(s);if(e)e.onchange=e.oninput=lire});
  $('#fP').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;f.paye=b.dataset.p==='1';$('#fP').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));garder()};
  z.querySelectorAll('#fL .lg').forEach(box=>{const i=+box.dataset.i,l=f.lignes[i];
    box.querySelectorAll('input[data-k]').forEach(inp=>inp.oninput=inp.onchange=e=>{const k=inp.dataset.k;
      if(k==='vin'){l.vin=inp.value;const w=vinDeSaisie(inp.value);if(w){l.vinId=w.id;l.vin=w.nom;l.mill=String(w.mill||'');l.b=+w.b||6;
          if(e.type==='change'||e.type==='input'&&inp.value===joli(w.nom)+(w.mill?' '+w.mill:'')){if(V&&l.pv==null&&w.pv!=null)l.pv=+w.pv;if(V&&estB(l)&&l.pvb==null&&w.pv!=null)l.pvb=r2(w.pv/(+w.b||6));if(l.pa==null&&w.pa!=null)l.pa=+w.pa;
            const pvb=box.querySelector('[data-k=pvb]');if(pvb&&!pvb.value&&l.pvb!=null)pvb.value=l.pvb;const pv=box.querySelector('[data-k=pv]'),pa=box.querySelector('[data-k=pa]');if(pv&&!pv.value&&l.pv!=null)pv.value=l.pv;if(pa&&!pa.value&&l.pa!=null)pa.value=l.pa}}
        else{delete l.vinId;const mm=/\s((?:19|20)\d\d)$/.exec(l.vin);l.mill=mm?mm[1]:'';if(mm)l.vin=l.vin.slice(0,mm.index)}}
      else if(k==='btc'){const b=num(inp.value);if(b==null){delete l.bt;l.q=0}else{l.bt=b;l.q=b/(+l.b||6)}box.querySelector('[data-k=q]').value=nb(r2(l.q))}
      else if(k==='bt'){l.bt=num(inp.value)??0}
      else if(k==='q'){if(inp.value!==nb(r2(l.q))){l.q=num(inp.value)??0;delete l.bt}const c=box.querySelector('[data-k=btc]');if(c)c.value=nb(r2(l.q*(+l.b||6)))}
      else l[k]=num(inp.value);maj()});
    box.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{if(estB(l)){l.bt=Math.max(0,r2((+l.bt||0)+ +b.dataset.d));box.querySelector('[data-k=bt]').value=nb(l.bt)}else{l.q=Math.max(0,r2((+l.q||0)+ +b.dataset.d));delete l.bt;box.querySelector('[data-k=q]').value=nb(l.q);const c=box.querySelector('[data-k=btc]');if(c)c.value=nb(r2(l.q*(+l.b||6)))}maj()});
    box.querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>{lire();const bb=+l.b||6;if(b.dataset.u==='b'&&!estB(l)){l.u='b';l.bt=(aBt(l)?r2(+l.bt):r2((+l.q||0)*bb))||1;if(l.pvb==null){const w=l.vinId&&trouve('vins',l.vinId);l.pvb=l.pv!=null?r2(l.pv/bb):(w?.pv?r2(w.pv/bb):null)}}
      else if(b.dataset.u==='c'&&estB(l)){delete l.u;const bt=+l.bt||0;if(bt)l.q=bt/bb;else{delete l.bt;l.q=1}}formCmd(z,f)})});
  z.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{lire();f.lignes.splice(+b.dataset.rm,1);formCmd(z,f)});
  $('#fAdd').onclick=()=>{lire();f.lignes.push(V?{vin:'',q:1,b:6,pv:null,pa:null}:{vin:'',q:1,b:6,pa:null});formCmd(z,f);z.querySelectorAll('#fL input[data-k=vin]')[f.lignes.length-1]?.focus()};
  $('#fX').onclick=async()=>{lire();const vide=!f.id&&!f.lignes.some(l=>l.vin);if(vide||await demander('Fermer sans enregistrer ?',{ok:'Fermer',non:'Continuer la saisie'}))history.back()};
  $('#fDel')?.addEventListener('click',()=>supprimer(f.t,trouve(f.t==='vente'?'ventes':'achats',f.id)));
  $('#fOk').onclick=async e=>{if(occupe)return;lire();const b=e.currentTarget;
    const L=f.lignes.filter(l=>String(l.vin||'').trim()&&(estB(l)?(+l.bt||0):(+l.q||0))>0).map(l=>{const o={vin:String(l.vin).trim(),mill:String(l.mill||''),q:estB(l)?r2((+l.bt)/(+l.b||6)):aBt(l)?(+l.bt)/(+l.b||6):r2(+l.q),b:+l.b||6,pa:l.pa==null?null:+l.pa};if(V&&estB(l)){o.u='b';o.bt=r2(+l.bt);o.pvb=l.pvb==null?null:+l.pvb}else{if(aBt(l))o.bt=r2(+l.bt);if(V)o.pv=l.pv==null?null:+l.pv}if(l.vinId)o.vinId=l.vinId;return o});
    if(!(V?f.client:f.fournisseur)){toast(V?'Indiquez le client':'Indiquez le fournisseur');$('#fT').focus();return}
    if(!f.date){toast('Indiquez la date');return}
    if(!L.length){toast('Ajoutez au moins un vin avec un nombre de cartons');return}
    b.disabled=true;b.textContent='Enregistrement…';
    const id=f.id||nid(),k=V?'ventes':'achats',old=f.id?strip(trouve(k,id)):null;
    const doc=V?{date:f.date,client:f.client,lignes:L,paye:f.paye,note:f.note}:{date:f.date,fournisseur:f.fournisseur,lignes:L,paye:f.paye,mode:f.mode,note:f.note};
    if(f.paye)doc.payeLe=old?.paye&&old.payeLe?old.payeLe:today();doc.cree=old?.cree||new Date().toISOString();if(old?.refs)doc.refs=old.refs;if(old?.src)doc.src=old.src;doc.xl=false;
    const ops=[{k,id,data:doc}];
    if(f.stock){for(const m of lies(f.t,id))ops.push({k:'stock',id:m.id,data:null});
      L.forEach(l=>ops.push({k:'stock',id:nid(),data:{date:f.date,vin:l.vin,mill:l.mill,...(l.vinId?{vinId:l.vinId}:{}),bt:r2((V?-1:1)*btL(l)),motif:V?'vente':'achat',lien:(V?'v:':'a:')+id,note:V?f.client:f.fournisseur,...(V?{}:{pa:l.pa})}}))}
    const t=`${V?'Vente':'Achat'} ${f.id?'modifié'+(V?'e':''):'enregistré'+(V?'e':'')} — ${V?f.client:f.fournisseur} · ${plur(r2(L.reduce((s,l)=>s+l.q,0)),'carton')}`;
    const ok=await faire(t,ops);if(ok){F=null;garder();$('#nV').hidden=true;try{history.back()}catch{}}else{b.disabled=false;b.textContent='Réessayer'}};
}
const ligneTxt=(l,V)=>{const t=lt(l);return V?`${eur(t.v)} de vente · marge ${eur(t.v-t.a)}${estB(l)&&l.pa?` · coût ${eur(r2((+l.pa)/(+l.b||6)))} la bouteille`:''}`:`${eur(t.a)}`};
const marTxt=T=>`Marge ${eur(T.m)}${T.v?' · '+Math.round(T.m/T.v*100)+' %':''}`;
async function supprimer(t,x){if(!x)return;const V=t==='vente',L=lies(t,x.id);
  const r=await demander(`Supprimer ${V?'la vente à':'l’achat chez'} ${V?x.client:x.fournisseur} du ${fd(x.date)} ?\nVous pourrez l’annuler juste après, ou plus tard dans l’historique.`,{ok:'Supprimer',non:'Garder',danger:true,
    case:L.length?{t:V?`Remettre aussi les ${nb(-L.reduce((s,m)=>s+m.bt,0))} bouteilles en stock (supprimer la sortie liée)`:`Retirer aussi les ${nb(L.reduce((s,m)=>s+m.bt,0))} bouteilles du stock (supprimer l’entrée liée)`,v:true}:null});
  if(!(r===true||r?.ok))return;const ops=[{k:V?'ventes':'achats',id:x.id,data:null}];if(r.c)for(const m of L)ops.push({k:'stock',id:m.id,data:null});
  const ok=await faire(`${V?'Vente':'Achat'} supprimé${V?'e':''} — ${V?x.client:x.fournisseur}`,ops);if(ok&&F){F=null;garder();$('#nV').hidden=true;try{history.back()}catch{}}}
async function basculerPaye(t,x){const p=x.paye===false;const d={...strip(x),paye:p};if(p)d.payeLe=today();else delete d.payeLe;
  await faire(`${p?'Payé':'Repassé à '+(t==='vente'?'encaisser':'régler')} — ${t==='vente'?x.client:x.fournisseur}`,[{k:t==='vente'?'ventes':'achats',id:x.id,data:d}])}

/* ---- mouvement de stock ---- */
const MOTIFS=[['achat','Achat fournisseur',1],['inventaire','Correction / inventaire',0],['perso','Pour moi',-1],['cadeau','Cadeau',-1],['casse','Casse',-1],['vente','Vente',-1],['autre','Autre',0]];
function nouveauMvt(s,sens=1){ouvrir({t:'mvt',date:today(),vin:s?s.nom:'',vinId:s?.w?.id||'',mill:s?String(s.mill||''):'',sens,bt:6,motif:sens>0?'achat':'perso',note:''})}
function modifierMvt(m){ouvrir({t:'mvt',id:m.id,date:m.date,vin:m.vin,vinId:m.vinId||'',mill:String(m.mill||''),sens:m.bt<0?-1:1,bt:Math.abs(+m.bt||0),motif:m.motif||'autre',note:m.note||'',lien:m.lien||'',pa:m.pa??null})}
function formMvt(z,f){const li=f.lien&&(f.lien.startsWith('v:')?trouve('ventes',f.lien.slice(2)):trouve('achats',f.lien.slice(2)));
  z.innerHTML=`<div class="hd"><h2>${f.id?'Modifier le mouvement':'Mouvement de stock'}</h2><button class="lnk" id="fX">Fermer</button></div>
   ${li?`<p class="note">Lié ${f.lien.startsWith('v:')?'à la vente à '+esc(li.client):'à l’achat chez '+esc(li.fournisseur)} du ${fd(li.date)}. Le modifier ici ne change pas ${f.lien.startsWith('v:')?'la vente':'l’achat'}.</p>`:''}
   ${listeVins()}<label for="fW">Vin</label><input id="fW" list="nWl" autocomplete="off" value="${esc(f.vin?(f.vinId&&trouve('vins',f.vinId)?joli(trouve('vins',f.vinId).nom):joli(f.vin))+(f.mill?' '+f.mill:''):'')}">
   <div class="chips" id="fSe" style="margin-top:10px"><button type="button" data-s="1" aria-pressed="${f.sens>0}">+ Entrée</button><button type="button" data-s="-1" aria-pressed="${f.sens<0}">− Sortie</button></div>
   <div class="f2"><div><label for="fB">Bouteilles</label><input id="fB" inputmode="decimal" value="${nb(f.bt)}"></div><div><label for="fD">Date</label><input id="fD" type="date" value="${esc(f.date)}"></div></div>
   <label for="fMo" style="margin-top:10px">Motif</label><select id="fMo">${MOTIFS.map(([k,t])=>`<option value="${k}" ${f.motif===k?'selected':''}>${t}</option>`).join('')}</select>
   <label for="fN" style="margin-top:10px">Note (facultatif)</label><input id="fN" value="${esc(f.note)}">
   <div class="act">${f.id?'<button class="btn d" id="fDel">Supprimer</button>':''}<button class="btn p" id="fOk">Enregistrer</button></div>`;
  const lire=()=>{f.date=$('#fD').value;f.note=$('#fN').value.trim();f.motif=$('#fMo').value;f.bt=num($('#fB').value)??0;const t=$('#fW').value;const w=vinDeSaisie(t);
    if(w){f.vinId=w.id;f.vin=w.nom;f.mill=String(w.mill||'')}else{f.vinId='';const mm=/\s((?:19|20)\d\d)$/.exec(t.trim());f.vin=mm?t.trim().slice(0,mm.index):t.trim();f.mill=mm?mm[1]:''}garder()};
  ['#fD','#fN','#fMo','#fB','#fW'].forEach(s=>$(s).onchange=lire);
  $('#fSe').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;f.sens=+b.dataset.s;$('#fSe').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));garder()};
  $('#fX').onclick=()=>history.back();
  $('#fDel')?.addEventListener('click',async()=>{const m=trouve('stock',f.id);if(!m)return;if(!await demander(`Supprimer ce mouvement de ${nb(Math.abs(m.bt))} bouteilles ?`,{ok:'Supprimer',non:'Garder',danger:true}))return;
    if(await faire(`Mouvement de stock supprimé — ${joli(m.vin)}`,[{k:'stock',id:m.id,data:null}])){F=null;garder();$('#nV').hidden=true;history.back()}});
  $('#fOk').onclick=async e=>{lire();if(!f.vin){toast('Indiquez le vin');return}if(!f.bt){toast('Indiquez le nombre de bouteilles');return}
    e.currentTarget.disabled=true;const old=f.id?strip(trouve('stock',f.id)):null;
    const d={date:f.date,vin:f.vin,mill:f.mill,bt:r2(f.sens*Math.abs(f.bt)),motif:f.motif,note:f.note,...(f.vinId?{vinId:f.vinId}:{}),...(old?.lien?{lien:old.lien}:{}),...(old?.pa!=null?{pa:old.pa}:{})};
    if(await faire(`Stock ${f.sens>0?'+':'−'}${nb(Math.abs(f.bt))} blle${Math.abs(f.bt)>1?'s':''} — ${joli(f.vin)}`,[{k:'stock',id:f.id||nid(),data:d}])){F=null;garder();$('#nV').hidden=true;history.back()}else e.currentTarget.disabled=false};
}
function ficheStock(z,f){const s=stocks().find(x=>x.k===f.k);if(!s){fermer();return}
  z.innerHTML=`<div class="hd"><h2>${esc(joli(s.nom))} ${esc(s.mill||'')}</h2><button class="lnk" id="fX">Fermer</button></div>
   <div class="k3"><div class="k"><b>${nb(s.bt)}</b><span>bouteilles</span></div><div class="k"><b>${nb(r2(s.bt/(s.b||6)))}</b><span>cartons</span></div><div class="k"><b>${s.paC?eur(r2(s.bt/(s.b||6)*s.paC)):'—'}</b><span>valeur d’achat</span></div></div>
   <p class="m" style="margin:10px 0 0">Prix public moyen : ${s.pub?`<b style="color:var(--ink)">${eur(s.pub)}</b> la bouteille`:'à renseigner'} · votre prix : ${s.pvC?eur(r2(s.pvC/(s.b||6)))+' la bouteille':'—'}${s.w?' · <button class="lnk" id="sW">Modifier la fiche</button>':''}</p>
   <div class="row" style="margin:12px 0"><button class="btn" id="sE">+ Entrée</button><button class="btn" id="sS">− Sortie</button><button class="btn" id="sI">Corriger le nombre</button></div>
   <h3>Mouvements (touchez pour modifier ou supprimer)</h3><div class="c">${tri(s.mv).map(m=>`<div class="ev" data-m="${esc(m.id)}"><div><div class="t">${m.bt>0?'+':'−'}${nb(Math.abs(m.bt))} blle${Math.abs(m.bt)>1?'s':''} · ${esc((MOTIFS.find(x=>x[0]===m.motif)||[0,m.motif||'—'])[1])}</div><div class="d">${fd(m.date)}${m.note?' · '+esc(m.note):''}${m.lien?' · lié':''}</div></div><div class="s ${m.bt>0?'pos':'neg'}">${m.bt>0?'+':'−'}${nb(Math.abs(m.bt))}</div></div>`).join('')}</div>`;
  $('#fX').onclick=()=>history.back();
  const re=(o)=>{F=o;garder();dessinerF()};
  $('#sW')?.addEventListener('click',()=>re({t:'vin',...s.w}));
  $('#sE').onclick=()=>re({t:'mvt',date:today(),vin:s.nom,vinId:s.w?.id||'',mill:String(s.mill||''),sens:1,bt:6,motif:'achat',note:''});
  $('#sS').onclick=()=>re({t:'mvt',date:today(),vin:s.nom,vinId:s.w?.id||'',mill:String(s.mill||''),sens:-1,bt:1,motif:'perso',note:''});
  $('#sI').onclick=async()=>{const v=await demanderNombre(`Combien de bouteilles de ${joli(s.nom)} avez-vous vraiment ?`,s.bt);if(v==null)return;const d=r2(v-s.bt);if(!d){toast('Le stock est déjà juste');return}
    await faire(`Inventaire ${joli(s.nom)} : ${nb(s.bt)} → ${nb(v)} blles`,[{k:'stock',id:nid(),data:{date:today(),vin:s.nom,mill:String(s.mill||''),...(s.w?{vinId:s.w.id}:{}),bt:d,motif:'inventaire',note:`compté ${nb(v)} blles`}}]);ficheStock(z,f)};
  z.querySelectorAll('[data-m]').forEach(e=>e.onclick=()=>{const m=trouve('stock',e.dataset.m);if(m){modifierMvt(m)}})}
function demanderNombre(texte,v){return new Promise(res=>{const d=$('#nDl');d.innerHTML=`<div class="dlin"><p style="margin-top:0">${esc(texte)}</p><input id="nDlI" inputmode="decimal" value="${nb(v)}"><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" id="nDlN">Annuler</button><button class="btn p" id="nDlO">Valider</button></div></div>`;
  d.hidden=false;const fin=x=>{d.hidden=true;d.innerHTML='';res(x)};$('#nDlO').onclick=()=>fin(num($('#nDlI').value));$('#nDlN').onclick=()=>fin(null);$('#nDlI').onkeydown=e=>{if(e.key==='Enter')fin(num(e.target.value))};setTimeout(()=>{$('#nDlI').select()},30)})}

/* ---- fiche vin ---- */
const COUL=['Rouge','Blanc','Rosé','Liquoreux','Effervescent','Autre'];
function formVin(z,f){
  z.innerHTML=`<div class="hd"><h2>${f.id?'Fiche du vin':'Nouveau vin'}</h2><button class="lnk" id="fX">Fermer</button></div>
   <label for="wN">Nom</label><input id="wN" value="${esc(f.nom)}">
   <div class="f2" style="margin-top:10px"><div><label for="wM">Millésime</label><input id="wM" inputmode="numeric" value="${esc(f.mill||'')}"></div><div><label for="wC">Couleur</label><select id="wC"><option value=""></option>${COUL.map(c=>`<option ${f.couleur===c?'selected':''}>${c}</option>`).join('')}</select></div>
   <div><label for="wA">Appellation</label><input id="wA" value="${esc(f.app||'')}"></div><div><label for="wF">Fournisseur</label><input id="wF" list="wFl" value="${esc(f.fourn||'')}"><datalist id="wFl">${fourns().map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
   <div><label for="wPa">Coût d’un carton TTC</label><input id="wPa" inputmode="decimal" value="${f.pa??''}"></div><div><label for="wPv">Mon prix de vente du carton</label><input id="wPv" inputmode="decimal" value="${f.pv??''}"></div>
   <div><label for="wB">Bouteilles par carton</label><input id="wB" inputmode="numeric" value="${f.b||6}"></div><div><label for="wP">Prix public moyen d’une bouteille</label><input id="wP" inputmode="decimal" value="${f.public??''}"></div></div>
   <p class="m" id="wMg"></p>
   <label for="wNo">Note</label><input id="wNo" value="${esc(f.note||'')}">
   <div class="act">${f.id?'<button class="btn d" id="fDel">Supprimer</button>':''}<button class="btn p" id="fOk">Enregistrer</button></div>`;
  const lire=()=>{f.nom=$('#wN').value.trim();f.mill=$('#wM').value.trim();f.couleur=$('#wC').value;f.app=$('#wA').value.trim();f.fourn=$('#wF').value.trim();f.pa=num($('#wPa').value);f.pv=num($('#wPv').value);f.b=num($('#wB').value)||6;f.public=num($('#wP').value);f.note=$('#wNo').value.trim();
    $('#wMg').textContent=f.pa&&f.pv?`Marge ${eur(f.pv-f.pa)} par carton (${Math.round((f.pv-f.pa)/f.pv*100)} %) · ${eur(r2((f.pv-f.pa)/f.b))} par bouteille`:'';garder()};
  z.querySelectorAll('input,select').forEach(e=>e.oninput=e.onchange=lire);lire();
  $('#fX').onclick=()=>history.back();
  $('#fDel')?.addEventListener('click',async()=>{if(!await demander(`Supprimer la fiche de ${joli(f.nom)} ?\nLes ventes, achats et mouvements de stock déjà saisis ne changent pas.`,{ok:'Supprimer',non:'Garder',danger:true}))return;
    if(await faire(`Fiche supprimée — ${joli(f.nom)}`,[{k:'vins',id:f.id,data:null}])){F=null;garder();$('#nV').hidden=true;history.back()}});
  $('#fOk').onclick=async e=>{lire();if(!f.nom){toast('Indiquez le nom du vin');return}e.currentTarget.disabled=true;const old=f.id?strip(trouve('vins',f.id)):{};
    const d={...old,nom:f.nom,mill:f.mill,couleur:f.couleur,app:f.app,fourn:f.fourn,pa:f.pa,pv:f.pv,b:f.b,public:f.public,note:f.note};
    if(await faire(`Fiche ${f.id?'modifiée':'créée'} — ${joli(f.nom)}`,[{k:'vins',id:f.id||nid(),data:d}])){F=null;garder();$('#nV').hidden=true;history.back()}else e.currentTarget.disabled=false}}

/* ---------- vues ---------- */
const TABS=[['accueil','⌂','Accueil'],['ventes','€','Ventes'],['achats','⇣','Achats'],['stock','▦','Stock'],['vins','≡','Vins']];
function barre(){$('#nB').innerHTML=TABS.map(([k,i,t])=>`<button data-v="${k}" aria-current="${vue===k}"><b>${i}</b>${t}</button>`).join('')}
function go(v){vue=v;barre();rendre();scrollTo(0,0)}
function carteEv(t,x){const V=t==='vente',T=V?totV(x):totA(x);
  return `<div class="ev" data-e="${t}:${esc(x.id)}"><div><div class="t">${esc(V?x.client:x.fournisseur)} <span class="m">· ${fd(x.date)}</span></div>
   <div class="d">${(x.lignes||[]).map(l=>`<div>${estB(l)||aBt(l)?`${plur(l.bt,'blle')}`:nb(l.q)+' ×'} ${esc(joli(l.vin))}${l.mill?' '+esc(l.mill):''} <span style="white-space:nowrap">· ${V?(estB(l)?eur(l.pvb)+' la blle':eur(l.pv)+' le carton'):eur(l.pa)+' le carton'}</span></div>`).join('')}</div></div>
   <div class="s">${eur(V?T.v:T.a)}${V?`<div class="m pos" style="font-weight:400">+${eur(T.m)}</div>`:''}<button class="pill ${x.paye===false?'ko':'ok'}" data-p="${t}:${esc(x.id)}">${x.paye===false?'● À '+(V?'encaisser':'régler'):'✓ Payé'}</button></div></div>`}
function lierEv(z){z.querySelectorAll('[data-p]').forEach(b=>b.onclick=e=>{e.stopPropagation();const [t,id]=b.dataset.p.split(':');const x=trouve(t==='vente'?'ventes':'achats',id);if(x)basculerPaye(t,x)});
  z.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{const [t,id]=b.dataset.e.split(':');const x=trouve(t==='vente'?'ventes':'achats',id);if(x)modifier(t,x)})}

function vAccueil(m){const cur=kOf(new Date());if(!mSel)mSel=cur;
  const ks=[...N.ventes,...N.achats].map(x=>(x.date||'').slice(0,7)).filter(Boolean).sort();const first=ks[0]&&ks[0]<cur?ks[0]:cur;
  const S0=statsMois(mSel);const liste=[];for(let k=cur;k>=first;k=kAdd(k,-1))liste.push(statsMois(k));
  let V=0,M=0,Q=0;for(const x of liste){V+=x.v;M+=x.m;Q+=x.q}
  const att=N.ventes.filter(v=>v.paye===false),attA=N.achats.filter(a=>a.paye===false);
  const grp=(L,k,f)=>{const G={};for(const x of L){const g=G[k(x)]??={nom:k(x),t:0,n:0};g.t+=f(x);g.n++}return Object.values(G).sort((a,b)=>b.t-a.t)};
  const GC=grp(att,v=>up(v.client)||'—',v=>totV(v).v),GF=grp(attA,a=>a.fournisseur||'—',a=>totA(a).a);
  const VS=valeurStock();
  m.innerHTML=`<div class="c"><div class="mois"><button id="aP" aria-label="Mois précédent" ${mSel<=first?'disabled':''}>‹</button><b>${mLong(mSel)}</b><button id="aN" aria-label="Mois suivant" ${mSel>=cur?'disabled':''}>›</button></div>
    <div class="big">${eur(S0.v)}</div><div class="sub">de ventes${S0.n?` · ${plur(S0.n,'vente')}`:''}</div>
    <div class="k3"><div class="k"><b class="pos">${eur(S0.m)}</b><span>marge${S0.v?' · '+Math.round(S0.taux*100)+' %':''}</span></div><div class="k"><b>${nb(S0.q)}</b><span>cartons</span></div><div class="k"><b>${S0.nc}</b><span>client${S0.nc>1?'s':''}</span></div></div>
    <div class="row" style="justify-content:space-between;margin-top:10px"><span class="m">Achats du mois : <b>${eur(S0.ach)}</b></span><button class="lnk" id="aV">Voir les ventes du mois ›</button></div></div>
   <div class="g2">
    <div class="c"><b>Paiements en attente</b><table style="margin-top:6px">
      <tr><td>Clients, à encaisser</td><td class="r"><span class="pill ${GC.length?'ko':'ok'}">${eur(r2(GC.reduce((t,g)=>t+g.t,0)))}</span></td></tr>
      ${GC.map(g=>`<tr class="grp lien" data-c="${esc(g.nom)}"><td>${esc(g.nom)} <span class="m">· ${plur(g.n,'vente')}</span></td><td class="r">${eur(r2(g.t))}</td></tr>`).join('')||'<tr><td class="m" colspan="2">Rien à encaisser.</td></tr>'}
      <tr><td style="padding-top:14px">Fournisseurs, à régler</td><td class="r" style="padding-top:14px"><span class="pill ${GF.length?'ko':'ok'}">${eur(r2(GF.reduce((t,g)=>t+g.t,0)))}</span></td></tr>
      ${GF.map(g=>`<tr class="grp lien" data-f="1"><td>${esc(g.nom)} <span class="m">· ${plur(g.n,'achat')}</span></td><td class="r">${eur(r2(g.t))}</td></tr>`).join('')||'<tr><td class="m" colspan="2">Rien à régler.</td></tr>'}</table></div>
    <div class="c tap" id="aS"><b>Valeur de mon stock</b><table style="margin-top:6px">
      <tr><td>Tout le stock, valeur d’achat</td><td class="r"><b>${eur(VS.va)}</b></td></tr>
      <tr><td>Tout le stock, valeur au prix de vente</td><td class="r"><b>${eur(VS.vv)}</b></td></tr>
      <tr><td class="m">Marge possible</td><td class="r pos">${eur(r2(VS.vv-VS.va))}</td></tr></table>
      <p class="m" style="margin:6px 0 0">${plur(VS.n,'vin')} · ${plur(VS.bt,'bouteille')}${VS.sansPa.length?` · sans coût d’achat (non comptés) : ${esc(VS.sansPa.map(s=>joli(s.nom)).join(', '))}`:''}${VS.sansPv.length?` · sans prix de vente : ${esc(VS.sansPv.map(s=>joli(s.nom)).join(', '))}`:''}</p></div></div>
   <div class="c"><b>Mois par mois</b> <span class="m">· touchez un mois</span><div class="scroll"><table style="margin-top:6px"><tr><th>Mois</th><th class="r">Cartons</th><th class="r">Ventes</th><th class="r">Marge</th><th class="r">Taux</th></tr>
     ${liste.map(x=>`<tr class="lien" data-k="${x.k}" ${x.k===mSel?'style="background:var(--winebg)"':''}><td style="white-space:nowrap">${MOISC[+x.k.slice(5)-1]} ${x.k.slice(2,4)}</td><td class="r">${nb(x.q)}</td><td class="r">${eur(x.v)}</td><td class="r"><b>${eur(x.m)}</b></td><td class="r m">${x.v?Math.round(x.taux*100)+' %':'—'}</td></tr>`).join('')}
     <tr class="ntot"><td>Total</td><td class="r">${nb(Q)}</td><td class="r">${eur(r2(V))}</td><td class="r">${eur(r2(M))}</td><td class="r">${V?Math.round(M/V*100)+' %':''}</td></tr></table></div>
     <p class="m" style="margin:6px 0 0">Les achats d’avant décembre 2026 sont dans votre Excel seulement.</p></div>`;
  $('#aP').onclick=()=>{mSel=kAdd(mSel,-1);rendre()};$('#aN').onclick=()=>{mSel=kAdd(mSel,1);rendre()};
  $('#aV').onclick=()=>{grV='mois';qV='';go('ventes');setTimeout(()=>document.getElementById('nM-'+mSel)?.scrollIntoView({behavior:'smooth'}),60)};
  $('#aS').onclick=()=>go('stock');
  m.querySelectorAll('tr[data-k]').forEach(tr=>tr.onclick=()=>{mSel=tr.dataset.k;rendre();scrollTo({top:0,behavior:'smooth'})});
  m.querySelectorAll('tr[data-c]').forEach(tr=>tr.onclick=()=>{grV='client';ouvC=tr.dataset.c;qV='';go('ventes')});
  m.querySelectorAll('tr[data-f]').forEach(tr=>tr.onclick=()=>{grA='attente';go('achats')});
}
function vVentes(m){const q=qV.trim().toLowerCase();
  const L=tri(N.ventes).filter(v=>!q||(v.client+' '+(v.lignes||[]).map(l=>l.vin).join(' ')).toLowerCase().includes(q)).filter(v=>grV!=='attente'||v.paye===false);
  let corps='';
  if(grV==='client'){const G={};for(const v of L)(G[up(v.client)]??=[]).push(v);
    corps=Object.entries(G).map(([c,X])=>{let t=0,mg=0,qq=0,att=0;for(const x of X){const T=totV(x);t+=T.v;mg+=T.m;qq+=T.q;if(x.paye===false)att+=T.v}
      return{c,X,t,mg,qq,att}}).sort((a,b)=>b.t-a.t).map(g=>`<div class="c"><div class="hd tap lien" data-oc="${esc(g.c)}" style="cursor:pointer"><div><b>${esc(g.c)}</b><div class="m">${plur(g.X.length,'vente')} · ${plur(r2(g.qq),'carton')} · marge ${eur(r2(g.mg))}${g.att?` · <span class="neg">${eur(r2(g.att))} à encaisser</span>`:''}</div></div><b>${eur(r2(g.t))}</b></div>
      ${ouvC===g.c||q?g.X.map(x=>carteEv('vente',x)).join(''):''}</div>`).join('')}
  else{const G={};for(const v of L)(G[(v.date||'').slice(0,7)||'—']??=[]).push(v);
    corps=Object.entries(G).sort((a,b)=>b[0].localeCompare(a[0])).map(([k,X])=>{const s=k==='—'?null:statsMois(k);let t=0;X.forEach(x=>t+=totV(x).v);
      return `<div class="c" id="nM-${k}"><div class="hd"><b>${k==='—'?'Sans date':mLong(k)}</b><span class="m">${q||grV==='attente'?eur(r2(t)):`${eur(s.v)} · marge ${eur(s.m)}`}</span></div>${X.map(x=>carteEv('vente',x)).join('')}</div>`}).join('')}
  m.innerHTML=`<div class="hd"><h2>Ventes</h2></div>
   <div class="chips" id="vG"><button data-g="mois" aria-pressed="${grV==='mois'}">Par mois</button><button data-g="client" aria-pressed="${grV==='client'}">Par client</button><button data-g="attente" aria-pressed="${grV==='attente'}">À encaisser</button></div>
   <input id="vQ" placeholder="Rechercher un client ou un vin" value="${esc(qV)}" style="margin-bottom:10px" aria-label="Rechercher">
   ${corps||`<div class="vide">${N.ventes.length?'Aucune vente trouvée.':'Aucune vente pour l’instant. Touchez « + Vente ».'}</div>`}`;
  $('#vG').onclick=e=>{const b=e.target.closest('[data-g]');if(b){grV=b.dataset.g;rendre()}};
  $('#vQ').oninput=e=>{qV=e.target.value;const p=e.target.selectionStart;rendre();const i=$('#vQ');i.focus();i.setSelectionRange(p,p)};
  m.querySelectorAll('[data-oc]').forEach(b=>b.onclick=()=>{ouvC=ouvC===b.dataset.oc?null:b.dataset.oc;rendre()});
  lierEv(m)}
function vAchats(m){const L=tri(N.achats).filter(a=>grA!=='attente'||a.paye===false);
  m.innerHTML=`<div class="hd"><h2>Achats fournisseurs</h2></div>
   <div class="chips" id="aG"><button data-g="liste" aria-pressed="${grA==='liste'}">Tous</button><button data-g="attente" aria-pressed="${grA==='attente'}">À régler</button></div>
   <p class="m">Coût d’un carton = ce que vous payez, transport compris. Les achats d’avant décembre 2026 sont dans votre Excel.</p>
   ${L.length?`<div class="c">${L.map(a=>carteEv('achat',a)).join('')}</div>`:`<div class="vide">${N.achats.length?'Rien à régler.':'Aucun achat pour l’instant. Touchez « + Achat ».'}</div>`}`;
  $('#aG').onclick=e=>{const b=e.target.closest('[data-g]');if(b){grA=b.dataset.g;rendre()}};lierEv(m)}
function vStock(m){const S=stocks(),q=qS.trim().toLowerCase();const VS=valeurStock();
  const L=S.filter(s=>(zeros||s.bt!==0)&&(!q||(s.nom+' '+(s.mill||'')).toLowerCase().includes(q)));
  m.innerHTML=`<div class="hd"><h2>Stock</h2></div>
   <div class="c"><table><tr><td>Tout le stock, valeur d’achat</td><td class="r"><b>${eur(VS.va)}</b></td></tr><tr><td>Tout le stock, valeur au prix de vente</td><td class="r"><b>${eur(VS.vv)}</b></td></tr><tr><td class="m">${plur(VS.n,'vin')} · ${plur(VS.bt,'bouteille')}</td><td class="r pos">marge possible ${eur(r2(VS.vv-VS.va))}</td></tr></table></div>
   <p class="m">Le stock = la somme de vos mouvements (entrées et sorties). Touchez un vin pour voir ses mouvements, les modifier, ou corriger le nombre.</p>
   <input id="sQ" placeholder="Rechercher un vin" value="${esc(qS)}" style="margin-bottom:8px" aria-label="Rechercher un vin">
   <label class="chk" style="margin-top:0"><input type="checkbox" id="sZ" ${zeros?'checked':''}><span>Montrer aussi les vins à 0</span></label>
   ${L.length?`<div class="c">${L.map(s=>`<div class="ev" data-k="${esc(s.k)}"><div><div class="t">${esc(joli(s.nom))} ${esc(s.mill||'')}</div><div class="d">${plur(r2(s.bt/(s.b||6)),'carton')}${s.paC?` · ${eur(r2(s.bt/(s.b||6)*s.paC))} à l’achat`:' · sans coût d’achat'}${s.pvC?` · ${eur(r2(s.bt/(s.b||6)*s.pvC))} à la vente`:''}</div><div class="d">Prix public moyen : ${s.pub?`<b style="color:var(--ink)">${eur(s.pub)}</b> la bouteille`:'à renseigner'}${s.pvC&&s.pub?` · vous : ${eur(r2(s.pvC/(s.b||6)))}`:''}</div></div><div class="s ${s.bt<0?'neg':''}">${nb(s.bt)} <span class="m" style="font-weight:400">blle${Math.abs(s.bt)>1?'s':''}</span></div></div>`).join('')}</div>`
     :`<div class="vide">${N.stock.length?'Aucun vin trouvé.':'Aucun mouvement de stock pour l’instant.'}</div>`}`;
  $('#sQ').oninput=e=>{qS=e.target.value;const p=e.target.selectionStart;rendre();const i=$('#sQ');i.focus();i.setSelectionRange(p,p)};
  $('#sZ').onchange=e=>{zeros=e.target.checked;rendre()};
  m.querySelectorAll('[data-k]').forEach(e=>e.onclick=()=>ouvrir({t:'stockvin',k:e.dataset.k}))}
function vVins(m){const q=qW.trim().toLowerCase();const S=new Map(stocks().map(s=>[s.w?.id,s]));
  const L=N.vins.filter(w=>!q||(w.nom+' '+(w.mill||'')+' '+(w.app||'')+' '+(w.fourn||'')).toLowerCase().includes(q)).sort((a,b)=>joli(a.nom).localeCompare(joli(b.nom)));
  m.innerHTML=`<div class="hd"><h2>Mes vins</h2><button class="btn" id="wNew">+ Nouveau vin</button></div>
   <p class="m">Les fiches servent à remplir les prix quand vous saisissez une vente ou un achat. Changer une fiche ne modifie jamais une vente déjà faite.</p>
   <input id="wQ" placeholder="Rechercher un vin, une appellation, un fournisseur" value="${esc(qW)}" style="margin-bottom:10px" aria-label="Rechercher">
   ${L.length?`<div class="c">${L.slice(0,300).map(w=>{const s=S.get(w.id);return `<div class="ev" data-w="${esc(w.id)}"><div><div class="t">${esc(joli(w.nom))} ${esc(w.mill||'')} ${w.couleur?`<span class="tag">${esc(w.couleur)}</span>`:''} ${s&&s.bt>0?`<span class="tag or">${nb(s.bt)} en stock</span>`:''}</div><div class="d">${[w.app,w.fourn].filter(Boolean).map(esc).join(' · ')}</div></div><div class="s">${w.pv?eur(w.pv):'<span class="m">sans prix</span>'}<div class="m" style="font-weight:400">coût ${eur(w.pa)}</div></div></div>`}).join('')}</div>${L.length>300?`<p class="m">${L.length-300} autres : précisez la recherche.</p>`:''}`
     :`<div class="vide">Aucun vin.</div>`}`;
  $('#wQ').oninput=e=>{qW=e.target.value;const p=e.target.selectionStart;rendre();const i=$('#wQ');i.focus();i.setSelectionRange(p,p)};
  $('#wNew').onclick=()=>ouvrir({t:'vin',nom:'',b:6});
  m.querySelectorAll('[data-w]').forEach(e=>e.onclick=()=>{const w=trouve('vins',e.dataset.w);if(w)ouvrir({t:'vin',...w})})}
function vHist(m){const J=N.journal.slice().sort((a,b)=>(b.quand||'').localeCompare(a.quand||'')).slice(0,150);
  m.innerHTML=`<div class="hd"><h2>Historique</h2><button class="lnk" id="hX">‹ Retour</button></div><p class="m">Chaque enregistrement peut être annulé, puis refait.</p>
   ${J.length?`<div class="c">${J.map(j=>`<div class="ev" style="cursor:default"><div><div class="t" ${j.defait?'style="text-decoration:line-through;opacity:.6"':''}>${esc(j.texte)}</div><div class="d">${new Date(j.quand).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</div></div><div class="s"><button class="lnk" data-j="${esc(j.id)}" data-a="${j.defait?'re':'de'}">${j.defait?'Refaire':'Annuler'}</button></div></div>`).join('')}</div>`:'<div class="vide">Rien pour l’instant.</div>'}`;
  $('#hX').onclick=()=>go('accueil');
  m.querySelectorAll('[data-j]').forEach(b=>b.onclick=()=>b.dataset.a==='re'?refaire(b.dataset.j):defaire(b.dataset.j))}

/* ---------- reprise des données de l'ancienne appli (une seule fois, sur votre demande) ---------- */
const lireCol=c=>new Promise((res,rej)=>{let u=null;const t=setTimeout(()=>{u&&u();rej(new Error('délai dépassé'))},20000);
  u=db.collection(c).onSnapshot(s=>{if(s.metadata&&s.metadata.fromCache)return;clearTimeout(t);setTimeout(()=>u&&u(),0);res(s.docs.map(d=>({id:d.id,...d.data()})))},e=>{clearTimeout(t);rej(e)})});
async function reprendre(btn){if(occupe)return;
  if(N.ventes.length||meta('reprise')){toast('Les données ont déjà été reprises');return}
  occupe=true;btn.disabled=true;const P=$('#nPr'),T=$('#nPt');P.hidden=false;
  try{T.textContent='Lecture de l’ancienne appli…';
    const [ve,ac,cmd,st,cat]=await Promise.all(['ventes','achats','cmd','stock','cat'].map(lireCol));
    const ops=[];const parNom=new Map();
    const addVin=(id,d)=>{ops.push({k:'vins',id,data:d});parNom.set(norm(d.nom)+'|'+d.mill,id);if(!parNom.has(norm(d.nom)+'|'))parNom.set(norm(d.nom)+'|',id)};
    const idVin=(nom,mill)=>parNom.get(norm(nom)+'|'+String(mill||''))||parNom.get(norm(nom)+'|')||null;
    for(const c of cat){if(c.supprime||!String(c.nom||'').trim())continue;const n=+c.n||6;
      addVin('w'+c.id,{nom:String(c.nom).trim(),mill:String(c.mill||''),couleur:c.couleur||'',app:c.app||'',fourn:c.fourn||'',b:n,pa:c.achat!=null?+c.achat:(c.ht?r2(c.ht*n*1.2+3):null),pv:c.vente!=null?+c.vente:null,public:typeof c.public==='number'?c.public:null,note:'',src:'ancienne'})}
    for(const s of st){if(s.supprime)continue;let id=idVin(s.vin,s.mill);const o=id&&ops.find(x=>x.id===id);
      if(o){if(s.pa)o.data.pa=+s.pa;if(s.pv)o.data.pv=+s.pv;if(s.app&&!o.data.app)o.data.app=s.app;if(s.couleur&&!o.data.couleur)o.data.couleur=s.couleur}
      else{id='ws'+s.id;addVin(id,{nom:String(s.vin).trim(),mill:String(s.mill||''),couleur:s.couleur||'',app:s.app||'',fourn:'',b:+s.n||6,pa:s.pa?+s.pa:null,pv:s.pv?+s.pv:null,public:null,note:'',src:'ancienne'})}}
    /* ventes : regroupées par vente d'origine (commande) sinon par jour et client */
    const cmdOk=new Map(cmd.filter(c=>!c.supprime&&(c.statut==='validee'||c.statut==='recue')).map(c=>[c.id,c]));
    const G=new Map();for(const v of ve){if(v.supprime)continue;const c=v.cmd&&cmdOk.get(v.cmd);const k=c&&(c.ids||[]).includes(v.id)?'c'+c.id:'d'+(v.date||'')+'|'+up(v.client);(G.get(k)||G.set(k,[]).get(k)).push(v)}
    for(const [k,L] of G){const f=L[0];const refs=L.map(v=>v.ref).filter(Boolean);const paye=!L.some(v=>v.regle===false);const notes=[...new Set(L.map(v=>v.rem).filter(Boolean))].join(' ; ');
      ops.push({k:'ventes',id:'m'+k.slice(0,1)+(k[0]==='c'?f.cmd:f.id),data:{date:f.date||'',client:up(f.client),lignes:L.map(v=>{const id=idVin(v.vin,'');return{vin:String(v.vin).trim(),mill:'',q:v.q==null?1:+v.q,b:6,pv:+v.pv||0,pa:+v.pa||0,...(id?{vinId:id}:{})}}),
        paye,...(paye?{payeLe:L.map(v=>v.regleLe).filter(Boolean).sort().pop()||f.date||''}:{}),note:notes,refs,src:'ancienne',xl:true,cree:(f.date||'')+'T12:00:00.000Z'}})}
    /* achats : les commandes fournisseur reçues font foi (les lignes en double sont ignorées) */
    const dansCmd=new Set();for(const c of cmdOk.values())if(c.type==='achat'){(c.ids||[]).forEach(i=>dansCmd.add(i));
      ops.push({k:'achats',id:'ma'+c.id,data:{date:c.date,fournisseur:c.tiers||'',lignes:(c.lignes||[]).filter(l=>+l.q>0).map(l=>{const id=idVin(l.nom,l.mill);return{vin:String(l.nom).trim(),mill:String(l.mill||''),q:+l.q,b:+l.n||6,pa:+l.pa||0,...(id?{vinId:id}:{})}}),paye:c.paye!==false,...(c.paye!==false&&c.payeLe?{payeLe:c.payeLe}:{}),mode:c.mode||'',note:'',src:'ancienne',xl:true,cree:(c.date||'')+'T12:00:00.000Z'}})}
    const GA=new Map();for(const a of ac){if(a.supprime||a.cmd)continue;const k=(a.date||'')+'|'+(a.fournisseur||'');(GA.get(k)||GA.set(k,[]).get(k)).push(a)}
    for(const [k,L] of GA)ops.push({k:'achats',id:'ml'+L[0].id,data:{date:L[0].date,fournisseur:L[0].fournisseur||'',lignes:L.map(a=>({vin:a.vin,mill:'',q:+a.cartons||0,b:+a.n||6,pa:+a.prixCarton||0})),paye:!L.some(a=>a.paye===false),mode:'',note:'',src:'ancienne',xl:true,cree:(L[0].date||'')+'T12:00:00.000Z'}});
    /* stock : un mouvement « stock de départ » par vin, au chiffre de l'ancienne appli */
    const dep=today();let nbS=0;
    for(const s of st){if(s.supprime)continue;const n=+s.n||6;let out=0;for(const v of ve){if(v.supprime||up(v.vin)!==up(s.vin))continue;const d=v.date||'';if(d&&d>=s.depuis)out+=(v.q??1)*n}
      const perso=(s.perso||[]).reduce((t,x)=>t+(+x.b||0),0);const bt=r2((+s.entree||0)+(+s.ajust||0)-out-perso);if(!bt)continue;nbS++;
      const id=idVin(s.vin,s.mill);ops.push({k:'stock',id:'mst'+s.id,data:{date:dep,vin:String(s.vin).trim(),mill:String(s.mill||''),...(id?{vinId:id}:{}),bt,motif:'inventaire',note:'stock de départ repris de l’ancienne appli',pa:s.pa?+s.pa:null}})}
    const maj=new Date().toISOString();let i=0;
    for(const o of ops){await poser(o.k,o.id,{...o.data,maj});i++;if(i%5===0||i===ops.length){P.querySelector('i').style.width=Math.round(i/ops.length*100)+'%';T.textContent=`Reprise en cours : ${i} sur ${ops.length}…`}}
    const nV=ops.filter(o=>o.k==='ventes').length,nA=ops.filter(o=>o.k==='achats').length,nW=ops.filter(o=>o.k==='vins').length;
    await poser('meta','reprise',{quand:maj,ventes:nV,achats:nA,vins:nW,stock:nbS});
    toast(`Reprise terminée : ${nV} ventes, ${nA} achats, ${nbS} vins en stock, ${nW} fiches`)}
  catch(err){T.textContent='La reprise s’est arrêtée : '+(err?.message||err)+'. Rien n’est perdu, réessayez.';btn.disabled=false}
  finally{occupe=false;rendre()}}
function vBienvenue(m){if(window.NEGOCE_AUTONOME){m.innerHTML=`<div class="c"><h2>Bienvenue</h2><p>Vos ventes, achats et stock sont dans le fichier <b>negoce-donnees.json</b> de votre Google Drive, comme pour Ma Cave.</p><p class="m">Reliez votre Drive une fois sur cet appareil pour les retrouver. Ensuite, tout se met à jour tout seul, même entre le téléphone et l’ordinateur.</p><button class="btn p" id="nRe" style="width:100%">Relier mon Google Drive</button><p class="m" id="nPt"></p></div>`;
    $('#nRe').onclick=async e=>{e.currentTarget.disabled=true;$('#nPt').textContent='Connexion à Google…';try{await window.NegoceSync.relier();$('#nPt').textContent='Relié. Chargement de vos données…'}catch(err){$('#nPt').textContent=err.message;e.currentTarget.disabled=false}};return}
  m.innerHTML=`<div class="c"><h2>Bienvenue dans la nouvelle appli</h2>
  <p>Trois registres séparés : <b>Ventes</b>, <b>Achats</b> fournisseurs et <b>Stock</b>. Chaque vente, achat ou mouvement de stock se saisit à la main, et se modifie ou se supprime en le touchant.</p>
  <p class="m">Première étape : reprendre vos données de l’ancienne appli (ventes depuis décembre 2025, achats de décembre, stock actuel, fiches de vins). L’ancienne appli reste intacte.</p>
  <button class="btn p" id="nRe" style="width:100%">Reprendre mes données</button><div id="nPr" hidden><div class="prog"><i></i></div><p class="m" id="nPt"></p></div></div>`;
  $('#nRe').onclick=e=>reprendre(e.currentTarget)}

/* ---------- rendu ---------- */
function rendre(){const m=$('#nPg');if(!m)return;const vide=pret.ventes&&pret.meta&&!N.ventes.length&&!meta('reprise');
  if(vue!=='hist'&&vide&&!N.achats.length&&!N.stock.length){$('#nPr')&&!$('#nPr').hidden?0:vBienvenue(m);$('#nFab').hidden=true;return}
  ({accueil:vAccueil,ventes:vVentes,achats:vAchats,stock:vStock,vins:vVins,hist:vHist})[vue](m);
  const fab=$('#nFab');fab.hidden=!['accueil','ventes','achats','stock'].includes(vue);fab.textContent=vue==='achats'?'+ Achat':vue==='stock'?'+ Mouvement':'+ Vente'}
let rt=null;const plus=()=>{clearTimeout(rt);rt=setTimeout(()=>{const a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.closest('#nPg')&&!/^[vsw]Q$/.test(a.id))return;rendre()},80)};

window.demarrerNouvelle=async function(){if(window._nvOk){document.documentElement.classList.add('nv');rendre();return}window._nvOk=true;
  document.documentElement.classList.add('nv');try{localStorage.setItem('negoce-ui','2')}catch{}
  const r=document.getElementById('n');
  r.innerHTML=`<div class="top"><h1>Mon négoce</h1><span class="etat" id="nE">Connexion…</span><button id="nH">↺ Historique</button>${window.NEGOCE_AUTONOME?'<button id="nSy" title="Google Drive">Drive</button>':''}<button id="nOld" ${window.NEGOCE_AUTONOME?'hidden':''} title="Revenir à l’ancienne appli">Ancienne</button></div>
   <div class="pg" id="nPg"><p class="m">Chargement…</p></div><button class="fab" id="nFab" hidden>+ Vente</button>
   <div class="bar" id="nB"></div><div class="vol" id="nV" hidden><div class="volin" id="nVi" role="dialog" aria-modal="true"></div></div>
   <div class="dl" id="nDl" hidden></div><div class="toast" id="nT" role="status"></div>`;
  barre();
  $('#nB').onclick=e=>{const b=e.target.closest('[data-v]');if(b)go(b.dataset.v)};
  $('#nH').onclick=()=>go('hist');
  if(window.NEGOCE_AUTONOME){const sy=$('#nSy');addEventListener('negoce-sync',e=>{const d=e.detail;$('#nE').textContent=d.t;sy.textContent=d.k==='err'?'Reconnecter':d.k==='ok'?'Drive ✓':'Drive'});
    sy.onclick=async()=>{const S=window.NegoceSync;try{if(!S.relie()||!S.valide())await S.relier();else await S.sync()}catch(err){toast(err.message)}}}
  $('#nOld').onclick=()=>{document.documentElement.classList.remove('nv');try{localStorage.setItem('negoce-ui','1')}catch{}};
  $('#nFab').onclick=()=>vue==='achats'?nouvelAchat():vue==='stock'?nouveauMvt(null,1):nouvelleVente();
  $('#nV').onclick=e=>{if(e.target.id==='nV')$('#fX')?.click()};
  try{const x=JSON.parse(localStorage.getItem(KB)||'null');if(x&&x.t&&x.t!=='stockvin')setTimeout(()=>ouvrir(x),400)}catch{}
  const t=setTimeout(()=>{$('#nE').textContent='Hors connexion'},10000);
  db=await claude.use('db');
  if(window.NEGOCE_AUTONOME){clearTimeout(t);$('#nE').textContent=window.NegoceSync.relie()?'Sur cet appareil':'Drive non relié'}
  if(!db){clearTimeout(t);$('#nE').textContent='Hors connexion';$('#nPg').innerHTML='<p class="m">Connectez-vous à Claude pour voir vos données.</p>';return}
  for(const [k,c] of Object.entries(COL))db.collection(c).onSnapshot(s=>{if(s.metadata&&s.metadata.fromCache&&!s.docs.length)return;clearTimeout(t);
    N[k]=s.docs.map(d=>({id:d.id,...d.data()}));pret[k]=true;if(!window.NEGOCE_AUTONOME)$('#nE').textContent='À jour';plus()},()=>{$('#nE').textContent='Erreur de connexion'});
};
try{if(window.NEGOCE_AUTONOME||localStorage.getItem('negoce-ui')==='2')window.demarrerNouvelle()}catch{}
}
