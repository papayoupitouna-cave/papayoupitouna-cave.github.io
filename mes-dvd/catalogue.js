/* Catalogue de films : téléchargé depuis le jeu de données public laurentpellet/allocine, réduit, puis gardé sur l'appareil. Tourne à part (worker). */
const SRC='https://raw.githubusercontent.com/laurentpellet/allocine/HEAD/data/films.csv';
const G=[[/Animation|Dessin/,'Animation'],[/Concert|Opéra|Ballet|Spectacle/,'Concert et spectacle'],[/Documentaire|Sportif/,'Documentaire'],[/horreur/,'Horreur'],[/Science Fiction/,'Science-fiction'],[/Western/,'Western'],[/Guerre/,'Guerre'],[/Comédie dramatique/,'Comédie dramatique'],[/Comédie/,'Comédie'],[/Fantastique/,'Fantastique'],[/Historique|Péplum/,'Historique'],[/Action|Arts Martiaux/,'Action'],[/Policier|Judiciaire/,'Policier'],[/Thriller|Espionnage/,'Thriller'],[/Aventure/,'Aventure'],[/Romance/,'Romance'],[/Drame|Biopic/,'Drame'],[/Famille/,'Jeunesse']];
const genre=s=>{const a=s.split(/\s*,\s*/);if(/Animation|Dessin/.test(s))return'Animation';for(const x of a)for(const[r,g]of G)if(r.test(x))return g;return'Autre'};
onmessage=async()=>{try{
  const r=await fetch(SRC);if(!r.ok)throw 0;const rd=r.body.getReader(),de=new TextDecoder();let q=false,c='',row=[],H=null,n=0,dit=0;const out=new Map(),num=v=>v&&+v>0?+v:null;
  const fin=()=>{row.push(c);c='';if(!H)H=Object.fromEntries(row.map((h,i)=>[h.replace(/^﻿/,''),i]));else if(row.length>=Object.keys(H).length-1){const g=k=>(row[H[k]]||'').trim(),t=g('titre'),id=g('allocine_id');
    if(t&&id){const ca=g('cast'),y=+(g('annee_production')||g('date_sortie').slice(0,4))||null;out.set(id,[id,t,g('titre_original').slice(0,120),y,g('realisateur').slice(0,120),ca.length<140&&!/[.:"]\s/.test(ca)?ca:'',genre(g('genres')),num(g('note_spectateurs')),num(g('note_presse'))])}}row=[]};
  let pend=false;
  for(;;){const{done,value}=await rd.read();if(done)break;n+=value.length;const s=de.decode(value,{stream:true});
    for(let i=0;i<s.length;i++){const h=s[i];
      if(q){if(pend){pend=false;if(h==='"'){c+='"';continue}q=false}else{if(h==='"')pend=true;else c+=h;continue}}
      if(h==='"')q=true;else if(h===',')row.push(c),c='';else if(h==='\n')fin();else if(h!=='\r')c+=h}
    if(n-dit>5e5){dit=n;postMessage({n})}}
  if(c||row.length)fin();if(out.size<5000)throw 0;postMessage({films:[...out.values()]})
}catch{postMessage({erreur:1})}};
