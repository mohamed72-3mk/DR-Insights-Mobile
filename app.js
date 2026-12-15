(() => {
  'use strict';
  const DB_NAME = 'DRInsightsMobile';
  const DB_VERSION = 1;
  const SPECIALTIES = ['Maxillofacial Surgery','Plastic Surgery','Neurosurgery','Surgical Oncology','ENT Surgery','Dental Surgery','Other'];
  const PRODUCT_TYPES = ['Ready-made','Custom-made','Distractors','Other'];
  const $ = id => document.getElementById(id);
  let db;
  let pendingMobileImport = null;
  let toastTimer;

  function openDB(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=()=>{
        const d=req.result;
        if(!d.objectStoreNames.contains('records')){
          const s=d.createObjectStore('records',{keyPath:'id',autoIncrement:true});
          s.createIndex('caseId','caseId',{unique:true});
          s.createIndex('profileKey','profileKey',{unique:false});
          s.createIndex('createdAt','createdAt',{unique:false});
        }
        if(!d.objectStoreNames.contains('profiles')) d.createObjectStore('profiles',{keyPath:'profileKey'});
        if(!d.objectStoreNames.contains('meta')) d.createObjectStore('meta',{keyPath:'key'});
      };
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
  }
  function reqPromise(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
  function txDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Transaction aborted'));});}
  async function all(store){const tx=db.transaction(store,'readonly');const done=txDone(tx);const result=await reqPromise(tx.objectStore(store).getAll());await done;return result;}
  async function get(store,key){const tx=db.transaction(store,'readonly');const done=txDone(tx);const result=await reqPromise(tx.objectStore(store).get(key));await done;return result;}
  async function put(store,value){const tx=db.transaction(store,'readwrite');const done=txDone(tx);const result=await reqPromise(tx.objectStore(store).put(value));await done;return result;}
  async function nextNumber(key){const tx=db.transaction('meta','readwrite');const done=txDone(tx);const s=tx.objectStore('meta');const row=await reqPromise(s.get(key));const value=Number(row?.value||0)+1;if(key==='lastDoctorNumber'&&value>9999)throw new Error('Doctor ID limit reached (DR-9999).');s.put({key,value});await done;return value;}
  async function setMaxNumber(key,n){const tx=db.transaction('meta','readwrite');const done=txDone(tx);const s=tx.objectStore('meta');const row=await reqPromise(s.get(key));if(Number(row?.value||0)<n)s.put({key,value:n});await done;}
  const clean = v => String(v??'').trim();
  const profileKey = (name,specialty,account) => [name,specialty,account].map(x=>clean(x).toLocaleLowerCase()).join('|');
  const caseCode = n => `CASE-${String(n).padStart(6,'0')}`;
  const drCode = n => `DR-${String(n).padStart(4,'0')}`;
  const money = n => `EGP ${Number(n||0).toLocaleString('en-EG',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const escapeHTML = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function showToast(message){const t=$('toast');t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600);}
  function showMessage(el,message,error=false){el.textContent=message;el.classList.toggle('error',error);}
  function fillSelect(el,values,placeholder){el.innerHTML=`<option value="">${escapeHTML(placeholder)}</option>`+values.map(v=>`<option>${escapeHTML(v)}</option>`).join('');}
  function go(viewId){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===viewId));document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===viewId));window.scrollTo({top:0,behavior:'smooth'});if(viewId==='dashboardView'||viewId==='recordsView'||viewId==='analyticsView')refresh();}
  async function getOrCreateProfile(name,specialty,account,preferredCode=null){
    const key=profileKey(name,specialty,account);let p=await get('profiles',key);if(p)return p;
    let code=preferredCode;
    const profiles=await all('profiles');
    if(!code || profiles.some(x=>x.drCode===code)) code=drCode(await nextNumber('lastDoctorNumber'));
    else await setMaxNumber('lastDoctorNumber',Number(code.slice(3))||0);
    p={profileKey:key,drCode:code,doctorName:clean(name),specialty:clean(specialty),account:clean(account),createdAt:new Date().toISOString()};
    await put('profiles',p);return p;
  }
  async function saveNewRecord(data){
    const p=await getOrCreateProfile(data.doctorName,data.specialty,data.account);
    const number=await nextNumber('lastCaseNumber');
    const now=new Date().toISOString();
    const record={...data,profileKey:p.profileKey,drCode:p.drCode,caseId:caseCode(number),createdAt:now,updatedAt:now};
    const tx=db.transaction('records','readwrite');const done=txDone(tx);const id=await reqPromise(tx.objectStore('records').add(record));await done;return {...record,id};
  }
  async function saveEditedRecord(id,data){
    const old=await get('records',Number(id));if(!old)throw new Error('Record no longer exists.');
    const p=await getOrCreateProfile(data.doctorName,data.specialty,data.account);
    const updated={...old,...data,profileKey:p.profileKey,drCode:p.drCode,updatedAt:new Date().toISOString()};
    await put('records',updated);return updated;
  }
  async function deleteRecord(id){const tx=db.transaction('records','readwrite');const done=txDone(tx);tx.objectStore('records').delete(Number(id));await done;}
  function profileKeyFromRecord(r){return r.profileKey||profileKey(r.doctorName,r.specialty,r.account);}
  async function refresh(){
    const records=(await all('records')).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))||b.id-a.id);
    const profiles=await all('profiles');const count=records.length;const total=records.reduce((s,r)=>s+Number(r.price||0),0);
    $('kpiRecords').textContent=count.toLocaleString();$('kpiValue').textContent=money(total);$('kpiDoctors').textContent=profiles.length.toLocaleString();$('kpiAverage').textContent=money(count?total/count:0);
    renderMonthly(records);renderRecent(records.slice(0,5));renderRecords(records);renderAnalytics(records);
  }
  function renderMonthly(records){
    const el=$('monthlyChart');if(!records.length){el.className='bar-chart empty-state';el.textContent='Add records to see your monthly activity.';return;}
    const months={};records.forEach(r=>{const d=new Date(r.createdAt);if(Number.isNaN(d.getTime()))return;const k=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;months[k]=(months[k]||0)+Number(r.price||0);});
    const keys=Object.keys(months).sort().slice(-6);const max=Math.max(...keys.map(k=>months[k]),1);
    el.className='bar-chart';el.innerHTML=keys.map(k=>{const [y,m]=k.split('-');const label=new Date(Number(y),Number(m)-1,1).toLocaleDateString('en',{month:'short'});const h=Math.max(4,months[k]/max*95);return `<div class="bar-column"><span class="bar-value">${moneyShort(months[k])}</span><div class="bar" style="height:${h}%"></div><span class="bar-label">${label} '${y.slice(2)}</span></div>`;}).join('');
  }
  function moneyShort(n){n=Number(n)||0;return n>=1000000?` ${(n/1000000).toFixed(1)}m`:n>=1000?`${(n/1000).toFixed(1)}k`:n.toFixed(0);}
  function recordMarkup(r){return `<div class="record-item" data-edit="${r.id}"><div class="record-main"><strong>${escapeHTML(r.doctorName)} <span style="color:#8c96a8;font-weight:500">· ${escapeHTML(r.caseId)}</span></strong><small>${escapeHTML(r.specialty||'Unspecified')} · ${escapeHTML(r.account)} · ${escapeHTML(r.area)} · ${escapeHTML(r.productType||'Unspecified')}</small></div><div class="record-side"><strong>${money(r.price)}</strong><small>${new Date(r.createdAt).toLocaleDateString()}</small></div></div>`;}
  function renderRecent(records){$('recentRecords').innerHTML=records.length?records.map(recordMarkup).join(''):'<div class="empty-state">No records yet. Add your first record.</div>';}
  function renderRecords(records){const q=clean($('recordSearch').value).toLowerCase();const filtered=records.filter(r=>[r.caseId,r.drCode,r.doctorName,r.specialty,r.account,r.area,r.productType,r.notes].some(v=>String(v||'').toLowerCase().includes(q)));$('recordsList').innerHTML=filtered.length?filtered.map(recordMarkup).join(''):'<div class="empty-state">No matching records.</div>';}
  function analyticsGroup(records,key){const m=new Map();records.forEach(r=>{const name=String(r[key]||'Unspecified');const v=m.get(name)||{name,count:0,total:0};v.count++;v.total+=Number(r.price||0);m.set(name,v);});return [...m.values()].sort((a,b)=>b.total-a.total);}
  function renderGroup(el,rows){if(!rows.length){el.className='analytics-rows empty-state';el.textContent='No data yet.';return;}el.className='analytics-rows';const max=Math.max(...rows.map(x=>x.total),1);el.innerHTML=rows.slice(0,8).map(x=>`<div class="analytics-row"><strong>${escapeHTML(x.name)}</strong><span>${money(x.total)}</span><small>${x.count} record(s) · Average ${money(x.total/x.count)}</small><div class="meter"><span style="width:${Math.max(2,x.total/max*100)}%"></span></div></div>`).join('');}
  function renderAnalytics(records){renderGroup($('productAnalytics'),analyticsGroup(records,'productType'));renderGroup($('specialtyAnalytics'),analyticsGroup(records,'specialty'));const docs=new Map();records.forEach(r=>{const key=profileKeyFromRecord(r);const v=docs.get(key)||{name:`${r.doctorName} (${r.drCode||'—'})`,count:0,total:0};v.count++;v.total+=Number(r.price||0);docs.set(key,v);});renderGroup($('doctorAnalytics'),[...docs.values()].sort((a,b)=>b.total-a.total));}
  function getFormData(){return {doctorName:clean($('doctorName').value),specialty:clean($('specialty').value),account:clean($('account').value),area:clean($('area').value),productType:clean($('productType').value),price:Number($('price').value),notes:clean($('notes').value)};}
  function validateData(d){if(!d.doctorName||!d.specialty||!d.account||!d.area||!d.productType)throw new Error('Please complete all required fields.');if(!SPECIALTIES.includes(d.specialty))throw new Error('Invalid specialty.');if(!PRODUCT_TYPES.includes(d.productType))throw new Error('Invalid product type.');if(!Number.isFinite(d.price)||d.price<0)throw new Error('Enter a valid non-negative price.');}
  async function exportBackup(){
    const records=await all('records');const profiles=await all('profiles');
    const payload={format:'dr-insights-mobile-backup',version:1,app:'DR Insights Mobile',exported_at:new Date().toISOString(),source_installation_id:await installationId(),record_count:records.length,profiles:profiles.map(p=>({dr_code:p.drCode,doctor_name:p.doctorName,specialty:p.specialty,account:p.account})),records:records.map(r=>({case_id:r.caseId,dr_code:r.drCode,doctor_name:r.doctorName,specialty:r.specialty,account:r.account,area:r.area,product_type:r.productType,price:Number(r.price),notes:r.notes||'',created_at:r.createdAt,updated_at:r.updatedAt}))};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`DR-Insights-Mobile-Backup-${new Date().toISOString().slice(0,10)}.json`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);showMessage($('backupMessage'),`${records.length} record(s) exported. Keep this file somewhere safe.`);
  }
  async function installationId(){let v=await get('meta','installationId');if(!v){v={key:'installationId',value:crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random()}`};await put('meta',v);}return v.value;}
  function validateBackup(obj){if(!obj||obj.format!=='dr-insights-mobile-backup'||obj.version!==1||!Array.isArray(obj.records))throw new Error('This is not a supported DR Insights Mobile backup.');const seen=new Set();for(const [i,r] of obj.records.entries()){if(!r.case_id||!/^CASE-\d{6}$/.test(r.case_id))throw new Error(`Record ${i+1}: invalid Case ID.`);if(seen.has(r.case_id))throw new Error(`Duplicate Case ID inside backup: ${r.case_id}`);seen.add(r.case_id);for(const k of ['doctor_name','specialty','account','area','product_type'])if(!clean(r[k]))throw new Error(`Record ${r.case_id}: missing ${k.replace('_',' ')}.`);if(!SPECIALTIES.includes(r.specialty)||!PRODUCT_TYPES.includes(r.product_type))throw new Error(`Record ${r.case_id}: unsupported specialty or product type.`);if(!Number.isFinite(Number(r.price))||Number(r.price)<0)throw new Error(`Record ${r.case_id}: invalid price.`);}return true;}
  async function importMobileBackup(obj){validateBackup(obj);const existing=await all('records');const byCase=new Map(existing.map(r=>[r.caseId,r]));let added=0,skipped=0,renumbered=0;for(const r of obj.records){
      if(byCase.has(r.case_id)){const old=byCase.get(r.case_id);if(old.doctorName===r.doctor_name&&old.account===r.account&&old.area===r.area&&Number(old.price)===Number(r.price)&&old.createdAt===r.created_at){skipped++;continue;}renumbered++;}
      const p=await getOrCreateProfile(r.doctor_name,r.specialty,r.account,r.dr_code);let code=r.case_id;if(byCase.has(code)){code=caseCode(await nextNumber('lastCaseNumber'));}else await setMaxNumber('lastCaseNumber',Number(code.slice(5))||0);
      const row={caseId:code,drCode:p.drCode,profileKey:p.profileKey,doctorName:r.doctor_name,specialty:r.specialty,account:r.account,area:r.area,productType:r.product_type,price:Number(r.price),notes:r.notes||'',createdAt:r.created_at||new Date().toISOString(),updatedAt:r.updated_at||r.created_at||new Date().toISOString()};
      const tx=db.transaction('records','readwrite');const done=txDone(tx);const id=await reqPromise(tx.objectStore('records').add(row));await done;row.id=id;byCase.set(code,row);added++;
    }return {added,skipped,renumbered};}
  async function openEdit(id){const r=await get('records',Number(id));if(!r)return;$('editId').value=r.id;$('editCaseId').textContent=r.caseId;$('editDoctorName').value=r.doctorName;$('editSpecialty').value=r.specialty;$('editAccount').value=r.account;$('editArea').value=r.area;$('editProductType').value=r.productType;$('editPrice').value=r.price;$('editNotes').value=r.notes||'';$('editDialog').showModal();}

  async function init(){
    db=await openDB();fillSelect($('specialty'),SPECIALTIES,'Select specialty');fillSelect($('productType'),PRODUCT_TYPES,'Select product type');fillSelect($('editSpecialty'),SPECIALTIES,'Select specialty');fillSelect($('editProductType'),PRODUCT_TYPES,'Select product type');
    document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>go(b.dataset.view)));
    document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.go==='records'?'recordsView':'dashboardView')));
    $('backupTop').addEventListener('click',()=>go('backupView'));
    $('recordForm').addEventListener('submit',async e=>{e.preventDefault();const d=getFormData();try{validateData(d);const r=await saveNewRecord(d);showMessage($('formMessage'),`Saved successfully · ${r.caseId} · ${r.drCode}`);$('recordForm').reset();await refresh();showToast(`Record saved · ${r.caseId}`);}catch(err){showMessage($('formMessage'),err.message,true);}});
    $('doctorName').addEventListener('input',suggestProfile);$('account').addEventListener('input',suggestProfile);$('specialty').addEventListener('change',suggestProfile);
    $('recordSearch').addEventListener('input',()=>all('records').then(rs=>renderRecords(rs.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))))));
    document.body.addEventListener('click',e=>{const item=e.target.closest('[data-edit]');if(item)openEdit(item.dataset.edit);});
    $('editForm').addEventListener('submit',async e=>{e.preventDefault();try{const d={doctorName:clean($('editDoctorName').value),specialty:clean($('editSpecialty').value),account:clean($('editAccount').value),area:clean($('editArea').value),productType:clean($('editProductType').value),price:Number($('editPrice').value),notes:clean($('editNotes').value)};validateData(d);await saveEditedRecord($('editId').value,d);$('editDialog').close();await refresh();showToast('Record updated.');}catch(err){showToast(err.message);}});
    $('closeEdit').addEventListener('click',()=>$('editDialog').close());
    $('deleteRecord').addEventListener('click',async()=>{if(!confirm('Delete this record? This cannot be undone. Export a backup first if needed.'))return;await deleteRecord($('editId').value);$('editDialog').close();await refresh();showToast('Record deleted.');});
    $('exportBackup').addEventListener('click',exportBackup);
    $('mobileImportFile').addEventListener('change',async e=>{pendingMobileImport=null;const f=e.target.files?.[0];if(!f){$('importMobileBackup').disabled=true;return;}try{pendingMobileImport=JSON.parse(await f.text());validateBackup(pendingMobileImport);$('importMobileBackup').disabled=false;showMessage($('restoreMessage'),`${pendingMobileImport.records.length} record(s) ready to import.`);}catch(err){$('importMobileBackup').disabled=true;showMessage($('restoreMessage'),err.message,true);}});
    $('importMobileBackup').addEventListener('click',async()=>{if(!pendingMobileImport)return;try{const r=await importMobileBackup(pendingMobileImport);showMessage($('restoreMessage'),`Import complete: ${r.added} added, ${r.skipped} duplicates skipped, ${r.renumbered} Case ID collision(s) renumbered.`);pendingMobileImport=null;$('mobileImportFile').value='';$('importMobileBackup').disabled=true;await refresh();}catch(err){showMessage($('restoreMessage'),`Import failed: ${err.message}`,true);}});
    $('showStorage').addEventListener('click',async()=>{const r=await all('records');const p=await all('profiles');showMessage($('storageInfo'),`${r.length} records · ${p.length} Doctor ID profiles · stored in this browser's IndexedDB.`);});
    await installationId();await refresh();
  }
  async function suggestProfile(){const name=clean($('doctorName').value),account=clean($('account').value),specialty=clean($('specialty').value);if(!name||!account||!specialty){$('profileHint').hidden=true;return;}const p=await get('profiles',profileKey(name,specialty,account));if(p){$('profileHint').hidden=false;$('profileHint').textContent=`Existing Doctor ID found: ${p.drCode}. This record will use the same Doctor ID.`;}else{$('profileHint').hidden=true;}}
  window.addEventListener('DOMContentLoaded',()=>init().catch(err=>{document.body.innerHTML=`<main style="padding:30px;font-family:sans-serif"><h2>DR Insights could not start</h2><p>${escapeHTML(err.message)}</p><p>Try opening this page in an updated browser with IndexedDB enabled.</p></main>`;}));
})();
