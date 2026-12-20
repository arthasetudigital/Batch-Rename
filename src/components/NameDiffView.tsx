import React, { useMemo } from 'react';
import { computeTextDiff } from '../utils/nameDiff';

interface NameDiffViewProps {
  oldBase: string;
  newBase: string;
  oldExt: string;
  newExt: string;
  className?: string;
}

/**
 * Renders an inline character-level diff between original and proposed file names:
 * removed characters appear struck-through in red, added characters highlighted in emerald/green.
 */
export const NameDiffView: React.FC<NameDiffViewProps> = ({
  oldBase,
  newBase,
  oldExt,
  newExt,
  className = '',
}) => {
  const baseSegments = useMemo(() => computeTextDiff(oldBase, newBase), [oldBase, newBase]);
  const extChanged = oldExt !== newExt;

  return (
    <span className={`font-mono ${className}`} data-testid="name-diff-view">
      {baseSegments.map((seg, idx) => {
        if (seg.kind === 'removed') {
          return (
            <del
              key={`r-${idx}`}
              className="bg-red-100/90 text-red-700 line-through decoration-red-500/80 rounded-[3px] px-[2px] font-normal"
            >
              {seg.text}
            </del>
          );
        }
        if (seg.kind === 'added') {
          return (
            <ins
              key={`a-${idx}`}
              className="bg-emerald-100/95 text-emerald-800 rounded-[3px] px-[2px] no-underline font-semibold"
            >
              {seg.text}
            </ins>
          );
        }
        return (
          <span key={`e-${idx}`} className="text-ink">
            {seg.text}
          </span>
        );
      })}
      {extChanged ? (
        <>
          {oldExt && (
            <del className="bg-red-100/90 text-red-700 line-through decoration-red-500/80 rounded-[3px] px-[2px] font-normal">
              {oldExt}
            </del>
          )}
          {newExt && (
            <ins className="bg-emerald-100/95 text-emerald-800 rounded-[3px] px-[2px] no-underline font-semibold">
              {newExt}
            </ins>
          )}
        </>
      ) : (
        <span className="text-ink-secondary">{newExt || oldExt}</span>
      )}
    </span>
  );
};
