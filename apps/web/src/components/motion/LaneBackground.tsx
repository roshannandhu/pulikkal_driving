import { useEffect, useState } from 'react';
import './lane-background.css';

export interface LaneBackgroundProps {
  className?: string;
}

/**
 * M-lane-bg (docs/08 §4.6): pure CSS dashed lane markings on black.
 * No JS animation loop; pauses via data-paused while the tab is hidden.
 */
export function LaneBackground({ className }: LaneBackgroundProps) {
  const [paused, setPaused] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  return (
    <div
      data-motion="M-lane-bg"
      data-paused={paused ? 'true' : 'false'}
      aria-hidden="true"
      className={`lane-bg ${className ?? ''}`}
    >
      <div className="lane-road">
        <div className="lane" />
        <div className="lane" />
        <div className="lane" />
      </div>
    </div>
  );
}
