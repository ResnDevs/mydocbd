import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  ChevronRight,
  HelpCircle,
  Plus,
  Search,
  ChevronDown,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { NavItem, Notification, PortalRole } from '@connected-care/types';
import { adminNav, assistantNav, backendNav, doctorNav, labNav, orgNav, patientNav, portalConfigs, portalHelpHref, mobileBottomNav } from '../nav-config';
import { getNavIcon } from '../icons';
import { isAndroidApp } from '../lib/android-app';

export interface PortalLayoutProps {
  role: PortalRole;
  activePage: string;
  title: string;
  breadcrumb?: string;
  primaryAction?: { label: string; href: string };
  notifications?: Notification[];
  children: ReactNode;
  onSearch?: (query: string) => void;
  onLogout?: () => void;
  /** Mark a single notification read (called when its bell item is clicked). */
  onNotificationClick?: (id: string) => void;
  /** Mark every notification read. */
  onMarkAllRead?: () => void;
  userName?: string;
  userRole?: string;
  userInit?: string;
  navItems?: NavItem[];
  portalLabel?: string;
  sidebarVariant?: 'dark' | 'light';
  showExitAdmin?: boolean;
  /** Portal UI language (EN / বাং) */
  locale?: 'en' | 'bn';
  onLocaleChange?: (locale: 'en' | 'bn') => void;
  showLangToggle?: boolean;
  breadcrumbPrefix?: string;
  /** Controls placed first in the top bar -- the branch switcher. */
  topActions?: ReactNode;
  /**
   * Row height and padding scale. Clinical portals default to `compact` — a
   * 40-patient queue should not scroll for three screens — and the patient
   * portal to `comfortable` for thumb reach. Override per page if a screen
   * genuinely needs the other.
   */
  density?: Density;
}

export type Density = 'compact' | 'default' | 'comfortable';

/** Density is a property of the job, not the user: reception and the bench scan, patients read. */
const densityByRole: Record<PortalRole, Density> = {
  doctor: 'compact',
  assistant: 'compact',
  admin: 'compact',
  backend: 'compact',
  org: 'default',
  patient: 'comfortable',
  // The bench scans a worklist all day.
  lab: 'compact',
};

const navByRole: Record<PortalRole, NavItem[]> = {
  doctor: doctorNav,
  assistant: assistantNav,
  admin: adminNav,
  patient: patientNav,
  backend: backendNav,
  org: orgNav,
  lab: labNav,
};

const profileLinks: Record<PortalRole, Array<{ label: string; href: string; danger?: boolean }>> = {
  doctor: [
    { label: 'Profile', href: '/app/profile' },
    { label: 'Settings', href: '/app/settings' },
    { label: 'Subscription & Billing', href: '/app/billing' },
    { label: 'Log out', href: '/login', danger: true },
  ],
  assistant: [
    { label: 'Settings', href: '/desk/settings' },
    { label: 'Log out', href: '/login', danger: true },
  ],
  admin: [
    { label: 'Settings', href: '/admin/settings' },
    { label: 'Log out', href: '/login', danger: true },
  ],
  patient: [
    { label: 'Profile', href: '/patient/desktop/profile' },
    { label: 'Log out', href: '/login', danger: true },
  ],
  backend: [
    { label: 'My account', href: '/backend/account' },
    { label: 'API status', href: '/backend/status' },
    { label: 'Platform settings', href: '/backend/cms/settings' },
    { label: 'Log out', href: '/login', danger: true },
  ],
  org: [
    { label: 'Doctors', href: '/org/doctors' },
    { label: 'Billing', href: '/org/billing' },
    { label: 'Log out', href: '/login', danger: true },
  ],
  lab: [
    { label: 'Worklist', href: '/lab' },
    { label: 'Log out', href: '/login', danger: true },
  ],
};

function bottomNavActive(href: string, pathname: string): boolean {
  const rootPaths = ['/backend', '/admin', '/org', '/desk', '/app/dashboard', '/patient/desktop'];
  if (rootPaths.includes(href)) {
    return pathname === href || pathname === `${href}/`;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PortalLayout({
  role,
  activePage,
  title,
  breadcrumb,
  primaryAction,
  notifications = [],
  children,
  onSearch,
  onLogout,
  onNotificationClick,
  onMarkAllRead,
  userName,
  userRole,
  userInit,
  navItems,
  portalLabel,
  sidebarVariant = 'dark',
  showExitAdmin = false,
  locale = 'en',
  onLocaleChange,
  showLangToggle = false,
  breadcrumbPrefix,
  density,
  topActions,
}: PortalLayoutProps) {
  const base = portalConfigs[role];
  const config = {
    ...base,
    portalLabel: portalLabel ?? base.portalLabel,
    userName: userName ?? base.userName,
    userRole: userRole ?? base.userRole,
    userInit: userInit ?? base.userInit,
    breadcrumbPrefix: breadcrumbPrefix ?? base.breadcrumbPrefix,
  };
  const nav = navItems ?? navByRole[role];
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Desktop-only: collapse the pinned sidebar to reclaim width. Persisted.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => typeof localStorage !== 'undefined' && localStorage.getItem('cc_sidebar_collapsed') === '1',
  );
  const toggleSidebar = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 680px)').matches) {
      setSidebarOpen((o) => !o);
    } else {
      setSidebarCollapsed((c) => {
        const next = !c;
        try {
          localStorage.setItem('cc_sidebar_collapsed', next ? '1' : '0');
        } catch {
          /* ignore */
        }
        return next;
      });
    }
  };
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const sbNavRef = useRef<HTMLElement>(null);
  const location = useLocation();
  const unread = notifications.filter((n) => n.unread).length;
  const navScrollKey = `portal-nav-scroll-${role}`;
  const androidApp = isAndroidApp();
  const bottomTabs = mobileBottomNav[role] ?? [];

  useLayoutEffect(() => {
    const el = sbNavRef.current;
    if (!el) return;
    const saved = sessionStorage.getItem(navScrollKey);
    if (saved) el.scrollTop = Number(saved);
  });

  useEffect(() => {
    const el = sbNavRef.current;
    if (!el) return;
    const save = () => sessionStorage.setItem(navScrollKey, String(el.scrollTop));
    el.addEventListener('scroll', save, { passive: true });
    return () => el.removeEventListener('scroll', save);
  }, [navScrollKey]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.classList.toggle('portal-sidebar-open', sidebarOpen);
    return () => document.body.classList.remove('portal-sidebar-open');
  }, [sidebarOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!notifOpen && !profileOpen) return;
    const close = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('.notif-wrap') && !t.closest('.tb-profile')) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [notifOpen, profileOpen]);

  const crumbs = breadcrumb
    ? breadcrumb.split('>').map((s) => s.trim())
    : [title];

  return (
    <div
      className={`app portal-${role}${sidebarOpen ? ' sidebar-open' : ''}${sidebarCollapsed ? ' sidebar-collapsed' : ''}${sidebarVariant === 'light' ? ' sidebar-light' : ''}${androidApp ? ' android-shell' : ''}`}
      data-density={density ?? densityByRole[role]}
      lang={locale}
    >
      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className="sidebar">
        <div className="sb-brand">
          <div className="sb-logo" style={{ background: config.logoGradient }}>
            C
          </div>
          <div>
            <div className="sb-brand-name">MyDocBD</div>
            <div className="sb-brand-sub">{config.portalLabel}</div>
          </div>
          <button
            type="button"
            className="sb-close"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <nav className="sb-nav" ref={sbNavRef}>
          {nav.map((item, i) => {
            if (item.sec) {
              return (
                <div key={`sec-${i}`} className="sb-section">
                  {item.sec}
                </div>
              );
            }
            const Icon = getNavIcon(item.icon);
            const active = item.id === activePage;
            return (
              <Link
                key={item.id}
                to={item.href!}
                className={`sb-link${active ? ' active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.badge && <span className="sb-badge">{item.badge}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="sb-foot">
          <Link
            to={
              role === 'doctor'
                ? '/app/dashboard'
                : role === 'assistant'
                  ? '/desk'
                  : role === 'patient'
                    ? '/patient/desktop/profile'
                    : role === 'backend'
                      ? '/backend'
                      : '/admin'
            }
            className="sb-doc"
          >
            <div className="sb-avatar avatar-init" style={{ background: config.userGrad }}>
              {config.userInit}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="sb-doc-name">{config.userName}</div>
              <div className="sb-doc-role">{config.userRole}</div>
            </div>
          </Link>
          {showExitAdmin && (
            <Link to="/" className="sb-exit-admin" onClick={() => setSidebarOpen(false)}>
              <LogOut size={16} />
              Exit console
            </Link>
          )}
        </div>
      </aside>
      <div className="main">
        {androidApp && (
          <div className="cc-android-brand" aria-hidden="true">
            <span className="cc-android-brand-logo">C</span>
            <span className="cc-android-brand-text">MyDocBD</span>
          </div>
        )}
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label={sidebarOpen || !sidebarCollapsed ? 'Collapse menu' : 'Expand menu'}
            aria-expanded={sidebarOpen || !sidebarCollapsed}
            onClick={toggleSidebar}
          >
            <Menu size={20} />
          </button>
          <div className="crumb">
            <span style={{ opacity: 0.6 }}>{config.breadcrumbPrefix}</span>
            <ChevronRight size={14} style={{ opacity: 0.5 }} />
            {crumbs.map((c, i) => (
              <span key={i}>
                {i > 0 && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
                {i === crumbs.length - 1 ? <b>{c}</b> : c}
              </span>
            ))}
          </div>
          <label className={`searchbar${role === 'patient' ? ' searchbar-hidden' : ''}`}>
            <Search size={16} />
            <input
              ref={searchRef}
              placeholder={
                androidApp
                  ? ''
                  : role === 'assistant'
                    ? 'Search patient by name, phone, ID…'
                    : 'Search patient by name, phone, ID, token…'
              }
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                onSearch?.(e.target.value);
              }}
            />
            {!androidApp && <kbd>⌘K</kbd>}
          </label>
          <div className="top-actions">
            {topActions}
            {primaryAction && (
              <Link to={primaryAction.href} className="btn btn-primary btn-sm">
                <Plus size={16} />
                {primaryAction.label}
              </Link>
            )}
            <Link to={portalHelpHref[role]} className="icon-btn" title="Help & FAQ">
              <HelpCircle size={18} />
            </Link>
            {showLangToggle && onLocaleChange && (
              <div className="lang-toggle portal-lang-toggle">
                <button type="button" className={locale === 'en' ? 'on' : ''} onClick={() => onLocaleChange('en')}>
                  EN
                </button>
                <button type="button" className={locale === 'bn' ? 'on' : ''} onClick={() => onLocaleChange('bn')}>
                  বাং
                </button>
              </div>
            )}
            <div className="notif-wrap">
              <button
                type="button"
                className="icon-btn"
                title="Notifications"
                onClick={(e) => {
                  e.stopPropagation();
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                }}
              >
                {unread > 0 && <span className="dot" />}
                <Bell size={18} />
              </button>
              {notifOpen && (
                <div className="notif-panel show">
                  <div className="notif-h">
                    <h4>Notifications</h4>
                    {unread > 0 && <span className="badge b-orange">{unread} new</span>}
                    {unread > 0 && onMarkAllRead && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ marginLeft: 'auto' }}
                        onClick={() => onMarkAllRead()}
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      className="notif-close"
                      aria-label="Close notifications"
                      onClick={() => setNotifOpen(false)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="notif-list">
                    {notifications.length === 0 ? (
                      <p className="notif-empty">No new alerts right now</p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          to={n.href || '#'}
                          className={`notif-item${n.unread ? ' unread' : ''}`}
                          onClick={() => {
                            if (n.unread) onNotificationClick?.(n.id);
                            setNotifOpen(false);
                          }}
                        >
                          <div
                            className="notif-ic"
                            style={
                              n.cat === 'vital'
                                ? { background: '#fdecea', color: '#c0392b' }
                                : n.cat === 'rx'
                                  ? { background: 'var(--tint-yellow)', color: '#8A7515' }
                                  : { background: 'var(--tint-blue)', color: '#2563A8' }
                            }
                          >
                            <Bell size={16} />
                          </div>
                          <div className="notif-tx">
                            <div className="t" dangerouslySetInnerHTML={{ __html: n.text }} />
                            <div className="m">{n.meta}</div>
                          </div>
                          {n.unread && <span className="notif-unreaddot" />}
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className={`tb-profile${profileOpen ? ' open' : ''}`}>
              <button
                type="button"
                className="tb-prof-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
              >
                <div className="av" style={{ background: config.userGrad }}>
                  {config.userInit}
                </div>
                <span className="nm">{config.userName}</span>
                <ChevronDown className="cv" size={15} />
              </button>
              {profileOpen && (
                <div className="tb-prof-menu">
                  <div className="tb-prof-head">
                    <div className="av" style={{ background: config.userGrad }}>
                      {config.userInit}
                    </div>
                    <div>
                      <div className="nm">{config.userName}</div>
                      <div className="em">{config.userRole}</div>
                    </div>
                  </div>
                  <nav>
                    {profileLinks[role].map((link, i) =>
                      link.danger ? (
                        <div key={link.label}>
                          {i > 0 && <div className="sep" />}
                          {onLogout ? (
                            <button
                              type="button"
                              className="danger"
                              style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', font: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px' }}
                              onClick={() => {
                                setProfileOpen(false);
                                onLogout();
                              }}
                            >
                              <LogOut size={17} />
                              {link.label}
                            </button>
                          ) : (
                            <Link
                              to={link.href}
                              className="danger"
                              onClick={() => setProfileOpen(false)}
                            >
                              <LogOut size={17} />
                              {link.label}
                            </Link>
                          )}
                        </div>
                      ) : (
                        <Link
                          key={link.label}
                          to={link.href}
                          onClick={() => setProfileOpen(false)}
                        >
                          {link.label}
                        </Link>
                      ),
                    )}
                  </nav>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className={`content pagefade${location.pathname.includes('history') ? '' : ''}`}>
          {children}
        </main>
        {androidApp && bottomTabs.length > 0 && (
          <nav className="cc-bottomnav" aria-label="Main navigation">
            {bottomTabs.map((item) => {
              const Icon = getNavIcon(item.icon);
              const active = bottomNavActive(item.href!, location.pathname);
              return (
                <Link
                  key={item.id}
                  to={item.href!}
                  className={`cc-bnav${active ? ' on' : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon size={20} strokeWidth={2} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}

export function Badge({
  variant = 'primary',
  children,
  dot = true,
}: {
  variant?: 'success' | 'orange' | 'yellow' | 'blue' | 'mint' | 'pink' | 'primary' | 'danger' | 'muted';
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span className={`badge b-${variant}`}>
      {dot && <i className="d" />}
      {children}
    </span>
  );
}

export function Card({
  children,
  className = '',
  hover,
  style,
}: {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div className={`card${hover ? ' card-hover' : ''} ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}

export function KpiTile({
  value,
  label,
  trend,
  trendUp,
  icon,
  iconBg,
  iconColor,
}: {
  value: string | number;
  label: string;
  trend?: string;
  trendUp?: boolean;
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
}) {
  return (
    <Card className="kpi">
      <div className="ico" style={{ background: iconBg, color: iconColor }}>
        {icon}
      </div>
      <div className="val tnum">{value}</div>
      <div className="lbl">{label}</div>
      {trend && (
        <div className={`trend${trendUp ? ' up' : ' down'}`}>{trend}</div>
      )}
    </Card>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="greet" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, marginBottom: 22, flexWrap: 'wrap' }}>
      <div>
        <h1 style={{ fontSize: 26 }}>{title}</h1>
        {subtitle && <p style={{ margin: '4px 0 0', color: 'var(--color-muted)', fontSize: 14 }}>{subtitle}</p>}
      </div>
      {actions && <div className="quick">{actions}</div>}
    </div>
  );
}
