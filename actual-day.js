/*
 * Mes heures - journées réelles
 *
 * Rôle de ce module :
 * - une journée prévue sert de modèle de départ ;
 * - le pointage réel remplace seulement les valeurs réellement saisies ;
 * - la pause effective vient du moteur métier commun ;
 * - une pause modifiée manuellement reste explicitement prioritaire ;
 * - une plage peut se terminer après minuit sans changer de journée de travail.
 *
 * Important : les écrans ne doivent pas réinventer ces règles. Ils appellent
 * ce module, qui constitue l'unique porte d'entrée pour l'édition du réel.
 */
window.MH = window.MH || {};
(function(MH){
  'use strict';
  const C=MH.core,D=MH.domain,S=()=>C.state;
  const EVENT_TYPES=['Congé','Congé exceptionnel','Récup','Arrêt maladie','Autre'];
  let returnWeek='';

  /** Pause prévue par le planning effectivement applicable à cette date. */
  function inheritedPause(k){
    return Math.max(0,Number(D.dayExpectation(k).requiredPause)||0);
  }

  /**
   * Synchronise une pause héritée.
   * pauseExplicit === true signifie : « l'utilisateur a volontairement choisi
   * cette valeur ». Dans tous les autres cas créés par ce module, le planning
   * reste la source et sa valeur est matérialisée dans la journée.
   */
  function syncInheritedPause(k,day){
    if(!day||day.pauseExplicit===true)return false;
    const expected=inheritedPause(k);
    const changed=day.pauseMinutes!==expected||day.pauseExplicit!==false;
    day.pauseMinutes=expected;
    day.pauseExplicit=false;
    return changed;
  }

  /** Prépare une journée au premier pointage sans inventer d'horaires réels. */
  function prepareLiveDay(k=C.dateKey()){
    const d=C.dayObj(k);
    syncInheritedPause(k,d);
    return d;
  }

  /**
   * Construit le modèle d'édition : réel existant d'abord, prévu pour les
   * champs encore absents. La pause suit la même règle.
   */
  function editModel(k){
    const stored=S().days[k]||null,x=D.dayExpectation(k),base=x.base;
    const segments=stored?C.validSegments(stored).map(s=>({...s})):[];
    if(!segments.length&&x.requiredWork>0&&base.start){
      segments.push({start:base.start,end:base.end||null,label:''});
    }
    /*
     * Une pause n'est prioritaire sur le planning que si elle a été marquée
     * comme volontairement personnalisée. Les anciennes journées, créées avant
     * l'ajout de ce marqueur, héritent donc elles aussi de la journée type.
     */
    const explicit=stored?.pauseExplicit===true;
    return {
      stored,x,segments,
      dayTypeId:S().config.dayOverridesV32?.[k]?.dayTypeId||D.plannedType(k)?.id||'',
      eventType:D.storedEventsFor(k,true).find(e=>!e.automatic)?.type||'',
      future:k>C.dateKey(),
      pause:D.actualPause(k,stored),
      pauseExplicit:explicit,
      note:stored?.note||''
    };
  }

  function close(){
    const d=document.querySelector('#actualDialog');
    if(d){try{d.close()}catch{}d.remove()}
  }

  function segmentLine(segment={},index=0,readonly=false){
    const attr=C.escapeAttr;
    return`<div class="segment-line"><div class="segment-head"><strong>Plage ${index+1}</strong>${!readonly?'<button type="button" class="segment-remove" data-actual-action="remove-segment" aria-label="Retirer cette plage">Retirer</button>':''}</div><input class="actual-start" type="time" aria-label="Début de la plage ${index+1}" value="${attr(segment.start||'')}"><input class="actual-end" type="time" aria-label="Fin de la plage ${index+1}" value="${attr(segment.end||'')}"></div>`;
  }

  function renumberSegments(){
    document.querySelectorAll('#actualSegments .segment-line').forEach((line,index)=>{
      line.querySelector('strong').textContent=`Plage ${index+1}`;
      line.querySelector('.actual-start').setAttribute('aria-label',`Début de la plage ${index+1}`);
      line.querySelector('.actual-end').setAttribute('aria-label',`Fin de la plage ${index+1}`);
    });
  }

  /** Ouvre le même éditeur, quel que soit l'écran depuis lequel on arrive. */
  function open(k,week=''){
    returnWeek=week||returnWeek;
    const weekDialog=document.querySelector('#weekDialog');
    if(weekDialog){try{weekDialog.close()}catch{}weekDialog.remove()}
    const m=editModel(k);close();
    const esc=C.escapeHtml,attr=C.escapeAttr;
    const visibleSegments=m.segments.length?m.segments:[{}];
    document.body.insertAdjacentHTML('beforeend',`<dialog id="actualDialog" class="app-modal"><div class="row"><h2>${m.stored?'Modifier':'Ajouter'} une journée</h2><button type="button" class="ghost" data-actual-action="close">Fermer</button></div><div class="field"><label>Date</label><input id="actualDate" type="date" value="${k}"></div><div class="field"><label>Journée type prévue ce jour</label><select id="actualDayType">${(S().config.dayTypes||[]).map(t=>`<option value="${attr(t.id)}" ${t.id===m.dayTypeId?'selected':''}>${esc(t.code)} · ${esc(t.name)}</option>`).join('')}</select><p class="muted compact">Cette attribution ne change que cette date.</p></div><div class="field"><label>Événement pour cette journée</label><select id="actualEventType" data-original="${attr(m.eventType)}"><option value="">Aucun</option>${EVENT_TYPES.map(type=>`<option value="${attr(type)}" ${type===m.eventType?'selected':''}>${esc(type)}</option>`).join('')}</select><p class="muted compact">Depuis cet écran, l’événement concerne uniquement cette date.</p></div><p class="muted compact">${m.future?'Les horaires ci-dessous sont le prévu ; ils ne seront pas enregistrés comme du travail réel avant la date.':'Le planning prévu sert de base.'} Les valeurs déjà pointées le remplacent uniquement là où elles existent.</p><div id="actualSegments" class="segment-editor" ${m.future?'data-readonly="true"':''}>${visibleSegments.map((s,i)=>segmentLine(s,i,m.future)).join('')}</div>${m.future?'':'<button type="button" class="ghost add-segment" data-actual-action="add-segment">+ Ajouter une plage</button>'}<p class="muted compact">Si la fin est après minuit, saisis simplement l’heure du lendemain : 00:20 après 09:31 sera compté comme 00:20 (+1 jour).</p><div class="field"><label>Pause non travaillée (minutes)</label><input id="actualPause" ${m.future?'disabled':''} type="number" min="0" step="5" value="${m.pause}" data-inherited="${m.pause}"></div><div class="field"><label>Remarque</label><textarea id="actualNote" ${m.future?'disabled':''}>${esc(m.note)}</textarea></div>${m.future?'':'<label><input type="checkbox" id="actualAcceptPlan"> Valider aussi les horaires proposés par le planning comme heures réelles</label><p class="muted">Sans cette case, seuls les horaires déjà pointés ou saisis manuellement seront enregistrés.</p>'}<div class="actions"><button type="button" data-actual-action="save">Enregistrer cette journée</button></div></dialog>`);
    // La provenance appartient au formulaire. Même une heure pointée
    // identique au planning doit survivre au changement de type.
    const real=C.validSegments(m.stored);
    document.querySelectorAll('#actualSegments .segment-line').forEach((line,i)=>{
      for(const field of ['start','end']){
        const input=line.querySelector('.actual-'+field);
        if(!real[i]){
          input.dataset.suggested='true';
          input.title='Horaire proposé par le planning';
        }else if(field==='start')input.dataset.label=real[i].label||'';
      }
    });
    document.querySelector('#actualPause').dataset.followType=String(!m.pauseExplicit);
    if(m.future)document.querySelectorAll('#actualSegments input').forEach(input=>input.disabled=true);
    document.querySelector('#actualDialog').showModal();
  }

  /**
   * Enregistre la journée réelle en une seule opération métier.
   * Une pause saisie reste explicite même si elle égale celle du planning.
   * Les horaires suggérés nécessitent une confirmation avant enregistrement.
   */
  function finish(k,detail){
    const week=returnWeek;
    returnWeek='';
    close();
    MH.ui?.renderAll?.();
    if(week)MH.ui?.openWeek?.(week);
    MH.ui?.toast?.(`✓ ${C.frenchDate(k)} enregistrée · ${detail}`);
    const feedback=document.querySelector('#appFeedback');
    if(feedback)document.querySelector('#weekDialog')?.appendChild(feedback);
  }

  function save(){
    const k=document.querySelector('#actualDate').value;
    const starts=[...document.querySelectorAll('#actualDialog .actual-start')];
    const ends=[...document.querySelectorAll('#actualDialog .actual-end')];
    const accept=document.querySelector('#actualAcceptPlan')?.checked;
    const value=input=>!accept&&input.dataset.suggested==='true'?'':input.value;
    const segments=[];
    const warn=message=>{
      const dialog=document.querySelector('#actualDialog');
      if(!dialog.querySelector)return;
      let error=dialog.querySelector('[role="alert"]');
      if(!error){
        error=document.createElement('p');
        error.setAttribute('role','alert');
        dialog.querySelector('.actions').before(error);
      }
      error.textContent=message;
    };
    // Vérifier avant toute mutation du planning ou des événements.
    for(let i=0;k<=C.dateKey()&&i<starts.length;i++){
      const start=value(starts[i]),end=value(ends[i])||null;
      if(!start&&!end)continue;
      if(!start)return warn('Saisis un début ou valide les horaires proposés.');
      segments.push({start,end,label:starts[i].dataset.label||''});
    }
    const error=C.segmentError(segments);
    if(error)return warn(error);
    const selectedType=document.querySelector('#actualDayType')?.value||'',override=S().config.dayOverridesV32?.[k],plannedId=D.plannedType(k)?.id||'',currentType=override?.dayTypeId||plannedId;
    if(selectedType&&selectedType!==currentType){if(selectedType===plannedId)D.removeDayOverride(k);else D.saveDayOverride(k,{dayTypeId:selectedType,part:'full',boundary:''})}
    const eventSelect=document.querySelector('#actualEventType'),selectedEvent=eventSelect?.value||'';
    if(eventSelect&&selectedEvent!==(eventSelect.dataset.original||''))D.setEventRange(k,k,selectedEvent);
    if(k>C.dateKey())return finish(k,'planning uniquement');
    const inherited=inheritedPause(k);
    const pauseInput=document.querySelector('#actualPause');
    const pause=pauseInput.dataset.followType==='true'?inherited:Math.max(0,Number(pauseInput.value)||0);
    const d=D.saveDayActual(k,{segments,pauseMinutes:pause,note:document.querySelector('#actualNote').value});
    d.pauseExplicit=pause!==inherited||pauseInput.dataset.followType==='false';
    d.pauseMinutes=pause;
    C.save();
    const detail=segments.length?segments.map(s=>`${s.start} – ${s.end||'en cours'}`).join(' · '):'aucun pointage';
    finish(k,detail);
  }

  /** Branche les différents boutons de l'interface sur cette logique unique. */
  function install(){
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-action],[data-actual-action]');if(!b)return;
      const custom=b.dataset.actualAction;
      if(custom==='close'){e.preventDefault();e.stopImmediatePropagation();return close()}
      if(custom==='save'){e.preventDefault();e.stopImmediatePropagation();return save()}
      if(custom==='add-segment'){e.preventDefault();e.stopImmediatePropagation();const box=document.querySelector('#actualSegments'),count=box.querySelectorAll('.segment-line').length;if(count<5)box.insertAdjacentHTML('beforeend',segmentLine({},count));if(count>=4)b.classList.add('hidden');return}
      if(custom==='remove-segment'){
        e.preventDefault();e.stopImmediatePropagation();
        const line=b.closest('.segment-line');
        const start=line.querySelector('.actual-start').value;
        const end=line.querySelector('.actual-end').value;
        const summary=[start,end].filter(Boolean).join(' – ');
        if(!window.confirm(`Retirer la plage ${summary||'vide'} ? La suppression prendra effet à l’enregistrement de la journée.`))return;
        line.remove();
        document.querySelector('[data-actual-action="add-segment"]')?.classList.remove('hidden');
        return renumberSegments();
      }
      const a=b.dataset.action;
      if(a==='edit-actual'){e.preventDefault();e.stopImmediatePropagation();const k=b.dataset.date||C.dateKey(),week=b.closest('#weekDialog')?C.weekStart(k):'';return open(k,week)}

    },true);
    document.addEventListener('change',e=>{
      if(e.target.id==='actualDate'&&e.target.closest('#actualDialog')&&e.target.value){if(returnWeek)returnWeek=C.weekStart(e.target.value);open(e.target.value)}
      if(e.target.id==='actualDayType'&&e.target.closest('#actualDialog')){
        const type=D.typeBy(e.target.value),pause=document.querySelector('#actualPause');
        if(pause.dataset.followType==='true')pause.value=Math.max(0,Number(type?.pause)||0);
        const lines=document.querySelectorAll('#actualSegments .segment-line');
        const accept=document.querySelector('#actualAcceptPlan');
        if(accept)accept.checked=false;
        for(const line of lines){
          for(const field of ['start','end']){
            const input=line.querySelector('.actual-'+field);
            if(input.dataset.suggested==='true')input.value=type?.[field]||'';
          }
        }
      }
    },true);
    document.addEventListener('input',e=>{
      if(!e.target.closest('#actualDialog'))return;
      if(e.target.id==='actualPause')e.target.dataset.followType='false';
      if(e.target.matches('.actual-start,.actual-end')){
        delete e.target.dataset.suggested;
        e.target.title='';
        if(e.target.matches('.actual-start')&&e.target.value){
          const end=e.target.closest('.segment-line').querySelector('.actual-end');
          if(end.dataset.suggested==='true'){
            end.value='';
            end.title='';
            delete end.dataset.suggested;
          }
        }
      }
    },true);
  }

  MH.actualDay={editModel,prepareLiveDay,open};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})(window.MH);
