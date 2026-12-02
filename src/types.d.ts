declare module 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3' {
  export function pipeline(
    task: string,
    model: string,
    options?: Record<string, unknown>
  ): Promise<(input: unknown, options?: Record<string, unknown>) => Promise<{ text?: string }>>;
}

interface Window {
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
    speechLocaleFor: (l: string) => string;
    formatSentence: (text: string) => string;
    createTranscript: (containerEl: HTMLElement, emptyEl?: HTMLElement | null, options?: Record<string, unknown>) => unknown;
    connectRoom: (options: Record<string, unknown>) => unknown;
    keepScreenAwake: () => void;
  };
}
