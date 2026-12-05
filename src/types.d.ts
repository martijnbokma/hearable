declare module 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2' {
  export function pipeline(
    task: string,
    model: string,
    options?: Record<string, unknown>
  ): Promise<(input: unknown, options?: Record<string, unknown>) => Promise<{ text?: string }>>;
}

interface Window {
  SpeechRecognition?: any;
  webkitSpeechRecognition?: any;
  webkitAudioContext?: typeof AudioContext;
  Hearable: {
    detectLang: () => 'nl' | 'en';
    initI18n: (
      I18N: Record<string, Record<string, string>>,
      toggleEl?: HTMLElement | null,
      onChange?: (lang: string, dict: Record<string, string>) => void
    ) => {
      getLang: () => string;
      getDict: () => Record<string, string>;
      apply: (newLang: string) => void;
    };
    withBaseI18n: (pageDict: Record<string, Record<string, string>>) => Record<string, Record<string, string>>;
    speechLocaleFor: (l: string) => string;
    formatSentence: (text: string) => string;
    downsampleTo16k: (input: Float32Array, inputRate: number) => Float32Array;
    dedupeOverlap: (prevText: string, nextText: string) => string;
    takeTailSamples: (pcm: Float32Array, maxSamples: number) => Float32Array;
    createTranscript: (containerEl: HTMLElement, emptyEl?: HTMLElement | null, options?: Record<string, unknown>) => {
      setSpeaking: (name: string, active: boolean) => void;
      setInterim: (name: string, text: string) => void;
      appendFinal: (name: string, text: string, timeOverride?: string, opts?: { confidence?: number }) => void;
      applyHistory: (items: Array<{ naam?: string; tekst?: string; time?: string; confidence?: number }>) => void;
      clear: () => void;
      getTurns: () => Array<{ name: string; text: string; time: string }>;
    };
    createTalkDock: (containerEl: HTMLElement, options?: Record<string, unknown>) => {
      noteParticipant: (name?: string) => void;
      onConnOpen: () => void;
      onConnClose: (ev?: CloseEvent) => void;
      onLangChange: () => void;
    };
    connectRoom: (roomId: string, handlers?: Record<string, unknown>, queryParams?: Record<string, string>) => unknown;
    keepScreenAwake: () => void;
    initTheme: (toggleEl?: HTMLElement | null) => {
      getTheme: () => string;
      apply: (theme: string) => void;
    };
    initFontSize: (options?: Record<string, unknown>) => {
      getSize: () => number;
      apply: () => void;
    };
    createTwoTapConfirm: (btnEl: HTMLElement | null, options?: Record<string, unknown>) => void;
    formatDuration: (seconds: number) => string;
  };
}

declare var Hearable: Window['Hearable'];
declare var gsap: any;
declare var ScrollTrigger: any;
