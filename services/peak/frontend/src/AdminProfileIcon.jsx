import { useEffect, useRef, useState } from 'react';
import { UserRound } from 'lucide-react';

export function AdminProfileIcon() {
  const container = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const abort = new AbortController();
    let disposed = false;
    let animation;
    const sync = () => {
      if (!animation?.isLoaded) return;
      if (reduced.matches) animation.goToAndStop(animation.totalFrames - 1, true);
      else if (document.hidden) animation.pause();
      else if (animation.currentFrame < animation.totalFrames - 1) animation.play();
    };
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    (async () => {
      try {
        const [{ default: lottie }, response] = await Promise.all([
          import('lottie-web/build/player/lottie_light'),
          fetch(`${import.meta.env.BASE_URL}animations/profile-icon.json`, { signal: abort.signal }),
        ]);
        if (!response.ok) throw new Error('Profile icon unavailable');
        const animationData = await response.json();
        if (disposed) return;
        animation = lottie.loadAnimation({
          container: container.current, animationData,
          renderer: 'svg', loop: false, autoplay: false,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        });
        animation.addEventListener('DOMLoaded', () => {
          if (!disposed) { setReady(true); sync(); }
        });
      } catch { /* The plain profile icon remains if the decorative animation fails. */ }
    })();
    return () => {
      disposed = true;
      abort.abort();
      animation?.destroy();
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return <div className={`admin-profile-icon ${ready ? 'is-ready' : ''}`} aria-hidden="true">
    <span className="admin-profile-fallback"><UserRound size={36} strokeWidth={1.6} /></span>
    <div ref={container} className="admin-profile-lottie" />
  </div>;
}
