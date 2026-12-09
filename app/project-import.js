import {tr} from './i18n.js';
import {VERSION,restoreProject} from './model.js';

export async function readProjectFile(file){
  if(!/\.json$/i.test(file.name))throw new Error(tr('仅支持工作台工程文件（.smd-labels.json）。'));
  if(file.size>20*1024*1024)throw new Error(tr('工程文件超过 20 MB。'));
  let raw;
  try{raw=JSON.parse((await file.text()).replace(/^\uFEFF/,''));}
  catch(error){
    if(error instanceof SyntaxError)throw new Error(tr('工程文件内容损坏或不是有效的 JSON，请重新选择工作台导出的工程。'));
    throw new Error(tr('无法读取工程文件，请重新选择文件。'));
  }
  if(!raw||raw.version!==VERSION||!Array.isArray(raw.parts))throw new Error(tr('这不是受支持的工作台工程，请选择通过“导出 / 另存为 → 工程文件 (*.json)”导出的文件。'));
  if(raw.settings!==undefined&&(!raw.settings||typeof raw.settings!=='object'||Array.isArray(raw.settings)))throw new Error(tr('工程的纸张与样式设置格式不正确。'));
  for(const [i,part] of raw.parts.entries())if(!part||typeof part!=='object'||Array.isArray(part))throw new Error(tr`工程中第 ${i+1} 个元件的数据格式不正确。`);
  return restoreProject(raw);
}
