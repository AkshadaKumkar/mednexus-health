import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Logo({ to = '/', light = false, size = 'md', showText = true }) {
  const s = size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  return (
    <Link to={to} className="flex items-center gap-2.5">
      <span className={`flex ${s} shrink-0 items-center justify-center rounded-xl bg-blue-600 shadow-md shadow-blue-500/20`}>
        <Activity className="h-5 w-5 text-white" strokeWidth={2.5} />
      </span>
      {showText && (
        <span className={`text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>
          Med<span className={light ? 'text-blue-100' : 'text-blue-600'}>Nexus</span>
        </span>
      )}
    </Link>
  );
}
