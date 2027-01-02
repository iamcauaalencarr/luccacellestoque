import { Suspense, lazy } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NeutralLinkPage } from './components/NeutralLinkPage';
import { RepairTrackingPage } from './components/RepairTrackingPage';
import { getAppRoutingConfig, resolveAppRoute } from './utils/appRouting';

const LazyStaffApp = lazy(() => import('./StaffApp'));
const LazyCatalogPage = lazy(() => import('./components/CatalogPage'));

function AppLoadingFallback() {
  return (
    <div className="min-h-dvh bg-[#09090B] text-white flex flex-col items-center justify-center gap-3 px-4">
      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:0ms]" />
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:150ms]" />
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:300ms]" />
      </div>
    </div>
  );
}

export default function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const route = resolveAppRoute(pathname, getAppRoutingConfig());

  if (route.view === 'tracking') {
    return (
      <ErrorBoundary>
        <RepairTrackingPage trackingToken={route.token} />
      </ErrorBoundary>
    );
  }

  if (route.view === 'catalog') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<AppLoadingFallback />}>
          <LazyCatalogPage />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (route.view === 'staff') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<AppLoadingFallback />}>
          <LazyStaffApp />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <NeutralLinkPage />
    </ErrorBoundary>
  );
}
