import{a as u,b as c,c as l,d as b}from"./react-runtime.js";var e=u(c()),f=u(l()),g=u(b());function k({title:t,detail:n,action:o,go:r}){return e.default.createElement(e.default.Fragment,null,e.default.createElement("h2",null,t),e.default.createElement("p",null,n),e.default.createElement("button",{type:"button",className:"btn btn--primary",onClick:r},o," \u2192"))}function x({total:t,taken:n,label:o,onOpen:r}){return t?e.default.createElement("button",{type:"button",className:"dose-progress",onClick:r},e.default.createElement("span",null,o),e.default.createElement("strong",null,n,"/",t," ",e.default.createElement("span",{"aria-hidden":"true"},"\u2192")),e.default.createElement("span",{className:"dose-track","aria-hidden":"true"},e.default.createElement("span",{style:{width:100*n/t+"%"}}))):null}function C({rows:t,onNavigate:n}){return t.map(({text:o,view:r},s)=>e.default.createElement("button",{key:r+s,type:"button",className:"care-row",onClick:()=>n(r)},o))}function w({card:t,next:n,rows:o,doses:r,onNavigate:s}){return e.default.createElement(e.default.Fragment,null,e.default.createElement("style",null,`
        .dose-progress {
          display: grid; grid-template-columns: 1fr auto; gap: 10px;
          width: 100%; margin-top: 14px; padding: 14px; border-radius: 14px;
          background: var(--mint); color: var(--green); text-align: left;
        }
        .dose-track { grid-column: 1/-1; background: var(--paper); border-radius: 6px; }
        .dose-track > span { display: block; height: 6px; background: currentColor; border-radius: inherit; }
        @media (prefers-reduced-motion: no-preference) {
          .dose-track > span { transition: width 240ms ease-out; }
          .care-shortcuts button svg { transition: transform 160ms ease-out; }
          .care-shortcuts button:is(:hover,:focus-visible) svg { transform: scale(1.08); }
          .care-shortcuts button:active svg { transform: scale(.94); }
        }
      `),(0,f.createPortal)(e.default.createElement(k,{...n}),t),e.default.createElement(x,{...r,onOpen:()=>s("medicines")}),e.default.createElement(C,{rows:o,onNavigate:s}))}var d=document.getElementById("next-care"),v=document.getElementById("care-timeline");if(d&&v&&typeof installPatientDashboard=="function"){let t=(0,g.createRoot)(v);d.replaceChildren(),installPatientDashboard(n=>t.render(e.default.createElement(w,{card:d,...n})))}var a=u(c()),h=u(b()),y=u(l());(()=>{let t=[...document.querySelectorAll(".side-nav, .mobile-nav")];if(!t.length)return;function n({menu:r}){let s=()=>r.querySelector("button[data-page].is-active"),[i,p]=a.default.useState(s);return a.default.useLayoutEffect(()=>{let m=new MutationObserver(()=>p(s()));return m.observe(r,{subtree:!0,attributeFilter:["class"]}),p(s()),()=>m.disconnect()},[r]),a.default.useLayoutEffect(()=>{if(i)return i.setAttribute("aria-current","page"),()=>i.removeAttribute("aria-current")},[i]),i&&(0,y.createPortal)(a.default.createElement("span",{"aria-hidden":"true",className:"nav-current-mark"}),i)}let o=document.createElement("div");document.body.append(o),(0,h.createRoot)(o).render(a.default.createElement(a.default.Fragment,null,a.default.createElement("style",null,`
      :is(.side-nav, .mobile-nav) button[data-page] { position: relative; }
      .nav-current-mark {
        position: absolute;
        pointer-events: none;
        border-radius: 4px;
        background: currentColor;
      }
      .side-nav .nav-current-mark { inset-inline-start: 0; top: 28%; height: 44%; width: 3px; }
      .mobile-nav .nav-current-mark { top: 0; left: 32%; width: 36%; height: 3px; }
      @media (prefers-reduced-motion: no-preference) {
        .nav-current-mark { animation: nav-arrive 180ms ease-out; }
        :is(.side-nav, .mobile-nav) button[data-page] svg { transition: transform 140ms ease; }
        :is(.side-nav, .mobile-nav) button[data-page]:active svg { transform: scale(.9); }
        @keyframes nav-arrive { from { opacity: 0; transform: scale(.5); } }
      }
    `),t.map(r=>a.default.createElement(n,{key:r.className,menu:r}))))})();
