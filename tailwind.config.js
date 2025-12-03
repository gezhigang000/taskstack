/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./src/renderer/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // 纸质书本配色方案 - 温暖淡雅
        primary: {
          50: '#fef9f3',
          100: '#fdf2e6',
          200: '#fae5cc',
          300: '#f5d0a9',
          400: '#e8b67e',
          500: '#d4955a',
          600: '#b87a45',
          700: '#9a6339',
          800: '#7d5032',
          900: '#66422b',
        },
        // 纸张背景色
        paper: {
          50: '#fffef9',   // 最浅的纸张色
          100: '#fefcf3',  // 纯白纸
          200: '#fdf8eb',  // 奶油白
          300: '#f9f3e3',  // 米黄
          400: '#f3ead4',  // 旧纸
          500: '#e8dcc4',  // 牛皮纸浅
          600: '#d9cab0',  // 牛皮纸
          700: '#c4b496',  // 旧书页
          800: '#a69578',  // 深牛皮
          900: '#857560',  // 最深
        },
        // 墨水色/文字色
        ink: {
          50: '#f7f5f3',
          100: '#e8e4df',
          200: '#d4cec5',
          300: '#b5aca0',
          400: '#958979',
          500: '#7a6d5d',
          600: '#655949',
          700: '#52473b',
          800: '#3d352c',
          900: '#2a241e',
          950: '#1a1714',
        },
        // 保留surface用于兼容
        surface: {
          light: '#fefcf3',
          dark: '#fdf8eb',
        }
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'thinking': 'thinking 1.5s ease-in-out infinite',
      },
      keyframes: {
        thinking: {
          '0%, 100%': { opacity: 0.4 },
          '50%': { opacity: 1 },
        }
      }
    },
  },
  plugins: [],
}
