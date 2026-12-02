import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
import './index.css';
import { initMonitoring, captureSafeError } from './utils/monitoring.js';

initMonitoring();

class RootErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    captureSafeError(error, { area: 'RootErrorBoundary' });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#121113] p-6 text-center text-[#F6F1EE]">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#1A181B] p-6">
            <h1 className="text-[20px] font-medium">Agnnu paused to recover</h1>
            <p className="mt-2 text-[12.5px] text-[#A69CA0]">
              {this.state.error?.message || 'Something interrupted startup.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 h-10 rounded-xl bg-[#D98A99] px-5 text-[13px] font-semibold text-[#180D11]"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
});

const isNativeCapacitor = Boolean(window.Capacitor?.isNativePlatform?.());
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (import.meta.env.DEV || isNativeCapacitor) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    } else {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </RootErrorBoundary>
  </StrictMode>
);
