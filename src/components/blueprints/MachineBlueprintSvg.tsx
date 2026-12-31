import React from 'react';
import type { BlueprintArchetype } from '../../types/domain';

interface Props {
  archetype: BlueprintArchetype;
  code: string;
  label?: string;
}

export const MachineBlueprintSvg: React.FC<Props> = ({ archetype, code, label }) => {
  const strokeMain = '#f2f2f2';
  const strokeAccent = '#fffa00';
  const strokeDim = 'rgba(255,255,255,0.28)';

  const renderShape = () => {
    switch (archetype) {
      case 'crane':
        return (
          <g stroke={strokeMain} strokeWidth="1.8" fill="none">
            <rect x="44" y="132" width="128" height="22" rx="10" />
            <circle cx="62" cy="143" r="6" />
            <circle cx="94" cy="143" r="6" />
            <circle cx="126" cy="143" r="6" />
            <circle cx="154" cy="143" r="6" />
            <rect x="54" y="96" width="94" height="32" />
            <rect x="122" y="102" width="22" height="18" stroke={strokeAccent} />
            <line x1="142" y1="100" x2="256" y2="26" strokeWidth="2.2" />
            <line x1="132" y1="96" x2="246" y2="22" strokeWidth="1.5" />
            <line x1="168" y1="84" x2="178" y2="68" stroke={strokeDim} />
            <line x1="196" y1="66" x2="206" y2="50" stroke={strokeDim} />
            <line x1="224" y1="48" x2="234" y2="32" stroke={strokeDim} />
            <line x1="254" y1="26" x2="254" y2="112" stroke={strokeAccent} strokeDasharray="4 3" />
            <path d="M248 112 h12 l-2 12 a5 5 0 0 1-8 0 z" stroke={strokeAccent} />
          </g>
        );
      case 'drill-rig':
        return (
          <g stroke={strokeMain} strokeWidth="1.8" fill="none">
            <rect x="58" y="134" width="112" height="20" rx="9" />
            <rect x="66" y="100" width="84" height="32" />
            <rect x="164" y="20" width="22" height="134" stroke={strokeAccent} />
            <line x1="164" y1="42" x2="186" y2="42" stroke={strokeDim} />
            <line x1="164" y1="64" x2="186" y2="64" stroke={strokeDim} />
            <line x1="164" y1="86" x2="186" y2="86" stroke={strokeDim} />
            <line x1="164" y1="108" x2="186" y2="108" stroke={strokeDim} />
            <rect x="156" y="68" width="38" height="28" fill="rgba(255,250,0,0.12)" stroke={strokeAccent} />
            <line x1="175" y1="96" x2="175" y2="162" strokeWidth="3" />
            <line x1="150" y1="100" x2="164" y2="54" />
            <line x1="150" y1="120" x2="164" y2="120" />
          </g>
        );
      case 'excavator':
        return (
          <g stroke={strokeMain} strokeWidth="1.8" fill="none">
            <rect x="48" y="134" width="118" height="20" rx="9" />
            <rect x="58" y="96" width="84" height="34" />
            <rect x="108" y="100" width="26" height="22" stroke={strokeAccent} />
            <polyline points="142,108 188,52 232,86 244,132" strokeWidth="2.4" />
            <path d="M236 130 l24 4 l-6 18 l-22 -8 z" stroke={strokeAccent} />
          </g>
        );
      case 'engine':
        return (
          <g stroke={strokeMain} strokeWidth="1.8" fill="none">
            <rect x="58" y="54" width="154" height="82" />
            <rect x="74" y="38" width="118" height="16" stroke={strokeAccent} />
            <circle cx="94" cy="96" r="18" />
            <circle cx="94" cy="96" r="7" stroke={strokeAccent} />
            <circle cx="152" cy="96" r="24" />
            <circle cx="152" cy="96" r="10" />
            <rect x="212" y="70" width="26" height="50" />
            <line x1="38" y1="136" x2="250" y2="136" stroke={strokeAccent} />
            <line x1="112" y1="54" x2="112" y2="136" stroke={strokeDim} strokeDasharray="3 3" />
            <line x1="186" y1="54" x2="186" y2="136" stroke={strokeDim} strokeDasharray="3 3" />
          </g>
        );
      case 'compressor':
      case 'generator':
      case 'powerpack':
      case 'ess':
        return (
          <g stroke={strokeMain} strokeWidth="1.8" fill="none">
            <rect x="44" y="48" width="196" height="94" />
            <rect x="56" y="60" width="66" height="44" stroke={strokeAccent} />
            <line x1="138" y1="64" x2="226" y2="64" />
            <line x1="138" y1="74" x2="226" y2="74" />
            <line x1="138" y1="84" x2="226" y2="84" />
            <line x1="138" y1="94" x2="226" y2="94" />
            <rect x="138" y="108" width="88" height="22" stroke={strokeDim} />
            <line x1="32" y1="146" x2="252" y2="146" strokeWidth="2.5" stroke={strokeAccent} />
            <circle cx="88" cy="82" r="12" stroke={strokeAccent} />
          </g>
        );
      case 'si-drill':
        return (
          <g stroke={strokeMain} strokeWidth="1.8" fill="none">
            <line x1="82" y1="148" x2="142" y2="26" strokeWidth="2" />
            <line x1="202" y1="148" x2="142" y2="26" strokeWidth="2" />
            <line x1="142" y1="26" x2="142" y2="156" stroke={strokeAccent} strokeWidth="2.2" />
            <rect x="108" y="106" width="68" height="36" />
            <rect x="128" y="76" width="28" height="22" stroke={strokeAccent} />
            <line x1="56" y1="148" x2="228" y2="148" />
          </g>
        );
      default:
        return (
          <g stroke={strokeMain} strokeWidth="1.8" fill="none">
            <rect x="64" y="64" width="144" height="72" />
            <rect x="86" y="42" width="76" height="22" stroke={strokeAccent} />
            <circle cx="96" cy="142" r="14" />
            <circle cx="176" cy="142" r="14" />
            <line x1="126" y1="64" x2="126" y2="136" stroke={strokeDim} />
            <polyline points="208,92 246,72 246,126" stroke={strokeAccent} />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 288 184"
      width="100%"
      height="100%"
      role="img"
      aria-label={`${code} 機種線稿藍圖`}
      style={{ display: 'block', background: '#111215' }}
    >
      <defs>
        <pattern id={`bp-grid-${archetype}`} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M 16 0 L 0 0 0 16" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="288" height="184" fill={`url(#bp-grid-${archetype})`} />
      <rect x="8" y="8" width="272" height="168" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      {renderShape()}
      <text x="16" y="24" fill="#fffa00" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">
        BLUEPRINT // {code}
      </text>
      <text x="272" y="24" textAnchor="end" fill="rgba(255,255,255,0.55)" fontFamily="JetBrains Mono, monospace" fontSize="9">
        {label || 'LINE-ART CAD'}
      </text>
      <text x="272" y="170" textAnchor="end" fill="rgba(255,255,255,0.45)" fontFamily="JetBrains Mono, monospace" fontSize="8.5">
        SCALE 1:50 · HK PLANT DEPT
      </text>
    </svg>
  );
};
