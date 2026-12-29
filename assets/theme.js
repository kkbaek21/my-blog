'use strict';

// <head>에서 CSS보다 먼저 실행되어 저장된 테마를 화면이 그려지기 전에 적용한다.
(() => {
  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  const readSaved = () => {
    try {
      return localStorage.getItem('theme');
    } catch {
      return null;
    }
  };

  const save = (theme) => {
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // 저장이 막힌 브라우저에서는 현재 페이지에만 적용한다.
    }
  };

  const saved = readSaved();
  if (saved === 'dark' || saved === 'light') root.dataset.theme = saved;

  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.theme-toggle');
    const updateLabel = () => {
      button.textContent = isDark() ? '라이트 모드' : '다크 모드';
    };
    button.addEventListener('click', () => {
      const theme = isDark() ? 'light' : 'dark';
      root.dataset.theme = theme;
      save(theme);
      updateLabel();
    });
    systemDark.addEventListener('change', updateLabel);
    updateLabel();
    button.hidden = false;
  });
})();
