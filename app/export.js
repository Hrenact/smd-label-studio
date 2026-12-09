import {paperOf} from './model.js';
import {renderSheet} from './render.js';

export function exportFilename(name,suffix){
  return (name||'smd-labels').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+suffix;
}

// Keep this batch on the original paper and artwork if editing continues between downloads.
export function svgExportFiles(project,pages,renderings){
  const name=project.name,settings=structuredClone(project.settings),sheets=pages.slice(),artwork=new Map(renderings);
  const paper=paperOf(settings);
  return (function*(){
    for(const page of sheets)yield {
      name:exportFilename(name,`-${paper.name}-${String(page.index+1).padStart(2,'0')}.svg`),
      data:renderSheet(page,settings,artwork)
    };
  })();
}
