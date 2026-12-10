/* Mon négoce (appli autonome) — stockage.
   Les données vivent sur l'appareil (IndexedDB) et dans le fichier negoce-donnees.json du Google Drive, comme Ma Cave.
   Chaque document porte sa date de modification (maj) : à la synchronisation, pour chaque document, la version la plus récente gagne.
   Une suppression laisse une « pierre tombale » {supprime:true, maj} pour que l'autre appareil la reçoive aussi.
   Cet objet imite l'interface db utilisée par l'appli (collection().onSnapshot, doc().set/delete). */
'use strict';
(function(){
const COLS=['n_ventes','n_achats','n_stock','n_vins','n_journal','n_meta'];
const now=()=>new Date().toISOString();
const K=k=>'negoce_'+k; /* clés à part : Ma Cave partage la même adresse de site */
/* ---------- IndexedDB ---------- */
const idb={db:null,
  open(){return this.db||(this.db=new Promise((ok,ko)=>{const r=indexedDB.open('negoce-donnees',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)}))},
  async get(k){const d=await this.open();return new Promise((ok,ko)=>{const r=d.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)})},
  async set(k,v){const d=await this.open();return new Promise((ok,ko)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>ok();t.onerror=()=>ko(t.error)})}};
/* ---------- état ---------- */
let D=Object.fromEntries(COLS.map(c=>[c,{}]));
const subs={};
const vivants=c=>Object.entries(D[c]||{}).filter(([,d])=>!d.supprime).map(([id,d])=>({id,data:()=>d}));
const avertir=c=>(subs[c]||[]).forEach(cb=>{try{cb({docs:vivants(c),metadata:{fromCache:false}})}catch(e){console.error(e)}});
const avertirTout=()=>COLS.forEach(avertir);
const garder=async(sync=true)=>{await idb.set('etat',D);if(sync)Sync.planifier()};
function fusion(autre){let n=0;if(!autre||typeof autre!=='object')return 0;const lim=new Date(Date.now()+60000).toISOString();
  for(const c of COLS){const A=autre[c];if(!A||typeof A!=='object')continue;D[c]=D[c]||{};
    for(const [id,d0] of Object.entries(A)){if(!d0||typeof d0!=='object')continue;let d=d0;if(String(d.maj||'')>lim)d={...d,maj:now()};const x=D[c][id];
      if(!x||String(d.maj||'')>String(x.maj||'')){D[c][id]=d;n++}}}
  return n}
const contenu=()=>({app:'negoce',version:1,date:now(),...D});
/* ---------- interface db ---------- */
const db={
  collection(c){return{onSnapshot(cb,err){(subs[c]=subs[c]||[]).push(cb);setTimeout(()=>cb({docs:vivants(c),metadata:{fromCache:false}}),0);return()=>{subs[c]=(subs[c]||[]).filter(x=>x!==cb)}}}},
  doc(p){const [c,id]=p.split('/');return{
    async set(data){D[c]=D[c]||{};D[c][id]={...data,maj:data.maj&&data.maj>((D[c][id]||{}).maj||'')?data.maj:now()};await garder();avertir(c)},
    async delete(){D[c]=D[c]||{};D[c][id]={supprime:true,maj:now()};await garder();avertir(c)}}}};

/* ---------- Google Drive (même principe que Ma Cave) ---------- */
const Sync={
  FICHIER:'negoce-donnees.json',SCOPE:'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly',
  token:null,exp:0,timer:null,busy:false,
  cid(){return (localStorage.getItem(K('cid'))||'542423062328-qjc7nc5v36f9kbe5p10agt7lk132fuce.apps.googleusercontent.com').trim()},
  relie(){return !!localStorage.getItem(K('relie'))},
  valide(){return this.token&&Date.now()<this.exp},
  restaurer(){try{const t=JSON.parse(localStorage.getItem(K('tok'))||'null');if(t&&t.exp>Date.now()){this.token=t.token;this.exp=t.exp}}catch(e){}},
  etat(t,k){window.dispatchEvent(new CustomEvent('negoce-sync',{detail:{t,k}}))},
  gis(){if(window.google&&google.accounts&&google.accounts.oauth2)return Promise.resolve();
    return new Promise((ok,ko)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=ok;s.onerror=()=>ko(new Error('Google est injoignable (hors ligne ?)'));document.head.appendChild(s)})},
  relier(){if(this.enCours)return this.enCours;this.enCours=this.relier0().finally(()=>{this.enCours=null});return this.enCours},
  async relier0(){await this.gis();
    await new Promise((ok,ko)=>{const tc=google.accounts.oauth2.initTokenClient({client_id:this.cid(),scope:this.SCOPE,
      callback:r=>{if(r.error)return ko(new Error(r.error_description||r.error));this.token=r.access_token;this.exp=Date.now()+((+r.expires_in||3600)-120)*1000;
        try{localStorage.setItem(K('tok'),JSON.stringify({token:this.token,exp:this.exp}))}catch(e){}localStorage.setItem(K('relie'),'1');ok()},
      error_callback:e=>ko(new Error(e&&e.type==='popup_closed'?'Fenêtre Google fermée':'Connexion Google refusée'))});
      tc.requestAccessToken({prompt:this.relie()?'':'consent'})});
    await this.sync()},
  async api(url,opt={}){const r=await fetch(url,{...opt,headers:{...(opt.headers||{}),Authorization:'Bearer '+this.token}});
    if(r.status===401){this.token=null;localStorage.removeItem(K('tok'));throw new Error('reconnecter')}
    if(!r.ok)throw new Error('Google Drive a répondu '+r.status);return r},
  async chercher(nom){const q=encodeURIComponent(`name='${nom}' and trashed=false`);
    const j=await (await this.api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`)).json();return (j.files||[])[0]},
  async creer(nom,txt){const b='ngb'+Date.now(),meta={name:nom,mimeType:'application/json'};
    const body=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${txt}\r\n--${b}--`;
    return (await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body})).json()},
  async maj(id,txt){await this.api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`,{method:'PATCH',headers:{'Content-Type':'application/json; charset=UTF-8'},body:txt})},
  planifier(){if(!this.relie())return;this.etat('Modifié','run');clearTimeout(this.timer);this.timer=setTimeout(()=>this.sync(),2500)},
  /* fichiers « negoce-reprise-… » déposés par Claude sur le Drive : lus une fois, fusionnés */
  async reprises(){const q=encodeURIComponent("name contains 'negoce-reprise-' and trashed=false");
    const j=await (await this.api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name)&pageSize=50`)).json();
    let lus=[];try{lus=JSON.parse(localStorage.getItem(K('reprises'))||'[]')}catch(e){}let n=0;
    for(const f of j.files||[]){if(lus.includes(f.id))continue;try{n+=fusion(JSON.parse(await (await this.api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).text()));lus.push(f.id)}catch(e){if(e.message==='reconnecter')throw e}}
    localStorage.setItem(K('reprises'),JSON.stringify(lus));return n},
  async sync(){
    if(!this.relie()){this.etat('Drive non relié','');return}
    if(!navigator.onLine){this.etat('Hors ligne','run');return}
    if(!this.valide()){this.etat('Toucher pour reconnecter','err');return}
    if(this.busy){this.planifier();return}
    this.busy=true;this.etat('Synchronisation…','run');
    try{const f=await this.chercher(this.FICHIER);let distant='';
      if(f){distant=await (await this.api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).text();try{fusion(JSON.parse(distant))}catch(e){}}
      await this.reprises();
      const moi=JSON.stringify(contenu());const sansDate=t=>{try{const o=JSON.parse(t);delete o.date;return JSON.stringify(o)}catch(e){return ''}};
      if(!f)await this.creer(this.FICHIER,moi);else if(sansDate(moi)!==sansDate(distant))await this.maj(f.id,moi);
      const mois=now().slice(0,7),nom=`negoce-sauvegarde-${mois}.json`;
      if(localStorage.getItem(K('mois'))!==mois){if(!(await this.chercher(nom)))await this.creer(nom,moi);localStorage.setItem(K('mois'),mois)}
      await garder(false);localStorage.setItem(K('der'),now());this.etat('Drive à jour','ok');avertirTout()}
    catch(e){this.etat(e.message==='reconnecter'?'Toucher pour reconnecter':'Erreur Drive : '+e.message,'err')}
    finally{this.busy=false}}};

window.NegoceSync=Sync;
const pret=(async()=>{try{const e=await idb.get('etat');if(e&&typeof e==='object')for(const c of COLS)D[c]=e[c]||{}}catch(e){}
  Sync.restaurer();if(Sync.relie())setTimeout(()=>Sync.sync(),300);
  /* reconnexion automatique (comme Ma Cave) : si l'accès Google a expiré, le premier toucher n'importe où le renouvelle, sans rien demander */
  if(Sync.relie())Sync.gis().catch(()=>{});let essai=0;
  document.addEventListener('click',()=>{if(!Sync.relie()||Sync.valide()||Sync.enCours||Date.now()-essai<120000)return;essai=Date.now();
    Sync.relier().catch(()=>Sync.etat('Toucher pour reconnecter','err'))},true);
  addEventListener('online',()=>Sync.sync());document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')Sync.sync()});})();
/* même porte d'entrée que dans Claude : await claude.use('db') */
window.claude={use:async n=>{if(n!=='db')return null;await pret;return db}};
})();
