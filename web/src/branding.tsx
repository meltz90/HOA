import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api } from './api/client';

export interface PublicConfig {
  organizationName?: string;
  organizationAddress?: string;
  contactEmail?: string;
  contactPhone?: string;
  hoaName?: string;
  subdivisionName?: string;
  brandName?: string;
  brandSubtitle?: string;
  officeAddress?: string;
  primaryColor?: string;
  sidebarColor?: string;
  accentColor?: string;
  accentTheme?: string;
  logoPreset?: string;
  logoImage?: string;
  loginHeroImage?: string;
  currencySymbol?: string;
}

export type ResolvedBranding = Required<PublicConfig>;

export const DEFAULT_BRANDING: ResolvedBranding = {
  organizationName: 'Sunrise Village Homeowners Association',
  organizationAddress: '123 Sunrise Avenue, Barangay San Isidro',
  contactEmail: 'office@sunrisevillage.local',
  contactPhone: '+63 917 555 0102',
  hoaName: 'Sunrise Village HOA',
  subdivisionName: 'Sunrise Village Subdivision',
  brandName: 'HOA Suite',
  brandSubtitle: 'Community Manager',
  officeAddress: '123 Sunrise Avenue, Barangay San Isidro',
  primaryColor: '#0f766e',
  sidebarColor: '#0f172a',
  accentColor: '#14b8a6',
  accentTheme: 'teal',
  logoPreset: 'shield_house',
  logoImage: '',
  loginHeroImage: '/login-hero.jpg',
  currencySymbol: '₱',
};

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((char) => char + char)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const value = Number.parseInt(full, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

export function normalizeHex(value: string | undefined, fallback = '#0f766e'): string {
  if (!value) return fallback;
  const rgb = hexToRgb(value);
  return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : fallback;
}

/** Blend a hex colour toward a target channel value (0 = black, 255 = white). */
function blend(hex: string, target: number, amount: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return rgbToHex(
    rgb.r + (target - rgb.r) * amount,
    rgb.g + (target - rgb.g) * amount,
    rgb.b + (target - rgb.b) * amount,
  );
}

/** Accent theme presets mapped to hex colours. */
export const ACCENT_THEMES: Record<string, string> = {
  teal: '#14b8a6',
  emerald: '#059669',
  navy: '#1e3a8a',
  amber: '#d97706',
};

/** Apply the configured palette to the global CSS variables immediately. */
export function applyBrandingTheme(config: Partial<PublicConfig>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primary = normalizeHex(config.primaryColor, DEFAULT_BRANDING.primaryColor);
  const sidebar = normalizeHex(config.sidebarColor, DEFAULT_BRANDING.sidebarColor);
  // When an accent theme is set, it overrides the raw accent colour.
  let accent = normalizeHex(config.accentColor, DEFAULT_BRANDING.accentColor);
  if (config.accentTheme && ACCENT_THEMES[config.accentTheme]) {
    accent = ACCENT_THEMES[config.accentTheme];
  }

  root.style.setProperty('--primary', primary);
  root.style.setProperty('--primary-dark', blend(primary, 0, 0.18));
  root.style.setProperty('--primary-soft', blend(primary, 255, 0.88));
  root.style.setProperty('--sidebar', sidebar);
  root.style.setProperty('--accent', accent);
}

interface BrandingContextValue {
  config: ResolvedBranding;
  reload: () => Promise<ResolvedBranding>;
}

const BrandingContext = createContext<BrandingContextValue | null>(null);

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ResolvedBranding>(DEFAULT_BRANDING);

  const reload = useCallback(async (): Promise<ResolvedBranding> => {
    try {
      const response = await api<{ config: PublicConfig }>('/public/config', {
        token: null,
      });
      const merged = { ...DEFAULT_BRANDING, ...response.config };
      setConfig(merged);
      applyBrandingTheme(merged);
      return merged;
    } catch {
      applyBrandingTheme(DEFAULT_BRANDING);
      return DEFAULT_BRANDING;
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <BrandingContext.Provider value={{ config, reload }}>{children}</BrandingContext.Provider>
  );
}

export function useBranding(): BrandingContextValue {
  const context = useContext(BrandingContext);
  if (!context) {
    throw new Error('useBranding must be used within a BrandingProvider');
  }
  return context;
}
