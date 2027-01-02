// Mes courses : lit une activité sur connect.garmin.com (page ouverte et connectée) et la résume
// pour l'espace « Ma sortie ». Ne modifie rien dans Garmin. Aucune donnée personnelle dans ce fichier.
(()=>{
const GH={'connect-csrf-token':document.querySelector('meta[name="csrf-token"]')?.content||'',accept:'application/json'};
const gj=async u=>{const r=await fetch('/gc-api/'+u,{headers:GH,credentials:'include'});if(!r.ok)throw Error(u.split('?')[0]+' HTTP '+r.status);return r.json()};
const resume=(act,det,spl,met)=>{
 const S=act.summaryDTO||act,n=v=>typeof v==='number'&&isFinite(v)?v:null,R=(v,p=0)=>n(v)==null?undefined:+v.toFixed(p),D={};
 (det?.metricDescriptors||[]).forEach(m=>D[m.key]=m.metricsIndex);
 const col=(...k)=>{const i=k.map(x=>D[x]).find(x=>x!=null);return i==null?null:i},
 C={x:col('sumDistance'),t:col('sumDuration','sumElapsedDuration'),f:col('directHeartRate'),a:col('directElevation','directCorrectedElevation'),c:col('directDoubleCadence','directRunCadence'),w:col('directPower'),l:col('directStrideLength'),g:col('directGroundContactTime'),o:col('directVerticalOscillation'),la:col('directLatitude'),lo:col('directLongitude'),pc:col('directPerformanceCondition')},
 dbl=D.directDoubleCadence==null?2:1,
 P=(det?.activityDetailMetrics||[]).map(m=>{const o={};for(const k in C)o[k]=C[k]==null?null:n(m.metrics[C[k]]);if(o.c!=null)o.c*=dbl;return o}).filter(o=>o.x!=null&&o.t!=null);
 const out={d:(S.startTimeLocal||'').slice(0,10),h:(S.startTimeLocal||'').slice(11,16),km:R(S.distance/1000,2),s:R(S.duration),
 r:{fcm:R(S.averageHR),fcx:R(S.maxHR),fcn:R(S.minHR),dp:R(S.elevationGain),dm:R(S.elevationLoss),ax:R(S.maxElevation),an:R(S.minElevation),vx:R(S.maxSpeed*3.6,1),gap:S.avgGradeAdjustedSpeed>0?R(1000/S.avgGradeAdjustedSpeed):undefined,cad:R(S.averageRunCadence),cax:R(S.maxRunCadence),fou:R(S.strideLength),osc:R(S.verticalOscillation,1),rv:R(S.verticalRatio,1),gct:R(S.groundContactTime),pw:R(S.averagePower),pwx:R(S.maxPower),cal:R(S.calories),te:R(S.trainingEffect,1),tan:R(S.anaerobicTrainingEffect,1),tea:(S.aerobicTrainingEffectMessage||'').replace(/_\d+$/,'')||undefined,tna:(S.anaerobicTrainingEffectMessage||'').replace(/_\d+$/,'')||undefined,ch:R(S.activityTrainingLoad),tm:R(S.averageTemperature),eau:R(S.waterEstimated),pas:R(S.steps),bb:R(S.differenceBodyBattery),s0:R(S.beginPotentialStamina),s1:R(S.endPotentialStamina),mvt:R(S.movingDuration),tot:R(S.elapsedDuration),rec:R(S.recoveryHeartRate)}};
 if(met&&met.temp!=null)out.m={t:R((met.temp-32)/1.8),h:R(met.relativeHumidity),v:R(met.windSpeed*1.852),dir:met.windDirectionCompassPoint||undefined,c:met.weatherTypeDTO?.desc||undefined};
 const L=(spl?.lapDTOs||[]).filter(l=>l.distance>20),man=L.length>1&&(L.some(l=>/INTERVAL|ACTIVE|RECOVERY|REST|WARMUP|COOLDOWN/i.test(l.intensityType||'')&&!/^ACTIVE$/i.test(l.intensityType))||new Set(L.slice(0,-1).map(l=>Math.round(l.distance/50))).size>2);
 if(man)out.l=L.slice(0,60).map(l=>[R(l.distance),R(l.duration),R(l.averageHR)??0,R(l.maxHR)??0,(l.intensityType||'')[0]||'']);
 if(P.length<10)return out;
 for(const k of['a','la','lo'])if(C[k]!=null){let v=null;for(const p of P)p[k]==null?p[k]=v:v=p[k];v=null;for(const p of P.slice().reverse())p[k]==null?p[k]=v:v=p[k];if(v==null)C[k]=null}
 const X=P.map(p=>p.x),fin=X.at(-1);
 const at=(x,k)=>{let a=0,b=P.length-1;while(b-a>1){const m=a+b>>1;X[m]<=x?a=m:b=m}const p=P[a],q=P[b],u=q.x>p.x?(x-p.x)/(q.x-p.x):0;return p[k]==null?q[k]:q[k]==null?p[k]:p[k]+(q[k]-p[k])*Math.max(0,Math.min(1,u))};
 const pas=20,N=Math.max(1,Math.floor(fin/pas)),alt=C.a==null?null:Array.from({length:N+1},(_,i)=>at(i*pas,'a')).map((v,i,A)=>{const q=A.slice(Math.max(0,i-2),i+3);return q.reduce((a,b)=>a+b,0)/q.length});
 const brut=alt?alt.slice(1).map((v,i)=>v-alt[i]):null,sp=brut?brut.reduce((a,b)=>a+Math.max(0,b),0):0,sm=brut?brut.reduce((a,b)=>a+Math.max(0,-b),0):0,kp=sp&&S.elevationGain!=null?S.elevationGain/sp:1,km_=sm&&S.elevationLoss!=null?S.elevationLoss/sm:1;
 const den=(a,b)=>{if(!brut)return[null,null];let p=0,m=0;for(let i=Math.round(a/pas);i<Math.min(N,Math.round(b/pas));i++){if(brut[i]>0)p+=brut[i]*kp;else m-=brut[i]*km_}return[Math.round(p),Math.round(m)]};
 const moyT=(a,b,k)=>{let s=0,t=0,mx=null;for(let i=1;i<P.length;i++){if(X[i]<=a||X[i-1]>=b)continue;const v=P[i][k],d=Math.min(10,Math.max(0,P[i].t-P[i-1].t));if(v==null||(k!=='f'&&v<=0))continue;s+=v*d;t+=d;mx=mx==null?v:Math.max(mx,v)}return t?[s/t,mx]:[null,null]};
 out.k=[];for(let a=0;a<fin-80;a+=1000){const b=Math.min(a+1000,fin),f=moyT(a,b,'f'),e=den(a,b);out.k.push([+((b-a)/1000).toFixed(2),Math.round(at(b,'t')-at(a,'t')),f[0]&&Math.round(f[0]),f[1],e[0],e[1],...['c','w','l','g'].map(k=>{const v=moyT(a,b,k)[0];return v==null?null:Math.round(v)}),(v=>v==null?null:+v.toFixed(1))(moyT(a,b,'o')[0])])}
 const n_=Math.min(160,Math.max(20,Math.round(fin/50))),w=fin/n_,c={v:[],f:[],a:[],c:[]};
 for(let i=0;i<n_;i++){const a=i*w,b=a+w;c.v.push(Math.round((at(b,'t')-at(a,'t'))/w*1000));const f=moyT(a,b,'f')[0];c.f.push(f&&Math.round(f));if(alt)c.a.push(+at(a+w/2,'a').toFixed(1));const q=moyT(a,b,'c')[0];c.c.push(q&&Math.round(q))}
 if(!alt)delete c.a;if(C.f==null)delete c.f;if(C.c==null)delete c.c;out.c=c;
 if(C.f!=null){const h={};for(let i=1;i<P.length;i++){const d=Math.min(10,P[i].t-P[i-1].t);if(P[i].f!=null&&d>0)h[P[i].f]=(h[P[i].f]||0)+d}out.z=Object.entries(h).map(([b,t])=>[+b,Math.round(t)]).filter(q=>q[1])}
 if(C.pc!=null){const q=P.filter(p=>p.pc!=null&&Math.abs(p.pc)<=40);if(q.length>5){out.r.pc0=Math.round(q[Math.min(q.length-1,Math.max(0,q.findIndex(p=>p.t>=q[0].t+120)))].pc);out.r.pc1=Math.round(q.at(-1).pc)}}
 if(alt){const q={m:[0,0,0],f:[0,0,0],d:[0,0,0]};for(let a=0;a+100<=fin;a+=100){const i=a/pas,g=(alt[Math.min(N,i+5)]-alt[i]),k=g>1.5?'m':g<-1.5?'d':'f',t=at(a+100,'t')-at(a,'t'),f=moyT(a,a+100,'f')[0]||0;q[k][0]+=100;q[k][1]+=t;q[k][2]+=f*t}out.p={};for(const k in q)if(q[k][0])out.p[k]=[q[k][0],Math.round(q[k][1]),Math.round(q[k][2]/q[k][1])]}
 out.b={};for(const q of[1000,5000,10000,21097.5])if(fin>=q-1){let m=1e9;for(let a=0;a<=Math.max(0,fin-q);a+=20)m=Math.min(m,at(Math.min(fin,a+q),'t')-at(a,'t'));out.b[Math.round(q)]=Math.round(m)}
 if(C.la!=null&&at(fin/2,'la')!=null){const la=at(0,'la'),lo=at(0,'lo'),k=111320;out.t=Array.from({length:n_+1},(_,i)=>{const x=i*w;return[Math.round((at(x,'lo')-lo)*k*Math.cos(la*Math.PI/180)),Math.round((at(x,'la')-la)*k)]})}
 return JSON.parse(JSON.stringify(out))};
const lireSortie=async id=>{const e=[],q=(u,o)=>gj(u).catch(x=>{e.push(x.message);return o}),a=await gj('activity-service/activity/'+id),[d,s,m]=await Promise.all([q(`activity-service/activity/${id}/details?maxChartSize=4000&maxPolylineSize=0`,null),q(`activity-service/activity/${id}/splits`,null),q(`activity-service/activity/${id}/weather`,null)]),o=resume(a,d,s,m);if(e.length)o.err=e;return o};
window.lireSortie=lireSortie;
// detailApp(id) : document prêt pour l'appli ; detailFichier([ids]) : même chose, rallongé pour arriver dans un fichier
window.detailApp=async id=>{const o=await lireSortie(id),L=await gj('activitylist-service/activities/search/activities?limit=40&start=0').catch(()=>[]),a=L.find(x=>String(x.activityId)===String(id))||{};
 o.id=String(id);if(a.vO2MaxValue)o.r.vo2=a.vO2MaxValue;if(a.activityTrainingLoad)o.r.ch=Math.round(a.activityTrainingLoad);const m=/ - (.+)$/.exec(a.activityName||'');if(m)o.nom=m[1];return o};
window.detailFichier=async ids=>{const r=[];for(const i of ids)r.push(await detailApp(i));return'@@'+JSON.stringify(r)+'@@'+' .'.repeat(90000)};
})();
