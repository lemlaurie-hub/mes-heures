const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'regressions.js'),'utf8');
const {app,baseState,completeDay,actualDaySource}=vm.runInNewContext(
  src.slice(0,src.indexOf('\n{\n'))+'\n;({app,baseState,completeDay,actualDaySource})',
  {require,__dirname,console}
);
const k='2026-09-14';
function editor(day){
  const state=baseState();
  if(day)state.days[k]=day;
  const mh=app(state),ctx=mh.__testContext,events={},fields={},lines=[];
  const m=mh.actualDay.editModel(k);
  function add(start='',end=''){
    const inputs={'.actual-start':{value:start,dataset:{}},'.actual-end':{value:end,dataset:{}}};
    inputs.strong={};
    for(const input of Object.values(inputs))input.setAttribute=(key,val)=>input[key]=val;
    const line={querySelector:id=>inputs[id],remove:()=>lines.splice(lines.indexOf(line),1)};
    lines.push(line);
  }
  for(const s of m.segments)add(s.start,s.end||'');
  for(const [id,value] of Object.entries({actualDate:k,actualPause:m.pause,actualNote:'Réunion',actualEventType:'',actualDayType:m.dayTypeId})){
    fields['#'+id]={id,value,dataset:{},closest:()=>true};
  }
  fields['#actualAcceptPlan']={checked:false};
  fields['#actualDialog']={showModal(){},close(){},remove(){}};
  Object.assign(ctx.document,{
    readyState:'complete',body:{insertAdjacentHTML(){}},
    addEventListener:(name,fn)=>events[name]=fn,
    querySelector:id=>fields[id],
    querySelectorAll:id=>id.endsWith('.segment-line')?lines:lines.map(l=>l.querySelector(id.split(' ').pop()))
  });
  vm.runInContext(actualDaySource,ctx);
  mh.actualDay.open(k);
  let message='';
  mh.ui={toast:text=>message=text};
  return {state:mh.core.state,fields,lines,add,message:()=>message,
    start(value){
      const target=lines[0].querySelector('.actual-start');
      Object.assign(target,{value,matches:id=>id.includes('.actual-start'),closest:()=>lines[0]});
      events.input({target});
    },
    normal(){
      const target=fields['#actualDayType'];
      target.value='normal';
      events.change({target});
    },
    remove(index,confirm){
      ctx.confirm=()=>confirm;
      const button={dataset:{actualAction:'remove-segment'},closest:()=>lines[index]};
      events.click({target:{closest:()=>button},preventDefault(){},stopImmediatePropagation(){}});
    },
    off(){const target=fields['#actualDayType'];target.value='repos';events.change({target})},
    save(){events.click({target:{closest:()=>({dataset:{actualAction:'save'}})},preventDefault(){},stopImmediatePropagation(){}})}
  };
}
{
  const e=editor();e.save();
  assert.equal(e.state.days[k].segments.length,0);
  assert.equal(e.state.days[k].note,'Réunion');
}
{
  const e=editor(completeDay('09:00',null));e.save();
  assert.equal(e.state.days[k].segments[0].end,null);
}
{
  const e=editor();e.fields['#actualAcceptPlan'].checked=true;e.save();
  assert.equal(e.state.days[k].segments[0].end,'18:30');
}
{
  const e=editor();e.add('11:00','13:00');e.off();
  assert.equal(e.lines[0].querySelector('.actual-start').value,'');
  e.save();
  assert.equal(e.state.days[k].segments.length,1);
  assert.equal(e.state.days[k].segments[0].start,'11:00');
}
{
  const e=editor({...completeDay('09:00','12:00',15),pauseExplicit:true});
  e.add('12:00','14:00');e.off();e.save();
  assert.equal(e.state.days[k].segments.length,2);
  assert.equal(e.state.days[k].pauseMinutes,15);
}
for(const end of ['12:00',null,'00:20']){
  const e=editor(completeDay('09:00',end));e.add('11:00','13:00');e.off();
  const before=JSON.stringify(e.state);e.save();
  assert.equal(JSON.stringify(e.state),before);
}
{
  const fresh=editor();
  fresh.start('08:45');fresh.off();fresh.normal();
  assert.equal(fresh.lines[0].querySelector('.actual-end').value,'');
  fresh.save();
  const e=editor(fresh.state.days[k]);
  e.off();e.normal();
  assert.equal(e.lines[0].querySelector('.actual-end').value,'');
  e.off();e.save();
  assert.equal(e.state.days[k].segments[0].end,null);
  assert.match(e.message(),/08:45 – en cours/);
}
{
  const e=editor(completeDay('09:00','12:00'));
  e.add('13:00','14:00');
  e.remove(0,false);
  assert.equal(e.lines.length,2);
  e.remove(0,true);
  assert.equal(e.lines[0].querySelector('strong').textContent,'Plage 1');
  assert.equal(e.lines[0].querySelector('.actual-start').value,'13:00');
  e.remove(0,true);
  assert.equal(e.lines.length,0);
  assert.equal(e.state.days[k].segments.length,1);
  e.save();
  assert.equal(e.state.days[k].segments.length,0);
  assert.match(e.message(),/aucun pointage/);
}
console.log('Éditeur Mes heures : OK');
