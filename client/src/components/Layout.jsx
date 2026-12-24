import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
  LayoutDashboard, IdCard, FileHeart, ShieldCheck, CalendarDays, History, UserCog, Users, ScanLine, Building2,
  Stethoscope, ScrollText, Bell, LogOut, Menu, X, Settings, Bot, CheckCheck, AlertTriangle, Upload, FileText, FlaskConical,
  Activity, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api, subscribe } from '../lib/api';
import { timeAgo, ROLE_LABEL } from '../lib/utils';
import Logo from './Logo';
import { Avatar, PageLoader } from './ui';
import ErrorBoundary from './ErrorBoundary';

const NAV = {
  patient: [
    { to: '/patient/card', label: 'Health Card', icon: IdCard },
    { to: '/patient/records', label: 'My Health Records', icon: FileHeart },
    { to: '/patient/appointments', label: 'Appointments', icon: CalendarDays },
    { to: '/patient/documents', label: 'Upload Documents', icon: Upload },
    { to: '/patient/consents', label: 'Consent & Sharing', icon: ShieldCheck },
  ],
  doctor: [
    { to: '/doctor', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/doctor/patients', label: 'My Patients', icon: Users },
    { to: '/doctor/scan', label: 'Scan / Find Patient', icon: ScanLine },
    { to: '/doctor/appointments', label: 'Appointments', icon: CalendarDays },
    { to: '/doctor/consents', label: 'Access Requests', icon: ShieldCheck },
  ],
  hospital_admin: [
    { to: '/hospital', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/hospital/scan', label: 'Scan & Assign', icon: ScanLine },
    { to: '/hospital/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/hospital/doctor-dashboard', label: 'Doctor Dashboard', icon: Activity },
    { to: '/hospital/patients', label: 'Patients & Registration', icon: Users },
    { to: '/hospital/appointments', label: 'Appointments', icon: CalendarDays },
    { to: '/hospital/settings', label: 'Settings & Privacy', icon: ShieldCheck },
    { to: '/hospital/audit', label: 'Audit Trail', icon: ScrollText },
  ],
  lab: [
    { to: '/lab', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/lab/scan', label: 'Scan / Find Patient', icon: ScanLine },
    { to: '/lab/upload', label: 'Upload Report', icon: Upload },
    { to: '/lab/reports', label: 'My Reports', icon: FileText },
  ],
  super_admin: [
    { to: '/admin', label: 'Network Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/hospitals', label: 'Hospitals', icon: Building2 },
    { to: '/admin/labs', label: 'Laboratories', icon: FlaskConical },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/audit', label: 'Audit Ledger', icon: ScrollText },
  ],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('mnx_nav_collapsed') === '1');
  const loc = useLocation();
  useEffect(() => setMobileOpen(false), [loc.pathname]);
  const items = NAV[user.role] || [];
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem('mnx_nav_collapsed', next ? '1' : '0');
      return next;
    });

  const sidebar = (collapsedView, showToggle = false) => (
    <div className={clsx('relative flex h-full flex-col border-r border-blue-100 bg-blue-100 text-slate-600', collapsedView && 'items-center')}>
      {showToggle && (
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsedView ? 'Open menu' : 'Close menu'}
          title={collapsedView ? 'Open menu' : 'Close menu'}
          className="absolute top-20 -right-3 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-blue-200 bg-white text-blue-700 shadow-md transition hover:bg-blue-50"
        >
          {collapsedView ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>
      )}
      <div className={clsx('flex h-16 shrink-0 items-center', collapsedView ? 'justify-center px-2' : 'px-5')}>
        <Logo to={items[0]?.to} showText={!collapsedView} />
      </div>
      <nav className={clsx('flex-1 space-y-1 overflow-y-auto pb-2 scrollbar-thin', collapsedView ? 'px-2' : 'px-3')}>
        {items.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            title={collapsedView ? n.label : undefined}
            className={({ isActive }) =>
              clsx('flex items-center rounded-lg py-2.5 text-sm font-medium transition', collapsedView ? 'justify-center px-0' : 'gap-3 px-3', isActive ? 'bg-white text-blue-700 shadow-sm ring-1 ring-blue-100' : 'hover:bg-white/70 hover:text-blue-800')
            }
          >
            <n.icon className={clsx('shrink-0', collapsedView ? 'h-5 w-5' : 'h-[18px] w-[18px]')} />
            {!collapsedView && n.label}
          </NavLink>
        ))}
      </nav>
      {collapsedView ? (
        <div className="mb-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-blue-100" title={`${ROLE_LABEL[user.role]} · ${user.name}`}>
          <Avatar name={user.name} className="h-9 w-9 text-xs" />
        </div>
      ) : (
        <div className="mx-3 mb-3 shrink-0 rounded-xl bg-white p-3 shadow-sm ring-1 ring-blue-100">
          <div className="flex items-center gap-3">
            <Avatar name={user.name} className="h-9 w-9 text-xs" />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold tracking-widest text-blue-600 uppercase">{ROLE_LABEL[user.role]}</p>
              <p className="truncate text-sm font-semibold text-slate-900">{user.role === 'doctor' ? `Dr. ${user.name}` : user.name}</p>
            </div>
          </div>
          <div className="mt-2 space-y-0.5 border-t border-blue-100 pt-2">
            {user.email && <p className="truncate text-xs text-slate-500">{user.email}</p>}
            {user.hospital && <p className="truncate text-xs text-slate-500">{user.hospital.name}</p>}
            {user.lab && <p className="truncate text-xs text-slate-500">{user.lab.city} · {user.lab.code}</p>}
            {user.patient && <p className="font-mono text-xs text-blue-700">{user.patient.health_id}</p>}
          </div>
        </div>
      )}
      <div className={clsx('w-full space-y-1 border-t border-blue-100', collapsedView ? 'px-2 py-3' : 'p-3')}>
        <NavLink to="/settings" title={collapsedView ? 'Settings' : undefined} className={({ isActive }) => clsx('flex items-center rounded-lg py-2 text-sm', collapsedView ? 'justify-center px-0' : 'gap-3 px-3', isActive ? 'bg-white font-semibold text-blue-800 shadow-sm ring-1 ring-blue-100' : 'hover:bg-white/70 hover:text-blue-800')}>
          <Settings className="h-4 w-4 shrink-0" /> {!collapsedView && 'Settings'}
        </NavLink>
        <button onClick={logout} title={collapsedView ? 'Sign out' : undefined} className={clsx('flex w-full items-center rounded-lg py-2 text-sm hover:bg-rose-50 hover:text-rose-600', collapsedView ? 'justify-center px-0' : 'gap-3 px-3')}>
          <LogOut className="h-4 w-4 shrink-0" /> {!collapsedView && 'Sign out'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-full">
      <aside className={clsx('no-print relative hidden shrink-0 transition-[width] duration-200 lg:block', collapsed ? 'w-20' : 'w-64')}>
        {sidebar(collapsed, true)}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">{sidebar(false)}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur sm:px-6">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <div className="flex-1" />
          <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 sm:flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Secure session
          </span>
          <Notifications />
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
            <ErrorBoundary key={loc.pathname}>
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unread: 0 });
  const nav = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    api.get('/notifications').then(setData).catch(() => {});
    return subscribe((event, payload) => {
      if (event === 'notification') {
        setData((d) => ({ items: [payload, ...d.items].slice(0, 50), unread: d.unread + 1 }));
        const fn = payload.type === 'emergency' ? toast.error : payload.type === 'success' ? toast.success : toast;
        fn(<span><b>{payload.title}</b><br /><span className="text-xs">{payload.body}</span></span>, { duration: 6000, icon: payload.type === 'emergency' ? <AlertTriangle className="h-5 w-5 text-rose-600" /> : undefined });
        window.dispatchEvent(new CustomEvent('mnx:notify', { detail: payload }));
      }
      if (event === 'consent') window.dispatchEvent(new CustomEvent('mnx:consent', { detail: payload }));
    });
  }, []);

  useEffect(() => {
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const readAll = async () => {
    await api.post('/notifications/read-all');
    setData((d) => ({ items: d.items.map((i) => ({ ...i, read: 1 })), unread: 0 }));
  };
  const openItem = async (n) => {
    if (!n.read) {
      api.post(`/notifications/${n.id}/read`).catch(() => {});
      setData((d) => ({ items: d.items.map((i) => (i.id === n.id ? { ...i, read: 1 } : i)), unread: Math.max(0, d.unread - 1) }));
    }
    setOpen(false);
    if (n.link) nav(n.link);
  };
  const dot = { emergency: 'bg-rose-500', warning: 'bg-amber-500', success: 'bg-emerald-500', consent: 'bg-blue-600', info: 'bg-teal-500' };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Notifications">
        <Bell className="h-7 w-7" />
        {data.unread > 0 && <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{data.unread}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 z-50 mt-2 w-[22rem] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold text-slate-800">Notifications</p>
            {data.unread > 0 && (
              <button onClick={readAll} className="flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto scrollbar-thin">
            {data.items.length === 0 && <p className="p-6 text-center text-sm text-slate-500">You're all caught up.</p>}
            {data.items.map((n) => (
              <button key={n.id} onClick={() => openItem(n)} className={clsx('flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50', !n.read && 'bg-sky-50/50')}>
                <span className={clsx('mt-1.5 h-2 w-2 shrink-0 rounded-full', dot[n.type] || 'bg-slate-400')} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">{n.title}</span>
                  <span className="block text-xs text-slate-600">{n.body}</span>
                  <span className="mt-0.5 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
