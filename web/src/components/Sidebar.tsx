import { NavLink, useNavigate } from 'react-router-dom';
import { getUser, logout } from '../lib/api';
import { groupedNavForRole } from '../lib/nav';
import { LogoutIcon } from './compactIcons';

export default function Sidebar() {
  const user = getUser();
  const groups = groupedNavForRole(user?.role);
  const navigate = useNavigate();

  return (
    <aside className="hidden shrink-0 flex-col border-r border-line bg-surface md:flex md:h-dvh md:w-[72px] md:overflow-y-auto lg:w-64">
      <div className="flex items-center justify-center gap-3 px-3 py-5 lg:justify-start lg:px-5">
        <img src="/icon.svg" alt="" className="h-9 w-9 shrink-0 rounded-xl" />
        <div className="hidden leading-none lg:block">
          <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted">kemana</div>
          <div className="text-lg font-extrabold tracking-tight text-ink">uangku</div>
        </div>
      </div>

      <nav aria-label="Main" className="flex flex-1 flex-col gap-5 px-3 pt-2">
        {groups.map((g, gi) => (
          <div key={g.group} className={gi > 0 ? 'border-t border-line pt-4 lg:border-t-0 lg:pt-0' : ''}>
            <div className="mb-1.5 hidden px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-muted lg:block">
              {g.label}
            </div>
            <div className="flex flex-col gap-1">
              {g.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={item.label}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center justify-center gap-3 rounded-[14px] px-3 py-2.5 text-sm font-semibold transition-colors lg:justify-start ${
                      isActive
                        ? 'bg-brand text-white'
                        : 'text-muted hover:bg-surface-2 hover:text-ink'
                    }`
                  }
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {item.icon}
                  </svg>
                  <span className="hidden lg:inline">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        {user && (
          <div className="mb-2 hidden items-center gap-3 px-2 py-1 lg:flex">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
              {user.username.slice(0, 1).toUpperCase()}
            </span>
            <span className="truncate text-sm font-semibold text-ink">{user.username}</span>
          </div>
        )}
        <button
          type="button"
          title="Logout"
          onClick={async () => {
            await logout(navigate);
          }}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-[14px] px-3 py-2.5 text-sm font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink lg:justify-start"
        >
          <LogoutIcon size={18} />
          <span className="hidden lg:inline">Logout</span>
        </button>
      </div>
    </aside>
  );
}
