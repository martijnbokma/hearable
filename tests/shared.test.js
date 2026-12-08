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

describe('createLocalWhisperController worker failure handling', () => {
  function flushAsync() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function installWhisperHarness() {
    const workers = [];
    const originalWorker = globalThis.Worker;
    const originalAudioContext = globalThis.AudioContext;
    const originalMediaDevices = globalThis.navigator && globalThis.navigator.mediaDevices;
    const trackStops = [];
    let scriptNode = null;

    class MockWorker {
      constructor(url, options) {
        this.url = url;
        this.options = options;
        this.posts = [];
        this.listeners = { message: [], error: [], messageerror: [] };
        this.terminated = false;
        workers.push(this);
      }
      addEventListener(type, fn) {
        if (!this.listeners[type]) this.listeners[type] = [];
        this.listeners[type].push(fn);
      }
      removeEventListener(type, fn) {
        if (!this.listeners[type]) return;
        this.listeners[type] = this.listeners[type].filter((listener) => listener !== fn);
      }
      postMessage(message) {
        this.posts.push(message);
      }
      emit(type, event) {
        (this.listeners[type] || []).slice().forEach((listener) => listener(event));
      }
      terminate() {
        this.terminated = true;
      }
    }

    class MockAudioContext {
      constructor() {
        this.sampleRate = 16000;
        this.destination = {};
      }
      createMediaStreamSource() {
        return { connect() {}, disconnect() {} };
      }
      createGain() {
        return { gain: { value: 0 }, connect() {}, disconnect() {} };
      }
      createScriptProcessor() {
        scriptNode = { onaudioprocess: null, connect() {}, disconnect() {} };
        return scriptNode;
      }
      close() {
        return Promise.resolve();
      }
    }

    globalThis.Worker = MockWorker;
    globalThis.AudioContext = MockAudioContext;
    globalThis.navigator.mediaDevices = {
      getUserMedia() {
        return Promise.resolve({
          getTracks() {
            return [{ stop() { trackStops.push(true); } }];
          },
        });
      },
    };

    return {
      workers,
      trackStops,
      getScriptNode() { return scriptNode; },
      restore() {
        globalThis.Worker = originalWorker;
        globalThis.AudioContext = originalAudioContext;
        globalThis.navigator.mediaDevices = originalMediaDevices;
      },
    };
  }

  function createControllerDeps() {
    let listening = false;
    const dict = { loadingModel: 'Loading Local AI…', modelError: 'Could not load Local AI.' };
    const deps = {
      transcript: { appendFinal() {}, setSpeaking() {} },
      talkBtn: { disabled: false },
      statusEl: { textContent: '' },
      getLang() { return 'nl'; },
      getDict() { return dict; },
      isListening() { return listening; },
      setListening(on) { listening = !!on; },
      speakerName() { return 'Sanne'; },
      sendResult() {},
      sendSpeaking() {},
      isNoisy() { return false; },
      getContextNames() { return []; },
    };
    return {
      deps,
      isListening() { return listening; },
    };
  }

  test('a hard worker error terminates the worker, resets listening state, and shows modelError', async () => {
    const H = globalThis.Hearable;
    const harness = installWhisperHarness();
    const state = createControllerDeps();

    try {
      expect(typeof H.createLocalWhisperController).toBe('function');
      const controller = H.createLocalWhisperController(state.deps);
      controller.start();

      const worker = harness.workers[0];
      expect(worker).toBeTruthy();
      expect(worker.posts[0]).toEqual({ type: 'load' });

      worker.emit('message', { data: { type: 'ready' } });
      await flushAsync();
      await flushAsync();
      expect(state.isListening()).toBe(true);

      worker.emit('error', { message: 'Worker died' });
      await flushAsync();

      expect(worker.terminated).toBe(true);
      expect(state.isListening()).toBe(false);
      expect(state.deps.statusEl.textContent).toBe('Could not load Local AI.');
      expect(harness.trackStops.length).toBe(1);
    } finally {
      harness.restore();
    }
  });


  test('a hard worker error during model load rejects startup and restores the talk button', async () => {
    const H = globalThis.Hearable;
    const harness = installWhisperHarness();
    const state = createControllerDeps();

    try {
      const controller = H.createLocalWhisperController(state.deps);
      controller.start();

      const worker = harness.workers[0];
      expect(state.deps.talkBtn.disabled).toBe(true);
      worker.emit('error', { message: 'Worker failed during startup' });
      await flushAsync();
      await flushAsync();

      expect(worker.terminated).toBe(true);
      expect(state.deps.talkBtn.disabled).toBe(false);
      expect(state.isListening()).toBe(false);
      expect(state.deps.statusEl.textContent).toBe('Could not load Local AI.');
      expect(harness.trackStops.length).toBe(1);
    } finally {
      harness.restore();
    }
  });


  test('the field-testing device override is forwarded to the worker URL', () => {
    const H = globalThis.Hearable;
    const harness = installWhisperHarness();
    const state = createControllerDeps();
    const originalLocation = globalThis.location;
    const originalLocalStorage = globalThis.localStorage;

    try {
      globalThis.location = { search: '?whisperDevice=wasm' };
      globalThis.localStorage = { getItem() { return 'webgpu'; } };
      const controller = H.createLocalWhisperController(state.deps);
      controller.start();

      expect(harness.workers[0].url).toBe('/whisper-worker.js?whisperDevice=wasm');
    } finally {
      if (originalLocation === undefined) delete globalThis.location;
      else globalThis.location = originalLocation;
      if (originalLocalStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = originalLocalStorage;
      harness.restore();
    }
  });

  test('the inference watchdog stops cleanly when the worker never answers', async () => {
    const H = globalThis.Hearable;
    const harness = installWhisperHarness();
    const state = createControllerDeps();
    state.deps.inferenceTimeoutMs = 20;

    function pushFrame(node, value, length) {
      const samples = new Float32Array(length);
      samples.fill(value);
      node.onaudioprocess({
        inputBuffer: {
          getChannelData() { return samples; },
        },
      });
    }

    try {
      const controller = H.createLocalWhisperController(state.deps);
      controller.start();

      const worker = harness.workers[0];
      worker.emit('message', { data: { type: 'ready' } });
      await flushAsync();
      await flushAsync();
      expect(state.isListening()).toBe(true);

      const node = harness.getScriptNode();
      expect(node).toBeTruthy();
      pushFrame(node, 0.2, 4096);
      pushFrame(node, 0.2, 4096);
      pushFrame(node, 0.2, 4096);
      pushFrame(node, 0, 4096);
      pushFrame(node, 0, 4096);

      expect(worker.posts.some((post) => post.type === 'transcribe')).toBe(true);

      await new Promise((resolve) => setTimeout(resolve, 70));

      expect(worker.terminated).toBe(true);
      expect(state.isListening()).toBe(false);
      expect(state.deps.statusEl.textContent).toBe('Could not load Local AI.');
      expect(harness.trackStops.length).toBe(1);
    } finally {
      harness.restore();
    }
  });

});
