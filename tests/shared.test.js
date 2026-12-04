import { describe, expect, test, beforeAll } from 'bun:test';

function createMockElement(tag) {
  const classes = new Set();
  const children = [];
  let innerHtml = '';
  let text = '';

  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    style: {},
    children,
    scrollTop: 0,
    scrollHeight: 200,
    clientHeight: 200,
    get firstElementChild() {
      return children[0] || null;
    },
    get textContent() {
      return text;
    },
    set textContent(v) {
      text = String(v ?? '');
    },
    get innerHTML() {
      return innerHtml;
    },
    set innerHTML(v) {
      innerHtml = String(v ?? '');
      if (innerHtml === '') children.length = 0;
    },
    classList: {
      add(...names) {
        names.forEach((n) => classes.add(n));
      },
      remove(...names) {
        names.forEach((n) => classes.delete(n));
      },
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
          return classes.has(name);
        }
        if (force) classes.add(name);
        else classes.delete(name);
        return !!force;
      },
      contains(name) {
        return classes.has(name);
      },
    },
    setAttribute() {},
    addEventListener() {},
    appendChild(child) {
      children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx !== -1) children.splice(idx, 1);
      return child;
    },
  };
  return el;
}

beforeAll(() => {
  globalThis.document = {
    documentElement: { setAttribute() {}, style: { setProperty() {} } },
    querySelector() { return null; },
    createElement(tag) { return createMockElement(tag); },
  };
  globalThis.navigator = { language: 'nl-NL', languages: ['nl-NL', 'en-US'] };
  globalThis.requestAnimationFrame = (fn) => fn();
  awaitLoadShared();
});

function awaitLoadShared() {
  require('../public/shared.js');
}

describe('Hearable shared utilities', () => {
  test('formatDuration formats seconds as MM:SS', () => {
    const H = globalThis.Hearable;
    expect(H.formatDuration(0)).toBe('00:00');
    expect(H.formatDuration(9)).toBe('00:09');
    expect(H.formatDuration(65)).toBe('01:05');
    expect(H.formatDuration(605)).toBe('10:05');
  });

  test('formatSentence adds punctuation and conjunction commas', () => {
    const H = globalThis.Hearable;
    expect(H.formatSentence('hallo allemaal')).toBe('hallo allemaal.');
    expect(H.formatSentence('hoe laat spreken we af')).toBe('hoe laat spreken we af?');
    expect(H.formatSentence('what time should we meet')).toBe('what time should we meet?');
    expect(H.formatSentence('ik blijf hier want het regent')).toBe('ik blijf hier, want het regent.');
    expect(H.formatSentence('al klaar!')).toBe('al klaar!');
    expect(H.formatSentence('   ')).toBe('');
  });

  test('speechLocaleFor picks appropriate locale', () => {
    const H = globalThis.Hearable;
    expect(H.speechLocaleFor('nl')).toBe('nl-NL');
    expect(H.speechLocaleFor('en')).toBe('en-US');
  });

  test('downsampleTo16k averages buckets to prevent aliasing', () => {
    const H = globalThis.Hearable;
    const same = new Float32Array([0.1, 0.2, 0.3]);
    expect(H.downsampleTo16k(same, 16000)).toBe(same);

    // 48kHz -> 16kHz (3:1): bucket average of [0, 0.3, 0.6] is 0.3, [0.9, 0.9, 0.9] is 0.9
    const input48k = new Float32Array([0, 0.3, 0.6, 0.9, 0.9, 0.9]);
    const out = H.downsampleTo16k(input48k, 48000);
    expect(out.length).toBe(2);
    expect(out[0]).toBeCloseTo(0.3, 5);
    expect(out[1]).toBeCloseTo(0.9, 5);
  });

  test('dedupeOverlap trims repeated boundary words between chunks', () => {
    const H = globalThis.Hearable;
    expect(H.dedupeOverlap('Ik denk dat we morgen gaan.', 'Morgen gaan we naar huis.')).toBe('we naar huis.');
    expect(H.dedupeOverlap('Hallo allemaal', 'allemaal welkom!')).toBe('welkom!');
    expect(H.dedupeOverlap('Hallo wereld.', 'Andere zin.')).toBe('Andere zin.');
    expect(H.dedupeOverlap('', 'Eerste zin.')).toBe('Eerste zin.');
  });

  test('takeTailSamples returns the trailing slice up to maxSamples', () => {
    const H = globalThis.Hearable;
    const pcm = new Float32Array([1, 2, 3, 4, 5]);
    expect(Array.from(H.takeTailSamples(pcm, 3))).toEqual([3, 4, 5]);
    expect(Array.from(H.takeTailSamples(pcm, 10))).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('createTranscript multi-speaker tracking', () => {
  test('keeps active interim turns separate per speaker and deduplicates finals', () => {
    const H = globalThis.Hearable;
    const container = createMockElement('main');
    const empty = createMockElement('p');
    const transcript = H.createTranscript(container, empty);

    transcript.setSpeaking('Sanne', true);
    expect(transcript.getTurns().length).toBe(1);
    expect(transcript.getTurns()[0].dotEl.classList.contains('animate-pulse')).toBe(true);

    transcript.setInterim('Sanne', 'Zullen we straks');
    transcript.setInterim('Mark', 'Goed plan');

    expect(transcript.getTurns().length).toBe(2);

    transcript.appendFinal('Sanne', 'Zullen we straks gaan?');
    expect(transcript.getTurns().length).toBe(2);
    expect(transcript.getTurns()[0].text).toBe('Zullen we straks gaan?');
    expect(transcript.getTurns()[0].dotEl.classList.contains('animate-pulse')).toBe(false);

    // Consecutive duplicate final from the same speaker is ignored
    transcript.appendFinal('Sanne', 'zullen we straks gaan?');
    expect(transcript.getTurns()[0].text).toBe('Zullen we straks gaan?');

    transcript.appendFinal('Mark', 'Goed plan.');
    expect(transcript.getTurns()[1].text).toBe('Goed plan.');
    expect(transcript.getTurns()[1].dotEl.classList.contains('animate-pulse')).toBe(false);

    transcript.clear();
    expect(transcript.getTurns().length).toBe(0);
    expect(empty.classList.contains('hidden')).toBe(false);
  });

  test('applyHistory restores turns once when empty', () => {
    const H = globalThis.Hearable;
    const container = createMockElement('main');
    const transcript = H.createTranscript(container, null);

    transcript.applyHistory([
      { naam: 'Sanne', tekst: 'Hallo.', time: '14:00' },
      { naam: 'Mark', tekst: 'Hoi!', time: '14:01' },
    ]);

    expect(transcript.getTurns().length).toBe(2);
    expect(transcript.getTurns()[0].name).toBe('Sanne');
    expect(transcript.getTurns()[1].text).toBe('Hoi!');
  });
});
