const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const today='2026-12-17';
const seed=()=>Function(fs.readFileSync(path.join(__dirname,'regressions.js'),'utf8').match(/function baseState\(\)[\s\S]*?\n}/)[0]+';return baseState()')();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-background-networking']});
 async function test(name,segments,run){
  const p=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Europe/Paris',serviceWorkers:'block'});
  try{
   const state=seed(),errors=[],dialogs=[];
   state.config.dayTypes[1].code='NORMJEUDI';
   if(segments.length)state.days[today]={segments:segments.map(([start,end])=>({start,end,label:''})),pauseMinutes:90,pauseExplicit:false,note:'À conserver'};
   p.setDefaultTimeout(3000);
   p.on('pageerror',err=>errors.push(err.message));
   p.on('dialog',async d=>{dialogs.push([d.type(),d.message()]);if(p.acceptDelete&&d.type()==='confirm')await d.accept();else await d.dismiss()});
   await p.route('**/*',r=>{const u=new URL(r.request().url()),file=path.join(root,path.basename(u.pathname));return u.hostname==='test.invalid'&&fs.existsSync(file)?r.fulfill({path:file}):r.abort()});
   await p.clock.setFixedTime(new Date('2026-12-17T08:44:00Z'));
   await p.addInitScript(s=>{if(!localStorage.getItem('mes-heures-data-v8'))localStorage.setItem('mes-heures-data-v8',JSON.stringify(s))},state);
   await p.goto('https://test.invalid/index.html');
   const read=()=>p.evaluate(k=>{const C=MH.core,D=MH.domain,d=C.state.days[k];return {segments:C.validSegments(d).map(s=>[s.start,s.end||null]),pause:D.actualPause(k,d),type:D.dayExpectation(k).base.type.id,minutes:D.actualWorked(k,d),note:d?.note}},today);
   const action=a=>p.locator('#todayView [data-action="'+a+'"]').first().click();
   const edit=async()=>{if(!await p.locator('#todayView [data-action="edit-actual"]').first().isVisible())await action('toggle-today-edit'); await action('edit-actual')};
   const save=()=>p.click('#actualDialog [data-actual-action="save"]');
   const after=async(expected)=>{for(let n=0;n<2;n++){if(n)await p.reload();const result=await read();for(const key of Object.keys(expected))assert.deepEqual(result[key],expected[key],name+' '+key+' '+JSON.stringify(result));}};
   await run({p,dialogs,action,edit,save,read,after});
   assert.deepEqual(errors,[]);
   console.log('OK',name);
  }catch(e){console.error('FAIL',name,e.message);process.exitCode=1}
  finally{await p.close()}
 }
 try{
 await test('deux plages incompatibles, correction puis départ estimé', [['09:00','18:30'],['09:44',null]],async({p,edit,save,after})=>{
   await edit();
   p.acceptDelete=true;
   await p.locator('.segment-remove').first().click();
   await p.selectOption('#actualDayType','normal');
   await p.fill('.actual-start','08:45');
   assert.equal(await p.inputValue('.actual-end'),'');
   await save();
   assert.match(await p.innerText('#appFeedback'),/08:45/);
   await after({segments:[['08:45',null]],pause:30,minutes:null,note:'À conserver'});
   assert.match(await p.innerText('#todayView'),/18:15/);
   assert.match(await p.innerText('.eyebrow'),/V73/);
 });
 await test('suppression première sur deux, annulation puis confirmation',[['08:00','12:00'],['13:00','18:30']],async({p,edit,save,dialogs,after})=>{
 for(const accept of [false,true]){
  p.acceptDelete=accept;
  await edit();
  const previous=dialogs.length;
  await p.locator('.segment-line').first().locator('[data-actual-action="remove-segment"]').click();
  assert.equal(await p.locator('#actualDialog .segment-line').count(),accept?1:2);
  assert.deepEqual((await p.evaluate(k=>MH.core.state.days[k].segments.map(s=>s.start),'2026-12-17')),['08:00','13:00']);
  await save();
  assert.ok(dialogs.slice(previous).some(([t])=>t==='confirm'),'confirmation absente');
  await after({segments:accept?[['13:00','18:30']]:[['08:00','12:00'],['13:00','18:30']],note:'À conserver'});
 }
 });
 await test('suppression plage unique, abandon puis enregistrement',[['09:44',null]],async({p,edit,save,dialogs,after})=>{
 p.acceptDelete=true;
 for(const commit of [false,true]){
  await edit();
  await p.click('#actualDialog [data-actual-action="remove-segment"]');
  assert.equal(dialogs.at(-1)?.[0],'confirm');
  if(commit)await save();else await p.click('#actualDialog [data-actual-action="close"]');
  await after({segments:commit?[]:[['09:44',null]],minutes:null,note:'À conserver'});
 }
 });
 await test('plage ouverte corrigée puis clôturée',[['09:44',null]],async({p,edit,save,after})=>{
 await edit();await p.fill('.actual-start','08:45');await save();
 await after({segments:[['08:45',null]],minutes:null,note:'À conserver'});
 await edit();await p.fill('.actual-end','18:15');await save();
 await after({segments:[['08:45','18:15']],minutes:480,note:'À conserver'});
 });
 await test('NORMJEUDI → NORM, arrivée manuelle',[],async({p,action,save,after})=>{
 await action('toggle-today-edit');await action('open-day');
 assert.equal(await p.inputValue('#actualDayType'),'norj');
 assert.equal(await p.inputValue('#actualPause'),'90');
 await p.selectOption('#actualDayType','normal');
 assert.equal(await p.inputValue('#actualPause'),'30');
 await save();await after({segments:[],type:'normal',pause:30,minutes:null});
 await action('set-start');await p.fill('#timeInput','08:45');await p.click('#timeSaveBtn');
 await after({segments:[['08:45',null]],type:'normal',pause:30,minutes:null});
 await action('set-end');await p.fill('#timeInput','18:15');await p.click('#timeSaveBtn');
 await after({segments:[['08:45','18:15']],type:'normal',pause:30,minutes:540});
 });
 await test('reprise à 09:44 après 18:30 refusée',[['09:00','18:30']],async({p,action,after,read})=>{
 const before=await read();
 await action('resume');
 assert.match(await p.innerText('#appFeedback'),/Pointage refusé/);
 await after(before);
 });
 await test('horaires incompatibles : pointage désactivé et réparation possible',[['09:00','18:30'],['09:44',null]],async({p,edit,save,after})=>{
 assert.match(await p.innerText('#todayView [role="alert"]'),/Horaires incompatibles/);
 for(const a of ['start','set-start','finish','set-end','resume'])assert.equal(await p.locator('#todayView [data-action="'+a+'"]').count(),0);
 await edit();p.acceptDelete=true;await p.locator('#actualDialog [data-actual-action="remove-segment"]').last().click();await save();
 await after({segments:[['09:00','18:30']],minutes:480});
 assert.equal(await p.locator('#todayView [data-action="resume"]').count(),1);
 });
 }finally{await browser.close()}
})()
