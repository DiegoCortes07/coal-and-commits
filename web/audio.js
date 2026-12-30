/**
 * Curatorial Audioguide Engine for «El Museo de los Horrores».
 * Supports real Deepgram MP3 audio (<audio>), browser Web Speech API Spanish narration,
 * and automatic timed-transcript fallback so audioguides and Autopilot Tour never hang.
 * Attaches window.MuseoAudio via classic IIFE.
 */
(function (global) {
  'use strict';

  var listeners = new Set();
  var audioEl = null;
  var activeAudioCtx = null;
  var tickTimer = null;
  var playToken = 0;

  var state = {
    status: 'idle', // 'idle' | 'playing' | 'paused'
    exhibitId: null,
    exhibit: null,
    engine: 'webspeech', // 'deepgram' | 'webspeech' | 'timed-transcript'
    rate: 1.0,
    elapsed: 0,
    duration: 20,
    progress: 0,
    script: '',
    activeSentenceIndex: 0,
    sentences: [],
    chimeEnabled: true,
    onEndCallback: null,
  };

  var timerStartedAt = 0;
  var elapsedOffset = 0;
  var speechUtterance = null;
  var cachedSpanishVoice = null;
  var VOICE_STORAGE_KEY = 'museo-voice-pref-v1';
  var selectedVoicePref = 'auto'; // 'auto' | 'silent' | voiceURI

  try {
    var savedPref = global.localStorage && global.localStorage.getItem(VOICE_STORAGE_KEY);
    if (savedPref) selectedVoicePref = savedPref;
  } catch (_err) {}

  function splitSentences(text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    var raw = clean.match(/[^.!?]+[.!?…]*/g) || [clean];
    return raw
      .map(function (s) {
        return s.trim();
      })
      .filter(Boolean);
  }

  function estimateDuration(exhibit) {
    var ag = exhibit && exhibit.audioguide;
    var est = Number(ag && ag.estimatedSeconds);
    if (Number.isFinite(est) && est >= 5 && est <= 120) return est;
    var words = String((ag && ag.script) || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    return Math.max(10, Math.min(45, Math.round(words / 2.5) || 20));
  }

  function getSnapshot() {
    var sentence = state.sentences[state.activeSentenceIndex] || state.script || '';
    return {
      status: state.status,
      exhibitId: state.exhibitId,
      exhibit: state.exhibit,
      engine: state.engine,
      rate: state.rate,
      elapsed: state.elapsed,
      duration: state.duration,
      progress: state.progress,
      script: state.script,
      activeSentence: sentence,
      activeSentenceIndex: state.activeSentenceIndex,
      sentences: state.sentences,
      chimeEnabled: state.chimeEnabled,
      selectedVoice: selectedVoicePref,
      activeVoiceName: (cachedSpanishVoice && cachedSpanishVoice.name) || null,
    };
  }

  function emit() {
    var snap = getSnapshot();
    listeners.forEach(function (fn) {
      try {
        fn(snap);
      } catch (_err) {
        // Keep audio engine resilient if a subscriber throws.
      }
    });
  }

  function clearTicker() {
    if (tickTimer !== null) {
      global.clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function stopNativeAudio() {
    if (audioEl) {
      try {
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.ontimeupdate = null;
        audioEl.onloadedmetadata = null;
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      } catch (_err) {
        // Ignore media reset errors.
      }
    }
  }

  function stopSpeech() {
    speechUtterance = null;
    try {
      if (global.speechSynthesis) {
        global.speechSynthesis.cancel();
      }
    } catch (_err) {
      // Ignore speechSynthesis cancel errors in restricted environments.
    }
  }

  function scoreSpanishVoice(voice) {
    var name = String((voice && voice.name) || '').toLowerCase();
    var lang = String((voice && voice.lang) || '').toLowerCase();
    if (lang.indexOf('es') !== 0) return -9999;

    var score = 10;
    // Strongly prefer neural / online / enhanced voices over robotic OS SAPI5 voices
    if (name.indexOf('natural') >= 0 || name.indexOf('neural') >= 0) score += 140;
    if (name.indexOf('online') >= 0) score += 40;
    if (name.indexOf('google') >= 0) score += 110;
    if (name.indexOf('premium') >= 0 || name.indexOf('enhanced') >= 0) score += 95;
    if (voice.localService === false) score += 35;

    // Penalize legacy robotic Windows desktop SAPI5 voices unless marked Natural/Online
    if (
      /(helena|sabina|raul|pablo|laura|desktop)/i.test(name) &&
      name.indexOf('natural') < 0 &&
      name.indexOf('online') < 0
    ) {
      score -= 90;
    }

    // Prefer Chilean / LatAm / neutral Spanish accents
    if (lang === 'es-cl') score += 28;
    else if (lang === 'es-419' || lang === 'es-mx' || lang === 'es-ar') score += 22;
    else if (lang === 'es-es' || lang === 'es-us') score += 14;

    return score;
  }

  function listSpanishVoices() {
    if (!global.speechSynthesis || typeof global.speechSynthesis.getVoices !== 'function') {
      return [];
    }
    var voices = global.speechSynthesis.getVoices() || [];
    return voices
      .filter(function (v) {
        return String((v && v.lang) || '').toLowerCase().indexOf('es') === 0;
      })
      .map(function (v) {
        return { voice: v, score: scoreSpanishVoice(v) };
      })
      .sort(function (a, b) {
        return b.score - a.score || String(a.voice.name).localeCompare(String(b.voice.name));
      })
      .map(function (item) {
        return item.voice;
      });
  }

  function pickSpanishVoice() {
    if (selectedVoicePref === 'silent') return null;
    var ranked = listSpanishVoices();
    if (ranked.length === 0) return cachedSpanishVoice;

    if (selectedVoicePref && selectedVoicePref !== 'auto') {
      var exact = ranked.find(function (v) {
        return v.voiceURI === selectedVoicePref || v.name === selectedVoicePref;
      });
      if (exact) {
        cachedSpanishVoice = exact;
        return exact;
      }
    }

    cachedSpanishVoice = ranked[0];
    return cachedSpanishVoice;
  }

  if (global.speechSynthesis && typeof global.speechSynthesis.addEventListener === 'function') {
    try {
      global.speechSynthesis.addEventListener('voiceschanged', function () {
        pickSpanishVoice();
        emit();
      });
    } catch (_err) {
      // Ignore listener errors.
    }
  }

  function updateSentenceFromProgress(progress) {
    if (!state.sentences.length) {
      state.activeSentenceIndex = 0;
      return;
    }
    var idx = Math.min(
      state.sentences.length - 1,
      Math.max(0, Math.floor(progress * state.sentences.length))
    );
    state.activeSentenceIndex = idx;
  }

  function finishPlayback(token) {
    if (token !== playToken) return;
    clearTicker();
    var finishedExhibit = state.exhibit;
    var cb = state.onEndCallback;
    state.status = 'idle';
    state.elapsed = state.duration;
    state.progress = 1;
    state.onEndCallback = null;
    emit();
    if (typeof cb === 'function') {
      try {
        cb(finishedExhibit);
      } catch (_err) {
        // Never allow callback error to corrupt engine.
      }
    }
  }

  function startTimedLoop(token, useSpeechSynthesis) {
    clearTicker();
    timerStartedAt = Date.now();
    var effectiveDuration = Math.max(4, state.duration / Math.max(0.5, state.rate));

    tickTimer = global.setInterval(function () {
      if (token !== playToken || state.status !== 'playing') return;
      var deltaSec = (Date.now() - timerStartedAt) / 1000;
      var scaledElapsed = elapsedOffset + deltaSec * state.rate;
      state.elapsed = Math.min(state.duration, scaledElapsed);
      state.progress = state.duration > 0 ? Math.min(1, state.elapsed / state.duration) : 1;
      updateSentenceFromProgress(state.progress);
      emit();

      // Finish cleanly if timed-only, or as safety ceiling if speechSynthesis stalls.
      var ceiling = useSpeechSynthesis ? state.duration * 1.35 + 3 : state.duration;
      if (scaledElapsed >= ceiling || (!useSpeechSynthesis && deltaSec >= effectiveDuration)) {
        stopSpeech();
        finishPlayback(token);
      }
    }, 120);
  }

  function startSpeechOrTimed(token) {
    if (selectedVoicePref === 'silent') {
      state.engine = 'timed-transcript';
      emit();
      startTimedLoop(token, false);
      return;
    }

    var hasSpeech =
      typeof global.SpeechSynthesisUtterance === 'function' &&
      Boolean(global.speechSynthesis) &&
      typeof global.speechSynthesis.speak === 'function';

    if (!hasSpeech || !state.script) {
      state.engine = 'timed-transcript';
      emit();
      startTimedLoop(token, false);
      return;
    }

    try {
      stopSpeech();
      var utterance = new global.SpeechSynthesisUtterance(state.script);
      var voice = pickSpanishVoice();
      if (voice) utterance.voice = voice;
      utterance.lang = (voice && voice.lang) || 'es-CL';
      utterance.rate = state.rate;
      utterance.pitch = 1.0;

      var speechStarted = false;

      utterance.onstart = function () {
        if (token !== playToken) return;
        speechStarted = true;
      };

      utterance.onend = function () {
        if (token !== playToken || state.status !== 'playing') return;
        finishPlayback(token);
      };

      utterance.onerror = function () {
        if (token !== playToken || state.status !== 'playing') return;
        // Seamless degradation to timed subtitle walkthrough.
        state.engine = 'timed-transcript';
        emit();
        startTimedLoop(token, false);
      };

      speechUtterance = utterance;
      state.engine = 'webspeech';
      emit();
      global.speechSynthesis.speak(utterance);
      startTimedLoop(token, true);

      // If browser blocks speechSynthesis silently (headless / no voices), downgrade gracefully
      // to timed transcript mode while keeping playback alive.
      global.setTimeout(function () {
        if (
          token === playToken &&
          state.status === 'playing' &&
          !speechStarted &&
          global.speechSynthesis &&
          !global.speechSynthesis.speaking
        ) {
          state.engine = 'timed-transcript';
          emit();
          startTimedLoop(token, false);
        }
      }, 900);
    } catch (_err) {
      state.engine = 'timed-transcript';
      emit();
      startTimedLoop(token, false);
    }
  }

  function startDeepgramAudio(token, fileUrl) {
    if (!audioEl) {
      audioEl = new global.Audio();
      audioEl.preload = 'auto';
    }
    stopNativeAudio();
    state.engine = 'deepgram';

    audioEl.src = fileUrl;
    audioEl.playbackRate = state.rate;

    audioEl.onloadedmetadata = function () {
      if (token !== playToken) return;
      if (Number.isFinite(audioEl.duration) && audioEl.duration > 1) {
        state.duration = audioEl.duration;
        emit();
      }
    };

    audioEl.ontimeupdate = function () {
      if (token !== playToken || state.status !== 'playing') return;
      var dur = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : state.duration;
      state.duration = dur;
      state.elapsed = Math.min(dur, audioEl.currentTime || 0);
      state.progress = dur > 0 ? Math.min(1, state.elapsed / dur) : 0;
      updateSentenceFromProgress(state.progress);
      emit();
    };

    audioEl.onended = function () {
      if (token !== playToken) return;
      finishPlayback(token);
    };

    audioEl.onerror = function () {
      if (token !== playToken) return;
      stopNativeAudio();
      startSpeechOrTimed(token);
    };

    emit();
    try {
      var playPromise = audioEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () {
          if (token !== playToken) return;
          stopNativeAudio();
          startSpeechOrTimed(token);
        });
      }
    } catch (_err) {
      stopNativeAudio();
      startSpeechOrTimed(token);
    }
  }

  function playChime() {
    if (!state.chimeEnabled) return;
    try {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      if (!activeAudioCtx) activeAudioCtx = new AudioCtx();
      if (activeAudioCtx.state === 'suspended') {
        activeAudioCtx.resume().catch(function () {});
      }
      var now = activeAudioCtx.currentTime;
      var notes = [587.33, 739.99, 880.0]; // D5 -> F#5 -> A5 warm music-box celesta chime
      notes.forEach(function (freq, idx) {
        var osc = activeAudioCtx.createOscillator();
        var gain = activeAudioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.026, now + idx * 0.11 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.48);
        osc.connect(gain);
        gain.connect(activeAudioCtx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.5);
      });
    } catch (_err) {
      // Autoplay restriction or unavailable WebAudio — silent no-op.
    }
  }

  function play(exhibit, options) {
    if (!exhibit) return;
    var opts = options || {};
    playToken += 1;
    var token = playToken;

    clearTicker();
    stopNativeAudio();
    stopSpeech();

    var ag = exhibit.audioguide || exhibit.audio || {};
    var script = String(ag.script || exhibit.curatorNote || exhibit.title || '');
    state.status = 'playing';
    state.exhibitId = exhibit.id;
    state.exhibit = exhibit;
    state.script = script;
    state.sentences = splitSentences(script);
    state.activeSentenceIndex = 0;
    state.duration = estimateDuration(exhibit);
    state.elapsed = 0;
    state.progress = 0;
    elapsedOffset = 0;
    state.onEndCallback = typeof opts.onEnd === 'function' ? opts.onEnd : null;

    if (opts.chime) {
      playChime();
    }

    var rawFile = typeof ag.file === 'string' && ag.file.trim() ? ag.file.trim() : null;
    var audioFile = rawFile && /^audio\/[A-Za-z0-9._-]+\.(?:mp3|wav|ogg)$/.test(rawFile) ? rawFile : null;
    if (audioFile) {
      startDeepgramAudio(token, audioFile);
    } else {
      startSpeechOrTimed(token);
    }
  }

  function pause() {
    if (state.status !== 'playing') return;
    state.status = 'paused';
    clearTicker();
    elapsedOffset = state.elapsed;

    if (state.engine === 'deepgram' && audioEl) {
      try {
        audioEl.pause();
      } catch (_err) {}
    } else if (state.engine === 'webspeech' && global.speechSynthesis) {
      try {
        global.speechSynthesis.pause();
      } catch (_err) {}
    }
    emit();
  }

  function resume() {
    if (state.status !== 'paused' || !state.exhibit) return;
    state.status = 'playing';
    var token = playToken;

    if (state.engine === 'deepgram' && audioEl) {
      try {
        audioEl.playbackRate = state.rate;
        var p = audioEl.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (_err) {}
    } else if (state.engine === 'webspeech' && global.speechSynthesis) {
      try {
        global.speechSynthesis.resume();
      } catch (_err) {}
      startTimedLoop(token, true);
    } else {
      startTimedLoop(token, false);
    }
    emit();
  }

  function toggle(exhibit, options) {
    if (!exhibit) return;
    if (state.exhibitId === exhibit.id) {
      if (state.status === 'playing') {
        pause();
        return;
      }
      if (state.status === 'paused') {
        resume();
        return;
      }
    }
    play(exhibit, options);
  }

  function stop() {
    playToken += 1;
    clearTicker();
    stopNativeAudio();
    stopSpeech();
    state.status = 'idle';
    state.elapsed = 0;
    state.progress = 0;
    elapsedOffset = 0;
    state.activeSentenceIndex = 0;
    state.onEndCallback = null;
    emit();
  }

  function setRate(nextRate) {
    var parsed = Number(nextRate);
    if (!Number.isFinite(parsed) || parsed < 0.75 || parsed > 2.0) return;
    state.rate = parsed;
    if (state.engine === 'deepgram' && audioEl) {
      audioEl.playbackRate = parsed;
    } else if (state.status === 'playing' && state.exhibit) {
      // Restart speech at new rate cleanly if currently speaking.
      var curExhibit = state.exhibit;
      var curCb = state.onEndCallback;
      play(curExhibit, { onEnd: curCb });
      return;
    }
    emit();
  }

  function seek(fraction) {
    var clamped = Math.max(0, Math.min(1, Number(fraction) || 0));
    if (!state.exhibit) return;
    if (state.engine === 'deepgram' && audioEl && Number.isFinite(audioEl.duration)) {
      audioEl.currentTime = clamped * audioEl.duration;
      state.elapsed = audioEl.currentTime;
      state.progress = clamped;
      updateSentenceFromProgress(clamped);
      emit();
    } else {
      elapsedOffset = clamped * state.duration;
      timerStartedAt = Date.now();
      state.elapsed = elapsedOffset;
      state.progress = clamped;
      updateSentenceFromProgress(clamped);
      emit();
    }
  }

  function setChimeEnabled(enabled) {
    state.chimeEnabled = Boolean(enabled);
    emit();
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  function formatTime(seconds) {
    var s = Math.max(0, Math.floor(Number(seconds) || 0));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function setVoice(voiceId) {
    selectedVoicePref = typeof voiceId === 'string' && voiceId.trim() ? voiceId.trim() : 'auto';
    try {
      if (global.localStorage) global.localStorage.setItem(VOICE_STORAGE_KEY, selectedVoicePref);
    } catch (_err) {}
    pickSpanishVoice();
    if (state.status === 'playing' && state.exhibit && state.engine !== 'deepgram') {
      var curExhibit = state.exhibit;
      var curCb = state.onEndCallback;
      play(curExhibit, { onEnd: curCb });
      return;
    }
    emit();
  }

  function getVoices() {
    return listSpanishVoices().map(function (v) {
      return {
        id: v.voiceURI || v.name,
        name: v.name,
        lang: v.lang,
        natural: /natural|neural|google|online|enhanced|premium/i.test(String(v.name || '')),
      };
    });
  }

  global.MuseoAudio = {
    play: play,
    pause: pause,
    resume: resume,
    toggle: toggle,
    stop: stop,
    setRate: setRate,
    setVoice: setVoice,
    getVoices: getVoices,
    seek: seek,
    setChimeEnabled: setChimeEnabled,
    playChime: playChime,
    getState: getSnapshot,
    subscribe: subscribe,
    formatTime: formatTime,
  };
})(window);
