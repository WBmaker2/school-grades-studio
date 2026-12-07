import { useCallback, useEffect, useState } from 'react';

interface DocumentPipApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPipApi;
  }
}

function syncStylesToWindow(targetWin: Window, windowTitle = '나이스 미니 복사 창 — 생기부 스튜디오'): void {
  const targetDoc = targetWin.document;
  targetDoc.documentElement.className = document.documentElement.className;
  targetDoc.documentElement.lang = 'ko';
  targetDoc.title = windowTitle;

  // 기존 스타일 시트 복제
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      const cssRules = Array.from(sheet.cssRules)
        .map((r) => r.cssText)
        .join('\n');
      const style = targetDoc.createElement('style');
      style.textContent = cssRules;
      targetDoc.head.appendChild(style);
    } catch {
      if (sheet.href) {
        const link = targetDoc.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        targetDoc.head.appendChild(link);
      }
    }
  });

  // 인라인 style 태그 중 누락된 것 보강
  if (targetDoc.head.children.length === 0) {
    document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
      targetDoc.head.appendChild(node.cloneNode(true));
    });
  }

  targetDoc.body.className = 'm-0 p-3 bg-[var(--bg-canvas)] text-[var(--text-main)]';
}

export function useDocumentPip() {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);
  const [isFallbackPopup, setIsFallbackPopup] = useState(false);

  const isDocumentPipSupported =
    typeof window !== 'undefined' && Boolean(window.documentPictureInPicture?.requestWindow);

  const closePip = useCallback(() => {
    setPipWindow((prev) => {
      if (prev && !prev.closed) {
        try {
          prev.close();
        } catch {
          // ignore
        }
      }
      return null;
    });
    setMountNode(null);
    setIsFallbackPopup(false);
  }, []);

  const openPip = useCallback(
    async (windowTitle?: string) => {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.focus();
        return true;
      }

      let win: Window | null = null;
      let fallback = false;

      if (window.documentPictureInPicture?.requestWindow) {
        try {
          win = await window.documentPictureInPicture.requestWindow({
            width: 400,
            height: 540,
          });
        } catch {
          win = null;
        }
      }

      if (!win) {
        fallback = true;
        win = window.open(
          '',
          'vibehong-neis-mini-copy',
          'popup=yes,width=410,height=560,resizable=yes,scrollbars=yes',
        );
      }

      if (!win) return false;

      win.document.head.innerHTML = '';
      win.document.body.innerHTML = '';
      syncStylesToWindow(win, windowTitle);

    const root = win.document.createElement('div');
    root.id = 'pip-quick-copy-root';
    win.document.body.appendChild(root);

    const handleClose = () => {
      setPipWindow(null);
      setMountNode(null);
      setIsFallbackPopup(false);
    };
    win.addEventListener('pagehide', handleClose, { once: true });
    win.addEventListener('beforeunload', handleClose, { once: true });

    setPipWindow(win);
    setMountNode(root);
    setIsFallbackPopup(fallback);
    return true;
  }, [pipWindow]);

  // 메인 문서 다크모드 변경 시 PiP 창 클래스 동기화
  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    const observer = new MutationObserver(() => {
      if (!pipWindow.closed) {
        pipWindow.document.documentElement.className = document.documentElement.className;
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, [pipWindow]);

  useEffect(() => () => closePip(), [closePip]);

  return {
    pipWindow,
    mountNode,
    isOpen: Boolean(pipWindow && !pipWindow.closed && mountNode),
    isDocumentPipSupported,
    isFallbackPopup,
    openPip,
    closePip,
  };
}
