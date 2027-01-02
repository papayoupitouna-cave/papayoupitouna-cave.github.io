/* Mes courses (appli autonome) : stockage.
   Tout vit sur l'appareil (IndexedDB) et dans mes-courses-donnees.json sur le Google Drive de son utilisateur ; rien dans ce site.
   _m : date de modification, la plus récente gagne. _x : supprimé. Toutes les clés sont à part (préfixe « courses »).
   Fichier fabriqué à partir de mes-dvd/store.js. */
'use strict';
(function(){
const FICHIERS=[{nom:'mes-courses-donnees.json',cols:['stats','garmin','coeur','seances','matins','tests','sorties','jeu','prev'],aj:'mes-courses-ajout'},{nom:'mes-courses-details.json',cols:['detail'],aj:'mes-courses-fiche'}];
const COLS=FICHIERS.flatMap(f=>f.cols),now=()=>new Date().toISOString(),K=k=>'courses_'+k;
const idb={db:null,
  open(){return this.db||(this.db=new Promise((ok,ko)=>{const r=indexedDB.open('mes-courses',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)}))},
  async get(k){const d=await this.open();return new Promise((ok,ko)=>{const r=d.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)})},
  async set(k,v){const d=await this.open();return new Promise((ok,ko)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>ok();t.onerror=t.onabort=()=>ko(t.error)})}};
const D=Object.fromEntries(COLS.map(c=>[c,{}])),subs={},sale=new Set();
const ls={get(k){try{return localStorage.getItem(K(k))}catch{return null}},set(k,v){try{localStorage.setItem(K(k),v)}catch{}},del(k){try{localStorage.removeItem(K(k))}catch{}}};
const net=d=>{const {_m,_x,...o}=d||{};return o},vu=(c,id)=>{const d=D[c][id],e=!!d&&!d._x;return{exists:e,id,data:()=>e?net(d):undefined}};
const avertir=c=>{const docs=Object.keys(D[c]).map(id=>vu(c,id)).filter(d=>d.exists);(subs[c]||[]).forEach(cb=>cb({docs}))};
function salir(c){sale.add(c);ls.set('sale',[...sale].join())}
async function garder(c){await idb.set(c,D[c]);avertir(c)}
function fusion(o){const ch=new Set(),lim=new Date(Date.now()+60000).toISOString();let n=0;
  for(const c of COLS)for(const [id,d0] of Object.entries(o&&typeof o[c]==='object'&&o[c]||{})){if(!d0||typeof d0!=='object')continue;
    const d=String(d0._m||'')>lim?{...d0,_m:now()}:d0,x=D[c][id];if(!x||String(d._m||'')>String(x._m||'')){D[c][id]=d;ch.add(c);n++}}
  return {n,ch}}
let seq=0;
async function ecrire(c,id,d){const av=D[c][id];D[c][id]=d;try{salir(c);await garder(c)}catch(e){if(av)D[c][id]=av;else delete D[c][id];throw e}Sync.planifier()}
const suivre=(c,f)=>{(subs[c]=subs[c]||[]).push(f);setTimeout(()=>avertir(c),0)};
const db={collection:c=>({onSnapshot:cb=>suivre(c,cb)}),
  doc(p){const [c,id]=p.split('/');return{onSnapshot:cb=>suivre(c,()=>cb(vu(c,id))),set:d=>ecrire(c,id,{...d,_m:now()}),delete:()=>ecrire(c,id,{_x:true,_m:now()})}}};

const API='https://www.googleapis.com/drive/v3/files',UP='https://www.googleapis.com/upload/drive/v3/files';
const Sync={
  SCOPE:'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly',
  CID:'542423062328-qjc7nc5v36f9kbe5p10agt7lk132fuce.apps.googleusercontent.com',
  token:null,exp:0,timer:null,busy:false,encore:false,dernier:['',''],
  relie:()=>!!ls.get('relie'),valide(){return this.token&&Date.now()<this.exp},
  restaurer(){try{const t=JSON.parse(ls.get('tok')||'null');if(!this.valide()&&t&&t.exp>Date.now()){this.token=t.token;this.exp=t.exp}}catch{}},
  /* Ma Cave et Mon négoce : même adresse, même identifiant Google, mêmes droits. Leur accès encore valable évite une nouvelle fenêtre. */
  emprunter(){for(const k of ['mc_tok','negoce_tok','mesdvd_tok'])try{const t=JSON.parse(localStorage.getItem(k)||'null');if(t?.token&&t.exp>Date.now()+60000){this.token=t.token;this.exp=t.exp;return true}}catch{}return false},
  etat(t,k){this.dernier=[t,k];window.dispatchEvent(new CustomEvent('courses-sync',{detail:{t,k}}))},
  /* Google ne connaît que l'adresse de Mes DVD : la réponse y arrive, puis elle est renvoyée ici aussitôt (première ligne de mes-dvd/store.js). */
  /* Connexion par page complète (pas de fenêtre, qui est bloquée dans l'appli installée) : on part chez Google, on revient ici avec l'accès dans l'adresse. */
  partir(silence){const etat='courses.'+Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    ls.set('etat',JSON.stringify({etat,silence:!!silence,hash:location.hash,t:Date.now()}));
    const p=new URLSearchParams({client_id:this.CID,redirect_uri:location.origin+'/mes-dvd/',response_type:'token',scope:this.SCOPE,state:etat});
    const c=this.autre?null:ls.get('compte');if(c)p.set('login_hint',c);
    if(silence)p.set('prompt','none');else if(!c||this.autre)p.set('prompt','select_account');
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+p)},
  retour(){const p=new URLSearchParams(location.hash.slice(1));if(!p.has('state')||!(p.has('access_token')||p.has('error')))return;
    let e={};try{e=JSON.parse(ls.get('etat')||'{}')}catch{}ls.del('etat');
    history.replaceState(null,'',location.pathname+(/^#[a-z-]+$/.test(e.hash||'')?e.hash:''));
    if(!e.etat||p.get('state')!==e.etat||Date.now()-e.t>9e5)return;
    if(p.has('access_token')){this.token=p.get('access_token');this.exp=Date.now()+((+p.get('expires_in')||3600)-120)*1000;ls.set('tok',JSON.stringify({token:this.token,exp:this.exp}));ls.set('relie','1');ls.del('echec')}
    else if(e.silence)ls.set('echec',String(Date.now()));
    else this.refus='Google a refusé ('+p.get('error')+'). Recommence en choisissant le compte Gmail de Ma Cave, puis touche Continuer.'},
  /* Sans rien toucher : seulement à l'ouverture ou au retour dans l'appli, jamais pendant une saisie ; pas plus d'un essai raté par demi-heure. */
  seul(){if(!this.relie()||this.valide()||!navigator.onLine)return false;if(this.emprunter())return false;
    if(!ls.get('compte')||Date.now()-(+ls.get('echec')||0)<18e5||document.querySelector('dialog[open]')||document.activeElement?.value)return false;
    this.partir(true);return true},
  async relier(){if(!navigator.onLine)throw new Error('Il faut une connexion internet pour relier Google Drive.');
    if(!this.autre&&!this.valide()&&this.emprunter()){ls.set('relie','1');await this.sync();if(this.valide())return}
    this.partir(false);return new Promise(()=>{})},
  async api(u,o={}){const r=await fetch(u,{...o,headers:{...o.headers,Authorization:'Bearer '+this.token}});
    if(r.status===401){this.token=null;ls.del('tok');throw new Error('reconnecter')}
    if(!r.ok)throw new Error('Google Drive a répondu '+r.status);return r},
  async lister(q,n=50){return (await (await this.api(`${API}?q=${encodeURIComponent(q+' and trashed=false')}&spaces=drive&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=${n}`)).json()).files||[]},
  async creer(nom,txt){const b='crs'+Date.now(),T='Content-Type: application/json; charset=UTF-8\r\n\r\n';
    return (await this.api(UP+'?uploadType=multipart&fields=id,modifiedTime',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body:`--${b}\r\n${T}${JSON.stringify({name:nom,mimeType:'application/json'})}\r\n--${b}\r\n${T}${txt}\r\n--${b}--`})).json()},
  async remplacer(id,txt){return (await this.api(`${UP}/${id}?uploadType=media&fields=id,modifiedTime`,{method:'PATCH',headers:{'Content-Type':'application/json; charset=UTF-8'},body:txt})).json()},
  planifier(){if(!this.relie())return;this.etat('Modifié, envoi en cours','run');clearTimeout(this.timer);this.timer=setTimeout(()=>this.sync(),2500)},
  async sync(){
    if(!this.relie())return this.etat('Relier à Google Drive','');
    if(!navigator.onLine)return this.etat('Hors ligne','run');
    if(!this.valide())return this.etat('Toucher pour reconnecter Drive','err');
    if(this.busy){this.encore=true;return}
    this.busy=true;this.etat('Synchronisation…','run');
    try{
      if(!ls.get('compte')){const c=(await (await this.api('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).json()).user?.emailAddress;if(c)ls.set('compte',c)}
      for(const F of FICHIERS){const f=(await this.lister(`name='${F.nom}'`,1))[0];
        if(f&&ls.get('mt_'+F.nom)!==f.modifiedTime){const o=JSON.parse(await (await this.api(`${API}/${f.id}?alt=media`)).text());
          const {ch}=fusion(o);for(const c of ch)await garder(c);
          for(const c of F.cols)if(Object.entries(D[c]).some(([id,d])=>String(d._m||'')>String(o[c]?.[id]?._m||'')))salir(c)}
        {const kl=F===FICHIERS[0]?'lus':'lus2';let lus=[];try{lus=JSON.parse(ls.get(kl)||'[]')}catch{} /* fichiers « mes-courses-ajout… » préparés par Claude : lus une fois */
          for(const a of await this.lister(`name contains '${F.aj}'`))if(!lus.includes(a.id+a.modifiedTime)&&a.name.startsWith(F.aj)){const {ch}=fusion(JSON.parse(await (await this.api(`${API}/${a.id}?alt=media`)).text()));for(const c of ch){salir(c);await garder(c)}lus.push(a.id+a.modifiedTime)}
          ls.set(kl,JSON.stringify(lus))}
        const vide=F.cols.every(c=>!Object.keys(D[c]).length);let m=f;
        if(!vide&&(!f||F.cols.some(c=>sale.has(c)))){F.cols.forEach(c=>sale.delete(c));
          const txt=JSON.stringify({app:'mes-courses',version:1,date:now(),...Object.fromEntries(F.cols.map(c=>[c,D[c]]))});
          try{m=f?await this.remplacer(f.id,txt):await this.creer(F.nom,txt)}catch(e){F.cols.forEach(salir);throw e}
          ls.set('sale',[...sale].join())}
        if(m)ls.set('mt_'+F.nom,m.modifiedTime)}
      const mois=now().slice(0,7),nom=`mes-courses-sauvegarde-${mois}.json`;
      if(ls.get('mois')!==mois&&Object.keys(D.stats).length){if(!(await this.lister(`name='${nom}'`,1)).length)await this.creer(nom,JSON.stringify({app:'mes-courses',version:1,date:now(),...D}));ls.set('mois',mois)}
      this.etat('Drive à jour','ok')}
    catch(e){e.message==='reconnecter'?this.etat('Toucher pour reconnecter Drive','err'):this.etat('Drive : nouvel essai bientôt','err');console.warn(e)}
    finally{this.busy=false;if(this.encore||sale.size&&this.valide()){const vite=this.encore;this.encore=false;clearTimeout(this.timer);this.timer=setTimeout(()=>this.sync(),vite?800:30000)}}}};
Sync.retour();Sync.restaurer();
const pret=(async()=>{for(const c of COLS)try{D[c]=await idb.get(c)||{}}catch{}
  (ls.get('sale')||'').split(',').filter(c=>COLS.includes(c)).forEach(c=>sale.add(c));
  try{navigator.storage?.persist?.()}catch{}
  if(Sync.seul())return new Promise(()=>{});
  setTimeout(()=>Sync.sync(),300);
  addEventListener('online',()=>Sync.sync());addEventListener('offline',()=>Sync.sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!Sync.seul())Sync.sync()})})();
window.MesCourses={vide:()=>!D.stats.profil,db:async()=>{await pret;return db},Sync,idb};
})();
