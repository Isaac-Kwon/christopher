import { defineConfig } from 'vite';

// 글꼴 CSS에서 옛 브라우저용 woff를 빼서 배포 크기를 줄인다(woff2만 남긴다).
const woff2Only = {
  name: 'woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (!/@fontsource\/.+\.css/.test(id)) return;
    return { code: code.replace(/,\s*url\([^)]+\.woff\)\s*format\('woff'\)/g, ''), map: null };
  },
};

export default defineConfig({
  // 상대 경로로 내보내 https://<사용자>.github.io/christopher/ 아래에서도 그대로 열린다.
  base: './',
  plugins: [woff2Only],
  // 그림·통계는 report/의 원본을 그대로 가져다 쓴다.
  server: { fs: { allow: ['..'] } },
});
