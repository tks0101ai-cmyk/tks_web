'use strict';
const calculations=require('../public/shared/purchase-calculations');
const freightModel=require('../public/shared/purchase-freight');
const { randomUUID } = require('node:crypto');
const { getPool } = require('../db/pool');
const columns = require('../public/shared/purchase-columns');
const { prepareRows, prepareSnapshotWorkbook, recheckPreview } = require('./purchaseOrdersImport');
const workbook=require('../public/shared/purchase-workbook');
const { invalidateContainerDetails } = require('../productContainers/repository');
const { projectContainers } = require('./purchaseOrdersProjection');
const { dashboardRollupEvents } = require('../kiotvietSync/dashboardRollupEvents');
// Cot chi doc duoc danh dau `ro` trong purchase-columns.js — mot nguon duy nhat,
// khong lap danh sach ten cot o hai noi nhu truoc.
const writable = columns.filter(c => !c.d && !c.m && !c.ro);
const overrideColumns = columns.filter(c => c.o);
const overrideByKey = new Map(overrideColumns.map(c => [c.k,c]));
writable.push({k:'buyerEmployeeId',t:'text',l:'Nhân viên'});
const snake = key => key.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
const dbCols = writable.map(c=>snake(c.k));
const numeric = new Set(['num','num1','num2','num3','num4','cny','money','pct','ratio']);
const containerProjectionFields = new Set(['assumedM3','containerFxRate','arrivalNote','arrivalDate','name','freight','freightMode','freightFormula','freightBase','freightCapacity']);
const PROJECTION_LOCK_KEY=20531074;
const fail = (statusCode,code,message,extra={}) => Object.assign(new Error(message),{statusCode,code,...extra});
const MAX_NEW_CODE_IMPORT_ROWS=5000;
const { normalizeName } = require('./containerNames');
const searchFoldGroups={a:'àáảãạăằắẳẵặâầấẩẫậ',e:'èéẻẽẹêềếểễệ',i:'ìíỉĩị',o:'òóỏõọôồốổỗộơờớởỡợ',u:'ùúủũụưừứửữự',y:'ỳýỷỹỵ',d:'đ'};
const searchFoldFrom=Object.values(searchFoldGroups).join(''),searchFoldTo=Object.entries(searchFoldGroups).map(([letter,chars])=>letter.repeat([...chars].length)).join('');
async function ensureAaRegion(client){let row=(await client.query("SELECT id FROM purchase_regions WHERE lower(btrim(name))='aa' AND is_active=true ORDER BY id LIMIT 1")).rows[0];if(!row)row=(await client.query("INSERT INTO purchase_regions(name,name_key,color,is_active) VALUES('AA','aa','#2563EB',true) ON CONFLICT(name_key) DO UPDATE SET name=EXCLUDED.name,is_active=true RETURNING id")).rows[0];return String(row.id)}
const regionName=value=>{const text=String(value??'').trim();if(!text||text.length>80)throw fail(400,'REGION_INVALID','Tên vùng tối đa 80 ký tự.');return text};
const employeeColor=value=>{if(typeof value!=='string'||!/^#[0-9A-Fa-f]{6}$/.test(value))throw fail(400,'COLOR_INVALID','Chọn màu RGB hợp lệ.');return value.toUpperCase()};
function measurementFallbacks(row) {
  const perUnit=row.measure_m3_per_unit==null?null:Number(row.measure_m3_per_unit),perCarton=row.measure_per_carton==null?null:Number(row.measure_per_carton),kgPerUnit=row.measure_kg_per_unit==null?null:Number(row.measure_kg_per_unit);
  const literWarehouse=perUnit==null?null:perUnit*1000,gramWarehouse=kgPerUnit==null?null:kgPerUnit*1000;
  const derived=calculations.row({...row,literWarehouse,gramWarehouse,measurementOverrides:{}},null);
  return {literWarehouse,m3Warehouse:perUnit==null||perCarton==null?null:calculations.mul(perUnit,perCarton),literChina:derived.literChina,literDiff:derived.literDiff,gramWarehouse,gramChina:derived.gramChina,gramDiff:derived.gramDiff,measuredOn:null,ratio:derived.ratio};
}
function jsRow(row) {
  const out={freightAmount:null,regionId:row.region_id==null?null:String(row.region_id),id:String(row.id),rowKey:row.row_key,sourceSheet:row.source_sheet??null,sourceRow:row.source_row==null?null:Number(row.source_row),rootKey:row.root_key,splitFromKey:row.split_from_key,contId:row.container_id==null?null:String(row.container_id),version:Number(row.version),buyerEmployeeId:row.buyer_employee_id==null?null:String(row.buyer_employee_id),inactiveAt:row.inactive_at??null,deletedAt:row.deleted_at??null,updatedAt:row.updated_at??null};
  writable.forEach(c=>{const value=row[snake(c.k)];out[c.k]=value==null?null:c.k==='buyerEmployeeId'?String(value):c.k==='listedAt'?(value instanceof Date?[value.getFullYear(),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-'):String(value)):c.t==='datetime'? (value instanceof Date?([value.getFullYear(),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-')+(value.getHours()||value.getMinutes()?'T'+String(value.getHours()).padStart(2,'0')+':'+String(value.getMinutes()).padStart(2,'0'):'')):String(value).replace(' ','T').replace(/T00:00:00(?:\.000)?$/,'').replace(/:(\d{2}):00$/ ,':$1')) : c.t==='date'?(value instanceof Date?[value.getFullYear(),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-'):String(value).slice(0,10)):numeric.has(c.t)?Number(value):value});
  out.measurementOverrides=row.measurement_overrides&&typeof row.measurement_overrides==='object'&&!Array.isArray(row.measurement_overrides)?row.measurement_overrides:{};
  const fallback=measurementFallbacks({...row,...out});out.measurementDefaults=fallback;Object.defineProperty(out,'_measurementDefaults',{value:fallback});for(const column of overrideColumns)out[column.k]=Object.hasOwn(out.measurementOverrides,column.k)?out.measurementOverrides[column.k]:fallback[column.k];out.ratio=calculations.row({...row,...out,measurementOverrides:{}}).ratio;
  return out;
}
function normalizeMeasurementOverride(column,value) {
  if(value==null||typeof value==='string'&&!value.trim())return null;
  if(column.k==='measuredOn')return String(value).trim();
  if(column.t==='datetime'){
    const parsed=require('../public/shared/purchase-workbook').dateTimeValue(value,false);
    if(!parsed)throw fail(400,'VALIDATION_ERROR',column.l+': ngày không hợp lệ.');
    return parsed;
  }
  const number=calculations.parse(value),signed=['literDiff','gramDiff'].includes(column.k);
  if(!Number.isFinite(number)||number<0&&!signed||Math.abs(number)>Number.MAX_SAFE_INTEGER)throw fail(400,'VALIDATION_ERROR',column.l+': số không hợp lệ.');
  return number;
}
function measurementOverridePlan(current,changes) {
  const values={...current.measurementOverrides},defaults={...(current._measurementDefaults||{})},diff=[];
  const effective={...current,measurementOverrides:{}};
  for(const key of ['literWarehouse','gramWarehouse'])if(Object.hasOwn(changes,key)){const source=normalizeMeasurementOverride(overrideByKey.get(key),changes[key]);effective[key]=source==null?defaults[key]:source}
  const recalculated=calculations.row(effective,null);defaults.literDiff=recalculated.literDiff;defaults.gramDiff=recalculated.gramDiff;
  for(const [key,input] of Object.entries(changes)){
    const column=overrideByKey.get(key);if(!column)continue;
    let next=normalizeMeasurementOverride(column,input),before=Object.hasOwn(values,key)?values[key]:undefined;
    if(next!=null&&defaults[key]!=null&&String(next)===String(defaults[key]))next=null;
    if(next==null){if(before===undefined)continue;delete values[key]}
    else {if(before!==undefined&&String(before)===String(next))continue;values[key]=next}
    diff.push({key,label:column.l,before:current[key]??null,after:next==null?defaults[key]??null:next});
  }
  return {values,diff};
}
const defaultWaitingConfig={freightMode:'formula',freight:null,freightFormula:null,freightBase:202000000,freightCapacity:170,assumedM3:null,containerFxRate:null,version:1};
function waitingContainerConfigs(regions,configs){return [...regions.map(region=>({id:null,region_id:String(region.id),...(configs[String(region.id)]||defaultWaitingConfig)})),{id:null,region_id:null,...defaultWaitingConfig}]}
function withFreight(rows,containers,waitingContainers=[],summaries=null){const rates=freightModel.rates(rows,[...containers,...waitingContainers],summaries);return rows.map(r=>({...r,freightAmount:freightModel.rowAmount(r,rates)}))}
function actor(user) { if(!user?.id)throw fail(401,'AUTH_REQUIRED','Chưa đăng nhập.');return {id:String(user.id),name:String(user.hoTen||user.username||user.id)}; }
function listedAtEpoch(value){const first=String(value??'').split('+')[0].trim(),iso=/^(\d{4}-\d{2}-\d{2})/.exec(first);if(iso)return Date.parse(iso[1]+'T00:00:00Z')||0;const short=/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(first);if(!short)return 0;const year=Number(short[3]||new Date().getUTCFullYear()),month=Number(short[2]),day=Number(short[1]);return Date.UTC(year,month-1,day)}
function listedAtParts(value){return String(value??'').split(/\s*\+\s*/).map(part=>part.trim()).filter(Boolean)}
function latestListedAtEpoch(value){const parts=listedAtParts(value);return listedAtEpoch(parts.at(-1)||'')}
function mergedListedAt(rows){const values=rows.flatMap(row=>listedAtParts(row.listed_at).map(value=>({value,epoch:listedAtEpoch(value)}))).filter(item=>Number.isFinite(item.epoch)).sort((a,b)=>a.epoch-b.epoch||a.value.localeCompare(b.value));return [...new Set(values.map(item=>item.value))].join(' + ')||null}
function mergedText(values){return [...new Set(values.map(value=>String(value??'').trim()).filter(Boolean))].join(' + ')||null}
const MEASURED_ROW_SQL='p.*,sm.m3_per_unit AS measure_m3_per_unit,sm.per_carton AS measure_per_carton,sm.kg_per_unit AS measure_kg_per_unit';
async function readPurchaseRow(client,id,lock=false){return (await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.id=$1${lock?' FOR UPDATE OF p':''}`,[id])).rows[0]}
async function readPurchaseRows(client,ids){if(!ids.length)return [];return (await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.id=ANY($1::bigint[]) ORDER BY p.id`,[ids])).rows}
async function readRows(client,lock=false,ids=null) { const selected=Array.isArray(ids);return (await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.deleted_at IS NULL AND p.inactive_at IS NULL${selected?' AND p.id=ANY($1::bigint[])':''} ORDER BY p.id${lock?' FOR UPDATE OF p':''}`,selected?[ids]:[])).rows.map(jsRow); }
async function readArchivedRows(client,lock=false) { return (await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.deleted_at IS NOT NULL OR p.inactive_at IS NOT NULL ORDER BY p.id${lock?' FOR UPDATE OF p':''}`)).rows.map(jsRow); }
async function readImportContainers(client) { return (await client.query('SELECT id,name,region_id,inactive_at,deleted_at FROM product_containers')).rows; }
// Cột được so khi diff một phiên bản: đúng tập mà người dùng nhìn thấy và sửa được.
const versionDiffColumns=()=>[...writable,...overrideColumns,{k:'contId',l:'Tên cont'},{k:'regionId',l:'Vùng'},{k:'rowKey',l:'Mã dòng'}];
const rowState=r=>r.deleted_at?'deleted':r.inactive_at?'inactive':'active';
// Diff một dòng trong một thao tác → danh sách ô đã đổi. Dòng mới / bị xóa trả về một mục
// kiểu 'added' / 'removed' thay vì liệt kê toàn bộ ô, giống Google Sheets tô cả hàng.
function versionRowDiff({row_id,before_row,after_row}) {
  const id=String(row_id);
  if(!before_row)return [{rowId:id,rowKey:after_row?.row_key??null,kind:'added',field:null,label:null,before:null,after:null}];
  if(!after_row)return [{rowId:id,rowKey:before_row.row_key??null,kind:'removed',field:null,label:null,before:null,after:null}];
  const before=jsRow(before_row),after=jsRow(after_row),out=[];
  for(const c of versionDiffColumns()){
    if(String(before[c.k]??'')===String(after[c.k]??''))continue;
    out.push({rowId:id,rowKey:after.rowKey??before.rowKey,kind:'changed',field:c.k,label:c.l||c.k,before:before[c.k]??null,after:after[c.k]??null});
  }
  if(rowState(before_row)!==rowState(after_row))out.push({rowId:id,rowKey:after.rowKey??before.rowKey,kind:'state',field:'state',label:'Trạng thái dòng',before:rowState(before_row),after:rowState(after_row)});
  return out;
}
// Trạng thái bảng tại một phiên bản. Với mỗi dòng, thao tác SỚM NHẤT sau phiên bản đó có
// before_row chính là trạng thái dòng tại phiên bản — nên chỉ cần một lượt quét, không phải
// phát lại cả lịch sử. Dòng không bị đụng sau đó thì giữ nguyên trạng thái hiện tại.
async function rowsAtVersion(db,op,{raw=false}={}) {
  const {rows}=await db.query(`WITH later AS (
      SELECT DISTINCT ON (r.row_id) r.row_id,r.before_row
      FROM purchase_operation_rows r JOIN purchase_operations o ON o.id=r.operation_id
      WHERE (o.created_at,o.id) > ($1,$2)
      ORDER BY r.row_id,o.created_at,o.id
    ), state AS (
      SELECT to_jsonb(p) AS snapshot FROM purchase_orders p WHERE NOT EXISTS(SELECT 1 FROM later l WHERE l.row_id=p.id)
      UNION ALL
      SELECT l.before_row FROM later l WHERE l.before_row IS NOT NULL
    )
    SELECT s.snapshot,sm.m3_per_unit,sm.per_carton,sm.kg_per_unit FROM state s
    LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(s.snapshot->>'product_code'))
    WHERE s.snapshot->>'deleted_at' IS NULL AND s.snapshot->>'inactive_at' IS NULL
    ORDER BY (s.snapshot->>'id')::bigint`,[op.created_at,op.id]);
  return raw?rows.map(r=>r.snapshot):rows.map(r=>jsRow({...r.snapshot,measure_m3_per_unit:r.m3_per_unit,measure_per_carton:r.per_carton,measure_kg_per_unit:r.kg_per_unit}));
}
async function audit(client,user,action,summary) { const who=actor(user);client.purchaseAction=action;await client.query('INSERT INTO purchase_history(action,actor_id,actor_name,summary) VALUES($1,$2,$3,$4)',[action,who.id,who.name,JSON.stringify({...summary,operationId:client.purchaseOperation})]); }
async function insertMany(client,records) {
  if(!records.length)return [];
  const cols=['row_key','root_key','root_order_id','split_from_key','container_id','region_id','measurement_overrides',...dbCols];
  return (await client.query(`INSERT INTO purchase_orders(${cols.join(',')}) SELECT ${cols.join(',')} FROM jsonb_populate_recordset(NULL::purchase_orders,$1::jsonb) RETURNING *`,[JSON.stringify(records.map(record=>({measurement_overrides:{},...record})))])).rows;
}
async function writeRow(client,row,changes) {
  if(Object.hasOwn(changes,'buyer')&&!Object.hasOwn(changes,'buyer_employee_id'))changes.buyer_employee_id=null;
  const keys=Object.keys(changes).filter(key=>dbCols.includes(key)||['row_key','root_key','split_from_key','container_id','region_id','measurement_overrides'].includes(key));
  if(!keys.length)return row;
  return (await client.query(`UPDATE purchase_orders SET ${keys.map((k,i)=>`${k}=$${i+2}${k==='measurement_overrides'?'::jsonb':''}`).join(',')},version=version+1,updated_at=now() WHERE id=$1 RETURNING *`,[row.id,...keys.map(k=>changes[k])])).rows[0];
}
async function writeRows(client,patches) {
  if(!patches.length)return;
  const keys=[...new Set(patches.flatMap(({changes})=>Object.keys(changes).filter(key=>dbCols.includes(key)||['row_key','root_key','split_from_key','container_id','region_id','measurement_overrides'].includes(key))))];
  if(!keys.length)return;
  const assignments=keys.map(key=>`"${key}"=CASE WHEN patch.changes ? '${key}' THEN (patch.row)."${key}" ELSE target."${key}" END`);
  const result=await client.query(`WITH patch AS (
    SELECT input.id,input.changes,jsonb_populate_record(NULL::purchase_orders,input.changes) AS row
    FROM jsonb_to_recordset($1::jsonb) AS input(id bigint,changes jsonb)
  ) UPDATE purchase_orders target SET ${assignments.join(',')},version=target.version+1,updated_at=now()
    FROM patch WHERE target.id=patch.id RETURNING target.id`,[JSON.stringify(patches.map(({id,changes})=>({id,changes}))) ]);
  if(result.rowCount!==patches.length)throw fail(409,'VERSION_CONFLICT','Một số dòng đã thay đổi. Tải lại bảng rồi thử lại.');
}
async function patchRow(client,row,changes) { const updated=await writeRow(client,row,changes);return updated===row?row:readPurchaseRow(client,updated.id); }
function pagedOrderFilter(options,user){
  const values=[],where=['p.deleted_at IS NULL AND p.inactive_at IS NULL'];
  const bind=value=>{values.push(value);return '$'+values.length};
  const search=String(options.search||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi').trim();
  if(search){const arg=bind('%'+search+'%'),folded=`translate(lower(COALESCE(p.row_key||' ','')||COALESCE(p.source_sheet||' ','')||COALESCE(p.product_code||' ','')||COALESCE(p.product_name||' ','')||COALESCE(p.product_name_cn||' ','')||COALESCE(p.supplier||' ','')||COALESCE(p.sale_note||' ','')||COALESCE(p.buy_note||' ','')||COALESCE(p.extra_note||' ','')),'${searchFoldFrom}','${searchFoldTo}')`;where.push(`(${folded} LIKE ${arg})`)}
  if(options.container!==undefined&&options.container!=='all')where.push(!options.container||options.container==='__waiting__'?'p.container_id IS NULL':'p.container_id='+bind(options.container));
  if(options.region==='__unassigned__')where.push('p.region_id IS NULL');else if(options.region)where.push('p.region_id='+bind(options.region));
  const statuses=String(options.status??'').split(',').filter(value=>/^[0-4]$/.test(value)).map(Number);
  if(statuses.length){const clauses=[];if(statuses.includes(0))clauses.push('p.container_id IS NULL');const assigned=statuses.filter(value=>value>0);if(assigned.length)clauses.push('EXISTS(SELECT 1 FROM product_containers c WHERE c.id=p.container_id AND c.status=ANY('+bind(assigned)+'::int[]))');where.push('('+clauses.join(' OR ')+')')}
  if(options.buyer==='__unassigned__')where.push("NULLIF(btrim(p.buyer),'') IS NULL AND p.buyer_employee_id IS NULL");else if(options.buyer){const raw=String(options.buyer),separator=raw.indexOf(':'),kind=separator<0?'name':raw.slice(0,separator),value=separator<0?raw:raw.slice(separator+1);if(kind==='id'){if(/^[1-9]\d{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n)where.push('p.buyer_employee_id='+bind(value)+'::bigint');else where.push('false')}else{const name=bind(value.toLocaleLowerCase('vi'));where.push(`(lower(btrim(p.buyer))=${name} OR EXISTS(SELECT 1 FROM purchase_employees e WHERE e.id=p.buyer_employee_id AND lower(btrim(e.name))=${name}))`)}}
  if(options.from||options.to){const checks=[];if(options.from)checks.push("NULLIF(listed_day.value,'')::date >= "+bind(options.from)+'::date');if(options.to)checks.push("NULLIF(listed_day.value,'')::date <= "+bind(options.to)+'::date');where.push("EXISTS(SELECT 1 FROM unnest(string_to_array(COALESCE(p.listed_at,''),' + ')) AS listed_day(value) WHERE "+checks.join(' AND ')+')')}
  if(options.quick==='mine'){const rawId=String(user?.hrEmployeeId||user?.employeeId||''),name=bind(String(user?.hoTen||user?.username||'').toLocaleLowerCase('vi'));if(/^[1-9]\d{0,18}$/.test(rawId)&&BigInt(rawId)<=9223372036854775807n){const id=bind(rawId);where.push(`(p.buyer_employee_id=${id}::bigint OR lower(btrim(p.buyer))=${name})`)}else where.push(`lower(btrim(p.buyer))=${name}`)}
  if(options.quick==='eta')where.push("(p.eta_note IS NULL OR btrim(p.eta_note)='')");
  if(options.quick==='measure')where.push('(p.carton_count IS NULL OR p.carton_count<=0 OR p.kg_per_carton IS NULL OR p.kg_per_carton<=0 OR p.m3_per_carton IS NULL OR p.m3_per_carton<=0)');
  if(options.flag==='measure')where.push('(p.carton_count IS NULL OR p.carton_count<=0 OR p.kg_per_carton IS NULL OR p.kg_per_carton<=0 OR p.m3_per_carton IS NULL OR p.m3_per_carton<=0)');
  if(options.flag==='price')where.push('(p.qty_per_carton IS NULL OR p.qty_per_carton<=0 OR p.carton_count IS NULL OR p.carton_count<=0 OR p.unit_price_cny IS NULL OR p.unit_price_cny<0 OR p.fx_rate IS NULL OR p.fx_rate<=0)');
  if(options.flag==='diff'){
    const literWarehouse="COALESCE(NULLIF(p.measurement_overrides->>'literWarehouse','')::numeric,sm.m3_per_unit*1000)",gramWarehouse="COALESCE(NULLIF(p.measurement_overrides->>'gramWarehouse','')::numeric,sm.kg_per_unit*1000)",literChina="COALESCE(NULLIF(p.measurement_overrides->>'literChina','')::numeric,p.m3_per_carton*1000/NULLIF(p.qty_per_carton,0))",gramChina="COALESCE(NULLIF(p.measurement_overrides->>'gramChina','')::numeric,p.kg_per_carton*1000/NULLIF(p.qty_per_carton,0))",literDiff="COALESCE(NULLIF(p.measurement_overrides->>'literDiff','')::numeric,("+literChina+"-"+literWarehouse+")/NULLIF("+literWarehouse+",0))",gramDiff="COALESCE(NULLIF(p.measurement_overrides->>'gramDiff','')::numeric,("+gramChina+"-"+gramWarehouse+")/NULLIF("+gramWarehouse+",0))";
    where.push('(abs('+literDiff+')>0.100000000001 OR abs('+gramDiff+')>0.100000000001)');
  }
  if(['bulky','heavy'].includes(options.flag)){
    const ratio='(p.kg_per_carton::numeric/(1000*p.m3_per_carton))',maxTon='COALESCE((SELECT NULLIF(c.max_ton,0) FROM product_containers c WHERE c.id=p.container_id),32)',maxM3='COALESCE((SELECT NULLIF(c.m3_max,0) FROM product_containers c WHERE c.id=p.container_id),170)',minM3='COALESCE((SELECT NULLIF(c.m3_min,0) FROM product_containers c WHERE c.id=p.container_id),160)',bound='('+(options.flag==='bulky'?maxTon+'/'+maxM3:maxTon+'/'+minM3)+')';
    where.push('p.carton_count>0 AND p.kg_per_carton>0 AND p.m3_per_carton>0 AND '+ratio+(options.flag==='bulky'?' < ':' > ')+bound);
  }
  const ids=(Array.isArray(options.ids)?options.ids:String(options.ids||'').split(',')).map(String).filter(id=>/^[1-9]\d*$/.test(id)).slice(0,10000);
  if(ids.length)where.push('p.id=ANY('+bind(ids)+'::bigint[])');
  else if(options.onlyIds==='true'||options.onlyIds===true)where.push('false');
  let order=options.sort==='date'?"regexp_replace(p.listed_at, '^.* [+] ', '') DESC NULLS LAST,p.id DESC":options.sort==='code'?'p.product_code ASC,p.id DESC':"p.container_id NULLS FIRST,(p.split_from_key IS NOT NULL) DESC,CASE WHEN p.split_from_key IS NOT NULL THEN max(p.id) OVER (PARTITION BY p.split_from_key) END DESC NULLS LAST,CASE WHEN p.split_from_key IS NOT NULL THEN p.row_key END ASC,CASE WHEN p.split_from_key IS NULL THEN p.id END DESC,p.id DESC";
  let colSort=options.colSort;if(typeof colSort==='string'){try{colSort=JSON.parse(colSort)}catch{colSort=[]}}
  let clientSort=false;
  if(Array.isArray(colSort)&&colSort.length){const clauses=[],overrides="p.measurement_overrides->>'",override=key=>"NULLIF("+overrides+key+"','')::numeric";const expressions={rowKey:'p.row_key',container:"COALESCE((SELECT c.name FROM product_containers c WHERE c.id=p.container_id),'')",status:'COALESCE((SELECT c.status FROM product_containers c WHERE c.id=p.container_id),0)',totalQty:'p.qty_per_carton*p.carton_count',totalCny:'p.qty_per_carton*p.carton_count*p.unit_price_cny+COALESCE(p.freight_prepaid,0)',goodsAmount:'(p.qty_per_carton*p.carton_count*p.unit_price_cny+COALESCE(p.freight_prepaid,0))*p.fx_rate',surchargePercent:'(p.qty_per_carton*p.carton_count*p.unit_price_cny+COALESCE(p.freight_prepaid,0))*p.fx_rate*p.surcharge_percent',totalTon:'p.kg_per_carton*p.carton_count/1000',totalM3:'p.m3_per_carton*p.carton_count',literWarehouse:'COALESCE('+override('literWarehouse')+',sm.m3_per_unit*1000)',m3Warehouse:'COALESCE('+override('m3Warehouse')+',sm.m3_per_unit*sm.per_carton)',literChina:'COALESCE('+override('literChina')+',p.m3_per_carton*1000/NULLIF(p.qty_per_carton,0))',gramWarehouse:'COALESCE('+override('gramWarehouse')+',sm.kg_per_unit*1000)',gramChina:'COALESCE('+override('gramChina')+',p.kg_per_carton*1000/NULLIF(p.qty_per_carton,0))',literDiff:'COALESCE('+override('literDiff')+',((COALESCE('+override('literChina')+',p.m3_per_carton*1000/NULLIF(p.qty_per_carton,0))-COALESCE('+override('literWarehouse')+',sm.m3_per_unit*1000))/NULLIF(COALESCE('+override('literWarehouse')+',sm.m3_per_unit*1000),0)))',gramDiff:'COALESCE('+override('gramDiff')+',((COALESCE('+override('gramChina')+',p.kg_per_carton*1000/NULLIF(p.qty_per_carton,0))-COALESCE('+override('gramWarehouse')+',sm.kg_per_unit*1000))/NULLIF(COALESCE('+override('gramWarehouse')+',sm.kg_per_unit*1000),0)))',ratio:'p.kg_per_carton/(1000*NULLIF(p.m3_per_carton,0))'};
    for(const sort of colSort.slice(0,3)){if(!['asc','desc'].includes(sort.dir))continue;const column=columns.find(c=>c.k===sort.key),key=column&&snake(column.k),expression=expressions[sort.key]||(dbCols.includes(key)?'p."'+key+'"':null);if(expression)clauses.push(expression+' '+sort.dir.toUpperCase()+' NULLS LAST');else clientSort=true}
    if(clauses.length)order=clauses.join(',')+',p.id DESC';
  }
  return {where:where.join(' AND '),values,order,clientSort};
}
async function readContainerSummaries(client){return (await client.query(`SELECT container_id AS "contId",region_id AS "regionId",count(*)::int AS count,
  COALESCE(sum(CASE WHEN carton_count>0 THEN carton_count::numeric ELSE 0 END),0)::float8 AS cartons,
  count(*) FILTER(WHERE carton_count IS NULL OR carton_count<=0 OR kg_per_carton IS NULL OR kg_per_carton<=0 OR m3_per_carton IS NULL OR m3_per_carton<=0)::int AS missing,
  COALESCE(sum(CASE WHEN carton_count>0 AND kg_per_carton>0 THEN carton_count::numeric*kg_per_carton/1000 ELSE 0 END),0)::float8 AS ton,
  COALESCE(sum(CASE WHEN carton_count>0 AND m3_per_carton>0 THEN carton_count::numeric*m3_per_carton ELSE 0 END),0)::float8 AS m3,
  count(*) FILTER(WHERE carton_count IS NULL OR carton_count<=0 OR m3_per_carton IS NULL OR m3_per_carton<=0)::int AS "freightMissing",
  COALESCE(sum(CASE WHEN qty_per_carton>0 AND carton_count>0 AND unit_price_cny IS NOT NULL AND unit_price_cny>=0 THEN qty_per_carton::numeric*carton_count*unit_price_cny+COALESCE(freight_prepaid,0) ELSE 0 END),0)::float8 AS "totalCny",
  COALESCE(sum(CASE WHEN qty_per_carton>0 AND carton_count>0 AND unit_price_cny IS NOT NULL AND unit_price_cny>=0 AND fx_rate>0 THEN (qty_per_carton::numeric*carton_count*unit_price_cny+COALESCE(freight_prepaid,0))*fx_rate ELSE 0 END),0)::float8 AS goods,
  count(*) FILTER(WHERE qty_per_carton IS NULL OR qty_per_carton<=0 OR carton_count IS NULL OR carton_count<=0 OR unit_price_cny IS NULL OR unit_price_cny<0 OR fx_rate IS NULL OR fx_rate<=0)::int AS "goodsMissing",
  COALESCE(sum(CASE WHEN qty_per_carton>0 AND carton_count>0 AND unit_price_cny IS NOT NULL AND unit_price_cny>=0 AND fx_rate>0 THEN (qty_per_carton::numeric*carton_count*unit_price_cny+COALESCE(freight_prepaid,0))*fx_rate*COALESCE(surcharge_percent,0) ELSE 0 END),0)::float8 AS surcharge,
  COALESCE(sum(COALESCE(freight_postpaid,0)),0)::float8 AS postpaid
  FROM purchase_orders WHERE deleted_at IS NULL AND inactive_at IS NULL GROUP BY container_id,region_id`)).rows}
function createPurchaseOrdersService({ pool=getPool(), project=projectContainers, events=dashboardRollupEvents, lockKey=20531015, invalidate=invalidateContainerDetails, deferProjection=false }={}) {
  let cachedContainerSummaryRevision=null,cachedContainerSummaries=null,containerSummaryInFlight=null;
  function requestContainerSummary(revision,queryable){if(containerSummaryInFlight?.revision===revision)return containerSummaryInFlight.promise;const pending=readContainerSummaries(queryable);containerSummaryInFlight={revision,promise:pending};pending.then(summaries=>{if(containerSummaryInFlight?.promise===pending){cachedContainerSummaries=summaries;cachedContainerSummaryRevision=revision;containerSummaryInFlight=null}},()=>{if(containerSummaryInFlight?.promise===pending)containerSummaryInFlight=null});return pending}
  const pagedCountCache=new Map();
  let historyRevisionCounterAvailable;
  async function readHistoryRevision(client){
    if(historyRevisionCounterAvailable==null)historyRevisionCounterAvailable=(await client.query("SELECT to_regclass('purchase_history_revision_counts') IS NOT NULL AS available")).rows[0]?.available===true;
    const sql=historyRevisionCounterAvailable
      ?"SELECT COALESCE(max(id),0)::text AS max_id,(SELECT COALESCE(sum(row_count),0)::text FROM purchase_history_revision_counts) AS count FROM purchase_history"
      :"SELECT COALESCE(max(id),0)::text AS max_id,count(*)::text AS count FROM purchase_history";
    const row=(await client.query(sql)).rows[0];
    return {...row,revision:row.max_id+':'+row.count};
  }
  async function prepareSummaryCacheUpdate(client,operationId,baseRevision){
    if(!cachedContainerSummaries)return null;
    // A process-local summary cache may have missed writes committed by another
    // server instance. Do not apply a partial delta to a cache from an older
    // database revision and then mark that incomplete cache as current.
    const baseCount=BigInt(String(baseRevision||'').split(':')[1]||'-1');
    if(!baseRevision||cachedContainerSummaryRevision!==baseRevision)return {invalidate:true};
    const snapshots=(await client.query('SELECT before_row,after_row FROM purchase_operation_rows WHERE operation_id=$1',[operationId])).rows;
    if(snapshots.length>500)return {invalidate:true};
    const relevant=new Set(['container_id','region_id','deleted_at','inactive_at','carton_count','kg_per_carton','m3_per_carton','qty_per_carton','unit_price_cny','fx_rate','surcharge_percent','freight_prepaid','freight_postpaid']);
    const summaryFields=['count','cartons','missing','freightMissing','ton','m3','goods','totalCny','goodsMissing','surcharge','postpaid'],summaryKey=(containerId,regionId)=>JSON.stringify([containerId==null?null:String(containerId),regionId==null?null:String(regionId)]),rowState=row=>row&&row.deleted_at==null&&row.inactive_at==null;
    const summaries=new Map(cachedContainerSummaries.map(row=>[summaryKey(row.contId,row.regionId),{...row}]));
    const metrics=row=>{
      const cartons=calculations.number(row.carton_count),kg=calculations.number(row.kg_per_carton),m3=calculations.number(row.m3_per_carton),qty=calculations.number(row.qty_per_carton),rawPrice=calculations.number(row.unit_price_cny),fx=calculations.number(row.fx_rate),prepaid=calculations.number(row.freight_prepaid)||0,percent=calculations.number(row.surcharge_percent)||0,postpaid=calculations.number(row.freight_postpaid)||0,validCartons=cartons!=null&&cartons>0,priced=qty!=null&&qty>0&&validCartons&&rawPrice!=null&&rawPrice>=0&&fx!=null&&fx>0,goodsCny=calculations.add(calculations.mul(qty,cartons,rawPrice),prepaid);
      const pricedCny=qty!=null&&qty>0&&validCartons&&rawPrice!=null&&rawPrice>=0;
      return {count:1,cartons:validCartons?cartons:0,missing:Number(!validCartons||kg==null||kg<=0||m3==null||m3<=0),freightMissing:Number(!validCartons||m3==null||m3<=0),ton:validCartons&&kg>0?calculations.divide(calculations.mul(cartons,kg),1000)||0:0,m3:validCartons&&m3>0?calculations.mul(cartons,m3)||0:0,goods:priced?calculations.mul(goodsCny,fx)||0:0,totalCny:pricedCny?goodsCny||0:0,goodsMissing:Number(!priced),surcharge:priced?calculations.mul(calculations.mul(goodsCny,fx),percent)||0:0,postpaid};
    };
    let invalid=false;
    const apply=(row,direction)=>{
      const key=summaryKey(row.container_id,row.region_id);let summary=summaries.get(key);
      if(!summary){if(direction<0){invalid=true;return}summary={contId:row.container_id==null?null:String(row.container_id),regionId:row.region_id==null?null:String(row.region_id),count:0,cartons:0,missing:0,freightMissing:0,ton:0,m3:0,goods:0,totalCny:0,goodsMissing:0,surcharge:0,postpaid:0};summaries.set(key,summary)}
      const values=metrics(row);for(const field of summaryFields){const next=calculations.add(summary[field]??0,calculations.mul(direction,values[field])??0);if(next==null){invalid=true;return}summary[field]=next}
      if(summary.count<0)invalid=true;else if(summary.count===0)summaries.delete(key);
    };
    for(const snapshot of snapshots){
      const before=snapshot.before_row,after=snapshot.after_row;
      if(before&&after&&![...relevant].some(key=>String(before[key]??'')!==String(after[key]??'')))continue;
      if(rowState(before))apply(before,-1);
      if(rowState(after))apply(after,1);
    }
    // The operation snapshots contain the exact before/after rows, so update
    // only their summary buckets instead of scanning all rows in each cont.
    if(invalid)return {invalidate:true};
    const end=await readHistoryRevision(client),endCount=BigInt(String(end.revision||'').split(':')[1]||'0');
    // A normal purchase operation writes one audit revision. Concurrent or
    // auxiliary writes make this process-local cache unsafe to advance.
    if(endCount-baseCount!==1n)return {invalidate:true};
    return {summaries:[...summaries.values()],revision:end.revision};
  }
  async function transaction(user,fn) {
    actor(user);const client=await pool.connect();let committed=false;
    try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock_shared($1)',[lockKey]);
      // FOR SHARE is compatible with other purchase writes, while blocking any
      // source-mode UPDATE until this transaction finishes.
      const settings=await client.query('SELECT source_mode,integration_enabled FROM purchase_settings WHERE id=1 FOR SHARE');
      if(settings.rows[0]?.source_mode!=='web')throw fail(503,'PURCHASE_SOURCE_NOT_ACTIVE','Thu mua chưa chuyển nguồn sang web.');
      // Cach ly (integration_enabled=false, xem migration 0117): ghi that vao bang
      // canonical cua Thu mua va van ghi lich su/audit, nhung KHONG cham gi sang
      // du lieu dung chung — khong projection, khong xoa cache cont, khong phat
      // containersChanged. The shared settings-row lock keeps this decision stable
      // for the transaction while allowing unrelated purchase edits to run together.
      const integrated=settings.rows[0]?.integration_enabled===true;
      client.purchaseIntegrationEnabled=integrated;
      const request=user._purchaseRequest;if(request){
        // Serialize only retries of the same idempotency key, not unrelated users' writes.
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[String(actor(user).id)+':'+request.key]);
        const prior=(await client.query('SELECT fingerprint,result FROM purchase_requests WHERE actor_id=$1 AND request_key=$2',[actor(user).id,request.key])).rows[0];if(prior){if(prior.fingerprint!==request.fingerprint)throw fail(409,'REQUEST_KEY_REUSED','Mã lần lưu đã dùng cho dữ liệu khác.');await client.query('COMMIT');committed=true;return prior.result}}
      const operation=randomUUID();client.purchaseOperation=operation;client.purchaseAction='';
      // Create the operation and set its transaction-local trigger context in one
      // database round trip. The trigger still sees the same operation UUID.
      await client.query("WITH operation AS (INSERT INTO purchase_operations(id,actor_id) VALUES($1,$2) RETURNING id) SELECT set_config('purchase.operation_id',id::text,true) FROM operation",[operation,actor(user).id]);
       const summaryBaseRevision=cachedContainerSummaries?(await readHistoryRevision(client)).revision:null;
      const result=await fn(client),response=result.changed&&['create','bulk_create','edit','bulk_edit','transfer','balance_plan','delete','merge','restore','deactivate','reactivate','restore_version','container_delete','container_restore','container_deactivate','container_reactivate'].includes(client.purchaseAction)&&result.value&&typeof result.value==='object'?{...result.value,operationId:operation}:result.value;
      const enqueueProjection=!!(result.changed&&integrated&&client.purchaseProjectionRequired!==false&&deferProjection);
      if(result.changed&&integrated&&client.purchaseProjectionRequired!==false){if(deferProjection){client.purchaseProjectionRequested=true;client.purchaseProjectionDeferred=true}else{await client.query('SELECT pg_advisory_xact_lock($1)',[PROJECTION_LOCK_KEY]);await project(client)}}
      if(deferProjection){
        // HTTP writes use deferred projection. Finalize the operation, optional
        // projection outbox row, and idempotent response together to avoid three
        // sequential network round trips to the database on every save.
        await client.query(`WITH operation AS (UPDATE purchase_operations SET action=$2 WHERE id=$1 RETURNING id),
          projection AS (INSERT INTO purchase_projection_queue(requested_at) SELECT now() FROM operation WHERE $3::boolean RETURNING id),
          request AS (INSERT INTO purchase_requests(actor_id,request_key,fingerprint,result)
            SELECT $4,$5,$6,$7::jsonb FROM operation WHERE $8::boolean RETURNING request_key)
          SELECT id FROM operation`,[operation,client.purchaseAction||'',enqueueProjection,actor(user).id,request?.key||null,request?.fingerprint||null,JSON.stringify(response),!!request]);
      }else{
        await client.query('UPDATE purchase_operations SET action=$2 WHERE id=$1',[operation,client.purchaseAction||'']);
        if(request)await client.query('INSERT INTO purchase_requests(actor_id,request_key,fingerprint,result) VALUES($1,$2,$3,$4)',[actor(user).id,request.key,request.fingerprint,JSON.stringify(response)]);
      }
      let summaryCacheUpdate=null;
      if(result.changed&&(client.purchaseForceSummaryInvalidation||cachedContainerSummaries)){if(client.purchaseForceSummaryInvalidation)summaryCacheUpdate={invalidate:true};else try{summaryCacheUpdate=await prepareSummaryCacheUpdate(client,operation,summaryBaseRevision)}catch{summaryCacheUpdate={invalidate:true}}}
      await client.query('COMMIT');committed=true;
      if(summaryCacheUpdate?.invalidate){cachedContainerSummaries=null;cachedContainerSummaryRevision=null;containerSummaryInFlight=null}
      else if(summaryCacheUpdate){cachedContainerSummaries=summaryCacheUpdate.summaries;cachedContainerSummaryRevision=summaryCacheUpdate.revision;containerSummaryInFlight=null}
      if(result.changed){try{if(!client.purchaseProjectionDeferred&&((integrated&&client.purchaseProjectionRequired!==false)||client.purchaseContainersChanged)){invalidate(pool);events.emit('containersChanged',{source:'purchase'})}events.emit('purchase-orders-changed',{})}catch{}}
      return response;
    }catch(error){if(!committed)await client.query('ROLLBACK').catch(()=>{});if(['22P02','22007','23514','23502'].includes(error.code))throw fail(400,'VALIDATION_ERROR','Dữ liệu không hợp lệ.');if(error.code==='42P01')throw fail(503,'PURCHASE_MIGRATION_REQUIRED','Chưa áp dụng migration Thu mua.');throw error}finally{client.release()}
  }
  async function newKey(client) {const value=(await client.query("SELECT nextval('purchase_order_key_seq')::text AS key")).rows[0].key;return 'D'+value.padStart(5,'0');}
  async function allocateKey(client) {
    const pooled=(await client.query("DELETE FROM purchase_key_pool WHERE row_key=(SELECT row_key FROM purchase_key_pool ORDER BY substring(row_key FROM 2)::bigint LIMIT 1) RETURNING row_key")).rows[0];
    return pooled?.row_key||newKey(client);
  }
  async function allocateKeys(client,count) {
    if(!count)return [];
    const pooled=(await client.query(`WITH picked AS (SELECT row_key FROM purchase_key_pool ORDER BY substring(row_key FROM 2)::bigint LIMIT $1 FOR UPDATE SKIP LOCKED),
      deleted AS (DELETE FROM purchase_key_pool AS pool USING picked WHERE pool.row_key=picked.row_key RETURNING pool.row_key)
      SELECT row_key FROM deleted ORDER BY substring(row_key FROM 2)::bigint`,[count])).rows.map(row=>row.row_key);
    const missing=count-pooled.length;
    if(missing)pooled.push(...(await client.query("SELECT 'D'||lpad(nextval('purchase_order_key_seq')::text,5,'0') AS row_key FROM generate_series(1,$1)",[missing])).rows.map(row=>row.row_key));
    return pooled;
  }
  async function recordRetiredKey(client,row) {
    await client.query('INSERT INTO purchase_key_history(row_key,order_id,root_order_id,root_key) VALUES($1,$2,$3,$4)',[row.row_key,row.id,row.root_order_id,row.root_key]);
  }
  async function recordRetiredKeys(client,rows) {
    if(!rows.length)return;
    await client.query(`INSERT INTO purchase_key_history(row_key,order_id,root_order_id,root_key)
      SELECT row_key,order_id,root_order_id,root_key FROM jsonb_to_recordset($1::jsonb) AS retired(row_key text,order_id bigint,root_order_id bigint,root_key text)`,[JSON.stringify(rows.map(row=>({row_key:row.row_key,order_id:row.id,root_order_id:row.root_order_id,root_key:row.root_key})))]);
  }
  async function releaseInactiveFamilies(client,rows) {
    if(!rows.length)return;
    await client.query(`WITH affected AS (SELECT DISTINCT root_order_id FROM jsonb_to_recordset($1::jsonb) AS retired(root_order_id bigint)),
      inactive AS (SELECT orders.root_order_id,min(orders.root_key) AS root_key FROM purchase_orders AS orders JOIN affected USING(root_order_id)
        GROUP BY orders.root_order_id HAVING NOT bool_or(orders.deleted_at IS NULL))
      INSERT INTO purchase_key_pool(row_key) SELECT family.root_key FROM inactive AS family
      WHERE NOT EXISTS(SELECT 1 FROM purchase_orders AS active WHERE active.root_key=family.root_key AND active.root_order_id<>family.root_order_id AND active.deleted_at IS NULL)
        AND NOT EXISTS(SELECT 1 FROM purchase_key_reservations AS reservation WHERE reservation.row_key=family.root_key AND reservation.expires_at>now())
      ON CONFLICT(row_key) DO NOTHING`,[JSON.stringify(rows)]);
  }
  async function releaseInactiveFamilyKey(client,rootOrderId,rootKey,exactKey=false) {
    const family=(await client.query('SELECT min(root_key) AS root_key,bool_or(deleted_at IS NULL) AS active FROM purchase_orders WHERE root_order_id=$1 GROUP BY root_order_id',[rootOrderId])).rows[0];
    if(family?.active)return false;
    const key=exactKey?rootKey:family?.root_key||rootKey;
    if(!key)return false;
    const used=(await client.query(`SELECT EXISTS(SELECT 1 FROM purchase_orders WHERE root_key=$1 AND root_order_id<>$2 AND deleted_at IS NULL)
      OR EXISTS(SELECT 1 FROM purchase_key_reservations WHERE row_key=$1 AND expires_at>now()) AS used`,[key,rootOrderId])).rows[0].used;
    if(used)return false;
    await client.query('INSERT INTO purchase_key_pool(row_key) VALUES($1) ON CONFLICT(row_key) DO NOTHING',[key]);
    return true;
  }
  async function ensureFamilyKey(client,rootOrderId,rootKey,reservedKeys=null) {
    const conflict=reservedKeys?.has(String(rootKey))||(await client.query(`SELECT EXISTS(SELECT 1 FROM purchase_orders WHERE root_key=$1 AND deleted_at IS NULL AND root_order_id<>$2)
      OR EXISTS(SELECT 1 FROM purchase_key_reservations WHERE row_key=$1 AND expires_at>now()) AS used`,[rootKey,rootOrderId])).rows[0].used;
    if(!conflict){await client.query('DELETE FROM purchase_key_pool WHERE row_key=$1',[rootKey]);return rootKey;}
    await client.query('DELETE FROM purchase_key_pool WHERE row_key=$1',[rootKey]);
    const next=await allocateKey(client);
    const rows=(await client.query('SELECT id,row_key,split_from_key FROM purchase_orders WHERE root_order_id=$1 FOR UPDATE',[rootOrderId])).rows;
    for(const row of rows){
      const remap=value=>value===rootKey?next:typeof value==='string'&&value.startsWith(rootKey+'.')?next+value.slice(rootKey.length):value;
      await client.query('UPDATE purchase_orders SET row_key=$2,root_key=$3,split_from_key=$4 WHERE id=$1',[row.id,remap(row.row_key),next,remap(row.split_from_key)]);
    }
    return next;
  }
  async function claimKey(client,userId,requested,reservationId,clientId) {
    if(requested==null||String(requested).trim()==='')return allocateKey(client);
    const key=String(requested).trim();
    if(!/^D\d{5,}$/.test(key)||! /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(String(reservationId||'')))throw fail(400,'ROW_KEY_UNKNOWN','Cần khóa dòng và mã giữ chỗ hợp lệ.');
    const claimed=(await client.query('DELETE FROM purchase_key_reservations WHERE reservation_id=$1 AND actor_id=$2 AND row_key=$3 AND expires_at>now() RETURNING row_key',[reservationId,userId,key])).rows[0];
    if(!claimed){const expired=(await client.query('SELECT 1 FROM purchase_key_reservations WHERE reservation_id=$1 AND actor_id=$2 AND row_key=$3 AND expires_at<=now()',[reservationId,userId,key])).rows[0];if(expired)throw fail(409,'RESERVATION_EXPIRED','Mã giữ chỗ đã hết hạn.',{clientId});throw fail(400,'ROW_KEY_UNKNOWN','Khóa dòng lạ hoặc không còn được giữ.')}
    return key;
  }

  async function reserveKey(user) {
    const who=actor(user),client=await pool.connect();let committed=false;
    try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock_shared($1)',[lockKey]);const settings=await client.query('SELECT source_mode FROM purchase_settings WHERE id=1 FOR SHARE');if(settings.rows[0]?.source_mode!=='web')throw fail(503,'PURCHASE_SOURCE_NOT_ACTIVE','Thu mua chưa chuyển nguồn sang web.');
      await client.query(`WITH expired AS (DELETE FROM purchase_key_reservations WHERE expires_at<=now() RETURNING row_key)
        INSERT INTO purchase_key_pool(row_key) SELECT expired.row_key FROM expired
        WHERE NOT EXISTS(SELECT 1 FROM purchase_orders WHERE root_key=expired.row_key AND deleted_at IS NULL)
        ON CONFLICT(row_key) DO NOTHING`);
      const rowKey=await allocateKey(client),reservationId=randomUUID(),reservation=(await client.query("INSERT INTO purchase_key_reservations(reservation_id,row_key,actor_id,expires_at) VALUES($1,$2,$3,now()+interval '30 minutes') RETURNING expires_at",[reservationId,rowKey,who.id])).rows[0];
      await client.query('COMMIT');committed=true;return {rowKey,reservationId,expiresAt:reservation.expires_at};
    }catch(error){if(!committed)await client.query('ROLLBACK').catch(()=>{});if(error.code==='42P01')throw fail(503,'PURCHASE_MIGRATION_REQUIRED','Chưa áp dụng migration Thu mua.');throw error}finally{client.release()}
  }
  async function releaseKey(user,{reservationId}={}) {
    const who=actor(user),client=await pool.connect();let committed=false;
    try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock_shared($1)',[lockKey]);
      const row=(await client.query('DELETE FROM purchase_key_reservations WHERE reservation_id=$1 AND actor_id=$2 AND expires_at>now() RETURNING row_key',[reservationId,who.id])).rows[0];
      if(row)await client.query('INSERT INTO purchase_key_pool(row_key) VALUES($1) ON CONFLICT(row_key) DO NOTHING',[row.row_key]);
      await client.query('COMMIT');committed=true;return {released:!!row};
    }catch(error){if(!committed)await client.query('ROLLBACK').catch(()=>{});if(error.code==='42P01')throw fail(503,'PURCHASE_MIGRATION_REQUIRED','Chưa áp dụng migration Thu mua.');throw error}finally{client.release()}
  }
  async function getRow(client,id,version) {const row=await readPurchaseRow(client,id,true);if(!row||row.deleted_at||Number(row.version)!==Number(version))throw fail(409,'VERSION_CONFLICT','Dòng đã thay đổi.');return row;}
  async function lockRowsAtVersions(client,rows) {
    const locked=(await client.query('SELECT * FROM purchase_orders WHERE id=ANY($1::bigint[]) ORDER BY id FOR UPDATE',[rows.map(row=>row.id)])).rows;
    if(locked.length!==rows.length)throw fail(409,'VERSION_CONFLICT','Một số dòng đã thay đổi. Tải lại bảng rồi thử lại.');
    const byId=new Map(locked.map(row=>[String(row.id),row]));
    for(const requested of rows){const row=byId.get(String(requested.id));if(!row||row.deleted_at||Number(row.version)!==Number(requested.version))throw fail(409,'VERSION_CONFLICT','Một số dòng đã thay đổi. Tải lại bảng rồi thử lại.');}
    return locked;
  }
  async function getContainer(client,id,version) {if(arguments.length>=3&&(!Number.isSafeInteger(Number(version))||Number(version)<1))throw fail(400,'VERSION_REQUIRED','Cần phiên bản cont đang xem.');if(id==null)return null;const row=(await client.query('SELECT * FROM product_containers WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!row||(version!=null&&Number(row.version)!==Number(version)))throw fail(409,'VERSION_CONFLICT','Cont đã thay đổi.');return row;}


  async function getRow(client,id,version) {const row=await readPurchaseRow(client,id,true);if(!row||row.deleted_at||row.inactive_at||Number(row.version)!==Number(version))throw fail(409,'VERSION_CONFLICT','Dòng đã thay đổi.');return row;}
  async function getContainer(client,id,version) {if(arguments.length>=3&&(!Number.isSafeInteger(Number(version))||Number(version)<1))throw fail(400,'VERSION_REQUIRED','Cần phiên bản cont đang xem.');if(id==null)return null;const row=(await client.query('SELECT * FROM product_containers WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!row||row.deleted_at||(version!=null&&Number(row.version)!==Number(version)))throw fail(409,'VERSION_CONFLICT','Cont đã thay đổi hoặc đang ở thùng rác.');return row;}
  async function getAssignableContainer(client,id){const row=await getContainer(client,id);if(row?.inactive_at)throw fail(409,'CONTAINER_INACTIVE','Cont đang ngừng hoạt động; hãy bật lại hoặc chọn cont khác.');return row;}

  async function split(client,row,quantity,destination) {
    if(!Number.isSafeInteger(quantity)||quantity<=0||quantity>=Number(row.carton_count))throw fail(400,'SPLIT_QUANTITY_INVALID','Số thùng tách phải nhỏ hơn số hiện có.');
    if(row.container_id!=null||destination!=null)client.purchaseFormulaValidationRequired=true;
    const before=row.row_key,root=row.root_key;
    await recordRetiredKey(client,row);
    const remaining=await patchRow(client,row,{row_key:before+'.01',split_from_key:before,carton_count:Number(row.carton_count)-quantity,freight_prepaid:null,freight_postpaid:null,freight_amount:null});
    const target=await getAssignableContainer(client,destination),child={...row,row_key:before+'.02',root_key:root,root_order_id:row.root_order_id,split_from_key:before,container_id:destination,region_id:destination==null?row.region_id:target?.region_id??null,carton_count:quantity,freight_prepaid:null,freight_postpaid:null,freight_amount:null};
    const created=(await insertMany(client,[child]))[0];return {remaining,created,previousKey:before,previousCosts:{freightPrepaid:row.freight_prepaid,freightPostpaid:row.freight_postpaid,freightAmount:row.freight_amount}};
  }
  async function resolveEmployee(client,changes,current=null){
    if(!changes||typeof changes!=='object')return;
    if(Object.hasOwn(changes,'buyerEmployeeId'))throw fail(400,'EMPLOYEE_INVALID','Chọn tên trong danh mục nhân viên Thu mua.');
    if(!Object.hasOwn(changes,'buyer'))return;
    if(changes.buyer==null)changes.buyer='';
    if(typeof changes.buyer!=='string')throw fail(400,'EMPLOYEE_INVALID','Chọn nhân viên Thu mua.');
    if(current&&changes.buyer===(current.buyer??''))return;
    const name=changes.buyer.trim();if(!name){changes.buyer='';return}
    const e=(await client.query('SELECT name FROM purchase_employees WHERE name=$1 AND is_active FOR SHARE',[name])).rows[0];
    if(!e)throw fail(400,'EMPLOYEE_INVALID','Chọn nhân viên đang hoạt động trong danh mục Thu mua.');
    changes.buyer=e.name;
  }
  const employeeKey=name=>String(name??'').trim().normalize('NFC').toLocaleLowerCase('vi');
  async function latestBuyersByCode(client,codes){
    const keys=[...new Set(codes.map(code=>String(code??'').trim().normalize('NFC').toLocaleLowerCase('vi')).filter(Boolean))];
    if(!keys.length)return new Map();
    const rows=(await client.query(`SELECT DISTINCT ON (lower(btrim(product_code))) lower(btrim(product_code)) AS code_key,buyer FROM purchase_orders WHERE deleted_at IS NULL AND inactive_at IS NULL AND lower(btrim(product_code))=ANY($1::text[]) ORDER BY lower(btrim(product_code)),regexp_replace(COALESCE(listed_at,''), '^.* [+] ', '') DESC NULLS LAST,id DESC`,[keys])).rows;
    return new Map(rows.map(row=>[String(row.code_key).normalize('NFC').toLocaleLowerCase('vi'),String(row.buyer??'').trim()]));
  }
  async function resolveEmployeeForNewCode(client,changes,productCode,knownBuyers=null){
    if(!changes||!Object.hasOwn(changes,'buyer'))return;
    try{await resolveEmployee(client,changes);return}catch(error){
      if(error.code!=='EMPLOYEE_INVALID'||Object.hasOwn(changes,'buyerEmployeeId'))throw error;
      const priorBuyer=knownBuyers?.get(String(productCode??'').trim().normalize('NFC').toLocaleLowerCase('vi'))??(await latestBuyersByCode(client,[productCode])).get(String(productCode??'').trim().normalize('NFC').toLocaleLowerCase('vi'));
      if(!priorBuyer||employeeKey(priorBuyer)!==employeeKey(changes.buyer))throw error;
      // Keep a historical free-text assignment when this exact product code
      // already used it. Do not recreate or reactivate a directory entry.
      changes.buyer=String(changes.buyer).trim();
    }
  }
  const employeeSelect='id::text,name,color,is_active AS "isActive",version';
  function employeeName(name){if(typeof name!=='string'||!name.trim()||name.trim().length>200)throw fail(400,'NAME_INVALID','Tên nhân viên phải có 1–200 ký tự.');return name.trim()}
  async function validateImportEmployees(client,plan,current,archived=[],lock=false){
    const employees=(await client.query('SELECT id,name,color,is_active AS "isActive",version FROM purchase_employees ORDER BY id'+(lock?' FOR UPDATE':''))).rows;
    const byName=new Map(employees.map(employee=>[employeeKey(employee.name),employee])),currentByKey=new Map(current.map(row=>[row.rowKey,row])),archivedByKey=new Map(archived.map(row=>[row.rowKey,row])),planned=new Map(),employeeChanges=[],employeeCandidates=plan.rows.filter(row=>row.action==='create'||row.action==='reactivate'||row.action==='restore'||row.changes?.some(change=>change.key==='buyer')),priorBuyers=await latestBuyersByCode(client,employeeCandidates.map(row=>row.values?.productCode));
    for(const row of plan.rows){
      if(['archived_skip','delete','stale_preserve'].includes(row.action))continue;
      const matched=currentByKey.get(row.rowKey)||archivedByKey.get(row.rowKey),buyerChange=row.changes.find(change=>change.key==='buyer'),buyer=row.action==='create'?row.values?.buyer:buyerChange?buyerChange.after:matched?.buyer;
      if(buyer==null||buyer==='')continue;
      if(row.action!=='create'&&!buyerChange&&!['reactivate','restore'].includes(row.action))continue;
      let name;try{name=employeeName(buyer)}catch(error){row.errors.push(error.message);continue}
      const key=employeeKey(name),existing=byName.get(key),prior=planned.get(key),canonical=existing?.name||prior?.name;
      const oldBuyer=priorBuyers.get(String(row.values?.productCode??'').trim().normalize('NFC').toLocaleLowerCase('vi'));
      if(oldBuyer&&employeeKey(oldBuyer)===key&&(!existing||!existing.isActive))continue;
      if(canonical&&canonical!==name){
        if(row.action==='create')row.values.buyer=canonical;
        else if(buyerChange){buyerChange.after=canonical;if(row.values)row.values.buyer=canonical}
      }
      if(buyerChange&&buyerChange.before===buyerChange.after){row.changes=row.changes.filter(change=>change!==buyerChange);if(row.action==='update'&&!row.changes.length)row.action='unchanged'}
      if(existing){if(!existing.isActive)planned.set(key,{action:'reactivate',id:String(existing.id),version:Number(existing.version),name:existing.name});continue}
      if(!prior)planned.set(key,{action:'create',name});
    }
    employeeChanges.push(...planned.values());
    plan.employeeChanges=employeeChanges;
    plan.valid=plan.rows.every(r=>!r.errors.length);
    plan.counts={create:plan.rows.filter(r=>r.action==='create'&&!r.errors.length).length,update:plan.rows.filter(r=>r.action==='update'&&!r.errors.length).length,unchanged:plan.rows.filter(r=>r.action==='unchanged'&&!r.errors.length).length,reactivate:plan.rows.filter(r=>r.action==='reactivate'&&!r.errors.length).length,restore:plan.rows.filter(r=>r.action==='restore'&&!r.errors.length).length,archivedSkip:plan.rows.filter(r=>r.action==='archived_skip'&&!r.errors.length).length,delete:plan.rows.filter(r=>r.action==='delete'&&!r.errors.length).length,preserved:(plan.preservedCount||0)+plan.rows.filter(r=>r.action==='stale_preserve').length,error:plan.rows.filter(r=>r.errors.length).length};
    plan.operations=plan.valid?plan.rows.filter(r=>!['unchanged','archived_skip','stale_preserve'].includes(r.action)):[];
    return plan;
  }
  async function prepareNewCodePlan(client,sourceRows){
    const regions=(await client.query('SELECT id,name,is_active AS "isActive" FROM purchase_regions')).rows;
    const containers=await readImportContainers(client);
    const plan={...prepareRows(sourceRows,[],{allowSparseCreates:true,allowContainerAssignment:true,regions,containers}),sourceRows};
    const buyerNames=[...new Set(plan.rows.map(row=>String(row.values?.buyer??'').trim()).filter(Boolean))];
    if(buyerNames.length){const active=new Set((await client.query('SELECT lower(btrim(name)) AS name FROM purchase_employees WHERE is_active=true AND lower(btrim(name))=ANY($1::text[])',[buyerNames.map(name=>name.toLocaleLowerCase('vi'))])).rows.map(row=>row.name)),rowsWithBuyer=plan.rows.filter(row=>String(row.values?.buyer??'').trim()),priorBuyers=await latestBuyersByCode(client,rowsWithBuyer.map(row=>row.values?.productCode));for(const row of plan.rows){const name=String(row.values?.buyer??'').trim();if(name&&!active.has(name.toLocaleLowerCase('vi'))&&employeeKey(priorBuyers.get(String(row.values?.productCode??'').trim().normalize('NFC').toLocaleLowerCase('vi')))!==employeeKey(name))row.errors.push('Nhân viên chưa có trong danh mục Thu mua đang hoạt động và không có lịch sử gắn với mã này.')}}
    plan.valid=plan.rows.every(row=>row.errors.length===0);
    plan.counts={create:plan.rows.filter(row=>!row.errors.length).length,error:plan.rows.filter(row=>row.errors.length).length};
    plan.operations=plan.valid?plan.rows:[];plan.kind='new_codes';
    return plan;
  }
  async function applyImportEmployees(client,changes,user){
    const result={created:[],reactivated:[]};
    for(const change of changes){
      if(change.action==='create'){
        let row=(await client.query('INSERT INTO purchase_employees(name,color,is_active) VALUES($1,$2,true) ON CONFLICT DO NOTHING RETURNING '+employeeSelect,[change.name,'#2563EB'])).rows[0];
        if(row){await audit(client,user,'employee_create',{after:row});result.created.push(row.name);continue}
        row=(await client.query('SELECT '+employeeSelect+' FROM purchase_employees WHERE lower(btrim(name))=lower(btrim($1)) FOR UPDATE',[change.name])).rows[0];
        if(!row||row.name!==change.name)throw fail(409,'EMPLOYEE_EXISTS','Tên nhân viên vừa thay đổi hoặc trùng cách viết. Tải snapshot mới rồi thử lại.');
        if(row.isActive)continue;
        const before=row;row=(await client.query('UPDATE purchase_employees SET is_active=true,version=version+1,updated_at=now() WHERE id=$1 RETURNING '+employeeSelect,[row.id])).rows[0];
        await audit(client,user,'employee_edit',{before,after:row});result.reactivated.push(row.name);continue;
      }
      const before=(await client.query('SELECT '+employeeSelect+' FROM purchase_employees WHERE id=$1 FOR UPDATE',[change.id])).rows[0];
      if(!before||before.name!==change.name)throw fail(409,'VERSION_CONFLICT','Danh mục nhân viên đã thay đổi. Tải snapshot mới rồi thử lại.');
      if(before.isActive)continue;
      const row=(await client.query('UPDATE purchase_employees SET is_active=true,version=version+1,updated_at=now() WHERE id=$1 AND version=$2 RETURNING '+employeeSelect,[change.id,change.version])).rows[0];
      if(!row)throw fail(409,'VERSION_CONFLICT','Danh mục nhân viên đã thay đổi. Tải snapshot mới rồi thử lại.');
      await audit(client,user,'employee_edit',{before,after:row});result.reactivated.push(row.name);
    }
    return result;
  }
  async function editPlanFields(client,raw,changes={},options={}) {
    if(!changes||typeof changes!=='object'||Array.isArray(changes))throw fail(400,'PLAN_INVALID','Thay đổi không hợp lệ.');
    if(Object.keys(changes).some(k=>!['contId','regionId'].includes(k)&&!writable.some(c=>c.k===k)&&!overrideByKey.has(k)))throw fail(400,'FIELD_NOT_WRITABLE','Trường không được sửa.');
    const normal=Object.fromEntries(Object.entries(changes).filter(([k])=>writable.some(c=>c.k===k)||k==='contId'||k==='regionId'));
    await resolveEmployee(client,normal,raw);const current=jsRow(raw),rowChanges=Object.fromEntries(Object.entries(normal).filter(([key,value])=>key!=='regionId'&&String(value??'')!==String(current[key]??'')));
    // A partial edit must not disturb an omitted price; carry the stored value
    // through because prepareRows is shared with the snapshot import planner.
    if(!Object.hasOwn(rowChanges,'unitPriceCny'))rowChanges.unitPriceCny=current.unitPriceCny;
    const assignmentOnly=Object.keys(normal).every(key=>key==='contId'||key==='regionId'),plan=assignmentOnly?{valid:true,rows:[{changes:[]}]}:prepareRows([{rowKey:current.rowKey,productCode:current.productCode,...rowChanges}],[current]);
    if(!plan.valid)throw fail(400,'VALIDATION_ERROR','Phương án chưa hợp lệ.',{rows:plan.rows});
    const diff=plan.rows[0].changes;
    for(const [key,value] of Object.entries(normal)){if(key==='regionId'){const id=value==null||value===''?null:String(value);if(id&&(!(await client.query('SELECT 1 FROM purchase_regions WHERE id=$1 AND is_active=true',[id])).rowCount))throw fail(400,'REGION_INVALID','Vùng không còn hoạt động.');if(String(current.regionId??'')!==String(id??''))diff.push({key,before:current.regionId??null,after:id})}else if(key==='contId'){const id=value==null||value===''?null:String(value);await getAssignableContainer(client,id);if(current.contId!==id){diff.push({key,label:'Tên cont',before:current.contId,after:id});const target=await getAssignableContainer(client,id),nextRegionId=id==null?current.regionId:target?.region_id??null;if(String(current.regionId??'')!==String(nextRegionId??''))diff.push({key:'regionId',before:current.regionId??null,after:nextRegionId==null?null:String(nextRegionId)})}}else if((value===null||value==='')){if(['productCode','productName','qtyPerCarton','cartonCount'].includes(key))throw fail(400,'VALIDATION_ERROR','Không được xóa trường bắt buộc.');const next=(key==='listedAt'||key==='buyerEmployeeId')||numeric.has(writable.find(c=>c.k===key).t)?null:'';if(current[key]!==next)diff.push({key,before:current[key],after:next})}}
    if(diff.some(change=>['cartonCount','m3PerCarton','contId'].includes(change.key)))client.purchaseFormulaValidationRequired=true;
    const override=measurementOverridePlan(current,changes);diff.push(...override.diff);const patch={};diff.forEach(c=>{if(writable.some(w=>w.k===c.key)||c.key==='contId'||c.key==='regionId')patch[c.key==='contId'?'container_id':snake(c.key)]=c.after});if(override.diff.length)patch.measurement_overrides=options.deferWrite?override.values:JSON.stringify(override.values);if(Object.hasOwn(patch,'buyer')&&!Object.hasOwn(patch,'buyer_employee_id'))patch.buyer_employee_id=null;const updated=diff.length&&!options.deferWrite?await patchRow(client,raw,patch):raw;return {row:updated,diff,patch};
  }
  return {
    async employees(user){actor(user);return (await pool.query('SELECT '+employeeSelect+' FROM purchase_employees ORDER BY name,id')).rows},
    async regions(user){actor(user);return (await pool.query('SELECT id,name,color,is_active AS \"isActive\",version FROM purchase_regions ORDER BY name,id')).rows},
    async saveRegions(user,{entries}){
      if(!Array.isArray(entries)||entries.length>200)throw fail(400,'REGIONS_INVALID','Danh sách vùng không hợp lệ.');
      return transaction(user,async client=>{const rows=[];for(const entry of entries){if(!entry||typeof entry!=='object'||Object.keys(entry).some(k=>!['id','version','name','color','isActive'].includes(k)))throw fail(400,'REGIONS_INVALID','Dữ liệu vùng không hợp lệ.');const name=regionName(entry.name),color=employeeColor(entry.color);if(typeof entry.isActive!=='boolean')throw fail(400,'VALIDATION_ERROR','Trạng thái vùng không hợp lệ.');const key=normalizeName(name);if(entry.id==null){let row;try{row=(await client.query('INSERT INTO purchase_regions(name,name_key,color,is_active) VALUES($1,$2,$3,$4) RETURNING id,name,color,is_active AS \"isActive\",version',[name,key,color,entry.isActive])).rows[0]}catch(error){if(error.code==='23505')throw fail(409,'REGION_EXISTS','Tên vùng đã có.');throw error}await audit(client,user,'region_create',{after:row});rows.push(row);continue}if(!/^\d+$/.test(String(entry.id))||!Number.isSafeInteger(Number(entry.version))||Number(entry.version)<1)throw fail(400,'VERSION_REQUIRED','Cần phiên bản vùng đang xem.');const before=(await client.query('SELECT id,name,color,is_active AS \"isActive\",version FROM purchase_regions WHERE id=$1 FOR UPDATE',[entry.id])).rows[0];if(!before)throw fail(404,'REGION_NOT_FOUND','Không có vùng.');if(Number(before.version)!==Number(entry.version))throw fail(409,'VERSION_CONFLICT','Danh sách vùng đã thay đổi. Tải lại rồi thử lại.');if(name===before.name&&color===before.color&&entry.isActive===before.isActive){rows.push(before);continue}let row;try{row=(await client.query('UPDATE purchase_regions SET name=$2,name_key=$3,color=$4,is_active=$5,version=version+1,updated_at=now() WHERE id=$1 RETURNING id,name,color,is_active AS \"isActive\",version',[entry.id,name,key,color,entry.isActive])).rows[0]}catch(error){if(error.code==='23505')throw fail(409,'REGION_EXISTS','Tên vùng đã có.');throw error}await audit(client,user,'region_edit',{before,after:row});rows.push(row)}return {changed:true,value:{rows}}})
    },
    async saveEmployees(user,{entries}){
      if(!Array.isArray(entries)||entries.length>500)throw fail(400,'EMPLOYEES_INVALID','Danh sách nhân viên không hợp lệ.');
      return transaction(user,async client=>{const rows=[];let changed=false;for(const entry of entries){
        if(!entry||typeof entry!=='object'||Array.isArray(entry)||Object.keys(entry).some(k=>!['id','version','name','color','isActive'].includes(k)))throw fail(400,'EMPLOYEES_INVALID','Dữ liệu nhân viên không hợp lệ.');
        const name=employeeName(entry.name),color=employeeColor(entry.color);if(typeof entry.isActive!=='boolean')throw fail(400,'VALIDATION_ERROR','Trạng thái nhân viên không hợp lệ.');
        if(entry.id==null){let row;try{row=(await client.query('INSERT INTO purchase_employees(name,color,is_active) VALUES($1,$2,$3) RETURNING '+employeeSelect,[name,color,entry.isActive])).rows[0]}catch(error){if(error.code==='23505')throw fail(409,'EMPLOYEE_EXISTS','Tên nhân viên đã có.');throw error}await audit(client,user,'employee_create',{after:row});rows.push(row);changed=true;continue}
        if(!/^\d+$/.test(String(entry.id))||!Number.isSafeInteger(Number(entry.version))||Number(entry.version)<1)throw fail(400,'VERSION_REQUIRED','Cần phiên bản nhân viên đang xem.');
        const before=(await client.query('SELECT '+employeeSelect+' FROM purchase_employees WHERE id=$1 FOR UPDATE',[entry.id])).rows[0];if(!before)throw fail(404,'EMPLOYEE_NOT_FOUND','Không có nhân viên.');if(Number(before.version)!==Number(entry.version))throw fail(409,'VERSION_CONFLICT','Danh sách nhân viên đã thay đổi. Tải lại rồi thử lại.');
        if(name===before.name&&color===before.color&&entry.isActive===before.isActive){rows.push(before);continue}
        let row;try{row=(await client.query('UPDATE purchase_employees SET name=$2,color=$3,is_active=$4,version=version+1,updated_at=now() WHERE id=$1 RETURNING '+employeeSelect,[entry.id,name,color,entry.isActive])).rows[0]}catch(error){if(error.code==='23505')throw fail(409,'EMPLOYEE_EXISTS','Tên nhân viên đã có.');throw error}await audit(client,user,'employee_edit',{before,after:row});rows.push(row);changed=true;
      }return {changed,value:{rows}}})
    },
    async createEmployee(user,{name,color='#2563EB'}){return transaction(user,async client=>{
      let row;try{row=(await client.query('INSERT INTO purchase_employees(name,color) VALUES($1,$2) RETURNING '+employeeSelect,[employeeName(name),employeeColor(color)])).rows[0]}catch(error){if(error.code==='23505')throw fail(409,'EMPLOYEE_EXISTS','Tên nhân viên đã có.');throw error}
      await audit(client,user,'employee_create',{after:row});return {changed:true,value:row};
    })},
    async updateEmployee(user,id,{version,changes={}}){return transaction(user,async client=>{
      if(!Number.isSafeInteger(Number(version))||Number(version)<1)throw fail(400,'VERSION_REQUIRED','Cần phiên bản nhân viên đang xem.');
      if(!changes||typeof changes!=='object'||Array.isArray(changes)||!Object.keys(changes).length||Object.keys(changes).some(k=>!['name','isActive','color'].includes(k)))throw fail(400,'FIELD_NOT_WRITABLE','Trường nhân viên không được sửa.');
      const before=(await client.query('SELECT '+employeeSelect+' FROM purchase_employees WHERE id=$1 FOR UPDATE',[id])).rows[0];
      if(!before)throw fail(404,'EMPLOYEE_NOT_FOUND','Không có nhân viên.');
      if(Number(before.version)!==Number(version))throw fail(409,'VERSION_CONFLICT','Nhân viên đã thay đổi.');
      const name=Object.hasOwn(changes,'name')?employeeName(changes.name):before.name;
      if(Object.hasOwn(changes,'isActive')&&typeof changes.isActive!=='boolean')throw fail(400,'VALIDATION_ERROR','Trạng thái nhân viên không hợp lệ.');
      const active=changes.isActive??before.isActive,color=Object.hasOwn(changes,'color')?employeeColor(changes.color):before.color;
      if(name===before.name&&active===before.isActive&&color===before.color)return {changed:false,value:before};
      let row;try{row=(await client.query('UPDATE purchase_employees SET name=$2,is_active=$3,color=$4,version=version+1,updated_at=now() WHERE id=$1 RETURNING '+employeeSelect,[id,name,active,color])).rows[0]}catch(error){if(error.code==='23505')throw fail(409,'EMPLOYEE_EXISTS','Tên nhân viên đã có.');throw error}
      await audit(client,user,'employee_edit',{before,after:row});return {changed:true,value:row};
    })},
    async trash(user){actor(user);return (await pool.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.deleted_at IS NOT NULL ORDER BY p.deleted_at DESC LIMIT 500`)).rows.map(jsRow)},

    // ---- Nhật ký phiên bản ----
    // Mỗi purchase_operations là một phiên bản. Danh sách KHÔNG đếm số ô đã đổi: muốn đếm
    // phải diff từng dòng, mà danh sách có tới 60 phiên bản; số ô chỉ tính cho phiên bản đang mở.
    async versions(user,{limit=60,before}={}){
      actor(user);
      const size=Math.min(200,Math.max(1,Number(limit)||60));
      const params=[size],filter=before?(params.push(before),' AND o.created_at < $2'):'';
      return (await pool.query(`SELECT o.id,o.action,o.created_at,o.actor_id,o.undone_by IS NOT NULL AS undone,
        (SELECT h.actor_name FROM purchase_history h WHERE h.summary->>'operationId'=o.id::text ORDER BY h.id LIMIT 1) AS actor_name,
        (SELECT count(*) FROM purchase_operation_rows r WHERE r.operation_id=o.id)::int AS row_count
        FROM purchase_operations o
        WHERE EXISTS(SELECT 1 FROM purchase_operation_rows r WHERE r.operation_id=o.id)${filter}
        ORDER BY o.created_at DESC,o.id DESC LIMIT $1`,params)).rows;
    },
    // Trạng thái bảng TẠI phiên bản này (đã gồm thay đổi của chính nó) + các ô mà nó đổi.
    async versionAt(user,operationId){
      actor(user);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(operationId||'')))throw fail(400,'OPERATION_ID_INVALID','Mã phiên bản không hợp lệ.');
      const op=(await pool.query("SELECT o.*,o.undone_by IS NOT NULL AS undone,(SELECT h.actor_name FROM purchase_history h WHERE h.summary->>'operationId'=o.id::text ORDER BY h.id LIMIT 1) AS actor_name FROM purchase_operations o WHERE o.id=$1",[operationId])).rows[0];
      if(!op)throw fail(404,'OPERATION_NOT_FOUND','Không có phiên bản này.');
      const state=await rowsAtVersion(pool,op);
      const touched=(await pool.query('SELECT row_id,before_row,after_row FROM purchase_operation_rows WHERE operation_id=$1 ORDER BY row_id',[operationId])).rows;
      const changes=touched.flatMap(x=>versionRowDiff(x));
      // Lifecycle actions are sometimes absent from the reconstructed active-row set
      // (for example, when the row was later archived). The operation snapshot is the
      // authoritative state immediately after reactivation, so keep that row visible.
      if(['reactivate','restore'].includes(op.action)){
        const present=new Set(state.map(row=>String(row.id)));
        const missing=touched.filter(x=>x.after_row&&!x.after_row.deleted_at&&!x.after_row.inactive_at&&!present.has(String(x.row_id)));
        if(missing.length){
          const keys=[...new Set(missing.map(x=>String(x.after_row.product_code||'').trim().toLowerCase()).filter(Boolean))];
          const measures=keys.length?(await pool.query('SELECT code_key,m3_per_unit AS measure_m3_per_unit,per_carton AS measure_per_carton,kg_per_unit AS measure_kg_per_unit FROM shipping_measures WHERE code_key=ANY($1::text[])',[keys])).rows:[];
          const byCode=new Map(measures.map(row=>[row.code_key,row]));
          for(const item of missing){const code=String(item.after_row.product_code||'').trim().toLowerCase();state.push(jsRow({...item.after_row,...byCode.get(code)}));}
          state.sort((a,b)=>Number(a.id)-Number(b.id));
        }
      }
      return {version:{id:op.id,action:op.action,createdAt:op.created_at,actorId:op.actor_id,actorName:op.actor_name,undone:op.undone},rows:state,changes,cellCount:changes.length};
    },
    async restoreVersion(user,operationId){return transaction(user,async client=>{
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(operationId||'')))throw fail(400,'OPERATION_ID_INVALID','Mã phiên bản không hợp lệ.');
      const op=(await client.query('SELECT * FROM purchase_operations WHERE id=$1',[operationId])).rows[0];
      if(!op)throw fail(404,'OPERATION_NOT_FOUND','Không có phiên bản này.');
      const target=await rowsAtVersion(client,op,{raw:true}),current=(await client.query('SELECT p.*,to_jsonb(p) AS snapshot FROM purchase_orders p ORDER BY p.id FOR UPDATE')).rows;
      const targetById=new Map(target.map(row=>[String(row.id),row])),currentById=new Map(current.map(row=>[String(row.id),row]));
      const restoreFields=['row_key','root_key','root_order_id','split_from_key','container_id','region_id','measurement_overrides','source_sheet','source_row',...dbCols];
      const idMap=new Map(),missingIds=target.filter(row=>!currentById.has(String(row.id)));
      if(missingIds.length){
        const allocated=(await client.query("SELECT nextval(pg_get_serial_sequence('purchase_orders','id')::regclass)::text AS id FROM generate_series(1,$1)",[missingIds.length])).rows;
        missingIds.forEach((row,index)=>idMap.set(String(row.id),String(allocated[index].id)));
      }
      const same=(a,b)=>{
        if(a instanceof Date)a=a.toISOString();if(b instanceof Date)b=b.toISOString();
        if(a&&typeof a==='object'&&b&&typeof b==='object')return JSON.stringify(a)===JSON.stringify(b);
        return String(a??'')===String(b??'');
      };
      const currentFamilyKeys=new Map();
      for(const row of current){const family=String(row.root_order_id);if(!currentFamilyKeys.has(family)||row.deleted_at==null)currentFamilyKeys.set(family,row.root_key)}
      const remapFamilyValue=(value,oldKey,newKey)=>value===oldKey?newKey:typeof value==='string'&&value.startsWith(oldKey+'.')?newKey+value.slice(oldKey.length):value;
      const alreadyRestored=target.every(row=>{
        const prior=currentById.get(String(row.id));
        const family=String(row.root_order_id),rootKey=currentFamilyKeys.get(family)||row.root_key;
        const expected={...row,root_order_id:idMap.get(String(row.root_order_id))||String(row.root_order_id),root_key:rootKey,row_key:remapFamilyValue(row.row_key,row.root_key,rootKey),split_from_key:remapFamilyValue(row.split_from_key,row.root_key,rootKey)};
        return prior&&prior.deleted_at==null&&prior.inactive_at==null
          &&restoreFields.every(key=>same(prior.snapshot[key],expected[key]));
      })&&current.every(row=>row.deleted_at!=null||row.inactive_at!=null||targetById.has(String(row.id)));
      if(alreadyRestored)return {changed:false,value:{restored:false}};
      const rootKeys=[...new Set(target.map(row=>currentFamilyKeys.get(String(row.root_order_id))||row.root_key).filter(Boolean))];
      if(rootKeys.length){
        const reserved=(await client.query('SELECT row_key FROM purchase_key_reservations WHERE row_key=ANY($1::text[]) AND expires_at>now()',[rootKeys])).rows;
        if(reserved.length)throw fail(409,'VERSION_RESTORE_KEY_RESERVED','Chưa thể khôi phục vì mã dòng đang được người khác giữ chỗ.');
      }
      const targetByKey=new Map(target.map(row=>[row.row_key,String(row.id)]));
      const toRetire=current.filter(row=>{
        if(row.deleted_at!=null)return false;
        const targetRow=targetById.get(String(row.id)),targetKeyOwner=targetByKey.get(row.row_key);
        // Preserve unrelated inactive rows. Retire them only when they occupy a key
        // that the historical snapshot must reclaim.
        return (!targetRow&&row.inactive_at==null)
          ||(targetRow&&targetRow.row_key!==row.row_key)
          ||(targetKeyOwner&&targetKeyOwner!==String(row.id));
      });
      if(toRetire.length){
        await recordRetiredKeys(client,toRetire);
        await client.query('UPDATE purchase_orders SET deleted_at=now(),version=version+1,updated_at=now() WHERE id=ANY($1::bigint[])',[toRetire.map(row=>row.id)]);
      }
      const affected=new Set(toRetire.map(row=>String(row.id))),restoredFamilies=new Map(),updates=[],inserts=[];
      for(const row of target){
        const oldId=String(row.id),id=idMap.get(oldId)||oldId,prior=currentById.get(oldId);
        const rootOrderId=idMap.get(String(row.root_order_id))||String(row.root_order_id);
        const familyKey=rootOrderId+':'+String(row.root_key);
        if(!restoredFamilies.has(familyKey))restoredFamilies.set(familyKey,await ensureFamilyKey(client,rootOrderId,currentFamilyKeys.get(rootOrderId)||row.root_key));
        const assignedRootKey=restoredFamilies.get(familyKey),values={...row,id,root_order_id:rootOrderId,root_key:assignedRootKey,row_key:remapFamilyValue(row.row_key,row.root_key,assignedRootKey),split_from_key:remapFamilyValue(row.split_from_key,row.root_key,assignedRootKey)};
        if(prior){
          const changed=restoreFields.some(key=>!same(prior[key],values[key]))||prior.deleted_at!=null||prior.inactive_at!=null;
          if(!changed)continue;
          updates.push({...values,deleted_at:null,inactive_at:null});
        }else inserts.push(values);
        affected.add(id);
      }
      if(updates.length){
        const cols=[...restoreFields,'deleted_at','inactive_at'];
        await client.query('UPDATE purchase_orders o SET '+cols.map(key=>'"'+key+'"=s."'+key+'"').join(',')+',version=o.version+1,updated_at=now() FROM jsonb_populate_recordset(NULL::purchase_orders,$1::jsonb) s WHERE o.id=s.id',[JSON.stringify(updates)]);
      }
      if(inserts.length){
        const cols=['id',...restoreFields];
        await client.query('INSERT INTO purchase_orders('+cols.map(key=>'"'+key+'"').join(',')+',version) SELECT '+cols.map(key=>'s."'+key+'"').join(',')+',1 FROM jsonb_populate_recordset(NULL::purchase_orders,$1::jsonb) s',[JSON.stringify(inserts)]);
      }
      if(!affected.size)return {changed:false,value:{restored:false}};
      await client.query('DELETE FROM purchase_key_pool pool USING purchase_orders row WHERE row.deleted_at IS NULL AND pool.row_key=row.root_key');
      await releaseInactiveFamilies(client,toRetire);
      client.purchaseFormulaValidationRequired=true;client.purchaseAction='restore_version';
      await audit(client,user,'restore_version',{versionId:String(operationId),rows:affected.size});
      return {changed:true,value:{restored:true,rows:affected.size,versionId:String(operationId)}};
    })},
    async operations(user){const items=(await pool.query("SELECT id,action,created_at,(SELECT jsonb_agg(COALESCE(r.after_row->>'row_key',r.before_row->>'row_key')) FROM purchase_operation_rows r WHERE r.operation_id=p.id) row_keys FROM purchase_operations p WHERE actor_id=$1 AND undone_by IS NULL AND action IN ('create','bulk_create','edit','bulk_edit','transfer','balance_plan','delete','merge','restore','deactivate','reactivate') AND EXISTS(SELECT 1 FROM purchase_operation_rows r WHERE r.operation_id=p.id) ORDER BY created_at DESC LIMIT 50",[actor(user).id])).rows;if(items[0]){const changes=(await pool.query('SELECT before_row,after_row FROM purchase_operation_rows WHERE operation_id=$1 ORDER BY row_id',[items[0].id])).rows;items[0].preview=changes.map(x=>{const before=x.before_row?jsRow(x.before_row):null,after=x.after_row?jsRow(x.after_row):null;const diff=before&&after?[...writable,...overrideColumns,{k:'contId',l:'Tên cont'},{k:'rowKey',l:'Mã dòng'}].filter(c=>String(before[c.k]??'')!==String(after[c.k]??'')).map(c=>({field:c.k,label:c.l||c.k,from:after[c.k],to:before[c.k]})):[];if(x.before_row&&x.after_row&&(!!x.before_row.deleted_at!==!!x.after_row.deleted_at||!!x.before_row.inactive_at!==!!x.after_row.inactive_at))diff.push({field:'state',label:'Trạng thái dòng',from:x.after_row.deleted_at?'Đã xóa':x.after_row.inactive_at?'Đã tắt':'Đang dùng',to:x.before_row.deleted_at?'Đã xóa':x.before_row.inactive_at?'Đã tắt':'Đang dùng'});return {rowKey:after?.rowKey||before?.rowKey,productCode:after?.productCode||before?.productCode,action:!before?'Xóa mã mới':'Khôi phục trước thao tác',changes:diff}})}return items},
    async remove(user,{rows}){return transaction(user,async client=>{if(!Array.isArray(rows)||!rows.length||rows.length>500||rows.some(r=>!r||!Number.isSafeInteger(Number(r.id))||Number(r.id)<1||!Number.isSafeInteger(Number(r.version))||Number(r.version)<1)||new Set(rows.map(r=>String(r.id))).size!==rows.length)throw fail(400,'DELETE_INVALID','Chọn 1–500 dòng không trùng.');const locked=await lockRowsAtVersions(client,rows);if(locked.some(r=>r.container_id!=null))client.purchaseFormulaValidationRequired=true;await recordRetiredKeys(client,locked);await client.query('UPDATE purchase_orders SET deleted_at=now(),version=version+1,updated_at=now() WHERE id=ANY($1::bigint[])',[locked.map(r=>r.id)]);await releaseInactiveFamilies(client,locked);await audit(client,user,'delete',{rows:locked.map(r=>({id:String(r.id),rowKey:r.row_key,productCode:r.product_code}))});return {changed:true,value:{deleted:locked.length}}})},
    async merge(user,{rows}){return transaction(user,async client=>{
      if(!Array.isArray(rows)||rows.length<2||rows.length>500||rows.some(r=>!r||!Number.isSafeInteger(Number(r.id))||Number(r.id)<1||!Number.isSafeInteger(Number(r.version))||Number(r.version)<1)||new Set(rows.map(r=>String(r.id))).size!==rows.length)throw fail(400,'MERGE_INVALID','Chọn từ 2 đến 500 dòng khác nhau để gộp.');
      const locked=await lockRowsAtVersions(client,rows);
      if(locked.some(row=>row.inactive_at||row.deleted_at))throw fail(409,'MERGE_INACTIVE','Chỉ gộp được các dòng đang hoạt động.');
      const first=locked[0],sameCode=locked.every(row=>String(row.product_code||'').trim().toLocaleLowerCase('vi')===String(first.product_code||'').trim().toLocaleLowerCase('vi'));
      if(!sameCode)throw fail(400,'MERGE_DIFFERENT_CODES','Chỉ gộp các dòng có cùng Mã SP.');
      if(locked.some(row=>String(row.container_id??'')!==String(first.container_id??'')||String(row.region_id??'')!==String(first.region_id??'')))throw fail(400,'MERGE_DIFFERENT_LOCATION','Các dòng phải cùng cont và cùng vùng trước khi gộp.');
      if(locked.some(row=>Number(row.qty_per_carton)!==Number(first.qty_per_carton))||!Number.isSafeInteger(Number(first.qty_per_carton))||Number(first.qty_per_carton)<=0)throw fail(400,'MERGE_DIFFERENT_PACKING','Các dòng phải có cùng SL/T hợp lệ để cộng số thùng chính xác.');
      if(locked.some(row=>!Number.isFinite(Number(row.carton_count))||Number(row.carton_count)<=0||Number(row.carton_count)>Number.MAX_SAFE_INTEGER))throw fail(400,'MERGE_QUANTITY_INVALID','Mỗi dòng cần có Số thùng là số dương trước khi gộp.');
      const newest=[...locked].sort((a,b)=>new Date(b.updated_at||0)-new Date(a.updated_at||0)||Number(b.id)-Number(a.id))[0];
      const cartons=locked.reduce((total,row)=>calculations.add(total,Number(row.carton_count||0)),0);
      if(!Number.isFinite(cartons)||cartons<=0||cartons>Number.MAX_SAFE_INTEGER)throw fail(400,'MERGE_QUANTITY_INVALID','Tổng Số thùng sau khi gộp phải là số dương hợp lệ.');
      if(locked.some(row=>row.container_id!=null))client.purchaseFormulaValidationRequired=true;
      const chronological=[...locked].sort((a,b)=>listedAtEpoch(a.listed_at)-listedAtEpoch(b.listed_at)||new Date(a.updated_at||0)-new Date(b.updated_at||0)||Number(a.id)-Number(b.id));
      const listedAt=mergedListedAt(locked),orderedNote=mergedText(chronological.map(row=>row.ordered_note));
      const retired=locked.filter(row=>String(row.id)!==String(newest.id));
      await recordRetiredKeys(client,retired);
      const updated=(await client.query('UPDATE purchase_orders SET carton_count=$2,listed_at=$3,ordered_note=$4,version=version+1,updated_at=now() WHERE id=$1 RETURNING id',[newest.id,cartons,listedAt,orderedNote])).rows[0];
      await client.query('UPDATE purchase_orders SET deleted_at=now(),version=version+1,updated_at=now() WHERE id=ANY($1::bigint[])',[retired.map(row=>row.id)]);
      await releaseInactiveFamilies(client,retired);
      const kept=await readPurchaseRow(client,updated.id);
      await audit(client,user,'merge',{rowKey:newest.row_key,productCode:newest.product_code,kept:{id:String(newest.id),rowKey:newest.row_key,productCode:newest.product_code},deleted:retired.map(row=>({id:String(row.id),rowKey:row.row_key,productCode:row.product_code})),cartonCount:cartons,listedAt,orderedNote});
      return {changed:true,value:{keptRow:jsRow(kept),deleted:retired.length}};
    })},
    async restore(user,{id,version}){return transaction(user,async client=>{const r=(await client.query('SELECT * FROM purchase_orders WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!r?.deleted_at||Number(r.version)!==Number(version))throw fail(409,'VERSION_CONFLICT','Dòng đã thay đổi hoặc đã khôi phục.');if(r.container_id!=null)client.purchaseFormulaValidationRequired=true;await ensureFamilyKey(client,r.root_order_id,r.root_key);await client.query('UPDATE purchase_orders SET deleted_at=NULL,version=version+1,updated_at=now() WHERE id=$1',[id]);await audit(client,user,'restore',{id:String(id),rootOrderId:String(r.root_order_id),rowKey:r.row_key});return {changed:true,value:{restored:String(id)}}})},
    async undo(user,{operationId}={}){return transaction(user,async client=>{
      client.purchaseFormulaValidationRequired=true;
      const op=(await client.query(operationId?'SELECT * FROM purchase_operations WHERE id=$1 FOR UPDATE':"SELECT * FROM purchase_operations WHERE actor_id=$1 AND undone_by IS NULL AND action IN ('create','bulk_create','edit','bulk_edit','transfer','balance_plan','delete','merge','restore','deactivate','reactivate') AND EXISTS(SELECT 1 FROM purchase_operation_rows r WHERE r.operation_id=purchase_operations.id) ORDER BY created_at DESC LIMIT 1 FOR UPDATE",[operationId||actor(user).id])).rows[0];
      operationId=op?.id;
      if(!op||op.actor_id!==actor(user).id||op.undone_by||!['create','bulk_create','edit','bulk_edit','transfer','balance_plan','delete','merge','restore','deactivate','reactivate'].includes(op.action))throw fail(409,'UNDO_INVALID','Không thể hoàn tác thao tác này.');
      const changes=(await client.query('SELECT * FROM purchase_operation_rows WHERE operation_id=$1 ORDER BY row_id',[operationId])).rows;
      if(!changes.length)throw fail(409,'UNDO_INVALID','Thao tác không thay đổi dòng.');
      // Lock all extant rows together before validating their snapshots. The old
      // per-row SELECT/lock/expected queries made undo latency grow linearly with
      // the number of rows in a bulk edit.
      await client.query('SELECT id FROM purchase_orders WHERE id=ANY($1::bigint[]) ORDER BY id FOR UPDATE',[changes.map(x=>x.row_id)]);
      const currentRows=(await client.query(`SELECT r.row_id,to_jsonb(o) AS current_row,
          COALESCE(e.expected_row,r.after_row) AS expected_row
        FROM purchase_operation_rows r
        LEFT JOIN purchase_orders o ON o.id=r.row_id
        LEFT JOIN purchase_undo_expected e ON e.operation_id=r.operation_id AND e.row_id=r.row_id
        WHERE r.operation_id=$1 ORDER BY r.row_id`,[operationId])).rows;
      for(const x of currentRows)if(JSON.stringify(x.current_row||null)!==JSON.stringify(x.expected_row||null))throw fail(409,'VERSION_CONFLICT','Dòng đã được sửa tiếp; chưa hoàn tác.');
      const familyKeys=new Map();
      for(const x of changes.filter(x=>x.before_row&&!x.before_row.deleted_at&&x.after_row?.deleted_at)){
        const b=x.before_row,rootId=String(b.root_order_id??x.root_order_id);
        if(!familyKeys.has(rootId))familyKeys.set(rootId,await ensureFamilyKey(client,rootId,b.root_key));
      }
      const displacedKeys=new Map(changes.filter(x=>x.before_row?.deleted_at&&x.after_row&&!x.after_row.deleted_at&&x.before_row.root_key!==x.after_row.root_key).map(x=>[String(x.before_row.root_order_id??x.root_order_id),x.after_row.root_key]));
      const createdRows=changes.filter(x=>!x.before_row).map(x=>({...x.after_row,id:x.row_id}));
      if(createdRows.length){
        await recordRetiredKeys(client,createdRows);
        await client.query('DELETE FROM purchase_orders WHERE id=ANY($1::bigint[])',[createdRows.map(row=>row.id)]);
        await releaseInactiveFamilies(client,createdRows);
      }
      const restored=[];
      for(const x of changes.filter(x=>x.before_row)){
        const b={...x.before_row},rootId=String(b.root_order_id??x.root_order_id),next=familyKeys.get(rootId);
        if(next&&next!==b.root_key){const oldRoot=b.root_key,remap=value=>value===oldRoot?next:typeof value==='string'&&value.startsWith(oldRoot+'.')?next+value.slice(oldRoot.length):value;b.row_key=remap(b.row_key);b.split_from_key=remap(b.split_from_key);b.root_key=next}
        const fields=Object.fromEntries(Object.entries(b).filter(([key])=>!['id','version','updated_at','created_at'].includes(key)));
        restored.push({id:x.row_id,changes:fields});
      }
      const retiredOnRestore=changes.filter(x=>x.before_row&&x.after_row&&!x.after_row.deleted_at&&x.before_row.deleted_at).map(x=>({...x.before_row,id:x.row_id}));
      if(retiredOnRestore.length)await recordRetiredKeys(client,retiredOnRestore);
      await writeRows(client,restored);
      const releasedFamilies=[...new Map(changes.filter(x=>x.before_row?.deleted_at).map(x=>[String(x.before_row.root_order_id??x.root_order_id),{root_order_id:x.before_row.root_order_id??x.root_order_id,root_key:x.before_row.root_key}])).values()];
      await releaseInactiveFamilies(client,releasedFamilies);
      for(const [rootId,key] of displacedKeys)await releaseInactiveFamilyKey(client,rootId,key,true);
      await client.query("UPDATE purchase_operations SET undone_by=current_setting('purchase.operation_id')::uuid WHERE id=$1",[operationId]);
      await client.query("INSERT INTO purchase_undo_expected(operation_id,row_id,expected_row) SELECT p.id,r.row_id,to_jsonb(o) FROM purchase_operations p JOIN purchase_operation_rows r ON r.operation_id=p.id JOIN purchase_orders o ON o.id=r.row_id WHERE p.actor_id=$1 AND p.undone_by IS NULL AND p.id<>$2 AND r.row_id=ANY($3::bigint[]) AND (r.after_row-'version'-'updated_at')=(to_jsonb(o)-'version'-'updated_at') ON CONFLICT(operation_id,row_id) DO UPDATE SET expected_row=EXCLUDED.expected_row",[actor(user).id,operationId,changes.map(x=>x.row_id)]);
      await audit(client,user,'undo',{operationId,rows:changes.map(x=>({rowKey:x.before_row?.row_key||x.after_row?.row_key}))});
      const rows=await readRows(client,false,changes.map(x=>x.row_id)),activeIds=new Set(rows.map(row=>String(row.id))),deletedIds=changes.map(change=>String(change.row_id)).filter(id=>!activeIds.has(id));
      const undoDelta={revision:(await readHistoryRevision(client)).revision,rows,deletedIds,containers:null,regions:null,sourceMode:'web',integrationEnabled:client.purchaseIntegrationEnabled===true,employeesChanged:false,reset:false};
      return {changed:true,value:{undone:operationId,undoDelta}};
    })},

    async inactive(user){actor(user);return (await pool.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.deleted_at IS NULL AND p.inactive_at IS NOT NULL ORDER BY p.inactive_at DESC LIMIT 1000`)).rows.map(jsRow)},
    async containerTrash(user){actor(user);return (await pool.query('SELECT * FROM product_containers WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 500')).rows},
    async inactiveContainers(user){actor(user);return (await pool.query('SELECT * FROM product_containers WHERE deleted_at IS NULL AND inactive_at IS NOT NULL ORDER BY inactive_at DESC LIMIT 1000')).rows},
    async deactivate(user,{rows}){return transaction(user,async client=>{if(!Array.isArray(rows)||!rows.length||rows.length>500||rows.some(r=>!r||!Number.isSafeInteger(Number(r.id))||Number(r.id)<1||!Number.isSafeInteger(Number(r.version))||Number(r.version)<1)||new Set(rows.map(r=>String(r.id))).size!==rows.length)throw fail(400,'DEACTIVATE_INVALID','Chọn 1–500 dòng không trùng.');const locked=await lockRowsAtVersions(client,rows);if(locked.some(r=>r.container_id!=null))client.purchaseFormulaValidationRequired=true;await client.query('UPDATE purchase_orders SET inactive_at=now(),version=version+1,updated_at=now() WHERE id=ANY($1::bigint[])',[locked.map(r=>r.id)]);await audit(client,user,'deactivate',{rows:locked.map(r=>({id:String(r.id),rowKey:r.row_key,productCode:r.product_code}))});return {changed:true,value:{deactivated:locked.length}}})},
    async reactivate(user,input={}){return transaction(user,async client=>{const rows=Array.isArray(input.rows)?input.rows:[{id:input.id,version:input.version}];if(!rows.length||rows.length>500||rows.some(r=>!r||!Number.isSafeInteger(Number(r.id))||Number(r.id)<1||!Number.isSafeInteger(Number(r.version))||Number(r.version)<1)||new Set(rows.map(r=>String(r.id))).size!==rows.length)throw fail(400,'REACTIVATE_INVALID','Chọn 1–500 dòng không trùng.');const locked=await lockRowsAtVersions(client,rows);if(locked.some(r=>r.deleted_at||!r.inactive_at))throw fail(409,'VERSION_CONFLICT','Dòng đã thay đổi hoặc đã được bật lại.');if(locked.some(r=>r.container_id!=null))client.purchaseFormulaValidationRequired=true;await client.query('UPDATE purchase_orders SET inactive_at=NULL,version=version+1,updated_at=now() WHERE id=ANY($1::bigint[])',[locked.map(r=>r.id)]);await audit(client,user,'reactivate',{rows:locked.map(r=>({id:String(r.id),rowKey:r.row_key,productCode:r.product_code}))});return {changed:true,value:{reactivated:locked.length}}})},

    async revision(user) {actor(user);return {revision:(await readHistoryRevision(pool)).revision}},
    async changes(user,after) {
      actor(user);const client=await pool.connect();let committed=false;
      try{
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const settings=(await client.query('SELECT source_mode,integration_enabled FROM purchase_settings WHERE id=1')).rows[0];
        const current=await readHistoryRevision(client);
        const metadata={revision:current.revision,rows:[],deletedIds:[],containers:null,regions:null,sourceMode:settings?.source_mode||null,integrationEnabled:settings?.integration_enabled===true,employeesChanged:false};
        const match=typeof after==='string'&&/^(0|[1-9]\d*):(0|[1-9]\d*)$/.exec(after);
        const cursorId=match?Number(match[1]):NaN,cursorCount=match?Number(match[2]):NaN;
        const maxId=Number(current.max_id),historyCount=Number(current.count);
        if(!match||!Number.isSafeInteger(cursorId)||!Number.isSafeInteger(cursorCount)||cursorId>maxId||cursorCount>historyCount||cursorId===maxId&&cursorCount!==historyCount||cursorId===0&&cursorCount!==0){
          metadata.reset=true;metadata.employeesChanged=true;metadata.containers=(await client.query('SELECT * FROM product_containers ORDER BY id')).rows;metadata.regions=(await client.query('SELECT id,name,color,is_active AS \"isActive\",version FROM purchase_regions ORDER BY name,id')).rows;await client.query('COMMIT');committed=true;return metadata;
        }
        const countAfterCursor=Number((await client.query('SELECT count(*)::text AS count FROM purchase_history WHERE id>$1',[cursorId])).rows[0].count);
        const countAtCursor=historyCount-countAfterCursor;
        if(countAtCursor!==cursorCount){metadata.reset=true;metadata.employeesChanged=true;await client.query('COMMIT');committed=true;return metadata}
        const changes=(await client.query(`SELECT r.row_id::text AS id
          FROM purchase_history h JOIN purchase_operation_rows r ON r.operation_id::text=h.summary->>'operationId'
          WHERE h.id>$1 GROUP BY r.row_id ORDER BY r.row_id LIMIT 501`,[cursorId])).rows;
        if(changes.length>500){metadata.reset=true;metadata.employeesChanged=true;await client.query('COMMIT');committed=true;return metadata}
        metadata.employeesChanged=(await client.query("SELECT EXISTS(SELECT 1 FROM purchase_history WHERE id>$1 AND action IN ('employee_create','employee_edit')) AS changed",[cursorId])).rows[0].changed;metadata.regionsChanged=(await client.query("SELECT EXISTS(SELECT 1 FROM purchase_history WHERE id>$1 AND action IN ('region_create','region_edit')) AS changed",[cursorId])).rows[0].changed;
        const containersChanged=(await client.query("SELECT EXISTS(SELECT 1 FROM purchase_history WHERE id>$1 AND (action LIKE 'container_%' OR action IN ('depart','arrive','import'))) AS changed",[cursorId])).rows[0].changed;
        if(containersChanged)metadata.containers=(await client.query('SELECT * FROM product_containers ORDER BY id')).rows;
        if(metadata.regionsChanged)metadata.regions=(await client.query('SELECT id,name,color,is_active AS \"isActive\",version FROM purchase_regions ORDER BY name,id')).rows;
        if(changes.length){
          const ids=changes.map(row=>row.id);
          metadata.rows=(await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.deleted_at IS NULL AND p.inactive_at IS NULL AND p.id=ANY($1::bigint[]) ORDER BY p.id`,[ids])).rows.map(jsRow);
          const active=new Set(metadata.rows.map(row=>row.id));metadata.deletedIds=ids.filter(id=>!active.has(id));
        }
        metadata.reset=false;await client.query('COMMIT');committed=true;return metadata;
      }catch(error){if(!committed)await client.query('ROLLBACK').catch(()=>{});throw error}finally{client.release()}
    },
    async list(user,options={}) {actor(user);const client=await pool.connect();try{
      const revision=(await readHistoryRevision(client)).revision;
      const needsContainerSummary=options.page!=null&&(cachedContainerSummaryRevision!==revision||!cachedContainerSummaries);
      let summaryPromise=needsContainerSummary&&containerSummaryInFlight?.revision===revision?containerSummaryInFlight.promise:null;
      // Run the aggregate alongside page reads only when the pool already has an idle connection.
      // Under load, defer until page selection completes and use this request's checked-out client.
      if(needsContainerSummary&&!summaryPromise&&Number(pool.idleCount)>0)summaryPromise=requestContainerSummary(revision,pool);
      const metadata=(await client.query(`SELECT
        (SELECT row_to_json(s) FROM purchase_settings s WHERE s.id=1) AS settings,
        COALESCE((SELECT json_agg(c ORDER BY c.id) FROM product_containers c),'[]'::json) AS containers,
        COALESCE((SELECT json_agg(json_build_object('id',r.id,'name',r.name,'color',r.color,'isActive',r.is_active,'version',r.version) ORDER BY r.name,r.id) FROM purchase_regions r),'[]'::json) AS regions,
        COALESCE((SELECT json_agg(json_build_object('regionId',w.region_id,'freightMode',w.freight_mode,'freight',w.freight,'freightFormula',w.freight_formula,'freightBase',w.freight_base,'freightCapacity',w.freight_capacity,'assumedM3',w.assumed_m3,'containerFxRate',w.container_fx_rate,'version',w.version) ORDER BY w.region_id) FROM purchase_waiting_configs w),'[]'::json) AS configs`)).rows[0];
      const {settings,containers,regions,configs}=metadata,source=settings?.source_mode;
      const savedWaitingConfigs=Object.fromEntries(configs.map(config=>[String(config.regionId),config])),waitingConfigs=Object.fromEntries(regions.map(region=>[String(region.id),savedWaitingConfigs[String(region.id)]||{regionId:String(region.id),...defaultWaitingConfig}])),waitingContainerRows=waitingContainerConfigs(regions,waitingConfigs);
      const waitingConfig={freightMode:settings.waiting_freight_mode,freight:settings.waiting_freight,freightFormula:settings.waiting_freight_formula,freightBase:settings.waiting_freight_base,freightCapacity:settings.waiting_freight_capacity,assumedM3:settings.waiting_assumed_m3,assumed_m3:settings.waiting_assumed_m3,containerFxRate:settings.waiting_container_fx_rate,container_fx_rate:settings.waiting_container_fx_rate,version:settings.waiting_version};
      if(options.page!=null){
        let page=Math.max(1,Math.min(100000,Number.parseInt(options.page,10)||1));const pageSize=Math.max(10,Math.min(200,Number.parseInt(options.pageSize,10)||50)),filter=pagedOrderFilter(options,user),whereValues=[...filter.values],where=filter.where;
        const countJoins=options.flag==='diff'?' LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code))':'';
        const cacheCount=!countJoins,countKey=JSON.stringify([revision,where,whereValues]);let total=cacheCount?pagedCountCache.get(countKey):null;
        if(total==null){total=Number((await client.query('SELECT count(*)::text AS count FROM purchase_orders p'+countJoins+' WHERE '+where,whereValues)).rows[0].count);if(cacheCount){pagedCountCache.set(countKey,total);if(pagedCountCache.size>256)pagedCountCache.delete(pagedCountCache.keys().next().value)}}
        else{pagedCountCache.delete(countKey);pagedCountCache.set(countKey,total)}
        page=Math.min(page,Math.max(1,Math.ceil(total/pageSize)));
        const offset=(page-1)*pageSize,limitParam='$'+(whereValues.length+1),offsetParam='$'+(whereValues.length+2),pageSql=filter.clientSort?'':` LIMIT ${limitParam} OFFSET ${offsetParam}`,pageArgs=filter.clientSort?whereValues:[...whereValues,pageSize,offset];
        const suppliedKnownIds=Array.isArray(options.knownIds)?options.knownIds:String(options.knownIds||'').split(',');
        const knownIds=suppliedKnownIds.length?[...new Set(suppliedKnownIds.map(String).filter(id=>/^[1-9]\d*$/.test(id)))].slice(0,200):null;
        let activeRows,windowIds;
        if(knownIds&&!filter.clientSort){
          const measureSortKeys=new Set(['literWarehouse','m3Warehouse','literDiff','gramWarehouse','gramDiff']),sorts=typeof options.colSort==='string'?(()=>{try{return JSON.parse(options.colSort)}catch{return []}})():options.colSort,needsMeasureJoin=options.flag==='diff'||Array.isArray(sorts)&&sorts.some(sort=>measureSortKeys.has(sort?.key)),pageJoins=needsMeasureJoin?' LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code))':'';
          const selected=(await client.query(`SELECT p.id::text AS id FROM purchase_orders p${pageJoins} WHERE ${where} ORDER BY ${filter.order}${pageSql}`,pageArgs)).rows;
          windowIds=selected.map(row=>String(row.id));
          const missingIds=windowIds.filter(id=>!knownIds.includes(id));
          const missingRows=missingIds.length?await readRows(client,false,missingIds):[];
          const byId=new Map(missingRows.map(row=>[String(row.id),row]));
          activeRows=windowIds.map(id=>byId.get(id)).filter(Boolean);
        }else{
          activeRows=(await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) LEFT JOIN product_containers pc ON pc.id=p.container_id WHERE ${where} ORDER BY ${filter.order}${pageSql}`,pageArgs)).rows.map(jsRow);
        }
        const extraIds=[...new Set((Array.isArray(options.includeIds)?options.includeIds:String(options.includeIds||'').split(',')).map(String).filter(id=>/^\d+$/.test(id)))].filter(id=>!activeRows.some(row=>String(row.id)===id)).slice(0,1000);
        const supplementalRows=extraIds.length?await readRows(client,false,extraIds):[];
        let summaries=cachedContainerSummaries;if(needsContainerSummary){summaryPromise=summaryPromise||requestContainerSummary(revision,client);summaries=await summaryPromise}
        return {revision,sourceMode:source,integrationEnabled:settings?.integration_enabled===true,waitingConfig,waitingConfigs,rows:withFreight(activeRows,containers,waitingContainerRows,summaries),...(windowIds?{windowIds}:{}),supplementalRows:withFreight(supplementalRows,containers,waitingContainerRows,summaries),containers,regions,containerSummaries:summaries,...(filter.clientSort?{}:{pagination:{page,pageSize,total,pages:Math.max(1,Math.ceil(total/pageSize))}})};
      }
      return {revision,sourceMode:source,integrationEnabled:settings?.integration_enabled===true,waitingConfig,waitingConfigs,rows:withFreight(await readRows(client),containers,waitingContainerRows),containers,regions};
    }finally{client.release()}},
    async updateWaitingConfig(user,{regionId,version,changes={}}){return transaction(user,async client=>{
      if(!/^\d+$/.test(String(regionId??'')))throw fail(400,'REGION_INVALID','Chọn vùng Chờ xếp hợp lệ.');
      if(!Number.isSafeInteger(Number(version))||Number(version)<1)throw fail(400,'VERSION_REQUIRED','Cần phiên bản cấu hình đang xem.');
      if(!changes||typeof changes!=='object'||Array.isArray(changes)||Object.keys(changes).some(key=>!['freight','freightMode','freightFormula','freightBase','freightCapacity','assumedM3','containerFxRate'].includes(key)))throw fail(400,'FIELD_NOT_WRITABLE','Trường cấu hình không được sửa.');
      const region=(await client.query('SELECT id FROM purchase_regions WHERE id=$1 FOR UPDATE',[String(regionId)])).rows[0];
      if(!region)throw fail(404,'REGION_NOT_FOUND','Không tìm thấy vùng Chờ xếp.');
      await client.query('INSERT INTO purchase_waiting_configs(region_id) VALUES($1) ON CONFLICT(region_id) DO NOTHING',[String(regionId)]);
      const current=(await client.query('SELECT freight,freight_mode,freight_formula,freight_base,freight_capacity,assumed_m3,container_fx_rate,version FROM purchase_waiting_configs WHERE region_id=$1 FOR UPDATE',[String(regionId)])).rows[0];
      if(Number(current.version)!==Number(version))throw fail(409,'VERSION_CONFLICT','Cấu hình Chờ xếp đã thay đổi. Tải lại bảng rồi thử lại.');
      const fields={freight:'freight',freightMode:'freight_mode',freightFormula:'freight_formula',freightBase:'freight_base',freightCapacity:'freight_capacity',assumedM3:'assumed_m3',containerFxRate:'container_fx_rate'},next={...current,...Object.fromEntries(Object.entries(changes).map(([key,value])=>[fields[key],value]))};
      if(next.freight_mode==='manual'&&next.freight!=null&&(!Number.isFinite(Number(next.freight))||Number(next.freight)<0))throw fail(400,'VALIDATION_ERROR','Cước cont không hợp lệ.');
      if(next.assumed_m3!=null&&calculations.positive(next.assumed_m3)==null||next.container_fx_rate!=null&&calculations.positive(next.container_fx_rate)==null)throw fail(400,'VALIDATION_ERROR','Tổng m³ giả định và tỉ giá phải lớn hơn 0 hoặc để trống.');
      if(!['manual','formula'].includes(next.freight_mode)||calculations.number(next.freight_base)==null||Number(next.freight_base)<0||calculations.positive(next.freight_capacity)==null||next.freight_formula!=null&&(typeof next.freight_formula!=='string'||next.freight_formula.length>512))throw fail(400,'VALIDATION_ERROR','Cấu hình cước Chờ xếp không hợp lệ.');
      if(next.freight_formula!=null){const volume=Number((await client.query('SELECT COALESCE(sum(carton_count*m3_per_carton),0)::numeric AS volume FROM purchase_orders WHERE container_id IS NULL AND region_id=$1 AND deleted_at IS NULL AND inactive_at IS NULL',[String(regionId)])).rows[0].volume)||0,probe=volume||1,denominator=calculations.positive(next.assumed_m3)||probe,result=typeof next.freight_formula==='string'&&next.freight_formula.trim().startsWith('=')?calculations.evaluateFormula(next.freight_formula,{M3_CONT:probe,M3_XE:denominator,D2:probe}):NaN;if(!Number.isFinite(result))throw fail(400,'VALIDATION_ERROR','Công thức cước Chờ xếp phải bắt đầu bằng = và chỉ dùng phép tính, biến, hàm được hỗ trợ.');}
      client.purchaseProjectionRequired=false;client.purchaseContainersChanged=false;
      const saved=(await client.query('UPDATE purchase_waiting_configs SET freight=$1,freight_mode=$2,freight_formula=$3,freight_base=$4,freight_capacity=$5,assumed_m3=$6,container_fx_rate=$7,version=version+1,updated_at=now() WHERE region_id=$8 AND version=$9 RETURNING region_id AS "regionId",freight,freight_mode AS "freightMode",freight_formula AS "freightFormula",freight_base AS "freightBase",freight_capacity AS "freightCapacity",assumed_m3 AS "assumedM3",container_fx_rate AS "containerFxRate",version',[next.freight,next.freight_mode,next.freight_formula,next.freight_base,next.freight_capacity,next.assumed_m3,next.container_fx_rate,String(regionId),version])).rows[0];
      if(!saved)throw fail(409,'VERSION_CONFLICT','Cấu hình Chờ xếp đã thay đổi.');
      await audit(client,user,'waiting_config_edit',{regionId:String(regionId),changes});return {changed:true,value:saved};
    })},
    async importSnapshot(user) {actor(user);const client=await pool.connect();try{await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const settings=(await client.query('SELECT source_mode FROM purchase_settings WHERE id=1')).rows[0];if(settings?.source_mode!=='web')throw fail(503,'PURCHASE_SOURCE_NOT_ACTIVE','Thu mua chưa chuyển nguồn sang web.');const revision=(await readHistoryRevision(client)).revision,rows=await readRows(client),regions=(await client.query('SELECT id,name,is_active AS "isActive" FROM purchase_regions ORDER BY name,id')).rows,containers=(await client.query('SELECT * FROM product_containers')).rows,configs=(await client.query('SELECT region_id AS "regionId",freight_mode AS "freightMode",freight,freight_formula AS "freightFormula",freight_base AS "freightBase",freight_capacity AS "freightCapacity",assumed_m3 AS "assumedM3",container_fx_rate AS "containerFxRate",version FROM purchase_waiting_configs')).rows,waitingMap=Object.fromEntries(configs.map(config=>[String(config.regionId),config])),waitingRows=waitingContainerConfigs(regions,waitingMap),regionNames=new Map(regions.map(region=>[String(region.id),region.name])),containerMap=new Map(containers.map(container=>[String(container.id),container])),waitingByRegion=new Map(waitingRows.map(container=>[String(container.region_id??''),container])),withCosts=withFreight(rows,containers,waitingRows);for(let i=0;i<rows.length;i++){const row=withCosts[i],container=row.contId==null?waitingByRegion.get(String(row.regionId??'')):containerMap.get(String(row.contId));Object.assign(row,{regionName:regionNames.get(String(row.regionId??''))||'',container:container?.name||'CONT CHỜ XẾP',status:container?.status||0,containerFxRate:container?.container_fx_rate??container?.containerFxRate??null,...calculations.row(row,row.freightAmount,container?.container_fx_rate??container?.containerFxRate)})}await client.query('COMMIT');return {revision,rows:withCosts,regions}}catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}finally{client.release()}},
    async containerImportSnapshot(user,containerId){actor(user);if(!/^[1-9]\d*$/.test(String(containerId||'')))throw fail(400,'CONTAINER_ID_INVALID','Mã cont không hợp lệ.');const snapshot=await this.importSnapshot(user),container=(await pool.query('SELECT id,name FROM product_containers WHERE id=$1 AND deleted_at IS NULL AND inactive_at IS NULL',[String(containerId)])).rows[0];if(!container)throw fail(404,'CONTAINER_NOT_FOUND','Không tìm thấy cont đang hoạt động.');const rows=snapshot.rows.filter(row=>String(row.contId??'')===String(container.id));if(!rows.length)throw fail(404,'CONTAINER_EMPTY','Cont này chưa có dòng để xuất.');return {...snapshot,rows,scope:{type:'container',containerId:String(container.id),containerName:container.name},containerName:container.name}},
    async exportImportSnapshot(user,{rowIds=null,selectedColumns=null}={}){actor(user);const available=workbook.importColumns(columns).map(column=>column.k),required=workbook.snapshotRequiredColumns(columns),chosen=selectedColumns==null?available:[...new Set(Array.isArray(selectedColumns)?selectedColumns:[])];if(chosen.some(key=>!available.includes(key))||required.some(key=>!chosen.includes(key)))throw fail(400,'SNAPSHOT_COLUMNS_INVALID','Thiếu cột bắt buộc hoặc có cột không hợp lệ.');const snapshot=await this.importSnapshot(user);let rows=snapshot.rows,scope=null;if(rowIds!=null){if(!Array.isArray(rowIds)||!rowIds.length||rowIds.length>10000||rowIds.some(id=>!/^[1-9]\d*$/.test(String(id)))||new Set(rowIds.map(String)).size!==rowIds.length)throw fail(400,'SNAPSHOT_ROWS_INVALID','Chọn từ 1 đến 10.000 dòng hợp lệ.');const byId=new Map(rows.map(row=>[String(row.id),row]));rows=rowIds.map(id=>byId.get(String(id))).filter(Boolean);if(rows.length!==rowIds.length)throw fail(409,'IMPORT_ROWS_STALE','Một số dòng đã thay đổi hoặc không còn hoạt động. Tải lại dữ liệu rồi chọn lại.');scope={type:'rows'}}return {...snapshot,rows,scope,selectedColumns:chosen}},
    async newCodesTemplate(user){actor(user);return {regions:(await pool.query('SELECT id,name,color FROM purchase_regions WHERE is_active=true ORDER BY name,id')).rows}},
    async previewNewCodeImport(user,{buffer}) {return transaction(user,async client=>{const parsed=workbook.parseWorkbook(workbook.read(buffer),columns,'Mã mới',{allowContainer:true}),sourceRows=parsed.rows;if(sourceRows.length>MAX_NEW_CODE_IMPORT_ROWS)throw fail(400,'NEW_CODES_LIMIT',`Mỗi file chỉ được thêm tối đa ${MAX_NEW_CODE_IMPORT_ROWS.toLocaleString('vi-VN')} dòng mới.`);if(parsed.fields.includes('rowKey'))throw fail(400,'NEW_CODES_ROW_KEY','Mẫu thêm mã mới không nhận cột Mã dòng.');const plan=await prepareNewCodePlan(client,sourceRows),token=randomUUID();await client.query('INSERT INTO purchase_import_previews(token,actor_id,payload) VALUES($1,$2,$3)',[token,actor(user).id,JSON.stringify(plan)]);return {changed:false,value:{token,valid:plan.valid,counts:plan.counts,rows:plan.rows,masterData:plan.masterData}}})},
    async commitNewCodeImport(user,token) {
      return transaction(user,async client=>{
        const saved=(await client.query('SELECT *,expires_at>now() AS live FROM purchase_import_previews WHERE token=$1 AND actor_id=$2 FOR UPDATE',[token,actor(user).id])).rows[0];
        if(!saved)throw fail(404,'PREVIEW_NOT_FOUND','Không có bản xem trước.');
        if(saved.payload?.kind!=='new_codes')throw fail(400,'IMPORT_KIND_INVALID','Bản xem trước này không phải file thêm mã mới.');
        if(saved.result)return {changed:false,value:saved.result};
        if(!saved.live)throw fail(410,'PREVIEW_EXPIRED','Bản xem trước đã hết hạn.');
        const plan=await prepareNewCodePlan(client,saved.payload.sourceRows||[]);
        if(!plan.valid)throw fail(409,'NEW_CODES_CHANGED','Danh sách mã, vùng hoặc cont đã thay đổi. Không thêm mã nào; tải lại file để xem trước lần nữa.',{rows:plan.rows.filter(row=>row.errors.length)});
        if(plan.rows.length)client.purchaseForceSummaryInvalidation=true;
        const regionIds=new Map(),containerIds=new Map(),containerRegionIds=new Map();
        for(const region of plan.masterData?.regions||[]){
          const row=(await client.query('INSERT INTO purchase_regions(name,name_key,color,is_active) VALUES($1,$2,$3,true) RETURNING id',[region.name,normalizeName(region.name),'#2563EB'])).rows[0];
          regionIds.set(region.key,String(row.id));await audit(client,user,'region_create',{after:{id:String(row.id),name:region.name,source:'purchase_import'}});
        }
        for(const container of plan.masterData?.containers||[]){
          let regionId=container.regionKey?regionIds.get(container.regionKey):container.regionId??null;
          if(regionId==null)regionId=await ensureAaRegion(client);
          const row=(await client.query('INSERT INTO product_containers(name,name_key,region_id) VALUES($1,$2,$3) RETURNING id',[container.name,normalizeName(container.name),regionId])).rows[0];
          containerIds.set(container.key,String(row.id));containerRegionIds.set(String(row.id),String(regionId));client.purchaseContainersChanged=true;
          await audit(client,user,'container_create',{id:String(row.id),name:container.name,regionId:String(regionId),source:'purchase_import'});
        }
        const materialize=value=>{const text=String(value??'');if(text.startsWith('@new-region:'))return regionIds.get(text.slice('@new-region:'.length))??null;if(text.startsWith('@new-container:'))return containerIds.get(text.slice('@new-container:'.length))??null;return value==null?null:String(value)};
        const employeeRows=(await client.query('SELECT id,name FROM purchase_employees WHERE is_active=true')).rows,employeeIds=new Map(employeeRows.map(row=>[String(row.name).trim().toLocaleLowerCase('vi'),String(row.id)]));
        const needsAa=plan.rows.some(row=>!row.values?.regionId&&!row.values?.contId),defaultRegionId=needsAa?await ensureAaRegion(client):null,keys=await allocateKeys(client,plan.rows.length);
        const records=plan.rows.map((row,index)=>{
          const values=row.values||{},containerId=materialize(values.contId),containerRegion=containerRegionIds.get(String(containerId)),regionId=containerRegion||materialize(values.regionId)||defaultRegionId;
          const record={row_key:keys[index],root_key:keys[index],container_id:containerId,region_id:regionId,measurement_overrides:Object.fromEntries(overrideColumns.filter(column=>values[column.k]!=null&&values[column.k]!=='').map(column=>[column.k,values[column.k]]))};
          writable.forEach(column=>{record[snake(column.k)]=column.k==='buyerEmployeeId'?employeeIds.get(String(values.buyer??'').trim().toLocaleLowerCase('vi'))??null:values[column.k]??(column.k==='productName'?'':null)});return record;
        });
        const inserted=await insertMany(client,records),rows=(await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.id=ANY($1::bigint[]) ORDER BY p.id`,[inserted.map(row=>row.id)])).rows.map(jsRow),result={count:rows.length,createdKeys:rows.map(row=>row.rowKey),rows};
        await audit(client,user,'import_new_codes',{rows:rows.map(row=>({rowKey:row.rowKey,productCode:row.productCode,containerId:row.contId,regionId:row.regionId}))});
        await client.query('UPDATE purchase_import_previews SET result=$2 WHERE token=$1',[token,JSON.stringify(result)]);return {changed:rows.length>0,value:result};
      });
    },    async latest(user,code) {actor(user);if(!String(code||'').trim())throw fail(400,'CODE_REQUIRED','Nhập Mã SP.');const result=await pool.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.deleted_at IS NULL AND p.inactive_at IS NULL AND lower(btrim(p.product_code))=lower(btrim($1)) ORDER BY regexp_replace(p.listed_at, '^.* [+] ', '') DESC NULLS LAST,p.id DESC LIMIT 1`,[String(code).trim()]);return result.rows[0]?jsRow(result.rows[0]):null},
    async latestMany(user,codes) {actor(user);if(!Array.isArray(codes)||codes.length>500||codes.some(code=>typeof code!=='string'||code.length>200))throw fail(400,'CODES_INVALID','Danh sách mã SP không hợp lệ.');const normalized=[...new Set(codes.map(code=>code.trim().toLocaleLowerCase('vi')).filter(Boolean))];if(!normalized.length)return [];return (await pool.query(`SELECT DISTINCT ON (lower(btrim(p.product_code))) ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.deleted_at IS NULL AND p.inactive_at IS NULL AND lower(btrim(p.product_code))=ANY($1::text[]) ORDER BY lower(btrim(p.product_code)),regexp_replace(p.listed_at, '^.* [+] ', '') DESC NULLS LAST,p.id DESC`,[normalized])).rows.map(jsRow)},
    // nextval khong quay lui khi rollback, nen dat cho lam thung day so — dung quy tac khong tai su dung khoa.

    reserveKey,
    async createMany(user,{rows,containerId=null}) {return transaction(user,async client=>{
      if(!Array.isArray(rows)||!rows.length||rows.length>500)throw fail(400,'BULK_CREATE_INVALID','Thêm từ 1 đến 500 mã mỗi lần.');
      const normalized=rows.map((input,index)=>{if(!input||typeof input!=='object'||Array.isArray(input))throw fail(400,'BULK_CREATE_INVALID',`Dòng ${index+1} không hợp lệ.`);if(Object.keys(input).some(k=>k!=='regionId'&&!writable.some(c=>c.k===k)))throw fail(400,'FIELD_NOT_WRITABLE',`Dòng ${index+1} có trường không được sửa.`);return Object.fromEntries(Object.entries(input).filter(([k])=>k==='regionId'||writable.some(c=>c.k===k)))});
      const employeeNames=[...new Set(normalized.map(row=>String(row.buyer??'').trim()).filter(Boolean))],activeEmployees=employeeNames.length?(await client.query('SELECT name FROM purchase_employees WHERE is_active AND lower(btrim(name))=ANY($1::text[])',[employeeNames.map(employeeKey)])).rows:[],activeByKey=new Map(activeEmployees.map(employee=>[employeeKey(employee.name),employee.name])),unlisted=normalized.filter(row=>row.buyer&& !activeByKey.has(employeeKey(row.buyer))),priorBuyers=await latestBuyersByCode(client,unlisted.map(row=>row.productCode));
      for(const row of normalized){const name=String(row.buyer??'').trim();if(!name)continue;const active=activeByKey.get(employeeKey(name));if(active){row.buyer=active;continue}const prior=priorBuyers.get(String(row.productCode??'').trim().normalize('NFC').toLocaleLowerCase('vi'));if(!prior||employeeKey(prior)!==employeeKey(name))throw fail(400,'EMPLOYEE_INVALID',`Nhân viên “${name}” chưa có trong danh mục Thu mua.`);row.buyer=name}
      const plans=normalized.map((row,index)=>{const {regionId,...values}=row,plan=prepareRows([{...values,rowKey:undefined}],[],{allowSparseCreates:true});if(!plan.valid)throw fail(400,'VALIDATION_ERROR',`Dòng ${index+1}: ${plan.rows[0].errors.join(' ')}`,{rows:[{index:index+1,errors:plan.rows[0].errors}]});return plan.rows[0]});
      const targetId=containerId==null||containerId===''?null:String(containerId);if(targetId&&!/^\d+$/.test(targetId))throw fail(400,'CONTAINER_INVALID','Chọn cont hợp lệ.');const target=await getAssignableContainer(client,targetId);
      const requestedRegions=targetId==null?[...new Set(normalized.map(row=>row.regionId).filter(id=>id!=null&&id!=='').map(String))]:[];
      if(requestedRegions.some(id=>!/^\d+$/.test(id)))throw fail(400,'REGION_INVALID','Chọn vùng hợp lệ.');
      const activeRegions=new Set(requestedRegions.length?(await client.query('SELECT id::text AS id FROM purchase_regions WHERE id=ANY($1::bigint[]) AND is_active=true',[requestedRegions])).rows.map(row=>row.id):[]);
      if(requestedRegions.some(id=>!activeRegions.has(id)))throw fail(400,'REGION_INVALID','Vùng không còn hoạt động.');
      const defaultRegionId=targetId==null&&normalized.some(row=>!row.regionId)?await ensureAaRegion(client):null,keys=await allocateKeys(client,normalized.length),records=normalized.map((row,index)=>{const record={row_key:keys[index],root_key:keys[index],container_id:targetId,region_id:targetId==null?(row.regionId||defaultRegionId):target.region_id};writable.forEach(column=>{const value=column.k==='buyerEmployeeId'?row.buyerEmployeeId:plans[index].values[column.k];record[snake(column.k)]=value??(column.k==='productName'?'':null)});return record});
      // Insert in reverse so the newest-first table view matches paste order while row codes stay assigned top-to-bottom.
      const inserted=await insertMany(client,records.slice().reverse()),saved=(await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.id=ANY($1::bigint[]) ORDER BY array_position($2::text[],p.row_key)`,[inserted.map(row=>row.id),keys])).rows.map(jsRow);
      await audit(client,user,'bulk_create',{rows:saved.map(row=>({rowKey:row.rowKey,productCode:row.productCode}))});return {changed:true,value:{rows:saved,count:saved.length}};
    })},
    releaseKey,
    async create(user,input) {return transaction(user,async client=>{const normal=Object.fromEntries(Object.entries(input).filter(([k])=>writable.some(c=>c.k===k)));await resolveEmployeeForNewCode(client,normal,normal.productCode);const plan=prepareRows([{...normal,rowKey:undefined}],[],{});if(!plan.valid)throw fail(400,'VALIDATION_ERROR','Dữ liệu chưa hợp lệ.',{rows:plan.rows});if(Object.keys(input).some(k=>!columns.some(c=>c.k===k)&&!['rowKey','contId','reservationId','regionId'].includes(k)))throw fail(400,'FIELD_NOT_WRITABLE','Trường không được sửa.');const regionId=input.regionId==null||input.regionId===''?await ensureAaRegion(client):String(input.regionId);if(regionId&&!/^\d+$/.test(regionId))throw fail(400,'REGION_INVALID','Chọn vùng hợp lệ.');if(regionId&&!(await client.query('SELECT 1 FROM purchase_regions WHERE id=$1 AND is_active=true',[regionId])).rowCount)throw fail(400,'REGION_INVALID','Vùng không còn hoạt động.');const key=await claimKey(client,actor(user).id,input.rowKey,input.reservationId),data={...plan.rows[0].values,buyerEmployeeId:input.buyerEmployeeId??null};const row={row_key:key,root_key:key,container_id:null,region_id:regionId};writable.forEach(c=>row[snake(c.k)]=data[c.k]??null);let created=(await insertMany(client,[row]))[0];if(overrideColumns.some(c=>Object.hasOwn(input,c.k))){const measured=await readPurchaseRow(client,created.id),override=measurementOverridePlan(jsRow(measured),input);if(override.diff.length)created=await patchRow(client,measured,{measurement_overrides:JSON.stringify(override.values)})}await audit(client,user,'create',{row:jsRow(created)});return {changed:true,value:jsRow(created)}})},
    async update(user,id,{version,before={},changes={}}) {return transaction(user,async client=>{const raw=await readPurchaseRow(client,id,true);if(!raw||raw.deleted_at||raw.inactive_at)throw fail(404,'ROW_NOT_FOUND','Không có dòng hàng.');const current=jsRow(raw);for(const key of Object.keys(changes)){if(key!=='contId'&&key!=='regionId'&&!writable.some(c=>c.k===key)&&!overrideByKey.has(key))throw fail(400,'FIELD_NOT_WRITABLE','Trường không được sửa.');if(Number(raw.version)!==Number(version)&&(!Object.hasOwn(before,key)||String(current[key]??'')!==String(before[key]??'')))throw fail(409,'VERSION_CONFLICT','Ô đã được người khác sửa.')}

      const result=await editPlanFields(client,raw,changes);if(!result.diff.length)return {changed:false,value:current};await audit(client,user,'edit',{rowKey:current.rowKey,changes:result.diff});return {changed:true,value:jsRow(await readPurchaseRow(client,id))}})},
    async createContainer(user,input) {return transaction(user,async client=>{const name=String(input.name||'').trim(),assumedM3=calculations.positive(input.assumedM3),regionId=input.regionId==null||input.regionId===''?null:String(input.regionId);if(regionId&&!/^\d+$/.test(regionId))throw fail(400,'REGION_INVALID','Chọn vùng hợp lệ.');if(regionId&&(!(await client.query('SELECT 1 FROM purchase_regions WHERE id=$1 AND is_active=true',[regionId])).rowCount))throw fail(400,'REGION_INVALID','Vùng không còn hoạt động.');if(!name||name.length>200)throw fail(400,'NAME_INVALID','Tên cont chưa hợp lệ.');if(assumedM3==null)throw fail(400,'VALIDATION_ERROR','Nhập tổng m³ giả định lớn hơn 0.');let row;try{row=(await client.query('INSERT INTO product_containers(name,name_key,assumed_m3,carrier,loader,freight_mode,region_id,truck_name) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[name,normalizeName(name),assumedM3,String(input.carrier||''),String(input.loader||''),'formula',regionId,String(input.truckName||'')])).rows[0]}catch(error){if(error.code==='23505')throw fail(409,'CONTAINER_EXISTS','Tên cont đã có.');throw error}await audit(client,user,'container_create',{id:row.id,name,assumedM3});return {changed:true,value:row}})},

    async deactivateContainer(user,{id,version}) {return transaction(user,async client=>{const row=await getContainer(client,id,version);if(!row||row.deleted_at)throw fail(404,'CONTAINER_NOT_FOUND','Không có cont đang hoạt động.');if(row.inactive_at)return {changed:false,value:row};const updated=(await client.query('UPDATE product_containers SET inactive_at=now(),version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[id])).rows[0];await audit(client,user,'container_deactivate',{containerId:String(id),name:row.name});return {changed:true,value:updated}})},
    async reactivateContainer(user,{id,version}) {return transaction(user,async client=>{const row=await getContainer(client,id,version);if(!row||row.deleted_at||!row.inactive_at)throw fail(409,'VERSION_CONFLICT','Cont đã thay đổi hoặc đã được bật lại.');const updated=(await client.query('UPDATE product_containers SET inactive_at=NULL,version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[id])).rows[0];await audit(client,user,'container_reactivate',{containerId:String(id),name:row.name});return {changed:true,value:updated}})},
    async removeContainer(user,{id,version,rows}) {return transaction(user,async client=>{
      let containers;
      if(rows!==undefined){
        if(!Array.isArray(rows)||!rows.length||rows.length>500||rows.some(r=>!r||!Number.isSafeInteger(Number(r.id))||Number(r.id)<1||!Number.isSafeInteger(Number(r.version))||Number(r.version)<1)||new Set(rows.map(r=>String(r.id))).size!==rows.length)throw fail(400,'CONTAINER_DELETE_INVALID','Chọn 1–500 cont không trùng.');
        const locked=(await client.query('SELECT * FROM product_containers WHERE id=ANY($1::bigint[]) ORDER BY id FOR UPDATE',[rows.map(r=>r.id)])).rows,byId=new Map(locked.map(row=>[String(row.id),row]));
        if(locked.length!==rows.length||rows.some(ref=>{const row=byId.get(String(ref.id));return !row||row.deleted_at||Number(row.version)!==Number(ref.version)}))throw fail(409,'VERSION_CONFLICT','Một số cont đã thay đổi. Tải lại bảng rồi thử lại.');
        containers=locked;
      }else{
        const row=await getContainer(client,id,version);if(!row)throw fail(404,'CONTAINER_NOT_FOUND','Không có cont cần xóa.');containers=[row];
      }
      const containerIds=containers.map(row=>row.id),retired=(await client.query('SELECT id,row_key,root_order_id,root_key,container_id,product_code FROM purchase_orders WHERE container_id=ANY($1::bigint[]) AND deleted_at IS NULL ORDER BY id FOR UPDATE',[containerIds])).rows;
      if(retired.length){client.purchaseFormulaValidationRequired=true;await recordRetiredKeys(client,retired);await client.query('UPDATE purchase_orders SET deleted_at=now(),version=version+1,updated_at=now() WHERE id=ANY($1::bigint[])',[retired.map(row=>row.id)]);await releaseInactiveFamilies(client,retired)}
      const deleted=(await client.query("UPDATE product_containers SET deleted_at=now(),name_key='__DELETED__:'||id::text||':'||md5(name_key),version=version+1,updated_at=now() WHERE id=ANY($1::bigint[]) RETURNING *",[containerIds])).rows;
      client.purchaseContainersChanged=true;
      await audit(client,user,'container_delete',{containers:deleted.map(row=>({containerId:String(row.id),name:row.name})),deletedRows:retired.length});
      return {changed:true,value:rows===undefined?{...deleted[0],deletedRows:retired.length}:{rows:deleted,deleted:deleted.length,deletedRows:retired.length}}
    })},
    async restoreContainer(user,{id,version}) {return transaction(user,async client=>{const row=(await client.query('SELECT * FROM product_containers WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!row?.deleted_at||Number(row.version)!==Number(version))throw fail(409,'VERSION_CONFLICT','Cont đã thay đổi hoặc đã khôi phục.');const restoredKey=normalizeName(row.name),conflict=(await client.query('SELECT id FROM product_containers WHERE name_key=$1 AND id<>$2',[restoredKey,id])).rows[0];if(conflict)throw fail(409,'CONTAINER_EXISTS','Không thể khôi phục cont vì đang có cont khác cùng tên.');const updated=(await client.query('UPDATE product_containers SET name_key=$2,deleted_at=NULL,version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[id,restoredKey])).rows[0];await audit(client,user,'container_restore',{containerId:String(id),name:row.name});return {changed:true,value:updated}})},

    async updateContainer(user,id,{version,before={},changes={},rows,rowsSnapshotComplete}) {
      return transaction(user,async client=>{
        if(!Number.isSafeInteger(Number(version))||Number(version)<1)throw fail(400,'VERSION_REQUIRED','Cần phiên bản cont đang xem.');
        if(!changes||typeof changes!=='object'||Array.isArray(changes))throw fail(400,'VALIDATION_ERROR','Thay đổi cont không hợp lệ.');
        if(!before||typeof before!=='object'||Array.isArray(before))throw fail(400,'VALIDATION_ERROR','Giá trị cont trước khi sửa không hợp lệ.');
        if(Object.hasOwn(changes,'freightFormula')&&changes.freightFormula!=null){changes.freightMode='formula';changes.freight=null}else if(Object.hasOwn(changes,'freight')&&changes.freight===null){changes.freightMode='formula';changes.freightFormula=null;changes.freightBase=202000000;changes.freightCapacity=170}else if(Object.hasOwn(changes,'freight')){changes.freightMode='manual';changes.freightFormula=null}else if(changes.freightMode==='manual')changes.freightFormula=null;
        const container=await getContainer(client,id);
        if(!container)throw fail(404,'CONTAINER_NOT_FOUND','Không có cont.');
        const fields={assumedM3:'assumed_m3',containerFxRate:'container_fx_rate',arrivalNote:'arrival_note',arrivalDate:'arrival_date',arrivalWarehouse:'arrival_warehouse',moneyMatchStatus:'money_match_status',maxTon:'max_ton',m3Min:'m3_min',m3Max:'m3_max',name:'name',carrier:'carrier',loader:'loader',nameCn:'name_cn',truckName:'truck_name',loading:'loading',regionId:'region_id',note:'note',freight:'freight',freightMode:'freight_mode',freightFormula:'freight_formula',freightBase:'freight_base',freightCapacity:'freight_capacity'};
        const numericFields=new Set(['assumedM3','containerFxRate','maxTon','m3Min','m3Max','freight','freightBase','freightCapacity']);
        const sameValue=(key,left,right)=>{if(left==null||left==='')return right==null||right==='';if(right==null||right==='')return false;if(numericFields.has(key)){const a=Number(left),b=Number(right);return Number.isFinite(a)&&Number.isFinite(b)&&a===b}return String(left)===String(right)};
        if(Number(container.version)!==Number(version)){
          const conflicts=Object.keys(changes).filter(key=>!fields[key]||!Object.hasOwn(before,key)||!sameValue(key,container[fields[key]],before[key])&&!sameValue(key,container[fields[key]],changes[key]));
          if(conflicts.length)throw fail(409,'VERSION_CONFLICT','Cont có trường bạn đang sửa đã được người khác thay đổi.',{conflicts});
        }
        changes=Object.fromEntries(Object.entries(changes).filter(([key,value])=>!fields[key]||!sameValue(key,container[fields[key]],value)));
        if(!Object.keys(changes).length)return {changed:false,value:container};
        if(Object.hasOwn(changes,'freightFormula')&&changes.freightFormula!=null){
          const formula=changes.freightFormula;
          const volume=(await client.query('SELECT COALESCE(sum(carton_count*m3_per_carton),0)::numeric AS volume FROM purchase_orders WHERE container_id=$1 AND deleted_at IS NULL AND inactive_at IS NULL',[id])).rows[0].volume;
          const actual=Number(volume)||0,probe=actual||1,assumed=calculations.positive(changes.assumedM3??container.assumed_m3),denominator=assumed??probe,result=typeof formula==='string'&&formula.trim().startsWith('=')&&formula.length<=512?calculations.evaluateFormula(formula,{M3_CONT:probe,M3_XE:denominator,D2:probe}):NaN;
          if(!Number.isFinite(result))throw fail(400,'VALIDATION_ERROR','Công thức cước phải bắt đầu bằng = và chỉ dùng phép tính, biến và hàm được hỗ trợ.');
        }
        const entries=[];
        for(const [key,value] of Object.entries(changes)){
          if(!fields[key])throw fail(400,'FIELD_NOT_WRITABLE','Trường cont không được sửa.');
          if(key==='freightMode'&&!['manual','formula'].includes(value))throw fail(400,'VALIDATION_ERROR','Chọn chế độ cước hợp lệ.');
          if(key==='freightFormula'&&(value!==null&&(typeof value!=='string'||value.length>512)))throw fail(400,'VALIDATION_ERROR','Công thức cước tối đa 512 ký tự.');
          if(key==='assumedM3'&&value!=null&&value!==''&&calculations.positive(value)==null)throw fail(400,'VALIDATION_ERROR','Tổng m³ giả định phải lớn hơn 0 hoặc để trống.');
          if(key==='containerFxRate'&&value!=null&&value!==''&&calculations.positive(value)==null)throw fail(400,'VALIDATION_ERROR','Tỉ giá cont phải lớn hơn 0 hoặc để trống.');
          if(key==='moneyMatchStatus'&&value!=null&&!['matched','unmatched'].includes(value))throw fail(400,'VALIDATION_ERROR','Chọn trạng thái khớp tiền hợp lệ.');
          if(['freightBase','freightCapacity'].includes(key)&&(calculations.number(value)==null||Number(value)<0||key==='freightCapacity'&&Number(value)<=0||value===''||value==null))throw fail(400,'VALIDATION_ERROR','Tiền chuẩn không âm và m³ chuẩn phải lớn hơn 0.');
          if(key==='freight'&&value!==null&&(!Number.isFinite(Number(value))||Number(value)<0))throw fail(400,'VALIDATION_ERROR','Cước cont không hợp lệ.');
          if(key==='regionId'&&value!=null&&value!==''&&!/^\d+$/.test(String(value)))throw fail(400,'REGION_INVALID','Chọn vùng hợp lệ.');if(key==='regionId'&&value!=null&&value!==''&&!(await client.query('SELECT 1 FROM purchase_regions WHERE id=$1 AND is_active=true',[value])).rowCount)throw fail(400,'REGION_INVALID','Vùng không còn hoạt động.');if(key==='note'&&(typeof value!=='string'||value.length>10000))throw fail(400,'VALIDATION_ERROR','Ghi chú tối đa 10.000 ký tự.');if(key==='name'&&(!String(value||'').trim()||String(value).length>200))throw fail(400,'VALIDATION_ERROR','Tên cont không hợp lệ.');
          if(['maxTon','m3Min','m3Max'].includes(key)&&(value==null||value===''||calculations.number(value)==null||Number(value)<0||key==='maxTon'&&Number(value)<=0))throw fail(400,'VALIDATION_ERROR','Sức chứa cont không hợp lệ.');
          if(['name','carrier','loader','nameCn','truckName','loading','arrivalNote','arrivalWarehouse'].includes(key)&&typeof value!=='string')throw fail(400,'VALIDATION_ERROR','Thông tin cont không hợp lệ.');
          if(['arrivalNote','arrivalDate'].includes(key)&&value!=null&&value!==''&&(typeof value!=='string'||value.length>500))throw fail(400,'VALIDATION_ERROR','Ngày cont tối đa 500 ký tự.');
          entries.push([fields[key],key==='arrivalDate'?(value||null):key==='arrivalNote'?(value??''):key==='name'?value.trim():['assumedM3','containerFxRate'].includes(key)?(value==null||value===''?null:calculations.positive(value)):value]);if(key==='name')entries.push(['name_key',normalizeName(value)]);
        }
        client.purchaseProjectionRequired=Object.keys(changes).some(key=>containerProjectionFields.has(key));
        client.purchaseFormulaValidationRequired=Object.keys(changes).some(key=>['assumedM3','freight','freightMode','freightFormula','freightBase','freightCapacity'].includes(key));
        if(Number(changes.m3Max??container.m3_max)<Number(changes.m3Min??container.m3_min))throw fail(400,'VALIDATION_ERROR','m³ tối đa phải lớn hơn hoặc bằng tối thiểu.');
        if(!entries.length)return {changed:false,value:container};
        const shared=Object.hasOwn(changes,'arrivalNote')||Object.hasOwn(changes,'arrivalDate'),details=[];
        let actual=[];
        if(shared||Object.hasOwn(changes,'regionId')){
          actual=(await client.query('SELECT * FROM purchase_orders WHERE deleted_at IS NULL AND inactive_at IS NULL AND container_id=$1 ORDER BY id FOR UPDATE',[id])).rows;
        }
        if(shared){
          // A paginated purchase list cannot send every row version. In that
          // case, intentionally apply the container-level date/note to the
          // current locked membership; the SQL below only updates these
          // columns, so concurrent edits to other row fields are preserved.
          if(!Array.isArray(rows)){
            if(rowsSnapshotComplete!==false)throw fail(409,'VERSION_CONFLICT','Danh sách hoặc phiên bản dòng trong cont đã thay đổi.');
          }else if(rows.length!==actual.length||rows.some(r=>!r||!Number.isSafeInteger(Number(r.version))||Number(r.version)<1)||new Set(rows.map(r=>String(r.id))).size!==actual.length||actual.some(r=>!rows.some(x=>String(x.id)===String(r.id)&&Number(x.version)===Number(r.version))))throw fail(409,'VERSION_CONFLICT','Danh sách hoặc phiên bản dòng trong cont đã thay đổi.');
          const patch={};if(Object.hasOwn(changes,'arrivalNote'))patch.eta_note=entries.find(([key])=>key==='arrival_note')[1]||null;if(Object.hasOwn(changes,'arrivalDate'))patch.arrived_note=entries.find(([key])=>key==='arrival_date')[1]||null;
          const updated=(await client.query(`UPDATE purchase_orders SET ${Object.keys(patch).map((key,index)=>`${key}=$${index+2}`).join(',')},version=version+1,updated_at=now() WHERE id=ANY($1::bigint[]) RETURNING *`,[actual.map(row=>row.id),...Object.values(patch)])).rows,byId=new Map(updated.map(row=>[String(row.id),row]));
          for(const raw of actual){const after=byId.get(String(raw.id));details.push({before:jsRow(raw),after:jsRow({...raw,...after})})}
        }
        let regionRows=[];
        if(Object.hasOwn(changes,'regionId')){
          const regionId=changes.regionId==null||changes.regionId===''?null:String(changes.regionId);
          regionRows=actual.filter(row=>String(row.region_id??'')!==String(regionId??''));
          if(regionRows.length){
            const updated=(await client.query('UPDATE purchase_orders SET region_id=$2,version=version+1,updated_at=now() WHERE id=ANY($1::bigint[]) RETURNING id,version,region_id',[regionRows.map(row=>row.id),regionId])).rows;
            details.push(...updated.map(r=>({id:String(r.id),regionId:r.region_id==null?null:String(r.region_id)})));
          }
        }
        let row;
        try{
          const assignments=entries.map(([key],i)=>key+'=$'+(i+2)).join(',');
          row=(await client.query('UPDATE product_containers SET '+assignments+',version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[id,...entries.map(([,value])=>value)])).rows[0];
        }catch(error){if(error.code==='23505')throw fail(409,'CONTAINER_EXISTS','Tên cont đã có.');throw error;}
        await audit(client,user,'container_edit',{containerId:id,before:container,after:row,changes,rows:details,regionRowsUpdated:regionRows.length});
        return {changed:true,value:row};
      });
    },
    async applyPlan(user,{rows=[],splits=[],creates=[]}) {return transaction(user,async client=>{
      if(!Array.isArray(rows)||!Array.isArray(splits)||!Array.isArray(creates)||!rows.length&&!splits.length&&!creates.length||rows.length>500||splits.length>100||creates.length>100)throw fail(400,'PLAN_INVALID','Phương án có quá nhiều hoặc không có thay đổi.');
      const requests=[...rows,...splits];if(new Set(requests.map(r=>String(r.id))).size!==requests.length)throw fail(400,'PLAN_DUPLICATE','Một dòng chỉ được xuất hiện một lần trong phương án.');
      const lockedRows=requests.length?(await client.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE p.id=ANY($1::bigint[]) ORDER BY p.id FOR UPDATE OF p`,[requests.map(request=>request.id)])).rows:[];
      const locked=new Map(lockedRows.map(row=>[String(row.id),row]));
      const rowRequests=new Map(rows.map(requested=>[String(requested.id),requested]));
      for(const requested of requests){
        const row=locked.get(String(requested.id));
        if(!row||row.deleted_at||row.inactive_at)throw fail(409,'VERSION_CONFLICT','Dòng đã thay đổi.');
        if(Number(row.version)===Number(requested.version))continue;
        const rowRequest=rowRequests.get(String(requested.id)),before=rowRequest?.before,changes=rowRequest?.changes;
        // Ordinary edits can merge across concurrent changes to other cells. Splits
        // still require the exact row version because they depend on its quantity
        // and container assignment as a whole.
        if(!rowRequest||!before||typeof before!=='object'||Array.isArray(before)||!changes||typeof changes!=='object'||Array.isArray(changes))throw fail(409,'VERSION_CONFLICT','Dòng đã thay đổi.');
        const current=jsRow(row),hasCellConflict=Object.entries(changes).some(([key,value])=>!Object.hasOwn(before,key)||(String(current[key]??'')!==String(before[key]??'')&&String(current[key]??'')!==String(value??'')));
        if(hasCellConflict)throw fail(409,'VERSION_CONFLICT','Ô đã được người khác sửa.');
      }
      const detail=[],branches=[],created=[],createdRows=[],changedIds=new Set(),rowPatches=[],defaultAaId=creates.some(input=>{const values=input.values||input;return values.regionId==null||values.regionId==='';})?await ensureAaRegion(client):null;
      for(const requested of rows){const result=await editPlanFields(client,locked.get(String(requested.id)),requested.changes,{deferWrite:true});if(result.diff.length){detail.push({rowKey:result.row.row_key,changes:result.diff});changedIds.add(String(result.row.id));rowPatches.push({id:result.row.id,changes:result.patch})}}
      await writeRows(client,rowPatches);
      for(const requested of splits){let raw=locked.get(String(requested.id));const parentQty=Number(requested.sourceQty),quantity=Number(requested.quantity),sourceQty=requested.manual?parentQty+quantity:parentQty;if(!Number.isSafeInteger(parentQty)||parentQty<=0||!Number.isSafeInteger(sourceQty)||!Number.isSafeInteger(quantity)||quantity<=0||quantity>=sourceQty)throw fail(400,'SPLIT_QUANTITY_INVALID','Số thùng tách không hợp lệ.');
        const source=await editPlanFields(client,raw,{...(requested.sourceValues||{}),cartonCount:sourceQty});raw=source.row;const destination=requested.destinationId==null||requested.destinationId===''?null:String(requested.destinationId);await getContainer(client,destination);const part=await split(client,raw,quantity,destination);changedIds.add(String(part.remaining.id));changedIds.add(String(part.created.id));
        const parentChanges=requested.parentChanges||{},childChanges=requested.childChanges||{};if(Object.hasOwn(parentChanges,'cartonCount')&&Number(parentChanges.cartonCount)!==sourceQty-quantity||Object.hasOwn(childChanges,'cartonCount')&&Number(childChanges.cartonCount)!==quantity)throw fail(400,'SPLIT_TOTAL_INVALID','Tổng hai phần phải bằng số thùng trước tách.');
        await editPlanFields(client,part.remaining,parentChanges);await editPlanFields(client,part.created,childChanges);branches.push({previousKey:part.previousKey,parentKey:part.remaining.row_key,childKey:part.created.row_key,sourceQty,quantity,from:raw.container_id,to:destination,previousCosts:part.previousCosts});
      }
      for(const input of creates){const values=input.values||input,normal=Object.fromEntries(Object.entries(values).filter(([k])=>writable.some(c=>c.k===k)));await resolveEmployeeForNewCode(client,normal,normal.productCode);const plan=prepareRows([{...normal,rowKey:undefined}],[],{});if(!plan.valid)throw fail(400,'VALIDATION_ERROR','Mã mới chưa hợp lệ.',{rows:plan.rows});if(Object.keys(values).some(k=>!columns.some(c=>c.k===k)&&!['rowKey','contId','id','version','regionId'].includes(k)))throw fail(400,'FIELD_NOT_WRITABLE','Trường không được sửa.');if(input.clientId!=null&&(typeof input.clientId!=='string'||input.clientId.length>128))throw fail(400,'CLIENT_ID_INVALID','Mã dòng mới không hợp lệ.');const regionId=values.regionId==null||values.regionId===''?defaultAaId:String(values.regionId);if(regionId&&!/^\d+$/.test(regionId))throw fail(400,'REGION_INVALID','Chọn vùng hợp lệ.');if(regionId&&(!(await client.query('SELECT 1 FROM purchase_regions WHERE id=$1 AND is_active=true',[regionId])).rowCount))throw fail(400,'REGION_INVALID','Vùng không còn hoạt động.');const key=await claimKey(client,actor(user).id,values.rowKey,input.reservationId,input.clientId),record={row_key:key,root_key:key,container_id:null,region_id:regionId};writable.forEach(c=>record[snake(c.k)]=(c.k==='buyerEmployeeId'?values.buyerEmployeeId:plan.rows[0].values[c.k])??null);const raw=(await insertMany(client,[record]))[0];if(overrideColumns.some(c=>Object.hasOwn(values,c.k))){const measured=await readPurchaseRow(client,raw.id);await editPlanFields(client,measured,Object.fromEntries(overrideColumns.filter(c=>Object.hasOwn(values,c.k)).map(c=>[c.k,values[c.k]])))}created.push(key);createdRows.push({clientId:input.clientId??null,id:String(raw.id),rowKey:key});changedIds.add(String(raw.id))}
      await audit(client,user,'balance_plan',{rows:detail,splits:branches,createdKeys:created});const acknowledgedRows=await readPurchaseRows(client,[...changedIds]),revision=(await readHistoryRevision(client)).revision;return {changed:true,value:{updated:detail.length,split:branches,createdKeys:created,createdRows,rows:acknowledgedRows.filter(row=>!row.deleted_at&&!row.inactive_at).map(jsRow),revision}};
    })},
    async changeStatus(user,{containerId,version,status}) {return transaction(user,async client=>{const next=Number(status);if(!Number.isInteger(next)||next<1||next>4)throw fail(400,'STATUS_INVALID','Trạng thái không hợp lệ.');const c=await getContainer(client,containerId,version);if(!c)throw fail(404,'CONTAINER_NOT_FOUND','Không có cont.');if(c.status===next)return {changed:false,value:c};const updated=(await client.query('UPDATE product_containers SET status=$2,version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[containerId,next])).rows[0];await audit(client,user,'status_edit',{containerId,before:c.status,after:next});return {changed:true,value:updated}})},
    async schedule(user,{containerId,version,loading}) {return transaction(user,async client=>{const c=await getContainer(client,containerId,version);if(!c||c.status!==1)throw fail(409,'CONTAINER_STATE','Cont không ở trạng thái chưa có lịch.');if(!String(loading||'').trim())throw fail(400,'VALIDATION_ERROR','Nhập lịch bốc.');const row=(await client.query('UPDATE product_containers SET status=2,loading=$2,version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[containerId,String(loading).trim()])).rows[0];await audit(client,user,'schedule',{containerId,loading});return {changed:true,value:row}})},
    async bulkEdit(user,{rows,changes}) {return transaction(user,async client=>{
      if(!Array.isArray(rows)||!rows.length||rows.length>500||!changes||typeof changes!=='object'||!Object.keys(changes).length||new Set(rows.map(r=>String(r.id))).size!==rows.length)throw fail(400,'BULK_INVALID','Chọn 1–500 dòng không trùng và trường cần sửa.');
      if(Object.keys(changes).some(key=>!writable.some(c=>c.k===key)))throw fail(400,'FIELD_NOT_WRITABLE','Trường không được sửa.');
      const locked=(await client.query('SELECT * FROM purchase_orders WHERE id=ANY($1::bigint[]) ORDER BY id FOR UPDATE',[rows.map(item=>item.id)])).rows;
      const byId=new Map(locked.map(item=>[String(item.id),item])),active=locked.filter(item=>!item.deleted_at&&!item.inactive_at),normalized={...changes};
      if(active.length&&Object.hasOwn(normalized,'buyer')&&active.some(item=>String(normalized.buyer??'')!==String(item.buyer??'')))await resolveEmployee(client,normalized);
      else if(active.length&&Object.hasOwn(normalized,'buyerEmployeeId'))await resolveEmployee(client,normalized);
      const results=[],details=[],patches=[];
      for(const requested of rows){
        const raw=byId.get(String(requested.id));
        if(!raw||raw.deleted_at||raw.inactive_at){results.push({id:requested.id,status:'conflict'});continue}
        const current=jsRow(raw),itemChanges={...normalized};
        // Like editPlanFields, bulk edits are partial. Do not let prepareRows'
        // import default turn an omitted unit price into an explicit zero.
        if(!Object.hasOwn(itemChanges,'unitPriceCny'))itemChanges.unitPriceCny=current.unitPriceCny;
        // Preserve legacy names unchanged on rows where the user selected their current value.
        if(Object.hasOwn(changes,'buyer')&&String(changes.buyer??'')===String(current.buyer??''))itemChanges.buyer=changes.buyer;
        if(Number(raw.version)!==Number(requested.version)&&Object.keys(changes).some(k=>!Object.hasOwn(requested.before||{},k)||String(current[k]??'')!==String(requested.before[k]??''))){results.push({id:requested.id,status:'conflict'});continue}
        const plan=prepareRows([{rowKey:current.rowKey,productCode:current.productCode,...itemChanges}],[current]);
        if(!plan.valid){results.push({id:requested.id,status:'invalid',errors:plan.rows[0].errors});continue}
        const diff=plan.rows[0].changes;
        for(const key of Object.keys(itemChanges)){if(itemChanges[key]===''||itemChanges[key]===null){if(['productCode','productName','qtyPerCarton','cartonCount'].includes(key))throw fail(400,'VALIDATION_ERROR','Không được xóa thông tin bắt buộc.');const next=(key==='listedAt'||key==='buyerEmployeeId')||numeric.has(writable.find(c=>c.k===key).t)?null:'';if(current[key]!==next)diff.push({key,before:current[key],after:next})}}
        if(!diff.length){results.push({id:requested.id,status:'unchanged'});continue}
        const patch={};diff.forEach(c=>patch[snake(c.key)]=c.after);
        if((raw.container_id!=null)&&diff.some(change=>['cartonCount','m3PerCarton'].includes(change.key)))client.purchaseFormulaValidationRequired=true;
        if(Object.hasOwn(patch,'buyer')&&!Object.hasOwn(patch,'buyer_employee_id'))patch.buyer_employee_id=null;
        patches.push({id:raw.id,changes:patch});
        results.push({id:requested.id,status:'updated'});details.push({rowKey:current.rowKey,changes:diff});
      }
      await writeRows(client,patches);
      if(details.length)await audit(client,user,'bulk_edit',{rows:details});
      return {changed:details.length>0,value:{results}};
    })},
    async reviseImport(user,token,inputRows) {return transaction(user,async client=>{const saved=(await client.query('SELECT *,expires_at>now() AS live FROM purchase_import_previews WHERE token=$1 AND actor_id=$2 FOR UPDATE',[token,actor(user).id])).rows[0];if(!saved||!saved.live||saved.result)throw fail(409,'PREVIEW_NOT_EDITABLE','Bản xem trước không còn sửa được.');if(!Array.isArray(inputRows)||inputRows.length!==saved.payload.sourceRows.length)throw fail(400,'IMPORT_ROW_COUNT','Phải sửa toàn bộ file, không được bỏ dòng lỗi.');const clean=inputRows.map((row,i)=>{const out={rowKey:row.rowKey,__sourceRow:saved.payload.sourceRows[i].__sourceRow,recoverArchived:row.recoverArchived===true,recoverRowKey:typeof row.recoverRowKey==='string'?row.recoverRowKey:saved.payload.sourceRows[i].recoverRowKey};[...writable,...overrideColumns].forEach(c=>{if(Object.hasOwn(row,c.k))out[c.k]=row[c.k]});if(Object.hasOwn(row,'regionId'))out.regionId=row.regionId;if(Object.hasOwn(row,'container'))out.container=row.container;return out});const current=await readRows(client),archived=await readArchivedRows(client);await ensureAaRegion(client);const regions=(await client.query('SELECT id,name,is_active AS "isActive" FROM purchase_regions')).rows,containers=await readImportContainers(client);if(saved.payload.scope?.type==='container'){const container=containers.find(item=>String(item.id)===String(saved.payload.scope.containerId));if(container){const region=regions.find(item=>String(item.id)===String(container.regionId??container.region_id??''));for(const source of clean){source.container=container.name;if(region)source.region=region.name}}}const plan=await validateImportEmployees(client,prepareRows(clean,current,{listedAt:saved.payload.listedAt,snapshot:saved.payload.snapshot,snapshotRevision:null,snapshotStale:false,archivedRows:archived,regions,containers,importOptions:{...saved.payload.importOptions,preserveMissing:true}}),current,archived);plan.sourceSnapshotRevision=saved.payload.sourceSnapshotRevision;if(saved.payload.scope)plan.scope=saved.payload.scope;await client.query('UPDATE purchase_import_previews SET payload=$2 WHERE token=$1',[token,JSON.stringify(plan)]);return {changed:false,value:{token,valid:plan.valid,counts:plan.counts,rows:plan.rows,inputRows:plan.sourceRows,employeeChanges:plan.employeeChanges,masterData:plan.masterData,importOptions:plan.importOptions,scope:plan.scope,snapshotStale:false,sourceSnapshotRevision:plan.sourceSnapshotRevision,currentRevision:plan.snapshotRevision}}})},
    async transfer(user,{id,version,quantity,destinationId=null}) {return transaction(user,async client=>{const row=await getRow(client,id,version);await getAssignableContainer(client,destinationId);if(String(row.container_id)===String(destinationId))throw fail(400,'SAME_CONTAINER','Nguồn và đích trùng nhau.');const qty=Number(quantity);let result;const target=await getAssignableContainer(client,destinationId),regionId=destinationId==null?row.region_id:target?.region_id??null;if(qty===Number(row.carton_count))result={row:jsRow(await patchRow(client,row,{container_id:destinationId,region_id:regionId}))};else{const parts=await split(client,row,qty,destinationId);result={previousKey:parts.previousKey,remaining:jsRow(parts.remaining),created:jsRow(parts.created),previousCosts:parts.previousCosts}}await audit(client,user,'transfer',{from:row.container_id,to:destinationId,...result});return {changed:true,value:result}})},
    async depart(user,{containerId,version,rows}) {return transaction(user,async client=>{const container=await getContainer(client,containerId,version);if(!container||container.status>=3)throw fail(409,'CONTAINER_STATE','Cont không ở trạng thái chờ xuất.');const actual=(await client.query('SELECT * FROM purchase_orders WHERE deleted_at IS NULL AND inactive_at IS NULL AND container_id=$1 ORDER BY id FOR UPDATE',[containerId])).rows;if(!Array.isArray(rows)||!actual.length||rows.length!==actual.length||new Set(rows.map(r=>String(r.id))).size!==actual.length)throw fail(409,'VERSION_CONFLICT','Danh sách thực xuất không khớp.');const requestedById=new Map(rows.map(r=>[String(r.id),r]));client.purchaseFormulaValidationRequired=true;let total=0;for(const row of actual){const input=requestedById.get(String(row.id));if(!input||Number(input.version)!==Number(row.version)||!Number.isSafeInteger(input.actual)||input.actual<0||input.actual>Number(row.carton_count))throw fail(409,'VERSION_CONFLICT','Số lượng hoặc phiên bản thực xuất không hợp lệ.');total+=input.actual}if(!total)throw fail(400,'EMPTY_DEPARTURE','Chưa có hàng thực xuất.');
      const details=[],detached=[],splits=[];
      for(const row of actual){const input=requestedById.get(String(row.id));if(input.actual===0)detached.push(row);else if(input.actual<Number(row.carton_count))splits.push({row,actual:input.actual,waiting:Number(row.carton_count)-input.actual})}
      if(detached.length)await client.query('UPDATE purchase_orders SET container_id=NULL,version=version+1,updated_at=now() WHERE id=ANY($1::bigint[])',[detached.map(row=>row.id)]);
      if(splits.length){
        await recordRetiredKeys(client,splits.map(({row})=>row));
        await writeRows(client,splits.map(({row,actual:loaded})=>({id:row.id,changes:{row_key:row.row_key+'.01',split_from_key:row.row_key,carton_count:loaded,freight_prepaid:null,freight_postpaid:null,freight_amount:null}})));
        const children=splits.map(({row,waiting})=>({...row,row_key:row.row_key+'.02',root_key:row.root_key,root_order_id:row.root_order_id,split_from_key:row.row_key,container_id:null,region_id:row.region_id,carton_count:waiting,freight_prepaid:null,freight_postpaid:null,freight_amount:null}));
        await insertMany(client,children);
        details.push(...splits.map(({row})=>({previousKey:row.row_key,remainingKey:row.row_key+'.01',waitingKey:row.row_key+'.02'})));
      }
      const snapshot=(await client.query('SELECT * FROM purchase_orders WHERE container_id=$1 ORDER BY id',[containerId])).rows.map(jsRow),who=actor(user);await client.query('INSERT INTO purchase_departures(container_id,snapshot,actor_id,actor_name) VALUES($1,$2,$3,$4)',[containerId,JSON.stringify(snapshot),who.id,who.name]);await client.query('UPDATE product_containers SET status=3,version=version+1,updated_at=now() WHERE id=$1',[containerId]);await audit(client,user,'depart',{containerId,rows:snapshot,details});return {changed:true,value:{containerId,status:3,rows:snapshot}}})},
    async arrive(user,{containerId,version,date,warehouse}) {return transaction(user,async client=>{const c=await getContainer(client,containerId,version);const arrivalDate=String(date||'').trim();if(!c||c.status!==3)throw fail(409,'CONTAINER_STATE','Cont chưa ở trạng thái đã xuất.');if(!arrivalDate||arrivalDate.length>500||!String(warehouse||'').trim())throw fail(400,'ARRIVAL_INVALID','Nhập ngày về và kho nhận.');const who=actor(user);const row=(await client.query('UPDATE product_containers SET status=4,arrival_date=$2,arrival_warehouse=$3,arrival_by=$4,version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[containerId,arrivalDate,String(warehouse).trim(),who.name])).rows[0];await audit(client,user,'arrive',{containerId,date:arrivalDate,warehouse,confirmedBy:who.name});return {changed:true,value:row}})},

    async previewImport(user,{buffer,allowStale=false,importOptions={},onProgress=()=>{}}) {return transaction(user,async client=>{await onProgress(12,'Đang lấy dữ liệu hiện tại…');const revision=(await readHistoryRevision(client)).revision,current=await readRows(client),archived=await readArchivedRows(client),regions=(await client.query('SELECT id,name,is_active AS "isActive",version FROM purchase_regions')).rows,containers=await readImportContainers(client);await onProgress(32,'Đang phân tích các dòng trong file…');const prepared=prepareSnapshotWorkbook(buffer,current,{currentRevision:revision,archivedRows:archived,regions,containers,allowStale,importOptions});await onProgress(68,'Đang kiểm tra dữ liệu và đối chiếu…');const plan=await validateImportEmployees(client,prepared,current,archived),token=randomUUID();await onProgress(88,'Đang lưu bản xem trước…');await client.query('INSERT INTO purchase_import_previews(token,actor_id,payload) VALUES($1,$2,$3)',[token,actor(user).id,JSON.stringify(plan)]);await onProgress(100,'Đã xử lý xong.');return {changed:false,value:{token,valid:plan.valid,counts:plan.counts,rows:plan.rows,inputRows:plan.sourceRows,employeeChanges:plan.employeeChanges,masterData:plan.masterData,importOptions:plan.importOptions,scope:plan.scope,snapshotStale:plan.snapshotStale,sourceSnapshotRevision:plan.sourceSnapshotRevision,currentRevision:plan.snapshotRevision}}})},
    async commitImport(user,token,{ackStale=false}={}) {
      return transaction(user,async client=>{
        const saved=(await client.query('SELECT *,expires_at>now() AS live FROM purchase_import_previews WHERE token=$1 AND actor_id=$2 FOR UPDATE',[token,actor(user).id])).rows[0];
        if(!saved)throw fail(404,'PREVIEW_NOT_FOUND','Không có bản xem trước.');
        if(saved.result)return {changed:false,value:saved.result};
        if(!saved.live)throw fail(410,'PREVIEW_EXPIRED','Bản xem trước đã hết hạn.');
        if(!saved.payload.valid)throw fail(400,'IMPORT_INVALID','Toàn bộ file phải hợp lệ.');
        const current=await readRows(client),archived=await readArchivedRows(client),regions=(await client.query('SELECT id,name,is_active AS "isActive" FROM purchase_regions')).rows,containers=await readImportContainers(client),checked=recheckPreview(saved.payload,current,archived,regions,containers);
        if(!checked.valid)throw fail(400,'IMPORT_INVALID','Một hoặc nhiều dòng trong file không còn hợp lệ. Hãy tải lại file để xem trước lỗi; phiên bản dữ liệu không chặn import.');
        const plan=await validateImportEmployees(client,checked,current,archived);
        if(!plan.valid)throw fail(400,'IMPORT_INVALID','Dữ liệu trong file không hợp lệ sau khi đối chiếu với các dòng hiện có. Hãy tải lại file để xem trước lỗi.');
        const regionIds=new Map(),containerIds=new Map(),containerRegionIds=new Map();
        for(const region of plan.masterData?.regions||[]){
          const row=(await client.query('INSERT INTO purchase_regions(name,name_key,color,is_active) VALUES($1,$2,$3,true) RETURNING id',[region.name,normalizeName(region.name),'#2563EB'])).rows[0];
          regionIds.set(region.key,String(row.id));await audit(client,user,'region_create',{after:{id:String(row.id),name:region.name,source:'purchase_import'}});
        }
        for(const container of plan.masterData?.containers||[]){
          let regionId=container.regionKey?regionIds.get(container.regionKey):container.regionId??null;
          if(regionId==null)regionId=await ensureAaRegion(client);
          const row=(await client.query('INSERT INTO product_containers(name,name_key,region_id) VALUES($1,$2,$3) RETURNING id',[container.name,normalizeName(container.name),regionId])).rows[0];
          const pseudo='@new-container:'+container.key;containerIds.set(container.key,String(row.id));containerRegionIds.set(pseudo,String(regionId));client.purchaseContainersChanged=true;await audit(client,user,'container_create',{id:String(row.id),name:container.name,regionId,source:'purchase_import'});
        }
        const materialize=value=>{if(value==null)return value;const text=String(value);if(text.startsWith('@new-region:'))return regionIds.get(text.slice('@new-region:'.length))??value;if(text.startsWith('@new-container:'))return containerIds.get(text.slice('@new-container:'.length))??value;return value};
        for(const operation of plan.operations){
          const contChange=(operation.changes||[]).find(change=>change.key==='contId'),contPseudo=operation.values?.contId??contChange?.after,assignedRegion=containerRegionIds.get(String(contPseudo));
          if(assignedRegion&&operation.values&&operation.values.regionId==null)operation.values.regionId=assignedRegion;
          if(assignedRegion&&contChange){let regionChange=operation.changes.find(change=>change.key==='regionId');if(regionChange)regionChange.after=assignedRegion;else{const original=current.find(row=>String(row.id)===String(operation.id))||archived.find(row=>String(row.id)===String(operation.id));if(String(original?.regionId??'')!==assignedRegion)operation.changes.push({key:'regionId',label:'Vùng',before:original?.regionId??null,after:assignedRegion})}}
          if(operation.values){operation.values.regionId=materialize(operation.values.regionId);operation.values.contId=materialize(operation.values.contId)}for(const change of operation.changes||[])if(change.key==='regionId'||change.key==='contId')change.after=materialize(change.after)
        }
        for(const row of plan.rows){if(row.values){row.values.regionId=materialize(row.values.regionId);row.values.contId=materialize(row.values.contId)}for(const change of row.changes||[])if(change.key==='regionId'||change.key==='contId')change.after=materialize(change.after)}
        if(plan.operations.length)client.purchaseForceSummaryInvalidation=true;
        if(checked.operations.length)client.purchaseFormulaValidationRequired=true;
        const employeeChanges=await applyImportEmployees(client,plan.employeeChanges||[],user);
        const currentById=new Map(current.map(row=>[String(row.id),row])),archivedById=new Map(archived.map(row=>[String(row.id),row]));
        const creates=[],updates=[],recoveries=[],deletes=[],emptyContainerCandidates=new Set(),defaultAaId=plan.operations.some(operation=>operation.action==='create'&&(operation.values.regionId==null||operation.values.regionId===''))?await ensureAaRegion(client):null;
        for(const operation of plan.operations){
          if(operation.action==='delete'){deletes.push(operation);continue}
          if(operation.action==='create'){const values={...operation.values};if(values.buyer==null)values.buyer='';if(values.regionId==null||values.regionId==='')values.regionId=defaultAaId;creates.push(values);continue}
          const original=currentById.get(String(operation.id))||archivedById.get(String(operation.id));
          const record={...original},assignment=Object.fromEntries(operation.changes.map(c=>[c.key,c.after]));
          if(original?.contId!=null&&Object.hasOwn(assignment,'contId')&&String(original.contId)!==String(assignment.contId??''))emptyContainerCandidates.add(String(original.contId));
          operation.changes.forEach(change=>record[change.key]=assignment[change.key]);if(Object.hasOwn(assignment,'buyer')&&assignment.buyer==null){assignment.buyer='';record.buyer=''}
          const overrides=overrideColumns.some(c=>Object.hasOwn(assignment,c.k))?measurementOverridePlan(original,assignment).values:original.measurementOverrides||{};
          const data={id:record.id,container_id:record.contId??null,region_id:record.regionId??null,measurement_overrides:overrides};writable.forEach(c=>data[snake(c.k)]=record[c.k]??null);if(Object.hasOwn(assignment,'buyer'))data.buyer_employee_id=null;
          if(['reactivate','restore'].includes(operation.action))recoveries.push({data,action:operation.action,original});else updates.push(data);
        }
        const retired=deletes.length?(await client.query('UPDATE purchase_orders SET deleted_at=now(),version=version+1,updated_at=now() WHERE id=ANY($1::bigint[]) AND deleted_at IS NULL RETURNING id,row_key,root_order_id,root_key,container_id',[deletes.map(row=>row.id)])).rows:[];
        for(const row of retired)if(row.container_id!=null)emptyContainerCandidates.add(String(row.container_id));
        await recordRetiredKeys(client,retired);await releaseInactiveFamilies(client,retired);
        if(updates.length)await client.query('UPDATE purchase_orders o SET '+['container_id','region_id','measurement_overrides',...dbCols].map(c=>c+'=s.'+c).join(',')+',version=o.version+1,updated_at=now() FROM jsonb_populate_recordset(NULL::purchase_orders,$1::jsonb) s WHERE o.id=s.id',[JSON.stringify(updates)]);
        const restoreRows=recoveries.filter(recovery=>recovery.action==='restore'),restoreFamilies=new Map();
        if(restoreRows.length){
          const roots=(await client.query('SELECT id,root_order_id,root_key FROM purchase_orders WHERE id=ANY($1::bigint[])',[restoreRows.map(recovery=>recovery.data.id)])).rows;
          const rootById=new Map(roots.map(root=>[String(root.id),root]));
          for(const recovery of restoreRows){const root=rootById.get(String(recovery.data.id));if(!root)continue;const key=String(root.root_order_id);let family=restoreFamilies.get(key);if(!family){family={rootOrderId:root.root_order_id,rootKey:root.root_key,rows:[]};restoreFamilies.set(key,family)}family.rows.push(recovery)}
          const reservedRootKeys=new Set();for(const family of restoreFamilies.values()){const assigned=await ensureFamilyKey(client,family.rootOrderId,family.rootKey,reservedRootKeys);reservedRootKeys.add(String(assigned))}
        }
        if(recoveries.length){
          const recoveryData=recoveries.map(recovery=>({...recovery.data,inactive_at:null,deleted_at:null}));
          await client.query('UPDATE purchase_orders o SET '+['container_id','region_id','measurement_overrides',...dbCols].map(c=>'"'+c+'"=s."'+c+'"').join(',')+',inactive_at=NULL,deleted_at=NULL,version=o.version+1,updated_at=now() FROM jsonb_populate_recordset(NULL::purchase_orders,$1::jsonb) s WHERE o.id=s.id',[JSON.stringify(recoveryData)]);
        }
        const records=[],keys=await allocateKeys(client,creates.length);
        for(let i=0;i<creates.length;i++){const values=creates[i],key=keys[i],record={row_key:key,root_key:key,container_id:values.contId??null,region_id:values.regionId??null,measurement_overrides:Object.fromEntries(overrideColumns.filter(c=>values[c.k]!=null&&values[c.k]!=='').map(c=>[c.k,values[c.k]]))};writable.forEach(c=>record[snake(c.k)]=values[c.k]??null);records.push(record)}
        await insertMany(client,records);
        const deletedContainers=emptyContainerCandidates.size?(await client.query("UPDATE product_containers c SET deleted_at=now(),name_key='__DELETED__:'||c.id::text||':'||md5(c.name_key),version=version+1,updated_at=now() WHERE c.id IN (SELECT container_id::bigint FROM jsonb_array_elements_text($1::jsonb) AS candidate(container_id)) AND c.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM purchase_orders o WHERE o.container_id=c.id AND o.deleted_at IS NULL) RETURNING c.id,c.name",[JSON.stringify([...emptyContainerCandidates])])).rows:[];
        if(deletedContainers.length)client.purchaseContainersChanged=true;
        const result={counts:plan.counts,createdKeys:records.map(r=>r.row_key),employeeChanges,deletedContainers:deletedContainers.map(c=>({id:String(c.id),name:c.name}))};
        if(plan.operations.length)await audit(client,user,'import',{...result,changes:plan.rows.filter(r=>['update','reactivate','restore'].includes(r.action)).map(r=>({rowKey:r.rowKey,action:r.action,changes:r.changes})),deleted:deletes.map(r=>r.rowKey)});
        await client.query('UPDATE purchase_import_previews SET result=$2 WHERE token=$1',[token,JSON.stringify(result)]);
        return {changed:plan.operations.length>0||employeeChanges.created.length>0||employeeChanges.reactivated.length>0,value:result};
      });
    },
    async exportRows(user,ids=null,filters=null) {
      actor(user);const containers=(await pool.query('SELECT * FROM product_containers')).rows,regions=(await pool.query('SELECT id,name FROM purchase_regions')).rows,configs=(await pool.query('SELECT region_id AS "regionId",freight_mode AS "freightMode",freight,freight_formula AS "freightFormula",freight_base AS "freightBase",freight_capacity AS "freightCapacity",assumed_m3 AS "assumedM3",container_fx_rate AS "containerFxRate",version FROM purchase_waiting_configs')).rows,waitingMap=Object.fromEntries(configs.map(config=>[String(config.regionId),config])),waitingRows=waitingContainerConfigs(regions,waitingMap);
      let selectedRows;
      if(filters&&typeof filters==='object'&&!Array.isArray(filters)){const query=pagedOrderFilter(filters,user);selectedRows=(await pool.query(`SELECT ${MEASURED_ROW_SQL} FROM purchase_orders p LEFT JOIN shipping_measures sm ON sm.code_key=lower(btrim(p.product_code)) WHERE ${query.where} ORDER BY ${query.order}`,[...query.values])).rows.map(jsRow)}
      else selectedRows=await readRows(pool,false,ids);
      const summaries=filters&&typeof filters==='object'&&!Array.isArray(filters)?await readContainerSummaries(pool):null,rows=withFreight(selectedRows,containers,waitingRows,summaries);
      const byId=new Map(containers.map(c=>[String(c.id),c])),waitingByRegion=new Map(Object.entries(waitingMap)),regionNames=new Map(regions.map(region=>[String(region.id),region.name]));return rows.map(row=>{const c=row.contId==null?waitingByRegion.get(String(row.regionId??'')):byId.get(String(row.contId));return {...row,regionName:regionNames.get(String(row.regionId??''))||'',container:c?.name||'CONT CHỜ XẾP',status:c?.status||0,containerFxRate:c?.container_fx_rate??c?.containerFxRate??null,...calculations.row(row,row.freightAmount,c?.container_fx_rate??c?.containerFxRate)}});
    },
    async history(user,orderId) {actor(user);if(!/^[1-9]\d*$/.test(String(orderId||''))||BigInt(orderId)>9223372036854775807n)throw fail(400,'ORDER_ID_INVALID','Mã dòng nội bộ không hợp lệ.');const root=(await pool.query('SELECT COALESCE((SELECT root_order_id FROM purchase_orders WHERE id=$1),(SELECT root_order_id FROM purchase_operation_rows WHERE row_id=$1 ORDER BY operation_id LIMIT 1)) AS root_order_id',[String(orderId)])).rows[0]?.root_order_id;if(root==null)return [];return (await pool.query(`SELECT h.* FROM purchase_history h WHERE EXISTS(
        SELECT 1 FROM purchase_operation_rows row_history WHERE row_history.operation_id::text=h.summary->>'operationId' AND row_history.root_order_id=$1
      ) OR (h.summary->>'operationId' IS NULL AND EXISTS(
        SELECT 1 FROM (
          SELECT root_key FROM purchase_orders WHERE root_order_id=$1
          UNION SELECT root_key FROM purchase_key_history WHERE root_order_id=$1
        ) AS family_keys
        WHERE h.summary::text ~ ('"'||family_keys.root_key||'(\\.(01|02))*"')
          AND (SELECT count(DISTINCT assignments.root_order_id) FROM (
            SELECT root_order_id FROM purchase_orders WHERE root_key=family_keys.root_key
            UNION SELECT root_order_id FROM purchase_key_history WHERE root_key=family_keys.root_key
          ) AS assignments)=1
      )) ORDER BY h.id DESC LIMIT 500`,[root])).rows}
  };
}
module.exports = { createPurchaseOrdersService, jsRow, normalizeName };
