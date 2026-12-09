import {tr} from './i18n.js';
const failed = message => ({kind:'error',symbol:'!',title:tr('无法生成打印预览'),message,actions:['settings','parts']});

export function previewState(parts,page,error='') {
  if(error)return failed(error);
  if(page)return {kind:'ready'};
  if(!parts.length)return {kind:'empty',symbol:'＋',title:tr('你的下一张标签，从这里开始'),message:tr('新增或导入元件，即可生成打印排版。'),actions:['add']};
  if(!parts.some(p=>p.enabled))return {kind:'unselected',symbol:'☐',title:tr('尚未选择待打印元件'),message:tr('清单中已有元件，请勾选需要打印的元件后查看预览。'),actions:['parts']};
  return failed(tr('当前没有可显示的标签页，请检查纸张、排版设置和待打印元件。'));
}
