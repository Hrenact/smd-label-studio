import {tr} from './i18n.js';
const NAMES = new Map([
  [0x0009,'制表符'],[0x000A,'换行符'],[0x000D,'回车符'],[0x0020,'空格'],
  [0x00A0,'不换行空格'],[0x00AD,'软连字符'],[0x034F,'组合字素连接符'],
  [0x061C,'阿拉伯字母标记'],[0x180E,'蒙古文元音分隔符'],
  [0x200B,'零宽空格'],[0x200C,'零宽非连接符'],[0x200D,'零宽连接符'],
  [0x200E,'左至右标记'],[0x200F,'右至左标记'],
  [0x2028,'行分隔符'],[0x2029,'段落分隔符'],[0x202A,'左至右嵌入符'],
  [0x202B,'右至左嵌入符'],[0x202C,'方向格式结束符'],[0x202D,'左至右覆盖符'],
  [0x202E,'右至左覆盖符'],[0x202F,'窄不换行空格'],[0x2060,'单词连接符'],
  [0x2066,'左至右隔离符'],[0x2067,'右至左隔离符'],[0x2068,'方向隔离符'],[0x2069,'隔离结束符'],
  [0x3000,'全角空格'],[0xFE0E,'文本样式选择符'],[0xFE0F,'表情样式选择符'],
  [0xFEFF,'字节顺序标记 / 零宽不换行空格']
]);
export const FIELD_LABELS={value:'数值 / 型号',footprint:'封装',rating:'额定参数',tolerance:'精度',subtype:'子类型 / 备注',supplier:'供应商',sku:'供应商料号'};
export const unicodeCode = char => 'U+'+char.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
export function characterName(char){
  const cp=char.codePointAt(0);
  return tr(NAMES.get(cp))||(/[\p{Cf}\p{Cc}\p{Zl}\p{Zp}]/u.test(char)?tr('不可见控制字符'):/\p{M}/u.test(char)?tr('组合标记'):cp>=0xD800&&cp<=0xDFFF?tr('未配对代理项'):`“${char}”`);
}
const visibleContext = (chars,index) => (index>10?'…':'')+chars.slice(Math.max(0,index-10),index+11).map((char,i)=>{
  const actual=Math.max(0,index-10)+i;
  return actual===index||/[\p{Cf}\p{Cc}\p{Zl}\p{Zp}]/u.test(char)?`[${unicodeCode(char)}]`:char;
}).join('')+(index+11<chars.length?'…':'');

// Positions are Unicode code points for people; start/end are UTF-16 offsets
// for input.setSelectionRange(), including when an astral character precedes it.
export function unsupportedIssues(text,missing,sources=[],fallbackLabel=tr('文字')){
  const wanted=new Set(missing),issues=[];
  function inspect(value,fieldKey,fieldLabel){
    const chars=Array.from(value);let offset=0;
    chars.forEach((char,index)=>{
      if(wanted.has(char)){
        const codePoint=unicodeCode(char),name=characterName(char);
        issues.push({level:'error',type:'unsupported-character',fieldKey,fieldLabel,character:char,codePoint,
          position:index+1,start:offset,end:offset+char.length,context:visibleContext(chars,index),
          removable:!!fieldKey&&['\u200B','\uFEFF'].includes(char),
          message:tr`${fieldLabel}第 ${index+1} 个字符是字体不支持的${name}（${codePoint}）。`});
      }
      offset+=char.length;
    });
  }
  for(const source of sources)inspect(String(source.value??''),source.key,source.label);
  // A normalized/generated string may have no matching source field.
  const found=new Set(issues.map(i=>i.character));
  const remaining=[...wanted].filter(c=>!found.has(c));
  if(remaining.length){const original=[...wanted];wanted.clear();remaining.forEach(c=>wanted.add(c));inspect(text,null,fallbackLabel);wanted.clear();original.forEach(c=>wanted.add(c));}
  return issues;
}
export function removeUnsupportedCharacter(value,issue){
  if(!issue.removable||!['\u200B','\uFEFF'].includes(issue.character)||value.slice(issue.start,issue.end)!==issue.character)return null;
  return value.slice(0,issue.start)+value.slice(issue.end);
}
