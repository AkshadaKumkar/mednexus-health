import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Logo({ to = '/', light = false, size = 'md' }) {
  const s = size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  return (
    <Link to={to} className="flex items-center gap-2.5">
      <span className={`flex ${s} items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-teal-600 shadow-md shadow-sky-500/20`}>
        <Activity className="h-5 w-5 text-white" strokeWidth={2.5} />
      </span>
      <span className={`text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>
        Med<span className="bg-gradient-to-r from-sky-500 to-teal-500 bg-clip-text text-transparent">Nexus</span>
      </span>
    </Link>
  );
}
