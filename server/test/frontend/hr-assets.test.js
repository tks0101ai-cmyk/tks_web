'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');

test('asset tab starts with people, then opens device history safely',async()=>{
  const html=fs.readFileSync(path.join(__dirname,'../../public/humanresources/index.html'),'utf8');
  const js=fs.readFileSync(path.join(__dirname,'../../public/humanresources/assets.js'),'utf8');
  const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://tokosi.example/humanresources/#assets'});
  const {window}=dom,doc=window.document;
  assert.equal(doc.querySelector('[data-subtab="assets"]').textContent.trim(),'Quản lý tài sản');
  window.TKSNav={can:()=>true};
  const calls=[];
  const asset={code:'TKS-01',name:'<img src=x onerror=alert(1)>',kind:'computer',branch:'hanoi',serialNumber:'S1',conditionNote:'',status:'assigned',holderEmployeeId:'1',holderName:'Alice',version:1,updatedAt:'2026-11-30T00:00:00Z'};
  window.fetch=async url=>{
    calls.push(String(url));const u=String(url);
    const data=u.endsWith('/people')?{items:[{id:'1',name:'Alice',department:'Kho',branch:'hanoi',assetCount:2,accountCount:1,canReceive:true,devices:[{code:'TKS-01',kind:'computer',name:asset.name},{code:'IMEI-356115093412316',kind:'phone',name:'IP 8 Plus',imei:'356115093412316'}],accountLogins:{email:{login:'alice@example.test',hasPassword:false}}},{id:'2',name:'Bob',department:'Sale',branch:'hanoi',assetCount:0,accountCount:0,canReceive:true,devices:[],accountLogins:{}}]}:
      u.endsWith('/people/1/accounts')?{items:[{kind:'email',login:'alice@example.test',note:'',hasPassword:false,version:1}],history:[]}:
      u.endsWith('/TKS-01')?{asset,history:[{id:'1',action:'created',actor:'Manager',fromName:'',toName:'',note:'',recordedAt:'2026-11-30T00:00:00Z'}],nextEventCursor:null}:
      {items:[asset],nextCursor:null};
    return {ok:true,json:async()=>data};
  };
  window.eval(js);assert.equal(calls.length,0);
  window.HRAssets.activate(null,{vaiTro:'Nhân viên kho'});
  await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(calls.length,1);
  assert.equal(doc.getElementById('assetAddButton').hidden,true);
  assert.equal(doc.querySelectorAll('.asset-grid tbody tr[data-person]').length,2);
  assert.match(doc.querySelector('[data-person="1"] td:nth-child(4)').textContent,/TKS-01/);
  assert.equal(doc.querySelector('[data-person="1"] .asset-device-phone strong').textContent,'IP 8 Plus');
  assert.equal(doc.querySelector('[data-person="1"] .asset-device-phone small').textContent,'IMEI 356115093412316');
  assert.equal(doc.querySelectorAll('[data-asset-column-filter]').length,0);
  const sortName=doc.querySelector('[data-asset-sort="0"]');
  assert.ok(sortName);assert.equal(sortName.closest('th').getAttribute('aria-sort'),'none');
  sortName.click();
  assert.equal(doc.querySelector('.asset-person-grid tbody tr[data-person]').dataset.person,'1');
  assert.equal(doc.querySelector('.asset-person-grid thead th').getAttribute('aria-sort'),'ascending');
  doc.querySelector('[data-asset-sort="0"]').click();
  assert.equal(doc.querySelector('.asset-person-grid tbody tr[data-person]').dataset.person,'2');
  assert.equal(doc.querySelector('.asset-person-grid thead th').getAttribute('aria-sort'),'descending');
  doc.querySelector('[data-asset-sort="0"]').click();
  assert.equal(doc.querySelector('.asset-person-grid tbody tr[data-person]').dataset.person,'1');
  assert.equal(doc.querySelector('.asset-person-grid thead th').getAttribute('aria-sort'),'none');
  assert.equal(doc.querySelector('.asset-person-grid thead .asset-sort-button.is-active'),null);
  const assetsCss=fs.readFileSync(path.join(__dirname,'../../public/humanresources/assets.css'),'utf8');
  assert.match(assetsCss,/#hrSubtab-assets \.asset-person-grid thead th\{position:sticky;top:0/);
  doc.querySelector('[data-person="1"] [data-open-code="TKS-01"]').click();await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(doc.querySelector('#assetModalTitle').textContent,'TKS-01 · '+asset.name);
  assert.equal(doc.querySelector('#assetDetail img'),null);
  doc.querySelector('.asset-modal-close').click();
  doc.querySelector('[data-person="1"]').click();await new Promise(resolve=>setTimeout(resolve,15));
  assert.match(doc.querySelector('#assetDetail').textContent,/alice@example.test/);
  doc.querySelector('[data-open-code="TKS-01"]').click();await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(doc.querySelector('#assetModalTitle').textContent,'TKS-01 · '+asset.name);
  assert.equal(doc.querySelector('#assetDetail img'),null);
  assert.match(doc.querySelector('.asset-timeline').textContent,/Tạo hồ sơ/);
  doc.querySelector('[data-person-back]').click();await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(doc.querySelector('#assetModalTitle').textContent,'Alice');
  window.HRAssets.activate(null,{vaiTro:'Quản lý'});
  assert.equal(doc.getElementById('assetAddButton').hidden,false);
  doc.getElementById('assetImportButton').click();
  const templateLink=doc.querySelector('.asset-import-template a');
  assert.equal(templateLink.getAttribute('href'),'/humanresources/hr-assets-import-template.xlsx');
  assert.equal(templateLink.hasAttribute('download'),true);
  dom.window.close();
});
