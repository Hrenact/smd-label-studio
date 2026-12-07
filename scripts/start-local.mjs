import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const url='http://127.0.0.1:4173/';
async function ready(){try{const r=await fetch(url,{signal:AbortSignal.timeout(500)});return r.ok&&(await r.text()).includes('SMD Label Studio');}catch{return false;}}
if(!await ready()){
  fs.mkdirSync(path.join(root,'.cache'),{recursive:true});
  const output=fs.openSync(path.join(root,'.cache','server.log'),'a');
  const child=spawn(process.execPath,[path.join(root,'scripts','server.mjs')],{cwd:root,detached:true,windowsHide:true,stdio:['ignore',output,output]});
  child.unref();fs.closeSync(output);
  for(let i=0;i<40;i++){if(await ready())break;await new Promise(r=>setTimeout(r,150));}
}
if(!await ready()){console.error('Could not start the local server. Run npm start to see details.');process.exitCode=1;}
else{
  console.log('SMD Label Studio: '+url);
  if(!process.argv.includes('--no-open')){
    const child=process.platform==='win32'?spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,detached:true,stdio:'ignore'}):spawn(process.platform==='darwin'?'open':'xdg-open',[url],{detached:true,stdio:'ignore'});
    child.on('error',()=>console.log('Open the URL above in your browser.'));child.unref();
  }
}
