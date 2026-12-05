/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0D1117',
        surface: '#161B22',
        raised: '#21262D',
        overlay: '#262C36',
        sunken: '#090C10',
        border: '#30363D',
        emerald: {
          DEFAULT: '#2EA043',
          hover: '#3FB950',
          dim: '#238636',
          deep: '#0E4429',
          glow: 'rgba(46,160,67,0.16)',
        },
        accent: {
          DEFAULT: '#2EA043',
          hover: '#3FB950',
          dim: '#238636',
        },
        extra: {
          DEFAULT: '#1F6FEB',
          bright: '#388BFD',
          glow: 'rgba(31,111,235,0.16)',
        },
        amber: {
          DEFAULT: '#D29922',
          bright: '#E3B341',
        },
        coral: '#F85149',
        slate: '#6E7681',
        // Backwards-compatible aliases used by existing components.
        sage: {
          DEFAULT: '#2EA043',
          dim: '#238636',
          glow: 'rgba(46,160,67,0.16)',
        },
        gold: {
          DEFAULT: '#D29922',
          dim: '#B08800',
          glow: 'rgba(210,153,34,0.16)',
        },
        ink: '#F0F6FC',
        muted: '#8B949E',
        faint: '#6E7681',
        rose: '#F85149',
        sky: '#388BFD',
        violet: '#A371F7',
        heat: {
          0: '#161B22',
          1: '#0E4429',
          2: '#006D32',
          3: '#26A641',
          4: '#39D353',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', '"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '10px',
        sm: '7px',
        md: '12px',
        lg: '14px',
        xl: '20px',
      },
      letterSpacing: {
        tightest: '-0.03em',
        micro: '0.08em',
      },
      boxShadow: {
        card: '0 1px 0 rgba(240,246,252,0.04), 0 0 0 1px #30363D',
        glow: '0 0 24px rgba(46,160,67,0.18)',
        modal: '0 24px 60px rgba(0,0,0,0.65)',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.34,1.56,0.64,1)',
        flow: 'cubic-bezier(0.22,1,0.36,1)',
      },
    },
  },
  plugins: [],
};
