// Apply the saved appearance before styles load, independently of project data.
(()=>{
  const key='smd-label-studio.theme',root=document.documentElement;
  let theme='dark';
  try{if(localStorage.getItem(key)==='light')theme='light';}catch{}
  function applyTheme(){
    root.dataset.theme=theme;
    const button=document.getElementById('theme-toggle');
    if(!button)return;
    const english=root.lang==='en';
    const label=english?(theme==='dark'?'Switch to light mode':'Switch to dark mode'):(theme==='dark'?'切换到浅色模式':'切换到深色模式');
    button.setAttribute('aria-label',label);button.title=label;
    button.setAttribute('aria-pressed',String(theme==='dark'));
  }
  applyTheme();
  document.addEventListener('languagechange',applyTheme);
  document.addEventListener('DOMContentLoaded',()=>{
    applyTheme();
    document.getElementById('theme-toggle').addEventListener('click',()=>{
      theme=theme==='dark'?'light':'dark';applyTheme();
      try{localStorage.setItem(key,theme);}catch{}
    });
  },{once:true});
})();
