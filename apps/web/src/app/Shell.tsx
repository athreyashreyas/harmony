import { useEffect, useLayoutEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';
import { registerScroller } from './scrollMemory';
import { softTick } from '../lib/softTick';

// The app shell. A flex row at md+ (sidebar then content), a flex column on
// phone (content, with the bottom bar floating over it). The shell fills the real visible
// viewport set in native-feel.css. Only the inner region scrolls; the top
// safe-area inset lives on the content wrapper, outside the scroller, so
// content never slides under the status bar. The bottom nav is absolute
// within this shell (not position: fixed), so it can't drift on iOS; each tab
// screen's own bottom padding lets its content scroll clear of the bar.
export default function Shell() {
  const { pathname } = useLocation();
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Expose the live scroller so the habit back arrow can send Home to the top on
  // its way out (the shell stays mounted beneath the habit overlay).
  useEffect(() => {
    registerScroller(scrollerRef.current);
    return () => registerScroller(null);
  }, []);

  // Switching tabs lands at the top of the new tab, as before. Opening or closing
  // a habit does not change this pathname (the habit is an overlay above the tab),
  // so the tab's scroll is left untouched and preserved across a back gesture.
  useLayoutEffect(() => {
    scrollerRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden md:flex-row">
      <Sidebar />

      {/* pt-safe lives on main, outside the scroller, so content never slides
          under the status bar; a clean nested div does the actual scrolling. */}
      <main className="flex min-w-0 min-h-0 flex-1 flex-col pt-safe pl-safe pr-safe">
        <div ref={scrollerRef} className="scroll-ios min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </main>

      <BottomNav />
    </div>
  );
}

// Sidebar: hidden on phone, visible from md up (section 3, section 9.1).
function Sidebar() {
  return (
    <nav
      aria-label="Primary"
      className="hidden shrink-0 flex-col border-r border-parchment-edge bg-parchment-surface pt-safe pb-safe pl-safe md:flex md:w-60"
    >
      <div className="px-6 py-7">
        <span className="font-serif text-2xl text-accent-emphasis">Harmony</span>
      </div>
      <ul className="flex flex-col gap-1 px-3">
        {NAV_ITEMS.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.to === '/'}
              replace
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-card px-3 py-2.5 text-sm transition-colors',
                  isActive
                    ? 'bg-accent-tint text-accent-emphasis'
                    : 'text-ink-muted hover:bg-parchment-raised hover:text-ink-body',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <span className={isActive ? 'text-accent-emphasis' : 'text-ink-faint'}>{item.icon}</span>
                  <span className="font-medium">{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Bottom bar: visible on phone, hidden from md up. It floats, a rounded capsule
// clear of every screen edge with the page scrolling on underneath, and one
// highlight slides between the tabs.
//
// The highlight takes 27% of the bar, the proportion Audible uses, so it reads as
// a wide, easy pill. With five tabs that is more than an even share: the current
// tab opens out to fit it and the others close up a little, on the same curve.
const PILL = 27;
const REST = (100 - PILL) / (NAV_ITEMS.length - 1);

function BottomNav() {
  const { pathname } = useLocation();
  const activeIndex = NAV_ITEMS.findIndex((item) =>
    item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(`${item.to}/`),
  );

  return (
    <nav
      aria-label="Primary"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-5 pb-[var(--nav-gap)] md:hidden"
    >
      <div className="pointer-events-auto mx-auto h-[var(--nav-h)] max-w-md rounded-full bg-parchment-surface/90 p-1 shadow-nav backdrop-blur-xl" onClick={softTick}>
        <div className="relative flex h-full">
          {activeIndex >= 0 && (
            <span
              aria-hidden
              className={[
                'absolute inset-y-0 left-0 rounded-full bg-accent-wash shadow-[inset_0_1px_3px_rgb(var(--shadow-rgb)/0.16)]',
                'transition duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
              ].join(' ')}
              style={{
                width: `${PILL}%`,
                transform: `translateX(${(activeIndex * REST * 100) / PILL}%)`,
              }}
            />
          )}
          {NAV_ITEMS.map((item, i) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              replace
              style={{ flexGrow: i === activeIndex ? PILL : REST }}
              className={({ isActive }) =>
                [
                  'relative flex min-w-0 basis-0 flex-col items-center justify-center gap-0.5 rounded-full',
                  'tab-soft',
                  isActive ? 'text-accent-emphasis' : 'text-ink-muted active:bg-parchment-raised/70',
                ].join(' ')
              }
            >
              {item.icon}
              <span className="text-[10px] font-medium tracking-wide">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  );
}
