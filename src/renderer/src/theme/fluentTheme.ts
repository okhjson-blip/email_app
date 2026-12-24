import {
  createDarkTheme,
  createLightTheme,
  type BrandVariants,
  type Theme
} from '@fluentui/react-components'

const outlookBrand: BrandVariants = {
  10: '#020305',
  20: '#111723',
  30: '#16263D',
  40: '#193253',
  50: '#1B3F6A',
  60: '#1B4C82',
  70: '#18599B',
  80: '#0F6CBD',
  90: '#2877C7',
  100: '#3C85D0',
  110: '#4F94D9',
  120: '#62A3E2',
  130: '#77B2EA',
  140: '#8EC1F1',
  150: '#A6D0F7',
  160: '#C2E0FC'
}

export const fluentMailLightTheme: Theme = {
  ...createLightTheme(outlookBrand),
  fontFamilyBase:
    "'Segoe UI Variable', 'Segoe UI', 'Pretendard Variable', 'Pretendard', 'Malgun Gothic', sans-serif"
}

export const fluentMailDarkTheme: Theme = {
  ...createDarkTheme(outlookBrand),
  colorBrandForeground1: '#479EF5',
  colorBrandForeground2: '#62ABF5',
  fontFamilyBase:
    "'Segoe UI Variable', 'Segoe UI', 'Pretendard Variable', 'Pretendard', 'Malgun Gothic', sans-serif"
}
