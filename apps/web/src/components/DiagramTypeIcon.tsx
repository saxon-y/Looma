import type { DiagramType } from '@looma/shared';

const STROKE = 'currentColor';

export function DiagramTypeIcon({ type }: { type: DiagramType }) {
  return (
    <svg
      width="44"
      height="32"
      viewBox="0 0 44 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {type === 'whiteboard' && (
        <>
          <rect x="3" y="5" width="14" height="14" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <rect x="20" y="8" width="20" height="10" rx="2" stroke={STROKE} strokeWidth="1.4" />
          <path d="M8 24c4-5 8-2 12-6 3-3 7-1 12 2" stroke={STROKE} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {type === 'flowchart' && (
        <>
          <rect x="3" y="11" width="12" height="10" rx="5" stroke={STROKE} strokeWidth="1.4" />
          <rect x="18" y="11" width="12" height="10" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <path d="M33 16h4" stroke={STROKE} strokeWidth="1.4" />
          <polygon points="37,12.5 42,16 37,19.5" stroke={STROKE} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M15 16h3" stroke={STROKE} strokeWidth="1.4" />
        </>
      )}
      {type === 'swimlane' && (
        <>
          <rect x="3" y="4" width="38" height="24" rx="2" stroke={STROKE} strokeWidth="1.4" />
          <path d="M3 12h38M3 20h38M11 4v24" stroke={STROKE} strokeWidth="1.4" />
        </>
      )}
      {type === 'mindmap' && (
        <>
          <rect x="3" y="12" width="12" height="8" rx="4" stroke={STROKE} strokeWidth="1.4" />
          <path d="M15 16h6M21 16V8h6M21 16h6M21 16v8h6" stroke={STROKE} strokeWidth="1.4" />
          <rect x="27" y="5" width="12" height="6" rx="3" stroke={STROKE} strokeWidth="1.4" />
          <rect x="27" y="13" width="12" height="6" rx="3" stroke={STROKE} strokeWidth="1.4" />
          <rect x="27" y="21" width="12" height="6" rx="3" stroke={STROKE} strokeWidth="1.4" />
        </>
      )}
      {type === 'orgchart' && (
        <>
          <rect x="15" y="3" width="14" height="7" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <path d="M22 10v4M10 14h24M10 14v4M34 14v4" stroke={STROKE} strokeWidth="1.4" />
          <rect x="3" y="18" width="14" height="7" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <rect x="27" y="18" width="14" height="7" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
        </>
      )}
      {type === 'uml' && (
        <>
          <rect x="4" y="4" width="22" height="24" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <path d="M4 11h22M4 20h22" stroke={STROKE} strokeWidth="1.4" />
          <circle cx="35" cy="9" r="3" stroke={STROKE} strokeWidth="1.4" />
          <path d="M35 12v7M31 15h8M32 24l3-5 3 5" stroke={STROKE} strokeWidth="1.4" />
        </>
      )}
      {type === 'er' && (
        <>
          <rect x="3" y="10" width="14" height="12" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <polygon points="27,8 35,16 27,24 19,16" stroke={STROKE} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M17 16h2" stroke={STROKE} strokeWidth="1.4" />
          <ellipse cx="38" cy="16" rx="4" ry="6" stroke={STROKE} strokeWidth="1.4" />
        </>
      )}
      {type === 'bpmn' && (
        <>
          <circle cx="8" cy="16" r="5" stroke={STROKE} strokeWidth="1.4" />
          <rect x="16" y="11" width="12" height="10" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <polygon points="36,10 42,16 36,22 30,16" stroke={STROKE} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M13 16h3M28 16h2" stroke={STROKE} strokeWidth="1.4" />
        </>
      )}
      {type === 'gantt' && (
        <>
          <path d="M4 6h36" stroke={STROKE} strokeWidth="1.4" />
          <rect x="6" y="11" width="18" height="5" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <rect x="14" y="19" width="16" height="5" rx="1.5" stroke={STROKE} strokeWidth="1.4" />
          <polygon points="36,21.5 39,19 42,21.5 39,24" stroke={STROKE} strokeWidth="1.4" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
