import type { ColorSystemOptions } from '@mui/material/styles';

import { california, kepple, neonBlue, nevada, redOrange, shakespeare, stormGrey } from './colors';
import type { ColorScheme } from './types';

export const colorSchemes = {
  dark: {
    palette: {
      action: { disabledBackground: 'rgba(255, 255, 255, 0.12)' },
      background: {
        default: '#0f172a',
        defaultChannel: '15 23 42',
        paper: '#1e2b49',
        paperChannel: '30 43 73',
        level1: '#19243e',
        level2: '#141d33',
        level3: '#0f1628',
      },
      common: { black: '#000000', white: '#ffffff' },
      divider: 'rgba(255, 255, 255, 0.12)',
      dividerChannel: '255 255 255',
      error: {
        ...redOrange,
        light: redOrange[300],
        main: redOrange[400],
        dark: redOrange[500],
        contrastText: '#0f172a',
      },
      info: {
        main: '#38bdf8',
        light: '#7dd3fc',
        dark: '#0284c7',
        contrastText: '#0f172a',
      },
      neutral: { ...nevada },
      // Brand yellow as the accent in dark mode: the brand navy is the same colour as the dark surfaces.
      primary: {
        main: '#fee263',
        light: '#ffe985',
        dark: '#e5c942',
        contrastText: '#1e2b49',
      },
      secondary: {
        main: '#8da2d6',
        light: '#a9b9e2',
        dark: '#6b82bd',
        contrastText: '#0f172a',
      },
      success: {
        ...kepple,
        light: kepple[300],
        main: kepple[400],
        dark: kepple[500],
        contrastText: '#0f172a',
      },
      text: {
        primary: '#f4f8fa',
        primaryChannel: '244 248 250',
        secondary: '#94a3b8',
        secondaryChannel: '148 163 184',
        disabled: '#8c9ab3',
      },
      warning: {
        ...california,
        light: california[300],
        main: california[400],
        dark: california[500],
        contrastText: '#000000',
      },
    },
  },
  light: {
    palette: {
      action: { disabledBackground: 'rgba(0, 0, 0, 0.06)' },
      background: {
        default: '#f4f8fa',
        defaultChannel: '244 248 250',
        paper: '#ffffff',
        paperChannel: '255 255 255',
        level1: '#e9eff3',
        level2: '#dee7ec',
        level3: '#d3dfe6',
      },
      common: { black: '#000000', white: '#ffffff' },
      divider: '#e2e8f0',
      dividerChannel: '226 232 240',
      // Light mode: `main` is also used as text on white, so it must reach 4.5:1. Brand tones stay in `light`.
      error: {
        ...redOrange,
        light: redOrange[500],
        main: redOrange[700],
        dark: redOrange[800],
        contrastText: '#ffffff',
      },
      info: {
        main: '#0369a1',
        light: '#38bdf8',
        dark: '#075985',
        contrastText: '#ffffff',
      },
      neutral: { ...stormGrey },
      primary: {
        main: '#1e2b49',
        light: '#2f4068',
        dark: '#121a2d',
        contrastText: '#ffffff',
      },
      secondary: {
        main: '#fee263',
        light: '#ffe985',
        dark: '#e5c942',
        contrastText: '#1e2b49',
      },
      success: {
        ...kepple,
        light: kepple[500],
        main: kepple[700],
        dark: kepple[800],
        contrastText: '#ffffff',
      },
      text: {
        primary: '#1e2b49',
        primaryChannel: '30 43 73',
        secondary: stormGrey[600],
        secondaryChannel: '86 94 115',
        disabled: stormGrey[500],
      },
      warning: {
        ...california,
        light: california[500],
        main: california[700],
        dark: california[800],
        contrastText: '#ffffff',
      },
    },
  },
} satisfies Partial<Record<ColorScheme, ColorSystemOptions>>;
