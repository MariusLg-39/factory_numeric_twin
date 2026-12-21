import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

// ============================================================
// Thème « atelier » : papier chaud, encre presque noire, angles nets.
// Le orange signal (--accent dans base.css) est réservé aux repères :
// élément actif, sélection 3D, points du robot.
// ============================================================

const ink = {
  50: '#f6f5f2',
  100: '#eceae4',
  200: '#d9d6cd',
  300: '#bcb8ac',
  400: '#8f8b80',
  500: '#2b2a27',
  600: '#1f1e1c',
  700: '#171614',
  800: '#12110f',
  900: '#0d0c0b',
  950: '#080807',
}

const stone = {
  0: '#ffffff',
  50: '#faf9f6',
  100: '#f3f1ec',
  200: '#e7e4dc',
  300: '#d6d2c8',
  400: '#b5b0a4',
  500: '#8f8a7e',
  600: '#6b675d',
  700: '#4f4c45',
  800: '#36342f',
  900: '#24231f',
  950: '#171614',
}

export const FactoryTheme = definePreset(Aura, {
  primitive: {
    borderRadius: { none: '0', xs: '1px', sm: '2px', md: '2px', lg: '3px', xl: '4px' },
  },
  semantic: {
    primary: ink,
    focusRing: { width: '2px', style: 'solid', color: '#d9480f', offset: '1px', shadow: 'none' },
    formField: { borderRadius: '2px', shadow: 'none' },
    overlay: {
      modal: { borderRadius: '3px', shadow: '0 18px 40px -12px rgba(23, 22, 20, 0.35)' },
      popover: { borderRadius: '2px', shadow: '0 8px 20px -8px rgba(23, 22, 20, 0.3)' },
      select: { borderRadius: '2px', shadow: '0 8px 20px -8px rgba(23, 22, 20, 0.3)' },
    },
    content: { borderRadius: '2px' },
    colorScheme: {
      light: {
        surface: stone,
        primary: {
          color: '{primary.500}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.700}',
          activeColor: '{primary.800}',
        },
        highlight: {
          background: '#fff0e6',
          focusBackground: '#ffe3d1',
          color: '#9a3412',
          focusColor: '#7c2d12',
        },
        formField: {
          background: '#ffffff',
          borderColor: '{surface.300}',
          hoverBorderColor: '{surface.500}',
          focusBorderColor: '{primary.500}',
        },
        text: { color: '{surface.900}', mutedColor: '{surface.600}' },
        content: { borderColor: '{surface.300}' },
      },
    },
  },
  components: {
    card: { root: { borderRadius: '2px', shadow: 'none' } },
    button: { root: { borderRadius: '2px', paddingY: '0.45rem' } },
    tag: { root: { borderRadius: '2px', fontWeight: '500' } },
    datatable: { headerCell: { borderColor: '{surface.300}' }, bodyCell: { borderColor: '{surface.200}' } },
  },
})
