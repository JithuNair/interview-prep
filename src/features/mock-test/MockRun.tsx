import { Navigate } from 'react-router-dom';
import { useBank } from '../../lib/content';
import { loadSitting } from './engine';
import SittingView from './SittingView';

export default function MockRun() {
  const { bank, error } = useBank();
  const sitting = loadSitting();
  if (!sitting) return <Navigate to="/mock" replace />;
  if (error) return <p className="text-rose-600">{error}</p>;
  if (!bank) return <p className="text-slate-500">Loading…</p>;
  return <SittingView bank={bank} initial={sitting} />;
}
