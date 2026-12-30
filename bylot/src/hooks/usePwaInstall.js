import { useState, useEffect, useCallback } from 'react';

let sharedDeferredPrompt = null;
const promptListeners = new Set();

function notifyListeners(promptEvent) {
  promptListeners.forEach((fn) => fn(promptEvent));
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    sharedDeferredPrompt = e;
    notifyListeners(e);
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    notifyListeners(null);
  });
}

function checkIsStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function checkIsIos() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
}

export default function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(sharedDeferredPrompt);
  const [isInstalled, setIsInstalled] = useState(checkIsStandalone);
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    const onPrompt = (ev) => setDeferredPrompt(ev);
    const onInstalled = () => {
      setIsInstalled(true);
      setShowGuideModal(false);
    };
    promptListeners.add(onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      promptListeners.delete(onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (sharedDeferredPrompt) {
      sharedDeferredPrompt.prompt();
      try {
        const choice = await sharedDeferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setIsInstalled(true);
        }
      } catch {
        // Ignore cancelled prompt errors
      } finally {
        sharedDeferredPrompt = null;
        notifyListeners(null);
      }
      return;
    }
    setShowGuideModal(true);
  }, []);

  const closeGuideModal = useCallback(() => setShowGuideModal(false), []);

  return {
    isInstalled,
    canNativeInstall: Boolean(deferredPrompt),
    isIos: checkIsIos(),
    showGuideModal,
    triggerInstall,
    closeGuideModal,
  };
}
