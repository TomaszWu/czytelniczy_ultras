/**
 * Dymek z nagraniem (VideoSpeechBubble.astro).
 *
 * Stany (`data-state` na dymku):
 * - idle    — plakat i ikona odtwarzania;
 * - preview — mysz nad dymkiem: od początku, bez dźwięku; zjechanie myszą wraca do idle;
 * - playing — po kliknięciu: od początku, z dźwiękiem, niezależnie od myszy; ⇄ paused;
 * - static  — film niedostępny (brak pliku, nieobsługiwany format): sam plakat.
 * Koniec nagrania wraca do idle. Dźwięk nigdy nie startuje bez kliknięcia.
 * Gdy na stronie gra inny film (pełne nagranie na „Ja w mediach”), dymek wraca do idle i nie ma podglądu po najechaniu.
 *
 * Moduł ładuje starter z VideoSpeechBubble.astro dopiero, gdy ekran spełnia `data-media` (w nagłówku: od 1024 px).
 * Gdy ekran przestaje go spełniać (np. zwężenie okna), film jest zatrzymywany i zwalniany.
 */
type State = 'idle' | 'preview' | 'playing' | 'paused' | 'static';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

type WebkitVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
  webkitSupportsFullscreen?: boolean;
};

class VideoBubble {
  private state: State = 'idle';
  /** Numer bieżącej operacji: wynik play() z operacji, którą już coś zastąpiło, jest ignorowany. */
  private op = 0;
  private readonly video: WebkitVideo;
  private readonly start: HTMLButtonElement;
  private readonly controls: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private readonly mute: HTMLButtonElement;
  private readonly fullscreen: HTMLButtonElement;
  private readonly captions: HTMLButtonElement | null;

  constructor(
    private readonly root: HTMLElement,
    private readonly query: MediaQueryList,
  ) {
    const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
    this.video = $<WebkitVideo>('.vbubble__video');
    this.start = $<HTMLButtonElement>('.vbubble__start');
    this.controls = $<HTMLElement>('.vbubble__controls');
    this.toggle = $<HTMLButtonElement>('[data-action="toggle"]');
    this.mute = $<HTMLButtonElement>('[data-action="mute"]');
    this.fullscreen = $<HTMLButtonElement>('[data-action="fullscreen"]');
    this.captions = root.querySelector<HTMLButtonElement>('[data-action="captions"]');
    this.fullscreen.hidden = !(document.fullscreenEnabled || this.video.webkitSupportsFullscreen !== undefined);

    // Podgląd tylko dla prawdziwej myszy — na ekranach dotykowych nie udajemy najechania.
    root.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.preview());
    root.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.endPreview());
    this.start.addEventListener('click', () => this.playWithSound());
    this.video.addEventListener('click', () => this.togglePause());
    this.toggle.addEventListener('click', () => this.togglePause());
    this.mute.addEventListener('click', () => (this.video.muted = !this.video.muted));
    this.fullscreen.addEventListener('click', () => this.toggleFullscreen());
    this.captions?.addEventListener('click', () => this.toggleCaptions());

    const video = this.video;
    video.addEventListener('playing', () => {
      if (this.active || this.state === 'preview') {
        root.dataset.frame = '';
        delete root.dataset.loading;
      }
    });
    video.addEventListener('waiting', () => this.state !== 'idle' && (root.dataset.loading = ''));
    video.addEventListener('timeupdate', () => {
      if (this.active && video.duration) root.style.setProperty('--vb-progress', String(video.currentTime / video.duration));
    });
    video.addEventListener('volumechange', () => this.syncMute());
    video.addEventListener('ended', () => this.reset());
    video.addEventListener('error', () => this.fail());
    // Odtwarzanie mogło zostać wstrzymane lub wznowione poza naszymi przyciskami (klawisze multimedialne, pełny ekran w iOS).
    video.addEventListener('pause', () => this.state === 'playing' && !video.ended && this.setState('paused'));
    video.addEventListener('play', () => this.state === 'paused' && this.setState('playing'));

    document.addEventListener('visibilitychange', () => document.hidden && this.onHidden());
    // Jeden dźwięk naraz: gdy na stronie zacznie grać inny film (np. pełne nagranie na „Ja w mediach”), dymek wraca do plakatu.
    // `play` nie bubbluje — łapiemy je w fazie capture.
    document.addEventListener(
      'play',
      (e) => {
        if (e.target instanceof HTMLMediaElement && e.target !== video && (this.active || this.state === 'preview')) this.reset();
      },
      true,
    );
    query.addEventListener('change', () => !query.matches && this.release());
    document.addEventListener('fullscreenchange', () => {
      const on = document.fullscreenElement === this.screen;
      root.toggleAttribute('data-fullscreen', on);
      this.fullscreen.setAttribute('aria-label', on ? 'Zamknij pełny ekran' : 'Pełny ekran');
    });

    this.syncMute();
    root.dataset.ready = '';
  }

  private get screen() {
    return this.video.parentElement!;
  }

  private get active() {
    return this.state === 'playing' || this.state === 'paused';
  }

  /** Adres filmu (i napisów) przypisujemy dopiero przy pierwszej interakcji — wcześniej nic się nie pobiera. */
  private ensureSource() {
    const { src, captions } = this.video.dataset;
    if (captions && !this.video.querySelector('track')) {
      const track = Object.assign(document.createElement('track'), { kind: 'subtitles', src: captions, srclang: 'pl', label: 'Polski', default: true });
      this.video.append(track);
    }
    if (!this.video.getAttribute('src')) this.video.src = src!;
  }

  /** Ekran przestał spełniać warunek dymku: koniec odtwarzania (także dźwięku) i zwolnienie pobranego filmu. */
  private release() {
    if (this.state === 'static') return;
    this.reset();
    this.video.removeAttribute('src');
    this.video.load();
  }

  /** Na stronie gra inny film — wtedy bez podglądu po najechaniu; wraca, gdy tamten się zatrzyma lub skończy. */
  private otherPlaying() {
    return [...document.querySelectorAll('video')].some((v) => v !== this.video && !v.paused && !v.ended);
  }

  private preview() {
    if (this.state !== 'idle' || reducedMotion.matches || !this.query.matches || this.otherPlaying()) return;
    this.setState('preview');
    this.ensureSource();
    this.video.muted = true;
    this.rewind();
    void this.run(++this.op);
  }

  private endPreview() {
    if (this.state === 'preview') this.reset();
  }

  private playWithSound() {
    if (this.state === 'static' || !this.query.matches) return;
    const fromKeyboard = this.start.matches(':focus-visible');
    this.setState('playing');
    this.ensureSource();
    this.video.muted = false;
    this.rewind();
    void this.run(++this.op);
    // Przycisk startu znika — fokus przechodzi na „Wstrzymaj”, żeby nie zgubić miejsca na stronie.
    if (fromKeyboard) this.toggle.focus();
  }

  private togglePause() {
    if (this.state === 'playing') {
      this.op++;
      this.video.pause();
      this.setState('paused');
    } else if (this.state === 'paused') {
      this.setState('playing');
      void this.run(++this.op);
    }
  }

  private async run(op: number): Promise<void> {
    this.root.dataset.loading = '';
    try {
      await this.video.play();
    } catch (error) {
      if (op !== this.op) return; // np. szybkie zjechanie myszą: pause() przerwało play()
      const name = (error as DOMException).name;
      if (name === 'NotAllowedError' && this.state === 'playing' && !this.video.muted) {
        // Przeglądarka nie pozwoliła na dźwięk: gramy bez niego, przycisk głośnika go włączy.
        this.video.muted = true;
        return this.run(op);
      }
      if (name === 'NotSupportedError') return this.fail();
      if (name !== 'AbortError') this.reset();
    }
  }

  private rewind() {
    try {
      this.video.currentTime = 0;
    } catch {
      // Przed wczytaniem metadanych niektóre przeglądarki nie pozwalają przewijać — i tak startujemy od zera.
    }
  }

  /** Powrót do plakatu (zjechanie myszą, koniec nagrania). */
  private reset() {
    const hadFocus = this.root.contains(document.activeElement) && document.activeElement !== this.start;
    this.op++;
    this.video.pause();
    this.rewind();
    this.exitFullscreen();
    this.setState('idle');
    if (hadFocus) this.start.focus();
  }

  /** Film niedostępny: zostaje sam plakat, bez przycisków i bez komunikatów przeglądarki. */
  private fail() {
    if (this.state === 'static') return;
    const hadFocus = this.root.contains(document.activeElement);
    this.op++;
    this.exitFullscreen();
    this.video.removeAttribute('src');
    this.video.load();
    this.setState('static');
    this.root.querySelector('.vbubble__poster')?.setAttribute('alt', this.root.getAttribute('aria-label') ?? '');
    this.start.disabled = true;
    if (hadFocus) {
      this.root.tabIndex = -1;
      this.root.focus();
    }
  }

  private onHidden() {
    if (this.state === 'preview') this.reset();
    else if (this.state === 'playing') this.togglePause();
  }

  private toggleFullscreen() {
    if (document.fullscreenElement === this.screen) {
      void document.exitFullscreen().catch(() => {});
    } else if (document.fullscreenEnabled) {
      void this.screen.requestFullscreen().catch(() => {});
    } else {
      try {
        this.video.webkitEnterFullscreen?.(); // iPhone: systemowy pełny ekran samego filmu
      } catch {
        // Film jeszcze niegotowy — przycisk zadziała przy kolejnym naciśnięciu.
      }
    }
  }

  private exitFullscreen() {
    if (document.fullscreenElement === this.screen) void document.exitFullscreen().catch(() => {});
    if (this.video.webkitDisplayingFullscreen) this.video.webkitExitFullscreen?.();
  }

  private toggleCaptions() {
    const track = this.video.textTracks[0];
    if (!track || !this.captions) return;
    const on = track.mode !== 'showing';
    track.mode = on ? 'showing' : 'hidden';
    this.captions.setAttribute('aria-pressed', String(on));
  }

  private syncMute() {
    this.root.toggleAttribute('data-muted', this.video.muted);
    this.mute.setAttribute('aria-label', this.video.muted ? 'Włącz dźwięk' : 'Wycisz');
  }

  private setState(state: State) {
    this.state = state;
    this.root.dataset.state = state;
    const active = this.active;
    this.controls.inert = !active;
    this.toggle.setAttribute('aria-label', state === 'paused' ? 'Wznów' : 'Wstrzymaj');
    if (!active && state !== 'preview') {
      delete this.root.dataset.frame;
      delete this.root.dataset.loading;
      this.root.style.setProperty('--vb-progress', '0');
    }
    if (state === 'preview') delete this.root.dataset.frame;
  }
}

/** Podłącza odtwarzacz do dymku; `query` to warunek, przy którym dymek jest widoczny. */
export function attach(root: HTMLElement, query: MediaQueryList) {
  if (!root.hasAttribute('data-ready')) new VideoBubble(root, query);
}
