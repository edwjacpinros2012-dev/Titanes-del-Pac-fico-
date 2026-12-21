import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { registerSW } from 'virtual:pwa-register';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isNative: boolean;
  updateReady: boolean;
  offlineReady: boolean;
}

export interface DeviceCapabilityProfile {
  recommendedQuality: 'eco' | 'medium' | 'high';
  cores: number;
  memoryGb: number;
  isCoarsePointer: boolean;
  isSoftwareGl: boolean;
  isIOS: boolean;
  isNativeAndroid: boolean;
}

type PwaListener = (state: PwaInstallState) => void;
type ConnectivityListener = (online: boolean) => void;

class PlatformController {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private listeners = new Set<PwaListener>();
  private connListeners = new Set<ConnectivityListener>();
  private swUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
  private initialized = false;
  private lastBackPress = 0;

  private state: PwaInstallState = {
    isInstallable: false,
    isInstalled: false,
    isIOS: false,
    isNative: false,
    updateReady: false,
    offlineReady: false
  };

  public init(opts?: {
    onReconnect?: () => void;
    onBackRequest?: () => boolean;
    onNotify?: (msg: string) => void;
  }) {
    if (this.initialized) return;
    this.initialized = true;

    const isNative = Capacitor.isNativePlatform();
    const ua = window.navigator.userAgent.toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua) || (ua.includes('mac') && 'ontouchend' in document);
    const isStandalone =
      isNative ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    this.state = {
      ...this.state,
      isInstalled: isStandalone,
      isIOS: isIOS && !isNative,
      isNative
    };

    window.addEventListener('beforeinstallprompt', (ev) => {
      ev.preventDefault();
      this.deferredPrompt = ev as BeforeInstallPromptEvent;
      this.state.isInstallable = true;
      this.emit();
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.state.isInstallable = false;
      this.state.isInstalled = true;
      this.emit();
      opts?.onNotify?.('Titanes del Abismo instalado como aplicación independiente.');
    });

    window.addEventListener('online', () => {
      this.emitConn(true);
      opts?.onReconnect?.();
    });
    window.addEventListener('offline', () => {
      this.emitConn(false);
    });

    // Register Workbox Service Worker via vite-plugin-pwa with error/cache recovery
    try {
      this.swUpdateFn = registerSW({
        immediate: true,
        onOfflineReady: () => {
          this.state.offlineReady = true;
          this.emit();
        },
        onNeedRefresh: () => {
          this.state.updateReady = true;
          this.emit();
          opts?.onNotify?.('Nueva versión de Titanes del Abismo lista para actualizar.');
        },
        onRegisterError: async (err) => {
          console.warn('[PWA] Service Worker registration issue:', err);
          // Attempt cache cleanup recovery so stale caches never block startup
          try {
            if ('caches' in window) {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k)));
            }
          } catch {
            /* ignore */
          }
        }
      });
    } catch {
      /* ignore in unsupported contexts */
    }

    if (isNative) {
      SplashScreen.hide().catch(() => {});
      CapApp.addListener('backButton', () => {
        const handledByApp = opts?.onBackRequest?.() ?? false;
        if (handledByApp) return;
        const now = Date.now();
        if (now - this.lastBackPress < 2000) {
          CapApp.exitApp().catch(() => {});
        } else {
          this.lastBackPress = now;
          opts?.onNotify?.('Pulsa Atrás de nuevo para salir de Titanes del Abismo.');
        }
      }).catch(() => {});
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive && 'serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistration().then((reg) => {
            reg?.update().catch(() => {});
          }).catch(() => {});
        }
      }).catch(() => {});
    }

    this.bindVirtualKeyboardInset();
    this.mountOfflinePill();
  }

  private bindVirtualKeyboardInset() {
    if (typeof window === 'undefined') return;
    const initialHeight = window.innerHeight;
    const isEditableFocused = () => {
      const active = document.activeElement as HTMLElement | null;
      if (!active) return false;
      const tag = active.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable;
    };
    const applyOffset = () => {
      const vv = window.visualViewport;
      const rawInset = vv
        ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
        : Math.max(0, initialHeight - window.innerHeight);
      const inset = rawInset > 90 && isEditableFocused() ? Math.round(rawInset) : 0;
      document.documentElement.style.setProperty('--kb-offset', `${inset}px`);
      document.body.classList.toggle('kb-open', inset > 0);
    };
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', applyOffset);
      window.visualViewport.addEventListener('scroll', applyOffset);
    }
    window.addEventListener('resize', applyOffset);
    window.addEventListener('orientationchange', () => window.setTimeout(applyOffset, 250));
    window.addEventListener('focusin', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
        window.setTimeout(() => {
          try {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } catch {
            /* ignore */
          }
          applyOffset();
        }, 220);
      }
    });
    window.addEventListener('focusout', () => {
      window.setTimeout(applyOffset, 180);
    });
    applyOffset();
  }

  public getState(): PwaInstallState {
    return { ...this.state };
  }

  public isOnline(): boolean {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }

  public subscribe(cb: PwaListener): () => void {
    this.listeners.add(cb);
    cb(this.getState());
    return () => this.listeners.delete(cb);
  }

  public subscribeConnectivity(cb: ConnectivityListener): () => void {
    this.connListeners.add(cb);
    cb(this.isOnline());
    return () => this.connListeners.delete(cb);
  }

  public async triggerInstall(): Promise<'installed' | 'dismissed' | 'ios-guide' | 'unavailable'> {
    if (this.state.isInstalled) return 'unavailable';
    if (this.deferredPrompt) {
      await this.deferredPrompt.prompt();
      const choice = await this.deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        this.deferredPrompt = null;
        this.state.isInstallable = false;
        this.state.isInstalled = true;
        this.emit();
        return 'installed';
      }
      return 'dismissed';
    }
    if (this.state.isIOS) {
      this.openIosInstallGuide();
      return 'ios-guide';
    }
    this.openGenericInstallGuide();
    return 'unavailable';
  }

  public async applyUpdate(): Promise<void> {
    if (this.swUpdateFn) {
      await this.swUpdateFn(true);
    } else {
      window.location.reload();
    }
  }

  public async clearOfflineCaches(): Promise<void> {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  }

  public openIosInstallGuide() {
    if (document.getElementById('titan-ios-guide')) return;
    const modal = document.createElement('div');
    modal.id = 'titan-ios-guide';
    modal.className = 'tp-install-modal';
    modal.innerHTML = `
      <div class="tp-install-card">
        <small>SAFARI · IPHONE / IPAD</small>
        <h3>INSTALAR TITANES DEL ABISMO</h3>
        <p>En iOS y iPadOS, la instalación como app independiente se realiza desde Safari:</p>
        <ol>
          <li>Pulsa el botón <b>Compartir</b> en la barra de Safari.</li>
          <li>Desliza hacia abajo y toca <b>Añadir a pantalla de inicio</b>.</li>
          <li>Confirma el nombre <b>Titanes</b> y ábrela en pantalla completa horizontal.</li>
        </ol>
        <button type="button" id="tp-ios-close">ENTENDIDO</button>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('#tp-ios-close')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  }

  public openGenericInstallGuide() {
    if (document.getElementById('titan-ios-guide')) return;
    const modal = document.createElement('div');
    modal.id = 'titan-ios-guide';
    modal.className = 'tp-install-modal';
    modal.innerHTML = `
      <div class="tp-install-card">
        <small>INSTALACIÓN MULTIPLATAFORMA</small>
        <h3>INSTALAR APLICACIÓN</h3>
        <p>Tu navegador no mostró aún el diálogo automático, pero puedes instalar <b>Titanes del Abismo</b> directamente:</p>
        <ol>
          <li><b>Chrome / Edge (Windows, Mac, Linux, Android):</b> Pulsa el icono <b>Instalar app</b> en la barra de direcciones o abre el menú ⋮ &gt; <b>Instalar Titanes del Abismo</b>.</li>
          <li><b>Safari (iPhone / iPad):</b> Pulsa <b>Compartir</b> &gt; <b>Añadir a pantalla de inicio</b>.</li>
        </ol>
        <button type="button" id="tp-ios-close">CERRAR</button>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector('#tp-ios-close')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  }

  private mountOfflinePill() {
    if (document.getElementById('titan-offline-pill')) return;
    const pill = document.createElement('div');
    pill.id = 'titan-offline-pill';
    pill.setAttribute('role', 'status');
    document.body.appendChild(pill);

    let syncTimer = 0;
    const updatePill = (online: boolean, reconnected = false) => {
      window.clearTimeout(syncTimer);
      if (!online) {
        pill.className = 'visible offline';
        pill.innerHTML = '<i></i> SIN CONEXIÓN · PROGRESO GUARDADO LOCALMENTE';
      } else if (reconnected) {
        pill.className = 'visible syncing';
        pill.innerHTML = '<i></i> CONEXIÓN RESTAURADA · DATOS SINCRONIZADOS';
        syncTimer = window.setTimeout(() => {
          pill.className = '';
        }, 4000);
      } else {
        pill.className = '';
      }
    };

    let wasOffline = !this.isOnline();
    updatePill(!wasOffline, false);
    this.subscribeConnectivity((online) => {
      const reconnected = online && wasOffline;
      wasOffline = !online;
      updatePill(online, reconnected);
    });
  }

  private emit() {
    const snap = this.getState();
    for (const cb of this.listeners) cb(snap);
  }

  private emitConn(online: boolean) {
    for (const cb of this.connListeners) cb(online);
  }
}

export function detectDeviceCapabilities(isSoftwareGl: boolean): DeviceCapabilityProfile {
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const memoryGb =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory || 4)
      : 4;
  const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

  let recommendedQuality: 'eco' | 'medium' | 'high' = 'high';
  if (isSoftwareGl || memoryGb <= 2 || cores <= 2) {
    recommendedQuality = 'eco';
  } else if (isCoarsePointer || memoryGb <= 4 || cores <= 4) {
    recommendedQuality = 'medium';
  }

  return {
    recommendedQuality,
    cores,
    memoryGb,
    isCoarsePointer,
    isSoftwareGl,
    isIOS,
    isNativeAndroid
  };
}

export const platformController = new PlatformController();
