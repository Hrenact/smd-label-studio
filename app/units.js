const COMMON_UNITS=['V','mV','A','mA','µA','W','mW','Hz','kHz','MHz','GHz','mm'];
const UNITS_BY_KIND={
  R:['Ω','kΩ','MΩ'],
  C:['pF','nF','µF','mF','F'],
  L:['nH','µH','mH','H'],
  LED:['nm','V','mA'],
  D:['V','A','mA'],
  ESD:['V','pF'],
  Q:['V','A','mA'],
  IC:COMMON_UNITS,
  J:['P','mm'],
  X:['Ω','kΩ','MΩ','pF','nF','µF','nH','µH','mH',...COMMON_UNITS]
};
const KIND_ALIASES={RES:'R',CAP:'C',IND:'L',DIODE:'D',TVS:'ESD',FET:'Q',U:'IC',CONN:'J'};
export const VALUE_UNITS=[...new Set(Object.values(UNITS_BY_KIND).flat())];
export function unitOptions(kind){
  const key=String(kind).toUpperCase();
  return UNITS_BY_KIND[KIND_ALIASES[key]||key]||UNITS_BY_KIND.X;
}
export function cleanUnit(unit){
  const value=String(unit??'').trim().replace(/[uμ](?=[FHA]$)/,'µ');
  return VALUE_UNITS.includes(value)?value:'';
}
// Only split a complete numeric value with a known unit, never a model number.
export function splitValueUnit(value,kind){
  const match=String(value??'').trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*([^\d\s]+)$/);
  if(!match)return null;
  const [,number,suffix]=match,key=KIND_ALIASES[String(kind).toUpperCase()]||String(kind).toUpperCase();
  const shorthand=key==='R'?{R:'Ω',r:'Ω',k:'kΩ',K:'kΩ',M:'MΩ'}:key==='C'?{p:'pF',n:'nF',u:'µF','µ':'µF','μ':'µF',m:'mF'}:key==='L'?{n:'nH',u:'µH','µ':'µH','μ':'µH',m:'mH'}:{};
  const unit=cleanUnit(shorthand[suffix]||suffix);
  return unit?{value:number,unit}:null;
}
