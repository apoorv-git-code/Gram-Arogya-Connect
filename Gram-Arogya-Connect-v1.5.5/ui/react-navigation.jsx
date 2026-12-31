import React from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';

(() => {
  // Keep the original buttons, translated text nodes and event bindings intact.
  const menus = [...document.querySelectorAll('.side-nav, .mobile-nav')];
  if (!menus.length) return;

  function CurrentPage({ menu }) {
    const selected = () => menu.querySelector('button[data-page].is-active');
    const [button, setButton] = React.useState(selected);

    React.useLayoutEffect(() => {
      // navigate() also runs for history changes and shortcuts outside the menus.
      const observer = new MutationObserver(() => setButton(selected()));
      observer.observe(menu, { subtree: true, attributeFilter: ['class'] });
      setButton(selected());
      return () => observer.disconnect();
    }, [menu]);

    React.useLayoutEffect(() => {
      if (!button) return;
      button.setAttribute('aria-current', 'page');
      return () => button.removeAttribute('aria-current');
    }, [button]);

    return button && createPortal(
      <span aria-hidden="true" className="nav-current-mark" />, button
    );
  }

  const host = document.createElement('div');
  document.body.append(host);
  createRoot(host).render(<>
    <style>{`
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
    `}</style>
    {menus.map(menu => <CurrentPage key={menu.className} menu={menu} />)}
  </>);
})();
