import { useEffect, useRef, useState } from 'react';

export function AdminLottieVisual() {
  const container = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const small = window.matchMedia('(max-width: 800px)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const abort = new AbortController();
    let disposed = false;
    let loading = false;
    let animation;
    let observer;
    const sync = () => {
      if (!animation?.isLoaded) return;
      if (reduced.matches) animation.goToAndStop(animation.totalFrames - 1, true);
      else if (small.matches || document.hidden) animation.pause();
      else animation.play();
    };
    const load = async () => {
      if (loading || animation || disposed || small.matches) return;
      loading = true;
      try {
        const [{ default: lottie }, response] = await Promise.all([
          import('lottie-web/build/player/lottie_light'),
          fetch(`${import.meta.env.BASE_URL}animations/connected-forms.json`, { signal: abort.signal }),
        ]);
        if (!response.ok) throw new Error('Animation unavailable');
        const data = await response.json();
        if (disposed) return;
        animation = lottie.loadAnimation({
          container: container.current,
          renderer: 'svg',
          loop: true,
          autoplay: false,
          animationData: data,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: false },
        });
        animation.addEventListener('DOMLoaded', () => {
          if (disposed) return;
          setReady(true);
          sync();
        });
        animation.addEventListener('data_failed', () => { if (!disposed) setReady(false); });
        observer = new ResizeObserver(() => animation?.resize());
        observer.observe(container.current);
      } catch (error) { if (!disposed) { setReady(false); console.warn('Login artwork could not load.', error); } }
      finally { loading = false; }
    };
    const screenChanged = () => { load(); sync(); };
    small.addEventListener('change', screenChanged);
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    load();
    return () => {
      disposed = true;
      abort.abort();
      observer?.disconnect();
      animation?.destroy();
      small.removeEventListener('change', screenChanged);
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return <aside className={`admin-login-art ${ready ? 'has-artwork' : ''}`} aria-label="Connected shapes illustration">
    <div className="admin-login-art-fallback" aria-hidden="true"><span /><span /><span /></div>
    <div ref={container} className={`admin-login-lottie ${ready ? 'is-ready' : ''}`} aria-hidden="true" />
  </aside>;
}
