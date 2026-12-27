import { Suspense, lazy, type ComponentProps } from 'react';
import ErrorBoundary from '../components/ErrorBoundary';
import type Map3DView from './Map3DView';

/**
 * Built, the bundle expects Cesium as a global from its own 6 MB script — see
 * `cesiumOnDemand` in vite.config.ts. The dev server serves it as a module.
 */
async function loadCesium(): Promise<void> {
  if (!import.meta.env.PROD || 'Cesium' in window) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('cesium/Cesium.js', document.baseURI).toString();
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('the 3D library could not be loaded'));
    document.head.append(script);
  });
}

const Globe = lazy(async () => {
  await loadCesium();
  return import('./Map3DView');
});

/** The globe, fetched the first time it is opened. */
export default function LazyMap3DView(props: ComponentProps<typeof Map3DView>) {
  return (
    <ErrorBoundary
      fallback={(message) => (
        <div className="map3d map3d-failed">
          <p>3D view unavailable — {message}. Reload the page to try again.</p>
        </div>
      )}
    >
      <Suspense fallback={<div className="map3d map3d-failed">Loading the 3D view…</div>}>
        <Globe {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
