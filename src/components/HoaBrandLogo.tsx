import React from 'react';
import type { LogoPresetKey, TenantConfig } from '../types/hoa';

interface HoaBrandLogoProps {
  className?: string;
  accent?: 'teal' | 'emerald' | 'navy' | 'amber';
  tenant?: Partial<TenantConfig>;
  presetOverride?: LogoPresetKey;
}

export const HoaBrandLogo: React.FC<HoaBrandLogoProps> = ({
  className = 'w-9 h-9',
  accent = 'teal',
  tenant,
  presetOverride,
}) => {
  const primary =
    tenant?.primaryColor ||
    (accent === 'emerald'
      ? '#059669'
      : accent === 'navy'
        ? '#1D4ED8'
        : accent === 'amber'
          ? '#D97706'
          : '#0F766E');

  const dark = tenant?.sidebarColor || '#0B253A';
  const highlight = tenant?.accentColor || '#10B981';

  if (
    !presetOverride &&
    tenant?.logoType === 'custom' &&
    tenant.customLogoDataUrl
  ) {
    return (
      <img
        src={tenant.customLogoDataUrl}
        alt={`${tenant.brandName || 'HOA'} logo`}
        className={`${className} rounded-full object-cover bg-white border border-slate-200`}
      />
    );
  }

  const preset = presetOverride || tenant?.logoPreset || 'shield_house';

  if (preset === 'palm_estate') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <circle cx="24" cy="24" r="21" stroke={primary} strokeWidth="2.5" fill="#F8FAFC" />
        <path
          d="M14 34H34"
          stroke={dark}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M24 34V18"
          stroke={dark}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M24 18C20 14 14 15 12 19C16 18 20 19 24 20Z"
          fill={primary}
        />
        <path
          d="M24 18C28 14 34 15 36 19C32 18 28 19 24 20Z"
          fill={highlight}
        />
        <path
          d="M24 17C22 12 25 9 29 10C26 12 25 14 24 17Z"
          fill={primary}
        />
      </svg>
    );
  }

  if (preset === 'modern_gate') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="12" fill={dark} />
        <rect x="10" y="18" width="7" height="17" rx="1.5" fill="#FFFFFF" />
        <rect x="31" y="18" width="7" height="17" rx="1.5" fill="#FFFFFF" />
        <path d="M9 17L24 11L39 17" stroke={highlight} strokeWidth="3" strokeLinecap="round" />
        <rect x="19" y="23" width="10" height="12" rx="1.5" fill={primary} />
      </svg>
    );
  }

  if (preset === 'leaf_crest') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <path
          d="M24 5L40 11V23C40 32.5 33.2 40.3 24 43C14.8 40.3 8 32.5 8 23V11L24 5Z"
          fill={dark}
          stroke={primary}
          strokeWidth="2.5"
        />
        <path
          d="M24 14C18 18 16 25 24 34C32 25 30 18 24 14Z"
          fill={highlight}
        />
        <path d="M24 17V33" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // Default: shield_house (matches HOAhub emblem)
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="21" stroke={primary} strokeWidth="2.5" fill="#F0FDFA" />
      <path
        d="M9 28C10 35 16 40 24 40C32 40 38 35 39 28"
        stroke={primary}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M15 24L24 15L33 24V34H15V24Z" fill={dark} />
      <path d="M21 34V26H27V34" fill="#FFFFFF" />
      <rect x="18" y="21" width="3" height="3" rx="0.5" fill={highlight} />
      <rect x="27" y="21" width="3" height="3" rx="0.5" fill={highlight} />
      <path d="M24 10L36 21" stroke={primary} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 10L12 21" stroke={dark} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
};
