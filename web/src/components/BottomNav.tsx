import { NavLink } from 'react-router-dom';
import { getUser } from '../lib/api';
import { navItemsForRole } from '../lib/nav';

export default function BottomNav() {
  const items = navItemsForRole(getUser()?.role);

  return (
    <nav
      aria-label="Main"
      className="flex shrink-0 items-stretch border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,.06)] md:hidden"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 pb-2 pt-1.5 text-[11px] transition-colors ${
              isActive ? 'font-bold text-accent' : 'font-semibold text-muted'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={`flex items-center justify-center rounded-xl px-4 py-1 transition-colors ${
                  isActive ? 'bg-accent/10' : ''
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="22"
                  height="22"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={isActive ? 2.2 : 1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {item.icon}
                </svg>
              </span>
              <span>{item.mobileLabel ?? item.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
