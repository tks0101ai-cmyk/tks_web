(function(){
  'use strict';
  const state={initialized:false,items:[],cursor:null,people:[],detail:null,selected:null,person:null,accounts:null,inventory:false,controller:null,requestId:0,user:null,sort:[],inventorySort:[]};
  const $=id=>document.getElementById(id);
  function syncAssetHorizontalScroll(){
    const list=$('assetList'),bar=$('assetHorizontalScroll'),content=$('assetHorizontalContent');
    if(!list||!bar||!content)return;
    const table=list.querySelector('table');
    if(!table){bar.hidden=true;content.style.width='0px';return;}
    const width=table.scrollWidth;
    content.style.width=`${width}px`;
    bar.hidden=width<=list.clientWidth+1;
    const viewport=table.closest('.asset-grid-viewport')||table;
    viewport.style.transform=`translate3d(${-bar.scrollLeft}px,0,0)`;
  }
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const statusName={stock:'Trong kho',assigned:'Đang bàn giao',repair:'Đang sửa',lost:'Thất lạc',retired:'Ngừng sử dụng'};
  const kindName={computer:'Máy tính',phone:'Điện thoại',sim:'SIM',other:'Khác'};
  const actionName={created:'Tạo hồ sơ',edited:'Sửa thông tin',assigned:'Bàn giao',transferred:'Chuyển giao',returned:'Thu hồi',status_changed:'Đổi trạng thái',archived:'Đưa vào thùng rác',restored:'Khôi phục'};
  const branchName=branch=>branch==='hanoi'?'Hà Nội':branch==='saigon'?'Sài Gòn':'—';
  const date=value=>{
    if(!value)return '—';
    const parsed=new Date(value);
    return Number.isNaN(parsed.getTime())?'—':new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short'}).format(parsed);
  };
  const canManage=()=>state.user?.vaiTro==='Quản lý'&&!!window.TKSNav?.can('hr.assets.manage');
  const canSecret=()=>state.user?.vaiTro==='Quản lý'&&!!window.TKSNav?.can('hr.assets.secrets');
  const accountCellMarkup=(personId,kind,login,hasPassword)=>`<div class="asset-account-cell"><span class="asset-account-login" title="${esc(login||'—')}">${esc(login||'—')}</span>${hasPassword&&canSecret()?`<button type="button" class="asset-secret-hint" data-account-secret data-person-id="${esc(personId)}" data-account-kind="${esc(kind)}" aria-expanded="false" title="Bấm để xem mật khẩu">•••• <span>Hiện</span></button><span class="asset-inline-secret" hidden aria-live="polite"></span>`:''}</div>`;
  function hideAccountSecret(button){
    const secret=button.nextElementSibling,token=(Number(button.dataset.revealToken)||0)+1;
    button.dataset.revealToken=String(token);button.disabled=false;button.setAttribute('aria-expanded','false');button.innerHTML='•••• <span>Hiện</span>';
    if(secret){secret.hidden=true;secret.textContent='';}
  }
  function hideAllAccountSecrets(except=null){document.querySelectorAll('[data-account-secret]').forEach(button=>{if(button!==except)hideAccountSecret(button);});}
  async function toggleAccountSecret(button){
    if(!canSecret())return;
    const secret=button.nextElementSibling;if(!secret)return;
    if(button.getAttribute('aria-expanded')==='true'){hideAccountSecret(button);return;}
    hideAllAccountSecrets(button);
    const token=(Number(button.dataset.revealToken)||0)+1;button.dataset.revealToken=String(token);button.disabled=true;secret.hidden=false;secret.textContent='Đang tải mật khẩu…';
    try{
      const result=await api('/people/'+encodeURIComponent(button.dataset.personId)+'/accounts/'+encodeURIComponent(button.dataset.accountKind)+'/password',{cache:'no-store'});
      if(!button.isConnected||button.dataset.revealToken!==String(token))return;
      secret.textContent=result.value;button.disabled=false;button.setAttribute('aria-expanded','true');button.innerHTML='Ẩn';
      setTimeout(()=>{if(button.isConnected&&button.dataset.revealToken===String(token))hideAccountSecret(button);},20000);
    }catch(error){
      if(!button.isConnected||button.dataset.revealToken!==String(token))return;
      secret.textContent=error.message;button.disabled=false;button.setAttribute('aria-expanded','true');button.innerHTML='Đóng';
    }
  }
  const accountFields=[['imei','IMEI điện thoại'],['simOwner','Chủ SIM']];
  const personAccountKinds=[['icloud','iCloud'],['telegram','Telegram'],['zalo','Zalo'],['email','Email'],['facebook','Facebook']];
  async function api(path,options={}){
    const response=await fetch('/api/hr/assets'+path,{credentials:'same-origin',...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(new Error(data.error||'Không thể tải dữ liệu.'),{code:data.code,status:response.status});
    return data;
  }
  function toast(message,type='success'){if(typeof window.showToast==='function')window.showToast(message,type);}
  function inventoryValues(asset){
    const phone=asset.kind==='phone'||asset.kind==='sim',detail=asset.details||{};
    return [asset.code,kindName[asset.kind]||'Khác',asset.name,asset.serialNumber,asset.holderName,branchName(asset.branch),asset.deletedAt?'Thùng rác':statusName[asset.status]||asset.status,asset.conditionNote,date(asset.updatedAt),phone?detail.imei:'',phone?detail.simOwner:''].map(value=>String(value||''));
  }
  function renderInventoryRows(){
    const tbody=$('assetList').querySelector('.asset-grid-inventory tbody');if(!tbody)return;
    const ordered=state.items.slice();
    if(state.inventorySort.length)ordered.sort((a,b)=>{for(const {index,direction} of state.inventorySort){const compared=inventoryValues(a)[index].localeCompare(inventoryValues(b)[index],'vi',{numeric:true,sensitivity:'base'});if(compared)return compared*direction;}return 0;});
    const rows=ordered.map(asset=>{
      const values=inventoryValues(asset),status=asset.deletedAt?'Thùng rác':statusName[asset.status]||asset.status||'—';
      return `<tr data-code="${esc(asset.code)}" tabindex="0" aria-label="Mở hồ sơ ${esc(asset.code)}"><td><button type="button" class="asset-code-link">${esc(values[0])}</button></td><td title="${esc(values[1])}">${esc(values[1])}</td><td title="${esc(values[2])}">${esc(values[2]||'—')}</td><td title="${esc(values[3]||'—')}">${esc(values[3]||'—')}</td><td title="${esc(values[4]||'—')}">${esc(values[4]||'—')}</td><td title="${esc(values[5])}">${esc(values[5])}</td><td title="${esc(status)}"><span class="asset-pill ${esc(asset.status)}">${esc(status)}</span></td><td title="${esc(values[7]||'—')}">${esc(values[7]||'—')}</td><td title="${esc(values[8])}">${esc(values[8])}</td><td title="${esc(values[9]||'—')}">${esc(values[9]||'—')}</td><td title="${esc(values[10]||'—')}">${esc(values[10]||'—')}</td></tr>`;
    }).join('');
    tbody.innerHTML=rows||'<tr><td colspan="11" class="asset-grid-empty">Không có thiết bị phù hợp.</td></tr>';
    $('assetMore').textContent=state.inventorySort.length?'Tải thêm để sắp xếp đủ danh sách':'Xem thêm';
    $('assetMore').hidden=!state.cursor;
  }
  function renderInventoryTable(){
    $('assetRegisterTitle').textContent='Danh mục thiết bị';$('assetPeopleCount').textContent=String(state.items.length)+(state.cursor?' +':'');
    const labels=['Mã máy','Nhóm','Tên thiết bị','Serial','Người đang giữ','Cơ sở','Trạng thái','Tình trạng / ghi chú','Cập nhật','IMEI điện thoại','Chủ SIM'];
    const head='<thead><tr>'+labels.map((label,index)=>{const sortLevel=state.inventorySort.findIndex(sort=>sort.index===index),active=sortLevel>=0,direction=active?state.inventorySort[sortLevel].direction:0,next=direction===1?'giảm dần':direction===-1?'bỏ sắp xếp cột này':'tăng dần';return `<th scope="col" aria-sort="${sortLevel===0?(direction===1?'ascending':'descending'):'none'}"><button type="button" class="asset-sort-button${active?' is-active':''}" data-inventory-sort="${index}" aria-label="Sắp xếp ${label}${active?`, cấp ${sortLevel+1}, ${next}`:', tăng dần'}" title="${active?`Cấp ${sortLevel+1} · `:''}Sắp xếp ${label}"><span>${label}</span>${active&&state.inventorySort.length>1?`<span class="asset-sort-priority" aria-hidden="true">${sortLevel+1}</span>`:''}<span class="asset-sort-arrows" aria-hidden="true"><span class="${direction===1?'is-current':''}">▲</span><span class="${direction===-1?'is-current':''}">▼</span></span></button></th>`;}).join('')+'</tr></thead>';
    $('assetList').innerHTML=`<div class="asset-grid-viewport"><table class="asset-grid asset-grid-inventory" data-columns-button="assetColumnsButton" aria-label="Danh sách thiết bị">${head}<tbody></tbody></table></div>`;
    renderInventoryRows();
    syncAssetHorizontalScroll();
  }
  async function loadInventory(append=false){
    if(state.controller)state.controller.abort();
    const controller=new AbortController();state.controller=controller;const requestId=++state.requestId;
    if(!append){state.items=[];state.cursor=null;$('assetList').innerHTML='<div class="asset-grid-loading">Đang tải danh sách thiết bị…</div>';syncAssetHorizontalScroll();}
    const params=new URLSearchParams({q:$('assetSearch').value.trim(),branch:$('assetBranch').value,status:'',employeeId:'',limit:'60'});
    if($('assetTrash').checked)params.set('deleted','true');
    if(append&&state.cursor)params.set('cursor',state.cursor);
    try{
      const result=await api('?'+params,{signal:controller.signal});
      if(requestId!==state.requestId)return;
      state.items=append?state.items.concat(result.items):result.items;state.cursor=result.nextCursor;renderInventoryTable();return true;
    }catch(error){if(error.name!=='AbortError'&&requestId===state.requestId)$('assetList').innerHTML=`<div class="asset-grid-loading asset-inline-error">${esc(error.message)}</div>`;return false;}
  }
  async function loadRemainingInventory(){while(state.cursor){const previous=state.cursor,loaded=await loadInventory(true);if(!loaded||state.cursor===previous)break;}}
  async function loadPeople(){
    const {items}=await api('/people');state.people=items;
    if(!state.inventory)renderPeople();
  }
  function employeeRoleTone(role){
    const key=String(role||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').trim().toLowerCase();
    let hash=0;for(const char of key)hash=(hash*31+char.charCodeAt(0))>>>0;
    return hash%8;
  }
  function personSortValue(person,index){
    const devices=person.devices||[];
    const accountKinds=['icloud','telegram','zalo','email','facebook'];
    if(index===0)return person.name||'';
    if(index===1)return person.department||'';
    if(index===2)return person.jobTitle||'';
    if(index>=3&&index<=5){const kind=['computer','phone','sim'][index-3];return devices.filter(device=>device.kind===kind).map(device=>[device.code,device.name,device.imei,device.serialNumber].filter(Boolean).join(' ')).join(' ');}
    if(index>=6&&index<=10)return person.accountLogins?.[accountKinds[index-6]]?.login||'';
    if(index===11)return [...new Set(devices.map(device=>device.simOwner).filter(Boolean))].join(' · ');
    return [...new Set([...devices.map(device=>device.conditionNote),...Object.values(person.accountLogins||{}).map(account=>account.note)].map(value=>String(value||'').trim()).filter(Boolean))].join(' · ');
  }
  function personMatches(person,{query,branch,status,devices}={}){
    if(query&&! [person.name,person.department,person.id,...(person.devices||[]).flatMap(device=>[device.code,device.name]),...Object.values(person.accountLogins||{}).map(value=>value.login)].some(value=>String(value||'').toLocaleLowerCase('vi').includes(query)))return false;
    if(branch&&person.branch!==branch)return false;
    if(status&&(status==='active'?!person.canReceive:person.canReceive))return false;
    if(devices&&(devices==='assigned'?person.assetCount<=0:person.assetCount!==0))return false;
    return true;
  }
  function renderPeople(){
    const q=$('assetSearch').value.trim().toLocaleLowerCase('vi');
    const branch=$('assetBranch').value,status=$('assetStatus').value,devices=$('assetHolder').value;
    const labels=['Họ và tên','Bộ phận','Chức vụ','Máy tính','Điện thoại + IMEI','SIM','iCloud','Tele','Zalo','Email','Facebook','Chủ SIM','Note'];
    const textWidth=value=>Math.ceil(32+Array.from(String(value||'')).reduce((total,char)=>total+(char.charCodeAt(0)>255?1.6:1),0)*7.5);
    const contentWidth=(values,maxWidth,extra=0)=>Math.min(maxWidth,Math.max(32,...values.map(textWidth))+extra);
    const deviceCodes=(person,kind)=>{
      const matches=(person.devices||[]).filter(device=>device.kind===kind);
      const display=device=>{
        const code=String(device.code||'').trim(),name=String(device.name||'').trim();
        if(kind==='phone')return {primary:name||code,secondary:device.imei?`IMEI ${device.imei}`:(code&&code!==name?code:'')};
        if(kind==='computer')return {primary:code||name,secondary:name&&name.toLocaleLowerCase('vi')!==code.toLocaleLowerCase('vi')?name:''};
        return {primary:code||name,secondary:[name&&name!==code?name:'',device.serialNumber].filter(Boolean).join(' · ')};
      };
      return matches.length?matches.map(device=>{const shown=display(device);return `<button type="button" class="asset-device-code asset-device-${esc(kind)}" data-open-code="${esc(device.code)}" title="${esc([device.name,device.imei&&'IMEI '+device.imei,device.serialNumber].filter(Boolean).join(' · '))}" aria-label="Xem lịch sử ${esc(device.code)} · ${esc(device.name)}"><strong>${esc(shown.primary||'—')}</strong>${shown.secondary?`<small>${esc(shown.secondary)}</small>`:''}</button>`;}).join(''):'—';
    };
    const accountCell=(person,kind)=>accountCellMarkup(person.id,kind,person.accountLogins?.[kind]?.login,person.accountLogins?.[kind]?.hasPassword);
    const baseFilters={query:q,branch,status,devices};
    const filteredPeople=state.people.filter(person=>personMatches(person,baseFilters));
    if(state.sort.length)filteredPeople.sort((a,b)=>{for(const {index,direction} of state.sort){const compared=personSortValue(a,index).localeCompare(personSortValue(b,index),'vi',{numeric:true,sensitivity:'base'});if(compared)return compared*direction;}return 0;});
    $('assetRegisterTitle').textContent='Danh sách tài sản';$('assetPeopleCount').textContent=String(filteredPeople.length);
    const rows=filteredPeople.map(p=>{
        const computers=p.devices||[];
        const noteParts=[...new Set([...computers.map(d=>d.conditionNote),...Object.values(p.accountLogins||{}).map(a=>a.note)].map(value=>String(value||'').trim()).filter(Boolean))];
        const simOwners=[...new Set(computers.map(d=>d.simOwner).filter(Boolean))].join(' · ');
        const noteText=noteParts.join(' · ')||'—';
        const cells=[p.department||'—',p.jobTitle||'—',null,null,null,accountCell(p,'icloud'),accountCell(p,'telegram'),accountCell(p,'zalo'),accountCell(p,'email'),accountCell(p,'facebook'),simOwners||'—',noteText];
        const accountKinds=['icloud','telegram','zalo','email','facebook'];
        return `<tr data-person="${esc(p.id)}" tabindex="0" aria-label="Mở hồ sơ ${esc(p.name)}"><td class="employee-text emp-name-cell" title="${esc(p.name||'—')}">${esc(p.name)||'—'}</td>${cells.map((value,index)=>{
          const title=index===0?p.department:index===1?p.jobTitle:index>=5&&index<=9?p.accountLogins?.[accountKinds[index-5]]?.login:index===10?simOwners:index===11?noteText:'';
          if(index===1)return `<td class="employee-text employee-wrappable" title="${esc(title||'—')}">${value&&value!=='—'?`<span class="emp-pill emp-tone-${employeeRoleTone(value)}">${esc(value)}</span>`:'—'}</td>`;
          const employeeText=index===0?' class="employee-text"':'';
          return `<td${employeeText} title="${esc(title||'—')}">${index>=2&&index<=4?deviceCodes(p,['computer','phone','sim'][index-2]):value}</td>`;
        }).join('')}</tr>`;
      }).join('');
    const columnWidths=[contentWidth(state.people.map(person=>person.name),240),contentWidth(state.people.map(person=>person.department),150),contentWidth(state.people.map(person=>person.jobTitle),180,34),200,200,200,190,160,190,190,190,150,220];
    const columns=`<colgroup>${columnWidths.map(width=>`<col style="width:${width}px">`).join('')}</colgroup>`;
    const tableWidth=columnWidths.reduce((total,width)=>total+width,0);
    const headings=labels.map((label,index)=>{
      const sortLevel=state.sort.findIndex(sort=>sort.index===index),active=sortLevel>=0,direction=active?state.sort[sortLevel].direction:0,aria=sortLevel===0?(direction===1?'ascending':'descending'):'none',next=direction===1?'giảm dần':direction===-1?'bỏ sắp xếp cột này':'tăng dần';
      return `<th scope="col" aria-sort="${aria}"><button type="button" class="asset-sort-button${active?' is-active':''}" data-asset-sort="${index}" aria-label="Sắp xếp ${label}${active?`, cấp ${sortLevel+1}, ${next}`:', tăng dần'}" title="${active?`Cấp ${sortLevel+1} · `:''}Sắp xếp ${label}"><span>${label}</span>${active&&state.sort.length>1?`<span class="asset-sort-priority" aria-hidden="true">${sortLevel+1}</span>`:''}<span class="asset-sort-arrows" aria-hidden="true"><span class="${direction===1?'is-current':''}">▲</span><span class="${direction===-1?'is-current':''}">▼</span></span></button></th>`;
    }).join('');
    $('assetList').innerHTML=`<div class="asset-grid-viewport"><table class="asset-grid asset-person-grid" data-columns-button="assetColumnsButton" style="width:${tableWidth}px" aria-label="Nhân sự, thiết bị và tài khoản">${columns}<thead><tr>${headings}</tr></thead><tbody>${rows||'<tr><td colspan="13" class="asset-grid-empty">Không có nhân sự phù hợp.</td></tr>'}</tbody></table></div>`;
    syncAssetHorizontalScroll();
    $('assetMore').hidden=true;
  }
  async function loadList(){await loadPeople();if(state.inventory)await loadInventory();}
  function showModal(html){
    $('assetDetail').innerHTML=html;$('assetModal').hidden=false;
    $('assetModal').querySelector('.asset-modal-close').focus();
  }
  function closeModal(){
    $('assetModal').hidden=true;$('assetDetail').innerHTML='';state.detail=null;state.selected=null;state.person=null;state.accounts=null;
    if(location.hash.startsWith('#assets/')&&history.replaceState)history.replaceState(null,'','#assets');
  }
  function options(entries,current){return entries.map(([value,label])=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`).join('');}
  function modalShell(title,body){return `<div class="asset-modal-head"><div><span class="asset-code">TÀI SẢN NHÂN SỰ</span><h4 id="assetModalTitle">${esc(title)}</h4></div><button type="button" class="asset-modal-close" aria-label="Đóng">✕</button></div><div class="asset-modal-body">${body}</div>`;}
  function importForm(){
    showModal(modalShell('Nhập dữ liệu tài sản từ Excel',`<p class="asset-import-intro">Tải file Excel để xem trước thiết bị và tài khoản sẽ được thêm. Dữ liệu hiện có được giữ nguyên; mật khẩu sẽ được mã hóa khi lưu.</p><div class="asset-import-template"><span>Chưa có file đúng cấu trúc?</span><a class="asset-btn" href="/humanresources/hr-assets-import-template.xlsx" download="Mau-nhap-tai-san.xlsx">Tải file mẫu Excel</a></div><form id="assetImportForm" class="asset-form asset-import-form"><label class="asset-import-file"><span>Chọn file Excel</span><small>Định dạng .xlsx</small><input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required><span class="asset-import-file-button">Chọn tệp</span><span class="asset-import-file-name" data-import-filename>Chưa chọn tệp</span></label><section id="assetImportPreview" class="asset-import-preview" aria-live="polite"></section><div id="assetImportError" class="asset-inline-error" role="alert"></div><div class="asset-form-actions"><button type="button" class="asset-btn" data-action="cancel">Đóng</button><button type="button" class="asset-btn" data-import-preview>Xem trước</button><button type="button" class="asset-btn asset-btn-primary" data-import-apply hidden>Nhập dữ liệu</button></div></form>`));
  }
  async function sendImport(form,apply){
    const file=form.elements.file.files[0];if(!file)throw new Error('Chọn file Excel trước.');
    const data=new FormData();data.append('file',file);
    const response=await fetch('/api/hr/assets/import'+(apply?'?apply=1':''),{method:'POST',credentials:'same-origin',body:data});
    const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||'Không thể nhập file Excel.');return result;
  }
  function importPreviewHtml(result){
    const summary=result.summary,unmatched=result.unmatched||[],skippedAssets=summary.duplicateOrConflictingAssets||0,skippedAccounts=(summary.accountConflicts||0)+(summary.accountAlreadyDifferent||0);
    const metric=(label,value,detail)=>`<div class="asset-import-metric"><strong>${Number(value)||0}</strong><span>${label}</span><small>${detail}</small></div>`;
    const names=unmatched.length?`<details class="asset-import-unmatched"><summary>Cần đối chiếu ${unmatched.length} tên nhân sự</summary><ul>${unmatched.map(item=>`<li><span>${esc(item.name)}</span><small>Dòng ${esc((item.rows||[]).join(', '))}</small></li>`).join('')}</ul></details>`:'';
    return `<div class="asset-import-metrics">${metric('Thiết bị sẽ thêm',summary.assets,'Thiết bị mới')}${metric('SIM sẽ gắn người giữ',summary.reassignedAssets,'Đối soát mã đã có')}${metric('Tài khoản sẽ thêm',summary.accounts,'Tài khoản mới')}${metric('Tên cần đối chiếu',(summary.unmatchedAccountHolders||0)+(summary.unmatchedDeviceHolders||0),'Liên kết nhân sự')}</div><div class="asset-import-meta"><span>Đã có: ${Number(summary.existingAssets)||0} thiết bị · ${Number(summary.existingAccounts)||0} tài khoản</span><span>Bỏ qua xung đột: ${skippedAssets} thiết bị · ${skippedAccounts} tài khoản</span></div>${(summary.unmatchedDeviceHolders||summary.unmatchedAccountHolders)?'<p class="asset-import-note">Thiết bị chưa khớp sẽ vào kho. Tài khoản chưa khớp sẽ chờ đối chiếu.</p>':''}${names}`;
  }
  async function previewImport(button){
    const form=button.form,error=$('assetImportError'),preview=$('assetImportPreview'),apply=form.querySelector('[data-import-apply]');
    error.textContent='';preview.innerHTML='<div class="asset-import-loading"><span></span>Đang kiểm tra file…</div>';button.disabled=true;apply.hidden=true;
    try{const result=await sendImport(form,false);preview.innerHTML=importPreviewHtml(result);apply.hidden=false;}
    catch(err){preview.textContent='';error.textContent=err.message;}
    finally{button.disabled=false;}
  }
  async function applyImport(button){
    const form=button.form,error=$('assetImportError'),preview=$('assetImportPreview'),previewButton=form.querySelector('[data-import-preview]');
    error.textContent='';button.disabled=true;previewButton.disabled=true;
    try{const result=await sendImport(form,true);closeModal();await loadList();toast(`Đã nhập ${result.result.importedAssets} thiết bị, gắn người giữ cho ${result.result.reassignedAssets||0} SIM và thêm ${result.result.importedAccounts} tài khoản.`);}
    catch(err){error.textContent=err.message;button.disabled=false;previewButton.disabled=false;}
  }
  async function openPerson(id){
    const person=state.people.find(p=>p.id===String(id));if(!person)return;
    hideAllAccountSecrets();
    state.person=person;state.selected=null;state.detail=null;
    showModal(modalShell(person.name,'<div class="asset-grid-loading">Đang tải hồ sơ nhân sự…</div>'));
    try{
      const [devices,accounts]=await Promise.all([loadPersonDevices(person.id),api('/people/'+person.id+'/accounts')]);
      if(state.person?.id!==person.id)return;
      state.accounts=accounts;renderPerson(devices);
    }catch(error){if(state.person?.id===person.id)showModal(modalShell(person.name,`<p class="asset-inline-error">${esc(error.message)}</p>`));}
  }
  async function loadPersonDevices(id){
    const devices=[];let cursor=null;
    do{
      const params=new URLSearchParams({employeeId:id,limit:'60'});if(cursor)params.set('cursor',cursor);
      const page=await api('?'+params);devices.push(...page.items);cursor=page.nextCursor;
    }while(cursor);
    return devices;
  }
  function renderPerson(devices){
    const person=state.person,accounts=state.accounts?.items||[];
    const deviceRows=devices.map(a=>`<tr><td><button type="button" class="asset-code-link" data-open-code="${esc(a.code)}">${esc(a.code)}</button></td><td>${esc(kindName[a.kind])}</td><td>${esc(a.name)}</td><td>${esc(a.serialNumber||'—')}</td><td>${esc(statusName[a.status])}</td></tr>`).join('');
    const accountRows=personAccountKinds.map(([kind,label])=>{
      const account=accounts.find(item=>item.kind===kind);
      return `<tr><td>${esc(label)}</td><td>${accountCellMarkup(person.id,kind,account?.login,account?.hasPassword)}</td><td>${esc(account?.note||'—')}</td><td>${canManage()?`<button type="button" class="asset-btn" data-account-edit="${kind}">${account?'Sửa':'Thêm'}</button>${account?` <button type="button" class="asset-btn asset-btn-danger" data-account-delete="${kind}">Xóa</button>`:''}`:''}</td></tr>`;
    }).join('');
    const events=(state.accounts?.history||[]).filter(e=>e.action!=='revealed').map(e=>`<div class="asset-event"><strong>${esc(personAccountKinds.find(([kind])=>kind===e.kind)?.[1]||e.kind)} · ${esc(e.action==='cleared'?'Xóa tài khoản':e.action==='password_changed'?'Cập nhật tài khoản / mật khẩu':'Lưu tài khoản')}</strong><time>${esc(date(e.recordedAt))} · ${esc(e.actor)}</time><p>${esc(e.oldLogin||'—')} → ${esc(e.newLogin||'—')}</p></div>`).join('');
    showModal(modalShell(person.name,`<div class="asset-detail-meta">${esc(person.department||'—')} · ${esc(branchName(person.branch))} · ${person.canReceive?'Đang làm việc':'Không còn làm việc'}</div><div class="asset-section-heading"><h5 class="asset-section-title">Thiết bị đang giữ (${devices.length})</h5>${canManage()&&person.canReceive?'<button type="button" class="asset-btn asset-btn-primary" data-person-assign>+ Bàn giao từ kho</button>':''}</div><div class="asset-subtable"><table class="asset-grid"><thead><tr><th>Mã máy</th><th>Loại</th><th>Tên máy / thiết bị</th><th>Serial</th><th>Trạng thái</th></tr></thead><tbody>${deviceRows||'<tr><td colspan="5" class="asset-grid-empty">Chưa có thiết bị được bàn giao.</td></tr>'}</tbody></table></div><p class="asset-help">Chọn mã máy để xem toàn bộ lịch sử bàn giao của thiết bị.</p><div id="assetActionHost"></div><h5 class="asset-section-title">Tài khoản của nhân sự</h5><div class="asset-subtable"><table class="asset-grid"><thead><tr><th>Loại</th><th>Tài khoản</th><th>Ghi chú</th><th>Thao tác</th></tr></thead><tbody>${accountRows}</tbody></table></div><h5 class="asset-section-title">Lịch sử tài khoản</h5><div class="asset-timeline">${events||'<p class="asset-help">Chưa có thay đổi.</p>'}</div>`));
  }
  async function showAvailableDevices(){
    if(!canManage()||!state.person?.canReceive)return;
    const host=$('assetActionHost'),person=state.person;host.innerHTML='<div class="asset-grid-loading">Đang tải thiết bị trong kho…</div>';
    try{
      const params=new URLSearchParams({employeeId:'unassigned',branch:person.branch,status:'stock',limit:'60'});
      const data=await api('?'+params);if(state.person?.id!==person.id||!host.isConnected)return;
      host.innerHTML=`<div class="asset-banner">Chọn thiết bị để bàn giao cho ${esc(person.name)}.</div><div class="asset-subtable"><table class="asset-grid"><thead><tr><th>Mã máy</th><th>Loại</th><th>Tên thiết bị</th><th>Thao tác</th></tr></thead><tbody>${data.items.map(a=>`<tr><td>${esc(a.code)}</td><td>${esc(kindName[a.kind])}</td><td>${esc(a.name)}</td><td><button type="button" class="asset-btn asset-btn-primary" data-assign-code="${esc(a.code)}" data-version="${esc(a.version)}">Bàn giao</button></td></tr>`).join('')||'<tr><td colspan="4" class="asset-grid-empty">Kho cơ sở này chưa có thiết bị sẵn sàng.</td></tr>'}</tbody></table></div>${data.nextCursor?'<p class="asset-help">Hiển thị 60 thiết bị đầu; tìm mã trong Kho thiết bị nếu chưa thấy.</p>':''}`;
    }catch(error){if(host.isConnected)host.innerHTML=`<p class="asset-inline-error">${esc(error.message)}</p>`;}
  }
  async function assignAvailable(button){
    const person=state.person;button.disabled=true;
    try{await api('/'+encodeURIComponent(button.dataset.assignCode)+'/move',{method:'POST',body:JSON.stringify({employeeId:person.id,expectedVersion:Number(button.dataset.version)})});await loadPeople();await openPerson(person.id);toast('Đã bàn giao thiết bị.');}
    catch(error){button.disabled=false;toast(error.message,'error');}
  }
  function editPersonAccount(kind){
    const account=state.accounts?.items.find(item=>item.kind===kind);
    const label=personAccountKinds.find(([name])=>name===kind)?.[1];if(!label)return;
    $('assetActionHost').innerHTML=`<form id="assetPersonAccountForm" class="asset-form" data-kind="${kind}"><h5 class="asset-section-title">${account?'Sửa':'Thêm'} ${esc(label)}</h5><div class="asset-form-grid"><label>Tài khoản *<input name="login" required maxlength="200" value="${esc(account?.login||'')}"></label>${canSecret()?`<label>Mật khẩu${account?' (để trống nếu giữ nguyên)':''}<input type="password" name="password" maxlength="512" autocomplete="new-password"></label>`:''}</div><label>Ghi chú<input name="note" maxlength="1000" value="${esc(account?.note||'')}"></label><div id="assetFormError" class="asset-inline-error" role="alert"></div><div class="asset-form-actions"><button type="button" class="asset-btn" data-action="cancel">Hủy</button><button type="submit" class="asset-btn asset-btn-primary">Lưu tài khoản</button></div></form>`;
  }
  async function savePersonAccount(form){
    const person=state.person,kind=form.dataset.kind;
    const account=state.accounts?.items.find(item=>item.kind===kind),button=form.querySelector('[type="submit"]');button.disabled=true;
    const body={login:form.elements.login.value,note:form.elements.note.value,expectedVersion:account?.version||null};
    if(form.elements.password?.value)body.password=form.elements.password.value;
    try{await api('/people/'+person.id+'/accounts/'+kind,{method:'PUT',body:JSON.stringify(body)});await loadPeople();if(state.person?.id===person.id)await openPerson(person.id);toast('Đã lưu tài khoản.');}
    catch(error){const errorNode=form.querySelector('#assetFormError');if(errorNode?.isConnected){errorNode.textContent=error.message;button.disabled=false;}else toast(error.message,'error');}
  }
  async function deletePersonAccount(kind,button){
    const person=state.person,account=state.accounts?.items.find(item=>item.kind===kind);if(!account)return;
    if(button)button.disabled=true;
    try{await api('/people/'+person.id+'/accounts/'+kind,{method:'DELETE',body:JSON.stringify({expectedVersion:account.version})});await loadPeople();if(state.person?.id===person.id)await openPerson(person.id);toast('Đã xóa tài khoản khỏi hồ sơ.');}
    catch(error){if(button?.isConnected)button.disabled=false;toast(error.message,'error');}
  }
  function phoneInputs(details={}){
    return `<fieldset class="asset-phone-fields" data-phone-fields><legend>Điện thoại / SIM</legend><div class="asset-form-grid">${accountFields.map(([field,label])=>`<label>${label}<input name="details.${field}" value="${esc(details[field])}" maxlength="200" autocomplete="off"></label>`).join('')}</div></fieldset>`;
  }
  function syncPhoneFields(form){
    const section=form.querySelector('[data-phone-fields]');if(!section)return;
    const kind=form.querySelector('[name="kind"]')?.value;
    const visible=kind==='phone'||kind==='sim';section.hidden=!visible;
    section.querySelectorAll('input').forEach(input=>{input.disabled=!visible;});
  }
  function createForm(){
    showModal(modalShell('Thêm thiết bị',`<p class="asset-banner">Mã máy là khóa tra cứu duy nhất và không thể đổi sau khi tạo.</p><form id="assetCreateForm" class="asset-form"><div class="asset-form-grid"><label>Mã máy *<input name="code" maxlength="64" required autocomplete="off"></label><label>Tên thiết bị *<input name="name" maxlength="200" required></label><label>Nhóm<select name="kind">${options(Object.entries(kindName))}</select></label><label>Cơ sở<select name="branch">${options([['hanoi','Hà Nội'],['saigon','Sài Gòn']])}</select></label><label>Serial<input name="serialNumber" maxlength="120"></label><label>Tình trạng / ghi chú<input name="conditionNote" maxlength="1000"></label></div>${phoneInputs()}<div class="asset-inline-error" id="assetFormError" role="alert"></div><div class="asset-form-actions"><button type="button" class="asset-btn asset-modal-close">Hủy</button><button type="submit" class="asset-btn asset-btn-primary">Thêm thiết bị</button></div></form>`));
    syncPhoneFields($('assetCreateForm'));
  }
  function eventHtml(event){return `<div class="asset-event"><strong>${esc(actionName[event.action]||event.action)}${event.toName?' · '+esc(event.toName):''}</strong><time>${esc(date(event.recordedAt))} · ${esc(event.actor)}</time>${event.fromName?`<p>Từ: ${esc(event.fromName)}</p>`:''}${event.note?`<p>${esc(event.note)}</p>`:''}</div>`;}
  function renderDetail(){
    const {asset,history:events}=state.detail;
    const actions=canManage()?(asset.deletedAt?'<button type="button" class="asset-btn asset-btn-primary" data-action="restore">Khôi phục</button>':`<button type="button" class="asset-btn" data-action="edit">Sửa</button><button type="button" class="asset-btn asset-btn-primary" data-action="${asset.holderEmployeeId?'transfer':'assign'}">${asset.holderEmployeeId?'Chuyển giao':'Bàn giao'}</button>${asset.holderEmployeeId?'<button type="button" class="asset-btn" data-action="return">Thu hồi</button>':'<button type="button" class="asset-btn" data-action="status">Đổi trạng thái</button><button type="button" class="asset-btn asset-btn-danger" data-action="archive">Đưa vào thùng rác</button>'}`):'';
    const phone=asset.kind==='phone'||asset.kind==='sim';
    const phoneFacts=phone?`<h5 class="asset-section-title">Điện thoại / SIM</h5><div class="asset-facts">${accountFields.map(([field,label])=>`<div class="asset-fact"><span>${label}</span><strong>${esc(asset.details?.[field]||'—')}</strong></div>`).join('')}</div>`:'';
    showModal(modalShell(asset.code+' · '+asset.name,`${state.person?'<button type="button" class="asset-btn" data-person-back>← Hồ sơ nhân sự</button>':''}<div class="asset-detail-meta"><span class="asset-pill ${esc(asset.status)}">${esc(asset.deletedAt?'Thùng rác':statusName[asset.status])}</span><span>${esc(kindName[asset.kind])} · ${branchName(asset.branch)}</span></div><div class="asset-facts"><div class="asset-fact"><span>Người đang giữ</span><strong>${esc(asset.holderName||'Chưa bàn giao')}</strong></div><div class="asset-fact"><span>Serial</span><strong>${esc(asset.serialNumber||'—')}</strong></div><div class="asset-fact"><span>Tình trạng / ghi chú</span><strong>${esc(asset.conditionNote||'—')}</strong></div><div class="asset-fact"><span>Cập nhật</span><strong>${esc(date(asset.updatedAt))}</strong></div></div>${phoneFacts}<div class="asset-actions">${actions}</div><div id="assetActionHost"></div><h5 class="asset-section-title">Lịch sử thiết bị</h5><div class="asset-timeline" id="assetTimeline">${events.map(eventHtml).join('')}</div>${state.detail.nextEventCursor?'<button type="button" class="asset-btn asset-more" id="assetHistoryMore">Xem lịch sử cũ hơn</button>':''}`));
  }
  async function openCode(code){
    hideAllAccountSecrets();
    state.selected=code;showModal(modalShell('Đang mở hồ sơ…','<div class="asset-grid-loading">Đang tải lịch sử thiết bị…</div>'));
    try{const detail=await api('/'+encodeURIComponent(code));if(state.selected!==code)return;state.detail=detail;renderDetail();
      if(location.hash.startsWith('#assets')&&history.replaceState)history.replaceState(null,'','#assets/'+encodeURIComponent(code));
    }catch(error){if(state.selected===code)showModal(modalShell('Lỗi mở hồ sơ',`<p class="asset-inline-error">${esc(error.message)}</p>`));}
  }
  async function showAction(action){
    const asset=state.detail.asset;const host=$('assetActionHost');let fields='';
    if(action==='edit')fields=`<div class="asset-form-grid"><label>Tên thiết bị *<input name="name" value="${esc(asset.name)}" required maxlength="200"></label><label>Nhóm<select name="kind">${options(Object.entries(kindName),asset.kind)}</select></label><label>Serial<input name="serialNumber" value="${esc(asset.serialNumber)}" maxlength="120"></label><label>Tình trạng / ghi chú<input name="conditionNote" value="${esc(asset.conditionNote)}" maxlength="1000"></label></div>${phoneInputs(asset.details)}`;
    else if(action==='assign'||action==='transfer'){
      const people=state.people.filter(p=>p.branch===asset.branch&&p.canReceive!==false&&p.id!==asset.holderEmployeeId);
      fields=`<label>Nhân sự nhận thiết bị<select name="employeeId" required><option value="">Chọn nhân sự…</option>${options(people.map(p=>[p.id,p.name+' · '+p.department]))}</select></label>`;
    }else if(action==='status')fields=`<label>Trạng thái<select name="status">${options(['stock','repair','lost','retired'].filter(s=>s!==asset.status).map(s=>[s,statusName[s]]))}</select></label>`;
    else fields=`<p class="asset-banner">${action==='archive'?'Hồ sơ sẽ chuyển vào thùng rác; lịch sử bàn giao vẫn được giữ và có thể khôi phục.':action==='restore'?'Khôi phục hồ sơ vào danh sách đang quản lý.':'Thu hồi thiết bị về kho.'}</p>`;
    host.innerHTML=`<form id="assetActionForm" class="asset-form" data-action="${esc(action)}">${fields}<label>Ghi chú<textarea name="note" maxlength="1000" placeholder="Tình trạng, phụ kiện, lý do…"></textarea></label><div class="asset-inline-error" id="assetFormError" role="alert"></div><div class="asset-form-actions"><button type="button" class="asset-btn" data-action="cancel">Hủy</button><button type="submit" class="asset-btn asset-btn-primary">${action==='archive'?'Đưa vào thùng rác':action==='restore'?'Khôi phục':'Lưu'}</button></div></form>`;
    syncPhoneFields($('assetActionForm'));
  }
  function formBody(form){
    const values=Object.fromEntries(new FormData(form));
    const details={};
    for(const [name,value] of Object.entries(values)){
      if(name.startsWith('details.')){details[name.slice(8)]=value;delete values[name];}
    }
    if(form.id==='assetCreateForm'||form.dataset.action==='edit')values.details=details;
    return values;
  }
  async function submitForm(form){
    const button=form.querySelector('[type="submit"]');button.disabled=true;
    const body=formBody(form);const create=form.id==='assetCreateForm';
    const action=form.dataset.action;const asset=state.detail?.asset;
    if(!create){body.expectedVersion=asset.version;if(action==='return')body.employeeId=null;}
    const path=create?'':'/'+encodeURIComponent(asset.code)+(action==='edit'?'':action==='assign'||action==='transfer'||action==='return'?'/move':'/'+action);
    try{
      await api(path,{method:create?'POST':action==='edit'?'PATCH':'POST',body:JSON.stringify(body)});
      if(form.isConnected)closeModal();await loadList();
      toast(create?'Đã thêm thiết bị.':action==='archive'?'Đã đưa thiết bị vào thùng rác.':action==='restore'?'Đã khôi phục thiết bị.':'Đã lưu thiết bị và lịch sử.');
    }catch(error){const errorNode=form.querySelector('#assetFormError');if(errorNode?.isConnected){errorNode.textContent=error.message;button.disabled=false;}else toast(error.message,'error');}
  }
  function bind(){
    let timer;
    $('assetSearch').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(state.inventory)loadInventory();else renderPeople();},180);});
    $('assetBranch').addEventListener('change',()=>state.inventory?loadInventory():renderPeople());
    for(const id of ['assetStatus','assetHolder'])$(id).addEventListener('change',renderPeople);
    $('assetTrash').addEventListener('change',()=>loadInventory());
    $('assetMore').addEventListener('click',()=>loadInventory(true));
    $('assetInventoryButton').addEventListener('click',()=>{
      state.inventory=!state.inventory;
      $('assetInventoryButton').textContent=state.inventory?'← Danh sách nhân sự':'Danh mục thiết bị';
      for(const id of ['assetStatus','assetHolder','assetTrash'])$(id).hidden=state.inventory?id!=='assetTrash':id==='assetTrash';
      $('assetSearch').value='';
      $('assetSearch').placeholder=state.inventory?'Tìm mã máy, tên thiết bị hoặc serial':'Tìm nhân sự, mã máy, tài khoản';
      window.TKSSearchClear?.sync($('assetSearch'));
      if(state.inventory)loadInventory();else renderPeople();
    });
    $('assetAddButton').addEventListener('click',createForm);
    $('assetImportButton').addEventListener('click',importForm);
    $('assetList').addEventListener('click',event=>{const inventorySort=event.target.closest('[data-inventory-sort]');if(inventorySort){const index=Number(inventorySort.dataset.inventorySort),position=state.inventorySort.findIndex(item=>item.index===index);if(position<0)state.inventorySort.push({index,direction:1});else if(state.inventorySort[position].direction===1)state.inventorySort[position].direction=-1;else state.inventorySort.splice(position,1);renderInventoryTable();if(state.cursor)loadRemainingInventory();return;}const sort=event.target.closest('[data-asset-sort]');if(sort){const index=Number(sort.dataset.assetSort),position=state.sort.findIndex(item=>item.index===index);if(position<0)state.sort.push({index,direction:1});else if(state.sort[position].direction===1)state.sort[position].direction=-1;else state.sort.splice(position,1);renderPeople();return;}const secret=event.target.closest('[data-account-secret]');if(secret){toggleAccountSecret(secret);return;}const device=event.target.closest('[data-open-code]');if(device){openCode(device.dataset.openCode);return;}const row=event.target.closest('tr[data-person],tr[data-code]');if(row){if(row.dataset.person)openPerson(row.dataset.person);else openCode(row.dataset.code);}});
    $('assetHorizontalScroll').addEventListener('scroll',syncAssetHorizontalScroll,{passive:true});
    window.addEventListener('resize',syncAssetHorizontalScroll,{passive:true});
    $('assetList').addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('tr[data-person],tr[data-code]')){event.preventDefault();if(event.target.dataset.person)openPerson(event.target.dataset.person);else openCode(event.target.dataset.code);}});
    $('assetModal').addEventListener('click',event=>{
      if(event.target===$('assetModal')||event.target.closest('.asset-modal-close')){closeModal();return;}
      const accountSecret=event.target.closest('[data-account-secret]');
      if(accountSecret){toggleAccountSecret(accountSecret);return;}
      if(event.target.closest('[data-person-back]')){openPerson(state.person.id);return;}
      if(event.target.closest('[data-person-assign]')){showAvailableDevices();return;}
      const assignButton=event.target.closest('[data-assign-code]');
      if(assignButton){assignAvailable(assignButton);return;}
      const deviceCode=event.target.closest('[data-open-code]')?.dataset.openCode;
      if(deviceCode){openCode(deviceCode);return;}
      const accountEdit=event.target.closest('[data-account-edit]')?.dataset.accountEdit;
      if(accountEdit){editPersonAccount(accountEdit);return;}
      const accountDelete=event.target.closest('[data-account-delete]')?.dataset.accountDelete;
      if(accountDelete){deletePersonAccount(accountDelete,event.target.closest('[data-account-delete]'));return;}
      if(event.target.id==='assetHistoryMore'){
        const button=event.target;button.disabled=true;
        api('/'+encodeURIComponent(state.selected)+'/events?beforeId='+encodeURIComponent(state.detail.nextEventCursor)).then(data=>{if(!button.isConnected||!state.detail)return;state.detail.history.push(...data.items);state.detail.nextEventCursor=data.nextCursor;$('assetTimeline').insertAdjacentHTML('beforeend',data.items.map(eventHtml).join(''));button.hidden=!data.nextCursor;button.disabled=false;}).catch(error=>{if(button.isConnected)button.disabled=false;toast(error.message,'error');});return;
      }
      const action=event.target.closest('[data-action]')?.dataset.action;
      if(action==='cancel'){if(event.target.closest('#assetImportForm'))closeModal();else $('assetActionHost').innerHTML='';}
      else if(action)showAction(action).catch(error=>toast(error.message,'error'));
      if(event.target.closest('[data-import-preview]'))previewImport(event.target.closest('[data-import-preview]'));
      if(event.target.closest('[data-import-apply]'))applyImport(event.target.closest('[data-import-apply]'));
    });
    $('assetModal').addEventListener('change',event=>{
      if(event.target.name==='kind')syncPhoneFields(event.target.form);
      if(event.target.matches('#assetImportForm input[type="file"]')){
        const form=event.target.form,preview=$('assetImportPreview'),apply=form.querySelector('[data-import-apply]');
        form.querySelector('[data-import-filename]').textContent=event.target.files[0]?.name||'Chưa chọn tệp';
        preview.innerHTML='';$('assetImportError').textContent='';apply.hidden=true;
      }
    });
    $('assetModal').addEventListener('submit',event=>{
      if(event.target.id==='assetCreateForm'||event.target.id==='assetActionForm'){event.preventDefault();submitForm(event.target);}
      if(event.target.id==='assetPersonAccountForm'){event.preventDefault();savePersonAccount(event.target);}
    });
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('assetModal').hidden)closeModal();});
  }
  window.HRAssets={activate(code,user){
    state.user=user||state.user;$('assetAddButton').hidden=!canManage();$('assetImportButton').hidden=!canManage();
    if(!state.initialized){state.initialized=true;bind();$('assetTrash').hidden=true;loadPeople().then(()=>{if(code)openCode(code);}).catch(error=>toast(error.message,'error'));}
    else if(code&&code!==state.selected)openCode(code);
  }};
})();
