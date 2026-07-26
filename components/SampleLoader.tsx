"use client";

import { SAMPLES } from "@/lib/samples";

interface SampleLoaderProps {
  onLoad: (sampleId: string) => void;
  disabled?: boolean;
}

export function SampleLoader({ onLoad, disabled }: SampleLoaderProps) {
  return (
    <div className="sample-loader">
      <span className="sample-label">Try a sample</span>
      <div className="sample-buttons">
        {SAMPLES.map((s) => (
          <button
            key={s.id}
            type="button"
            className="sample-btn"
            disabled={disabled}
            onClick={() => onLoad(s.id)}
            title={s.blurb}
          >
            <span className="sample-title">{s.title}</span>
            <span className="sample-blurb">{s.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
