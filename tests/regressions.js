const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const ROOT=path.resolve(__dirname,'..');
const actualDaySource=fs.readFileSync(path.join(ROOT,'actual-day.js'),'utf8');
const projectionSource=fs.readFileSync(path.join(ROOT,'projection-detail.js'),'utf8');
assert.match(actualDaySource,/id="actualEventType"/,'l’éditeur réel doit attribuer directement un événement à la journée');
assert.match(actualDaySource,/setEventRange\(k,k/,'l’événement choisi depuis une journée doit rester limité à cette date');
assert.doesNotMatch(actualDaySource,/save\(true\)/,'ouvrir un événement ne doit pas enregistrer artificiellement la journée');
assert.match(actualDaySource,/id="actualDayType"/,'l’éditeur réel doit permettre d’attribuer une journée type à la date');
assert.match(actualDaySource,/dataset\.followType/,'changer de journée type doit aussi reprendre sa pause prévue tant que la pause n’est pas personnalisée');
assert.match(actualDaySource,/data-actual-action="add-segment"/,'les plages supplémentaires doivent être ajoutées à la demande');
assert.doesNotMatch(actualDaySource,/\[0,1,2,3,4\]\.map/,'l’éditeur ne doit plus afficher cinq plages vides immédiatement');
assert.match(actualDaySource,/MH\.ui\?\.openWeek\?\./,'l’éditeur doit pouvoir revenir à la semaine qui l’a ouvert');
assert.match(projectionSource,/rows\.map/,'le détail de projection doit afficher toutes les semaines');
assert.doesNotMatch(projectionSource,/nonZero\.map/,'les semaines sans écart ne doivent plus disparaître du détail');
assert.match(projectionSource,/referenceCoverage/,'le détail de projection doit respecter le solde de référence');
assert.match(projectionSource,/déjà prise en compte/,'les semaines couvertes doivent être identifiées sans faux déficit');
const RealDate=Date;
let simulatedNow='2026-09-19T12:00:00Z';
class FixedDate extends RealDate{
  constructor(...args){super(...(args.length?args:[simulatedNow]))}
  static now(){return new RealDate(simulatedNow).getTime()}
}

function baseState(){
  return{
    config:{
      weeklyTarget:35,pause:30,employmentStart:'2023-11-20',
      scheduleVersions:[{effectiveFrom:'2023-11-20',weeklyTarget:35}],
      dayTypes:[
        {id:'normal',code:'NORM',name:'Normal',start:'09:00',end:'18:30',pause:30,minutes:540},
        {id:'norj',code:'NORJ',name:'Normal jeudi',start:'09:00',end:'18:30',pause:90,minutes:480},
        {id:'repos',code:'OFF',name:'Repos',start:'',end:'',pause:0,minutes:0}
      ],
      weekPlan:{1:'normal',2:'normal',3:'normal',4:'norj',5:'repos',6:'repos',0:'repos'},
      planningProfiles:[{
        id:'mjc',code:'MJC',name:'Planning MJC',role:'principal',versions:[],archived:false,
        days:{1:'normal',2:'normal',3:'normal',4:'norj',5:'repos',6:'repos',0:'repos'}
      }],
      planningPeriods:[],futureEvents:[],dayOverridesV32:{},annualViewYear:2026
    },
    days:{},historicalWeeks:[],balanceAdjustments:[],initialBalanceMinutes:0
  };
}

function app(state){
  const store=new Map([['mes-heures-data-v8',JSON.stringify(state)]]);
  const context={
    console,Intl,Date:FixedDate,Map,Set,JSON,Math,Number,String,Object,Array,
    localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)},
    document:{readyState:'loading',addEventListener(){}}
  };
  context.window=context;
  vm.createContext(context);
  for(const file of ['core.js','domain.js','actual-day.js']){
    vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),context,{filename:file});
  }
  context.MH.__testContext=context;
  return context.MH;
}

function loadConsumers(MH){
  const context=MH.__testContext;
  const uiSource=fs.readFileSync(path.join(ROOT,'ui.js'),'utf8')
    .replace('MH.ui={toast,','MH.ui={saveToday,__dayHistoryItem:dayHistoryItem,__weekHistoryItem:weekHistoryItem,__weekDialogContent:weekDialogContent,__referenceWeekContent:referenceWeekContent,__historyWeeks:historyWeeks,__historyYears:historyYears,__infoButton:infoButton,__planCard:planCard,toast,');
  vm.runInContext(uiSource,context,{filename:'ui.js'});
  const exportSource=fs.readFileSync(path.join(ROOT,'v17.js'),'utf8')
    .replace('MH.exports={exportCsv,','MH.exports={__dayRow:dayRow,__weekSummary:weekSummary,exportCsv,');
  vm.runInContext(exportSource,context,{filename:'v17.js'});
}

function completeDay(start,end,pauseMinutes=30){return{segments:[{start,end}],pauseMinutes,note:''}}

{
  const fresh=app({}),{core:C,domain:D}=fresh;
  assert.equal(C.state.config.weeklyTarget,0,'une installation vierge ne doit pas inventer un objectif contractuel');
  assert.equal(C.state.config.pause,0,'une installation vierge ne doit pas reprendre la pause de Laurie');
  assert.deepEqual(Array.from(C.state.config.dayTypes,t=>t.code),['OFF'],'une installation vierge ne doit contenir aucun horaire personnel');
  assert.equal(D.weekForecast('2026-09-14'),0,'le planning initial doit être vierge du lundi au dimanche');
  assert.equal(D.principalPlan().code,'BASE');
}

{
  const {core:C}=app(baseState()),rolling=C.planningMonthWindow(2026,'2026-10-30');
  assert.deepEqual(Array.from(rolling.visible),['2026-10-01','2026-11-01','2026-12-01','2027-01-01','2027-02-01','2027-03-01'],'le planning courant doit afficher six mois glissants, même au changement d’année');
  assert.equal(rolling.previous.length,9,'les mois antérieurs de l’année doivent rester disponibles mais masqués');
  assert.deepEqual(Array.from(C.mondaysInMonth('2027-01-01')),['2027-01-04','2027-01-11','2027-01-18','2027-01-25'],'janvier ne doit contenir que les semaines dont le lundi tombe en janvier');
  assert.equal(C.planningMonthWindow(2025,'2026-10-30').visible.length,12,'une année choisie volontairement doit rester consultable en entier');
}

{
  const state=baseState();
  state.config.dayTypes=state.config.dayTypes.filter(t=>t.id!=='repos');
  state.days['2026-09-18']=completeDay('09:00','12:00',0);
  const MH=app(state),{core:C,domain:D}=MH;
  const off=D.typeBy(C.SYSTEM_OFF_ID);
  assert.equal(off?.code,'OFF','la journée système non travaillée doit être recréée si elle a disparu');
  assert.equal(off?.minutes,0);
  assert.equal(D.plannedType('2026-09-18')?.id,C.SYSTEM_OFF_ID,'les anciennes références repos doivent retrouver la journée système');
  assert.equal(D.actualWorked('2026-09-18'),180,'réparer rétroactivement le prévu ne doit jamais remplacer le réel saisi');
  assert.equal(D.accountedMinutes('2026-09-18'),180,'le réel d’un jour désormais non travaillé doit rester comptabilisé');
  assert.throws(()=>D.saveDayType({code:'TEST',name:'Test',start:'',end:'',pause:0},C.SYSTEM_OFF_ID),/journée système/);
  assert.throws(()=>D.deleteDayType(C.SYSTEM_OFF_ID),/ne peut pas être supprimée/);
  loadConsumers(MH);
  const html=MH.ui.__planCard(D.principalPlan());
  assert.match(html,/OFF · Non travaillée/,'le planning doit afficher la vraie journée à 0 h et non NORM par défaut');
}

{
  const state=baseState();
  state.config.dayTypes=state.config.dayTypes.filter(t=>t.id!=='repos');
  state.config.dayTypes.push({id:'off-cree-sur-telephone',code:'OFF',name:'Repos',start:'',end:'',pause:0,minutes:0});
  state.config.planningProfiles[0].days[5]='off-cree-sur-telephone';
  state.config.planningProfiles[0].days[6]='off-cree-sur-telephone';
  state.config.planningProfiles[0].days[0]='off-cree-sur-telephone';
  const {core:C,domain:D}=app(state),offTypes=C.state.config.dayTypes.filter(t=>t.code==='OFF');
  assert.equal(offTypes.length,1,'une installation qui possède déjà OFF ne doit pas recevoir un doublon');
  assert.equal(offTypes[0].id,C.SYSTEM_OFF_ID,'la journée OFF existante devient la journée système stable');
  assert.equal(D.plannedType('2026-09-18')?.id,C.SYSTEM_OFF_ID,'les plannings doivent rester reliés à leur journée OFF existante');
}

{
  const state=baseState();
  state.config.planningProfiles[0].days[5]='type-supprime';
  const MH=app(state);loadConsumers(MH);
  const html=MH.ui.__planCard(MH.domain.principalPlan());
  assert.match(html,/⚠ Journée type introuvable/,'une référence invalide ne doit plus se déguiser en première option du menu');
  assert.throws(()=>MH.domain.savePlanningVersion('mjc',{name:'Planning MJC',code:'MJC',effectiveFrom:'2026-09-19',status:'validated',days:MH.domain.planDays(MH.domain.principalPlan(),'2026-09-19')}),/introuvable/);
}

assert.match(fs.readFileSync(path.join(ROOT,'ui.js'),'utf8'),/frenchDate\(e\.start,\{day:'2-digit',month:'2-digit',year:'numeric'\}\)/,'les dates des événements doivent être affichées au format français');
assert.match(fs.readFileSync(path.join(ROOT,'ui.js'),'utf8'),/forecastYear:new Date\(\)\.getFullYear\(\)/,'une nouvelle ouverture doit repartir de l’année courante');

{
  const state=baseState(),plan=state.config.planningProfiles[0];
  const allWorked={1:'normal',2:'normal',3:'normal',4:'norj',5:'normal',6:'normal',0:'normal'};
  const corrected={1:'normal',2:'normal',3:'normal',4:'norj',5:'repos',6:'repos',0:'repos'};
  plan.versions.push({id:'later',effectiveFrom:'2026-10-10',status:'validated',days:allWorked});
  let MH=app(state),D=MH.domain;
  assert.equal(D.planningVersionsAfter('mjc','2026-09-01').length,1);
  D.savePlanningVersion('mjc',{name:'Planning MJC',code:'MJC',effectiveFrom:'2026-09-01',status:'validated',days:corrected,propagateLater:false});
  assert.equal(D.planDays(D.planBy('mjc'),'2026-09-15')['6'],'repos','la correction rétroactive doit s’appliquer avant la version suivante');
  assert.equal(D.planDays(D.planBy('mjc'),'2026-10-10')['6'],'normal','une correction limitée doit préserver la version postérieure');
  loadConsumers(MH);
  assert.match(MH.ui.__planCard(D.planBy('mjc')),/Versions enregistrées/);
  assert.match(MH.ui.__planCard(D.planBy('mjc')),/01\/09\/2026/);

  MH=app(state);D=MH.domain;
  MH.core.state.days['2026-10-10']=completeDay('09:00','12:00',0);
  D.savePlanningVersion('mjc',{name:'Planning MJC',code:'MJC',effectiveFrom:'2026-09-01',status:'validated',days:corrected,propagateLater:true});
  assert.equal(D.planDays(D.planBy('mjc'),'2026-10-10')['6'],'repos','la correction durable doit atteindre les versions suivantes');
  assert.equal(D.actualWorked('2026-10-10'),180,'propager un planning rétroactif ne doit pas modifier le réel déjà saisi');
  const before=D.planBy('mjc').versions.length;
  D.savePlanningVersion('mjc',{name:'Planning MJC',code:'MJC',effectiveFrom:'2026-09-01',status:'validated',days:corrected});
  assert.equal(D.planBy('mjc').versions.length,before,'corriger la même date doit remplacer sa version sans créer de doublon');
}

assert.match(fs.readFileSync(path.join(ROOT,'ui.js'),'utf8'),/appliquer aussi cette correction aux versions suivantes/,'une correction rétroactive doit proposer explicitement sa portée');

{
  const oldStarter={config:{weeklyTarget:35,pause:30,personName:'',employmentName:'Mon emploi',employmentStart:'2026-09-21',scheduleVersions:[{effectiveFrom:'2026-09-21',weeklyTarget:35}],dayTypes:[{id:'normal',code:'NORM',name:'Normal',start:'09:00',end:'18:30',pause:30,minutes:540},{id:'normal-jeudi',code:'NORJ',name:'Normal jeudi',start:'09:00',end:'18:30',pause:90,minutes:480},{id:'repos',code:'OFF',name:'Repos',start:'',end:'',pause:0,minutes:0}],weekPlan:{1:'normal',2:'normal',3:'normal',4:'normal-jeudi',5:'repos',6:'repos',0:'repos'},planningProfiles:[{id:'normal',code:'MJC',name:'Planning principal',role:'principal',days:{1:'normal',2:'normal',3:'normal',4:'normal-jeudi',5:'repos',6:'repos',0:'repos'},versions:[],archived:false}],planningPeriods:[],futureEvents:[],dayOverridesV32:{}},days:{'2026-09-21':{segments:[],note:'',status:'open',source:'live'}},historicalWeeks:[],balanceAdjustments:[]};
  const {core:C,domain:D}=app(oldStarter);
  assert.deepEqual(Array.from(C.state.config.dayTypes,t=>t.code),['OFF'],'l’ancien modèle personnel inutilisé doit être neutralisé après mise à jour');
  assert.equal(D.principalPlan().code,'BASE');
  assert.equal(D.weekForecast('2026-09-21'),0);
}

{
  const {domain:D}=app(baseState());
  const thursday=D.dayExpectation('2026-09-17').base;
  assert.equal(thursday.type.code,'NORJ');
  assert.equal(thursday.pause,90);
  assert.equal(thursday.minutes,480);
}

{
  const state=baseState();
  state.days['2026-09-17']=completeDay('09:31','20:20',30);
  const MH=app(state),{core:C,domain:D,actualDay:A}=MH;
  assert.equal(D.actualPause('2026-09-17'),90,'NORJ doit fournir 90 min aux anciennes journées sans marqueur');
  assert.equal(A.editModel('2026-09-17').pause,90,'l’éditeur doit lire la même pause que le moteur');
  assert.equal(A.editModel('2026-09-17').dayTypeId,'norj','l’éditeur réel doit proposer la journée type applicable');
  assert.equal(D.actualWorked('2026-09-17'),559,'le temps réel doit retirer les 90 min de NORJ');
  assert.equal(C.state.days['2026-09-17'].pauseMinutes,30,'la lecture ne doit pas réécrire silencieusement la donnée ancienne');
  loadConsumers(MH);
  assert.match(MH.ui.__dayHistoryItem('2026-09-17'),/pause 90 min/,'Historique Récent doit afficher la pause commune');
  assert.equal(MH.exports.__dayRow('2026-09-17').pause,90,'les exports doivent utiliser la pause commune');
  assert.equal(MH.exports.__dayRow('2026-09-17').weekday,'Jeu','les exports doivent ajouter le jour français sur trois lettres');

  C.state.days['2026-09-17'].pauseExplicit=true;
  assert.equal(D.actualPause('2026-09-17'),30,'une pause explicitement personnalisée reste prioritaire');
  assert.equal(D.actualWorked('2026-09-17'),619,'le calcul doit utiliser la pause personnalisée');
}

{
  const exportSource=fs.readFileSync(path.join(ROOT,'v17.js'),'utf8');
  assert.match(exportSource,/<th>Jour<\/th><th>Date<\/th>/,'le PDF mensuel doit séparer le jour abrégé et la date');
  assert.match(exportSource,/\.days col:nth-child\(1\)\{width:4%\}/,'la colonne Jour doit rester au strict minimum');
  assert.match(exportSource,/\.days col:nth-child\(9\)\{width:30%\}/,'la colonne Commentaire doit recevoir la plus grande largeur');
  assert.match(exportSource,/\['Jour','Date','Semaine'/,'le CSV doit reprendre le jour abrégé');
}

{
  const state=baseState();
  state.days['2026-02-12']={arrival:'10:00',departure:'19:30',pause:45,workedMinutes:525,source:'import-2026'};
  const {core:C,domain:D}=app(state),day=C.state.days['2026-02-12'];
  assert.equal(day.pauseMinutes,45,'la pause certaine d’un ancien import doit être migrée');
  assert.equal(day.pauseExplicit,true,'une pause importée connue est une donnée réelle');
  assert.equal(D.actualPause('2026-02-12'),45,'le planning ne doit pas écraser une pause importée');
}

{
  const state=baseState();
  state.days['2026-09-17']=completeDay('09:31','00:20',90);
  state.days['2026-09-17'].pauseExplicit=true;
  const {core:C,domain:D}=app(state);
  assert.equal(D.actualWorked('2026-09-17'),799,'une fin après minuit appartient à la journée commencée la veille');
  assert.match(C.segmentText(C.state.days['2026-09-17']),/\(\+1 j\)/);
}

{
  const state=baseState();
  state.historicalWeeks.push({weekStart:'2026-08-31',week:35,workedMinutes:2100,targetMinutes:2100,deltaMinutes:0});
  for(const date of ['2026-09-07','2026-09-08','2026-09-09'])state.days[date]=completeDay('09:00','18:30',30);
  state.days['2026-09-10']=completeDay('09:00','18:30',90);
  state.days['2026-09-17']=completeDay('09:31','20:20',30);
  const MH=app(state),{domain:D}=MH,rows=D.historyWeekRows();
  assert.equal(rows.map(row=>row.week).join(','),'35,36,37','S36 et S37 doivent prolonger la dernière semaine importée');
  assert.equal(rows[1].status,'Calculée');
  assert.equal(rows[1].deltaMinutes,0);
  assert.equal(rows[2].status,'En cours');
  assert.equal(rows[2].deltaMinutes,null,'la semaine courante ne doit pas inventer un écart final');
  assert.equal(D.weekActualState('2026-08-31').code,'consolidated','une semaine encore consolidée doit être repérée en orange');
  assert.equal(D.weekActualState('2026-09-07').code,'actual','une semaine réelle complète ne doit pas recevoir d’alerte');
  loadConsumers(MH);
  assert.match(MH.ui.__infoButton('planning-colors'),/data-topic="planning-colors"/,'le bouton d’information doit cibler la bonne rubrique');
  assert.match(fs.readFileSync(path.join(ROOT,'ui.js'),'utf8'),/Contour orange[\s\S]*Contour rouge/,'la notice doit expliquer les couleurs du planning');
  const weeksHtml=MH.ui.__historyWeeks();
  for(const label of ['S35','S36','S37'])assert.match(weeksHtml,new RegExp(label));
  assert.match(weeksHtml,/<details[^>]*week-history-item/,'une semaine doit pouvoir être dépliée');
  assert.match(weeksHtml,/lundi 7 septembre/,'le détail dépliable doit contenir les journées de la semaine');
  assert.match(weeksHtml,/data-date="2026-09-07"/,'le détail doit permettre de modifier une journée ancienne');
  assert.doesNotMatch(weeksHtml,/>2026-09-14</,'l’interface ne doit pas afficher la date ISO technique comme texte visible');
  assert.equal(MH.exports.__weekSummary('2026-09-07').delta,0,'le PDF doit lire la même semaine calculée');
  const pastPlanningHtml=MH.ui.__weekDialogContent('2026-09-07');
  assert.match(pastPlanningHtml,/Données réelles/,'une semaine passée du planning doit afficher le réel');
  assert.match(pastPlanningHtml,/09:00–18:30/,'les plages réelles doivent être visibles depuis le planning');
  assert.match(pastPlanningHtml,/data-action="edit-actual"/,'une journée passée doit être corrigeable depuis le planning');
  assert.match(pastPlanningHtml,/id="weekPlanChoice"/,'une semaine passée doit permettre d’attribuer son planning');
  assert.match(pastPlanningHtml,/id="weekEventChoice"/,'une semaine passée doit permettre d’attribuer un événement aux sept jours');
  assert.match(pastPlanningHtml,/data-action="save-week-context"/,'le planning et l’événement hebdomadaires partagent la même validation');
  const currentPlanningHtml=MH.ui.__weekDialogContent('2026-09-14');
  assert.match(currentPlanningHtml,/Planning prévu/,'la semaine courante doit conserver le planning prévu');
  assert.match(currentPlanningHtml,/id="weekPlanChoice"/);
  assert.match(currentPlanningHtml,/Modifier une journée/);
  const consolidatedHtml=MH.ui.__weekDialogContent('2026-08-31');
  assert.match(consolidatedHtml,/Reconstituer les données réelles/);
  assert.match(consolidatedHtml,/Total consolidé actuel/);
  assert.match(consolidatedHtml,/disabled/,'le remplacement doit rester bloqué tant que la ressaisie est incomplète');
}

{
  const state=baseState();
  state.config.futureEvents.push({id:'holiday',type:'Congé',comment:'',start:'2026-09-07',end:'2026-09-13',part:'full',splitTime:'',status:'validated'});
  const {core:C,domain:D}=app(state);
  D.setEventRange('2026-09-10','2026-09-10','Récup');
  assert.deepEqual(Array.from(C.state.config.futureEvents,e=>[e.type,e.start,e.end]),[
    ['Congé','2026-09-07','2026-09-09'],
    ['Récup','2026-09-10','2026-09-10'],
    ['Congé','2026-09-11','2026-09-13']
  ],'modifier l’événement d’une journée doit préserver les jours voisins de la période');
  D.setEventRange('2026-09-07','2026-09-13','');
  assert.equal(C.state.config.futureEvents.length,0,'Aucun doit retirer les événements de toute la période choisie');
}

{
  const state=baseState();
  state.historicalWeeks.push({weekStart:'2026-08-31',week:35,workedMinutes:2100,targetMinutes:2100,deltaMinutes:0});
  state.days['2026-09-07']=completeDay('09:00','18:30',30);
  const {domain:D}=app(state),s36=D.historyWeekRows().find(row=>row.week===36);
  assert.equal(s36.status,'À compléter','une semaine passée avec des jours travaillés manquants reste incomplète');
  assert.equal(s36.deltaMinutes,null,'une semaine incomplète ne devient pas artificiellement une dette de 35 h');
  assert.equal(D.weekActualState('2026-09-07').code,'incomplete','une semaine réelle incomplète doit être repérée en rouge');
  const MH=app(state);loadConsumers(MH);
  const html=MH.ui.__weekDialogContent('2026-09-07');
  assert.match(html,/needs-completion/,'les journées manquantes doivent être signalées en rouge');
}

{
  const state=baseState();
  state.historicalWeeks.push({weekStart:'2026-08-31',week:35,workedMinutes:2100,targetMinutes:2100,deltaMinutes:0,note:'Import initial'});
  state.days['2026-08-31']=completeDay('09:00','17:30',30);
  let MH=app(state),{domain:D}=MH,reconstruction=D.weekReconstruction('2026-08-31');
  assert.equal(reconstruction.complete,false,'une ressaisie partielle ne doit pas remplacer la consolidation');
  assert.equal(D.weekAccounted('2026-08-31'),2100,'le total consolidé reste la référence pendant la ressaisie');
  for(const date of ['2026-09-01','2026-09-02'])MH.core.state.days[date]=completeDay('09:00','18:30',30);
  MH.core.state.days['2026-09-03']=completeDay('09:00','18:30',90);
  reconstruction=D.weekReconstruction('2026-08-31');
  assert.equal(reconstruction.complete,true,'les jours prévus à 0 h ne bloquent pas une reconstitution complète');
  assert.equal(reconstruction.detailedMinutes,2040);
  assert.equal(reconstruction.differenceMinutes,-60,'la comparaison doit annoncer l’effet avant validation');
  loadConsumers(MH);
  assert.doesNotMatch(MH.ui.__weekDialogContent('2026-08-31'),/disabled/,'la validation devient disponible lorsque le détail est complet');
  const balanceBefore=D.currentBalance();
  D.replaceConsolidatedWeek('2026-08-31');
  assert.equal(MH.core.state.historicalWeeks.length,0,'la consolidation active est retirée après validation explicite');
  assert.equal(MH.core.state.replacedHistoricalWeeks.length,1,'l’ancien total consolidé reste archivé');
  assert.equal(D.weekAccounted('2026-08-31'),2040,'les journées réelles deviennent la source du total');
  const rebuilt=D.historyWeekRows().find(row=>row.weekStart==='2026-08-31');
  assert.equal(rebuilt?.reconstructed,true,'la semaine remplacée reste visible dans l’historique');
  assert.equal(rebuilt.deltaMinutes,-60);
  assert.equal(D.currentBalance()-balanceBefore,-60,'le solde sans référence doit intégrer l’écart de la semaine reconstituée');
}

{
  const state=baseState();
  state.days['2026-09-18']=completeDay('09:00','12:00',0);
  const MH=app(state),{domain:D}=MH;
  assert.equal(D.dayExpectation('2026-09-18').requiredWork,0,'le vendredi reste prévu à 0 h');
  assert.equal(D.actualWorked('2026-09-18'),180,'un pointage un jour prévu à 0 h reste du travail réel');
  assert.equal(D.actualDayState('2026-09-18').code,'worked','le travail réel reste prioritaire sur le repos prévu');
  assert.equal(D.actualDayState('2026-09-19').code,'validated-zero','un repos arrivé sans saisie est automatiquement validé');
  assert.equal(D.actualDayState('2026-09-20').code,'future','un repos futur reste à venir');
  loadConsumers(MH);
  assert.match(MH.ui.__dayHistoryItem('2026-09-19'),/>Validée</,'Historique doit valider un jour à 0 h sans pointage');
  assert.doesNotMatch(MH.ui.__dayHistoryItem('2026-09-19'),/À compléter/);
  assert.match(MH.ui.__dayHistoryItem('2026-09-18'),/>3h00</,'un repos réellement travaillé affiche sa durée');
}

{
  const {core:C}=app(baseState());
  assert.equal(C.weekStart('2030-01-05'),'2029-12-31','la semaine appartient au mois et à l’année de son lundi');
}

{
  const state=baseState();
  state.balanceReferenceDate='2026-05-30';
  state.balanceReferenceMinutes=0;
  const {domain:D}=app(state),rows=D.historyWeekRows();
  assert.equal(D.referenceCoverage('2026-05-18'),'covered');
  assert.equal(D.referenceCoverage('2026-05-25'),'junction');
  assert.equal(D.referenceCoverage('2026-06-01'),'after');
  assert.equal(rows[0].weekStart,'2026-06-01','les semaines détaillées doivent commencer au premier lundi suivant la référence');
  assert.equal(rows[0].status,'À compléter','une semaine sans réel après la référence doit être signalée');
  assert.equal(D.weekActualState('2026-06-01').code,'incomplete','le Planning doit encadrer en rouge une semaine manquante après la référence');
  assert.equal(D.weekActualState('2026-05-18').code,'reference','une semaine couverte par le solde de référence ne doit pas recevoir d’alerte');
}

{
  const state=baseState();
  state.balanceReferenceDate='2026-09-13';
  state.balanceReferenceMinutes=120;
  for(const date of ['2026-09-14','2026-09-15','2026-09-16'])state.days[date]=completeDay('09:00','18:30',30);
  state.days['2026-09-17']=completeDay('09:00','18:30',90);
  const MH=app(state),{domain:D}=MH;
  assert.equal(D.annualReference(2026)?.date,'2026-09-13','l’année doit reconnaître son point de référence');
  assert.equal(D.annualReference(2026)?.minutes,120);
  assert.equal(D.currentBalance(),120,'le compteur doit repartir du solde de référence sans exiger le passé');
  assert.equal(D.projectedClosingAtYear(2026),120,'la projection de clôture doit partir du solde de référence');
  loadConsumers(MH);
  const before=MH.ui.__referenceWeekContent('2026-08-31',D.reference());
  assert.match(before,/Non renseignée/,'une journée vide couverte par la référence reste facultative');
  assert.doesNotMatch(before,/needs-completion/,'une journée couverte ne doit pas recevoir une alerte rouge');
  assert.match(before,/data-action="edit-actual"/,'une semaine couverte doit rester ressaisissable sans agir sur le compteur');
  const junction=MH.ui.__referenceWeekContent('2026-09-07',{date:'2026-09-09',minutes:120});
  assert.match(junction,/Semaine de raccord/);
  assert.match(junction,/lundi 7 septembre/,'les jours inclus dans la référence doivent pouvoir être ressaisis à titre préparatoire');
  assert.match(junction,/jeudi 10 septembre/,'la saisie reprend au lendemain de la référence');
}

{
  const state=baseState();
  state.days['2026-08-31']=completeDay('09:00','17:30',30);
  state.days['2026-09-01']=completeDay('09:00','17:30',30);
  state.days['2026-09-02']=completeDay('09:00','17:30',30);
  state.days['2026-09-03']=completeDay('09:00','19:36',90);
  state.days['2026-09-07']=completeDay('09:00','18:30',30);
  state.days['2026-09-08']=completeDay('09:00','18:30',30);
  state.days['2026-09-09']=completeDay('09:00','18:30',30);
  state.days['2026-09-10']=completeDay('09:00','22:47',90);
  const {domain:D}=app(state);
  assert.equal(D.weekAccounted('2026-08-31')-D.weeklyObjective('2026-08-31'),-114,'S36 reproduit un écart de -1h54');
  assert.equal(D.weekAccounted('2026-09-07')-D.weeklyObjective('2026-09-07'),257,'S37 reproduit un écart de +4h17');
  assert.equal(D.historicalCarryBefore('2026-09-14'),143,'le solde avant la semaine courante doit reprendre les semaines réelles complètes, soit +2h23');
}

{
  const state=baseState();
  state.days['2026-09-07']=completeDay('09:00','18:30',30);
  const {domain:D}=app(state);
  assert.equal(D.historicalCarryBefore('2026-09-14'),0,'une semaine réelle incomplète ne doit pas créer un solde artificiel');
}

{
  const state=baseState();
  state.config.dayTypes.push({id:'acm',code:'ACM',name:'Direction ACM',start:'09:00',end:'16:30',pause:30,minutes:420});
  state.config.planningProfiles.push({id:'dir',code:'DIR',name:'Direction',role:'secondary',versions:[],archived:false,days:{1:'acm',2:'acm',3:'acm',4:'acm',5:'acm',6:'repos',0:'repos'}});
  state.config.planningPeriods.push({id:'dir-week',profileId:'dir',start:'2026-12-21',end:'2026-12-27',status:'validated'});
  state.config.dayOverridesV32={
    '2026-12-21':{dayTypeId:'normal',part:'full',boundary:'',legacy:true},
    '2026-12-23':{dayTypeId:'normal',part:'full',boundary:'',legacy:false},
    '2026-12-24':{dayTypeId:'norj',part:'full',boundary:'',legacy:true},
    '2026-12-25':{dayTypeId:'repos',part:'full',boundary:'',legacy:true}
  };
  state.days['2026-12-21']=completeDay('09:00','16:30',30);
  const {core:C,domain:D}=app(state);
  assert.equal(D.activePlan('2026-12-25').code,'DIR');
  assert.equal(D.baseDay('2026-12-21').type.code,'ACM','une ancienne journée MJC ne doit plus masquer DIR');
  assert.equal(D.baseDay('2026-12-24').type.code,'ACM','NORJ hérité doit être réparé sur une semaine DIR existante');
  assert.equal(D.baseDay('2026-12-25').type.code,'ACM','OFF hérité ne doit plus neutraliser le vendredi de direction');
  assert.equal(D.dayExpectation('2026-12-25').credit,420,'Noël doit retenir la durée de la journée ACM prévue');
  assert.equal(D.baseDay('2026-12-23').type.code,'NORM','une exception journalière explicite doit rester prioritaire');
  assert.equal(C.state.days['2026-12-21'].segments[0].start,'09:00','la réparation du prévu ne doit pas toucher au réel');
}

{
  const state=baseState();
  state.config.dayTypes.push({id:'acm',code:'ACM',name:'Direction ACM',start:'09:00',end:'16:30',pause:30,minutes:420});
  state.config.planningProfiles.push({id:'dir',code:'DIR',name:'Direction',role:'secondary',versions:[],archived:false,days:{1:'acm',2:'acm',3:'acm',4:'acm',5:'acm',6:'repos',0:'repos'}});
  state.config.dayOverridesV32['2026-09-07']={dayTypeId:'normal',part:'full',boundary:'',legacy:false};
  const {core:C,domain:D}=app(state);
  D.assignWeekPlanning('dir','2026-09-07');
  assert.equal(D.baseDay('2026-09-07').type.code,'ACM','changer le planning doit retirer une attribution redondante avec l’ancien planning');
  assert.equal(C.state.config.dayOverridesV32['2026-09-07'],undefined);
}

{
  const state=baseState();
  state.config.futureEvents.push({id:'monday',type:'Récup',comment:'',start:'2026-09-07',end:'2026-09-07',part:'full',splitTime:'',status:'validated'});
  let MH=app(state);loadConsumers(MH);
  const partialHtml=MH.ui.__weekDialogContent('2026-09-07');
  assert.match(partialHtml,/Événement appliqué à toute la semaine/);
  assert.match(partialHtml,/id="weekEventChoice" data-original=""/,'un événement journalier ne doit pas apparaître comme événement hebdomadaire');
  assert.match(partialHtml,/Récup/,'l’événement journalier reste visible dans le détail du jour');
  MH.domain.setWholeWeekEvent('2026-09-07','Congé');
  assert.equal(MH.core.state.config.futureEvents.some(e=>e.id==='monday'),true,'ajouter un événement hebdomadaire doit préserver les événements journaliers');
  const whole=MH.core.state.config.futureEvents.find(e=>e.start==='2026-09-07'&&e.end==='2026-09-13');
  assert.equal(whole?.type,'Congé');
}

{
  const state=baseState();
  state.config.dayTypes.push({id:'long',code:'LONG',name:'Semaine exceptionnelle',start:'08:00',end:'18:30',pause:30,minutes:600});
  state.config.planningProfiles.push({id:'exceptional',code:'EXC',name:'Exceptionnel 50 h',role:'secondary',versions:[],archived:false,days:{1:'long',2:'long',3:'long',4:'long',5:'long',6:'repos',0:'repos'}});
  state.config.planningPeriods.push({id:'exceptional-week',profileId:'exceptional',start:'2026-09-07',end:'2026-09-13',status:'validated'});
  state.config.futureEvents.push({id:'leave-week',type:'Congé',comment:'',start:'2026-09-07',end:'2026-09-13',part:'full',splitTime:'',status:'validated'});
  const {domain:D}=app(state);
  assert.equal(D.weekFullyOnLeave('2026-09-07'),true);
  assert.equal(D.weekForecast('2026-09-07'),2100,'une semaine complète de congé doit valoir l’objectif contractuel, pas le planning exceptionnel de 50 h');
  assert.equal(D.weekAccounted('2026-09-07'),2100,'le réel retenu d’une semaine neutralisée doit être exactement 35 h');
  assert.equal(D.weekInfo('2026-09-07').minutes,2100,'la carte Planning doit afficher les mêmes 35 h');
}

{
  const state=baseState();
  state.config.dayTypes.push({id:'long',code:'LONG',name:'Semaine exceptionnelle',start:'08:00',end:'18:30',pause:30,minutes:600});
  state.config.planningProfiles.push({id:'exceptional',code:'EXC',name:'Exceptionnel 50 h',role:'secondary',versions:[],archived:false,days:{1:'long',2:'long',3:'long',4:'long',5:'long',6:'repos',0:'repos'}});
  state.config.planningPeriods.push({id:'exceptional-week',profileId:'exceptional',start:'2026-09-07',end:'2026-09-13',status:'validated'});
  state.config.futureEvents.push({id:'leave-four-days',type:'Congé',comment:'',start:'2026-09-07',end:'2026-09-10',part:'full',splitTime:'',status:'validated'});
  state.days['2026-09-11']=completeDay('08:00','18:30',30);
  const {domain:D}=app(state);
  assert.equal(D.weekFullyOnLeave('2026-09-07'),false,'une semaine mixte ne doit pas être confondue avec une semaine entièrement en congé');
  assert.equal(D.weekAccounted('2026-09-07'),3000,'une semaine mixte conserve le calcul de ses journées réelles et neutralisées');
}

{
  const state=baseState();
  state.config.dayTypes.push({id:'long',code:'LONG',name:'Semaine exceptionnelle',start:'08:00',end:'18:30',pause:30,minutes:600});
  state.config.planningProfiles.push({id:'exceptional',code:'EXC',name:'Exceptionnel 50 h',role:'secondary',versions:[],archived:false,days:{1:'long',2:'long',3:'long',4:'long',5:'long',6:'repos',0:'repos'}});
  state.config.planningPeriods.push({id:'exceptional-week',profileId:'exceptional',start:'2026-09-07',end:'2026-09-13',status:'validated'});
  state.config.futureEvents.push({id:'sick-week',type:'Arrêt maladie',comment:'',start:'2026-09-07',end:'2026-09-13',part:'full',splitTime:'',status:'validated'});
  const {domain:D}=app(state);
  assert.equal(D.weekFullyOnLeave('2026-09-07'),false,'un arrêt ne doit pas être traité comme un congé planifié');
  assert.equal(D.weekForecast('2026-09-07'),3000,'un arrêt doit rester transparent par rapport au planning exceptionnel prévu');
  assert.equal(D.weekAccounted('2026-09-07'),3000,'un arrêt doit retenir les heures qui étaient prévues');
}

// Semaine en cours : le prévu reste consultable après la clôture.
{
  const state=baseState(),ws='2026-09-14',tuesday='2026-09-15';
  state.config.dayOverridesV32[ws]={dayTypeId:'repos',part:'full'};
  state.days[tuesday]=completeDay('08:00','18:30');
  state.days['2026-09-16']=completeDay('08:50',null);
  const mh=app(state),{core:C,domain:D}=mh;
  loadConsumers(mh);
  assert.equal(D.weekInfo(ws).forecast,26*60);
  assert.equal(D.weekInfo(ws).minutes,27*60);
  assert.match(mh.ui.__weekDialogContent(ws),/27h00 estimées/);
  assert.match(mh.ui.__dayHistoryItem('2026-09-20'),/edit-actual/);
  C.state.days[tuesday]=completeDay('10:00','18:30');
  assert.equal(D.weekInfo(ws).minutes,25*60);
  C.state.days[tuesday]=completeDay('09:00','09:30');
  assert.equal(D.weekInfo(ws).minutes,17*60);
  const fields={'#todayNote':{value:'Réunion'},'#todayPause':{value:'0'}};
  mh.__testContext.document.querySelector=id=>fields[id];
  mh.ui.saveToday();
  assert.notEqual(C.dayObj().pauseExplicit,true);
  fields['#todayPause'].value='45';
  fields['#todayNote'].value='Sortie';
  mh.ui.saveToday();
  const saved=JSON.parse(mh.__testContext.localStorage.getItem('mes-heures-data-v8')).days[C.dateKey()];
  assert.equal(saved.note,'Sortie');
  assert.equal(saved.pauseMinutes,45);
  assert.equal(saved.pauseExplicit,true);
}

// Simuler les événements de l’éditeur sans dépendance de navigateur.
{
  const state=baseState(),mh=app(state),ctx=mh.__testContext,events={};
  const {core:C,domain:D}=mh;
  C.state.config.dayTypes.push({id:'court',start:'10:00',end:'16:00',pause:15,minutes:345});
  const fields={},line={querySelector:id=>fields[id]};
  Object.assign(ctx.document,{
    readyState:'complete',
    addEventListener:(name,fn)=>events[name]=fn,
    querySelector:id=>fields[id],
    querySelectorAll:id=>id.endsWith('.segment-line')?[line]:id.endsWith(' input')?[]:[fields[id.split(' ').pop()]],
    body:{insertAdjacentHTML(){}}
  });
  vm.runInContext(actualDaySource,ctx);
  function open(k){
    const m=mh.actualDay.editModel(k);
    fields['#actualDialog']={showModal(){},close(){},remove(){}};
    for(const [id,value] of Object.entries({actualDate:k,actualPause:m.pause,actualNote:'',actualEventType:'',actualDayType:m.dayTypeId})){
      fields['#'+id]={id,value,dataset:{},closest:()=>true};
    }
    for(const key of ['start','end'])fields['.actual-'+key]={value:m.segments[0]?.[key]||'',dataset:{}};
    mh.actualDay.open(k);
  }
  function change(value){
    const target=fields['#actualDayType'];
    target.value=value;
    events.change({target});
  }
  function save(){
    events.click({target:{closest:()=>({dataset:{actualAction:'save'}})},preventDefault(){},stopImmediatePropagation(){}});
  }
  const mon='2026-09-14';
  open(mon);
  change('court');
  assert.equal(fields['.actual-start'].value,'10:00');
  assert.equal(fields['.actual-end'].value,'16:00');
  assert.equal(fields['#actualPause'].value,15);
  change('repos');
  save();
  assert.equal(D.actualDayState(mon).code,'validated-zero');
  assert.equal(mh.actualDay.editModel(mon).segments.length,0);
  const tue='2026-09-15';
  C.state.days[tue]={...completeDay('09:00','18:30',45),pauseExplicit:true};
  open(tue);
  change('repos');
  save();
  assert.equal(D.actualWorked(tue),525);
  open('2026-09-20');
  change('court');
  save();
  assert.equal(D.forecastMinutes('2026-09-20'),345);
  assert.equal(C.state.days['2026-09-20'],undefined);
}

// S49 selon le calendrier de l'application, numéroté depuis le premier lundi.
simulatedNow='2026-12-17T12:00:00Z';
const monday='2026-12-07', thursday='2026-12-10';
for(const withReference of [true,false]){
  const state=baseState();
  if(withReference){
    state.balanceReferenceDate='2026-12-06';
    state.balanceReferenceMinutes=0;
  }
  for(const date of [monday,'2026-12-08','2026-12-09']){
    state.days[date]=completeDay('09:00','18:30');
  }
  state.days[thursday]=completeDay('09:00','19:30',90);
  const mh=app(state),{core:C,domain:D}=mh;
  loadConsumers(mh);
  const detail=()=>mh.ui.__weekDialogContent(monday);
  const summary=()=>mh.exports.__weekSummary(monday);
  assert.equal(C.weekNumber(monday),49);
  assert.equal(D.weekInfo(monday).minutes,2160);
  assert.doesNotMatch(detail(),/journée.*rouge|restent à compléter/i);
  assert.equal(summary().delta,60);
  assert.equal(D.currentBalance(),60);
  assert.equal(D.openingAtYear(2027),60);

  const ctx=mh.__testContext;
  let html='';
  ctx.open=()=>({document:{open(){},close(){},write(value){html=value}}});
  ctx.setTimeout=()=>{};
  mh.ui.toast=()=>{};
  if(withReference){
    mh.exports.annualPdf(2026);
    assert.ok(html.includes('Solde projeté au 31/12 : +1h00'));
  }

  C.state.days[thursday].segments.push({start:'20:00',end:null});
  assert.equal(D.weekActualState(monday).code,'incomplete');
  assert.equal(summary().delta,null);
  assert.equal(D.currentBalance(),0);
  assert.equal(D.openingAtYear(2027),0);
  assert.match(detail(),/restent à compléter/);
  delete C.state.days[thursday];
  assert.equal(D.weekInfo(monday).minutes,1620);
  assert.equal(D.projectedWeek(monday),null);
  assert.equal(D.openingAtYear(2027),0);

  C.state.days[thursday]={workedMinutes:0};
  assert.equal(summary().delta,-480);
  assert.equal(D.currentBalance(),-480);
  C.state.historicalWeeks=[{weekStart:monday,workedMinutes:2250,targetMinutes:2100,deltaMinutes:150}];
  assert.equal(D.weekInfo(monday).minutes,2250);
  assert.equal(D.projectedWeek(monday),2250);

  const future='2026-12-21';
  C.state.config.futureEvents.push({type:'Récup',status:'pending',part:'full',start:future,end:future});
  assert.equal(D.projectedWeek(future),2100);
  assert.equal(D.weekInfo(future).minutes,1560);
  assert.match(mh.exports.__dayRow(future).event,/en attente/);
  ctx.addEventListener=()=>{};
  vm.runInContext(projectionSource.replace('function inject()', 'MH.testRows=rowsFor; function inject()'),ctx);
  assert.equal(mh.testRows(2026).find(row=>row.ws===future).projected,2100);
}
// Une journée OFF avant la référence ne doit pas réduire son solde.
{
  const state=baseState();
  state.balanceReferenceDate='2026-12-15';
  state.balanceReferenceMinutes=120;
  state.config.dayOverridesV32['2026-12-14']={dayTypeId:'repos'};
  state.days['2026-12-16']=completeDay('09:00','19:30');
  const D=app(state).domain;
  assert.equal(D.weekForecast('2026-12-14'),1560);
  assert.equal(D.currentBalance(),180);
  assert.equal(D.openingAtYear(2027),180);
}
// Exemple fictif : 38 h au planning et cinq journées de 10 h réellement effectuées.
{
  const state=baseState();
  state.config.dayTypes.push({id:'court',code:'CRT',start:'09:00',end:'12:00',pause:0,minutes:180});
  state.config.dayOverridesV32['2026-12-11']={dayTypeId:'court'};
  for(let n=7;n<=11;n++){
    const date='2026-12-'+String(n).padStart(2,'0');
    state.days[date]=completeDay('08:00',n===10?'19:30':'18:30');
    if(n===11)state.days[date].pauseExplicit=true;
  }
  const mh=app(state),D=mh.domain;
  loadConsumers(mh);
  assert.equal(D.weekInfo(monday).forecast,2280);
  assert.equal(D.weekInfo(monday).minutes,3000);
  assert.equal(mh.exports.__weekSummary(monday).worked,3000);
  assert.match(mh.ui.__weekDialogContent(monday),/50h00/);
}
console.log('Régressions Mes heures : OK');
