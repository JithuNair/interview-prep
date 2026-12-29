import { lazy, Suspense } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import { useTheme } from './lib/theme';
import QuestBoard from './features/quest-board/QuestBoard';

const PracticePage = lazy(() => import('./features/practice/PracticePage'));
const GateTestPage = lazy(() => import('./features/mock-test/GateTestPage'));
const MockSetup = lazy(() => import('./features/mock-test/MockSetup'));
const MockRun = lazy(() => import('./features/mock-test/MockRun'));
const MockReport = lazy(() => import('./features/mock-test/MockReport'));
const Flashcards = lazy(() => import('./features/flashcards/Flashcards'));
const CaseList = lazy(() => import('./features/case-room/CaseList'));
const CasePage = lazy(() => import('./features/case-room/CasePage'));
const ProgressPage = lazy(() => import('./features/quest-board/ProgressPage'));
const BrowsePage = lazy(() => import('./features/practice/BrowsePage'));
const SelfTest = lazy(() => import('./features/selftest/SelfTest'));

const NAV = [
  { to: '/', label: 'Quest Board', end: true },
  { to: '/browse', label: 'Practice' },
  { to: '/mock', label: 'Mock Test' },
  { to: '/flashcards', label: 'Flashcards' },
  { to: '/cases', label: 'Case Room' },
  { to: '/progress', label: 'Progress' },
];

function Logo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="h-7 w-7">
      <rect width="32" height="32" rx="7" className="fill-ink-800 dark:fill-ink-700" />
      <path d="M7 24V9l9 9 9-9v15" fill="none" stroke="#34d399" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const isMockRun = location.pathname.startsWith('/mock/run') || /\/gate\/.+\/test/.test(location.pathname);

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only-focusable fixed left-2 top-2 z-50 rounded bg-emerald-600 px-3 py-2 text-white">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-ink-700 dark:bg-ink-900/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
          <NavLink to="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="Measure Lab home">
            <Logo />
            <span className="text-lg">Measure Lab</span>
          </NavLink>
          {!isMockRun && (
            <nav aria-label="Main" className="flex flex-wrap gap-1 text-sm">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    `rounded-md px-2.5 py-1.5 ${
                      isActive
                        ? 'bg-slate-200 font-medium text-slate-900 dark:bg-ink-700 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ink-800'
                    }`
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="ml-auto">
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-ghost"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? '☀ Light' : '☾ Dark'}
            </button>
          </div>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 outline-none">
        <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
          <Routes>
            <Route path="/" element={<QuestBoard />} />
            <Route path="/browse" element={<BrowsePage />} />
            <Route path="/practice/:id" element={<PracticePage />} />
            <Route path="/gate/:gateId/test" element={<GateTestPage />} />
            <Route path="/mock" element={<MockSetup />} />
            <Route path="/mock/run" element={<MockRun />} />
            <Route path="/mock/report/:attemptId" element={<MockReport />} />
            <Route path="/flashcards" element={<Flashcards />} />
            <Route path="/cases" element={<CaseList />} />
            <Route path="/cases/:id" element={<CasePage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/selftest" element={<SelfTest />} />
            <Route path="*" element={<p>Page not found.</p>} />
          </Routes>
        </Suspense>
      </main>
      <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500 dark:border-ink-700 dark:text-slate-400">
        Measure Lab is open source under Apache 2.0. Everything runs in your browser; your progress stays on this device.
      </footer>
    </div>
  );
}
