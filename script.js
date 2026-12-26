/**
 * QUACKY RACES SIMULATOR - CORE WEBGL & RACE ENGINE
 */
const CONFIG = {
    racerCount: 8,
    duckCount: 8,
    raceDistance: (typeof COURSE_LENGTH_M !== 'undefined') ? COURSE_LENGTH_M : 2100,
    targetDuration: (typeof COURSE_TARGET_DURATION_S !== 'undefined') ? COURSE_TARGET_DURATION_S : 92,
    roadWidth: 120,
    racerScale: 7.44
};

// Explicit Race State Machine
const RACE_STATE = {
    READY: 'READY',
    INTRO: 'INTRO',
    COUNTDOWN: 'COUNTDOWN',
    RACING: 'RACING',
    FINISHED: 'FINISHED'
};

// Fallback COLORS if data.js is not loaded first
const LANE_HEX_COLORS = (typeof COLORS !== 'undefined') ? COLORS : [
    0xF42941, 0xE9862A, 0xF0F136, 0x50C878,
    0x00A8FF, 0x9C27B0, 0x607D8B, 0xF3F5F7
];

const STORAGE_KEY = 'quackyRaceData_v2';

if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
    document.fonts.load("200px 'Fredoka'").catch(e => console.warn("Fredoka preload:", e));
}

// App State
let storedRaces = [];
let currentRaceIndex = 0;
let gameSpeed = 1.0;
let isSceneInitialized = false;

// ============================================
// DUAL-SCREEN BROADCAST CHANNEL & REMOTE SYNC
// ============================================
const broadcastChannel = new BroadcastChannel(
    typeof BROADCAST_CHANNEL_NAME !== 'undefined' ? BROADCAST_CHANNEL_NAME : 'quacky_race_channel'
);
let lastAdminHeartbeat = 0;

function updateStatusPill() {
    const pill = document.getElementById('status-pill');
    const text = document.getElementById('status-text');
    if (!pill || !text) return;

    if (typeof DuckModelManager === 'undefined' || !DuckModelManager.ready) {
        pill.className = 'status-pill status-amber';
        return;
    }

    const isConnected = (Date.now() - lastAdminHeartbeat < 4000);
    if (isConnected) {
        pill.className = 'status-pill status-green';
        text.textContent = 'READY';
    } else {
        pill.className = 'status-pill status-red';
        text.textContent = 'OFFLINE';
    }
}
setInterval(updateStatusPill, 1000);

broadcastChannel.onmessage = (event) => {
    const msg = event.data;
    if (!msg || !msg.type) return;

    switch (msg.type) {
        case 'PING':
        case 'ADMIN_HEARTBEAT':
            lastAdminHeartbeat = Date.now();
            updateStatusPill();
            broadcastChannel.postMessage({
                type: 'PROJECTOR_STATUS',
                ready: Boolean(typeof DuckModelManager !== 'undefined' && DuckModelManager.ready),
                raceState: raceState,
                currentRaceIndex: currentRaceIndex
            });
            break;

        case 'ADMIN_DISCONNECT':
            lastAdminHeartbeat = 0;
            updateStatusPill();
            break;

        case 'BETS_SUBMITTED': {
            const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
            if (session && typeof session.currentRaceIndex === 'number' && session.currentRaceIndex !== currentRaceIndex) {
                currentRaceIndex = session.currentRaceIndex;
                if (typeof raceSelect !== 'undefined' && raceSelect) raceSelect.value = currentRaceIndex;
                if (typeof initRacers === 'function') initRacers();
                if (typeof generateTrackHazards === 'function') generateTrackHazards();
            }
            if (typeof updateRacerPreview === 'function') updateRacerPreview();
            break;
        }

        case 'START_RACE':
            if (typeof DuckModelManager !== 'undefined' && DuckModelManager.ready && raceState === RACE_STATE.READY) {
                const startBtn = document.getElementById('start-btn');
                if (startBtn && !startBtn.disabled) {
                    startBtn.click();
                }
            }
            break;

        case 'NEXT_RACE': {
            const restartBtn = document.getElementById('restart-btn');
            if (restartBtn) restartBtn.click();
            break;
        }

        case 'SELECT_RACE':
            if (typeof msg.raceIndex === 'number' && storedRaces[msg.raceIndex]) {
                currentRaceIndex = msg.raceIndex;
                if (typeof raceSelect !== 'undefined' && raceSelect) raceSelect.value = currentRaceIndex;
                setRaceState(RACE_STATE.READY);
                firstFinishTriggered = false;
                if (typeof progressFill !== 'undefined' && progressFill) progressFill.style.width = "0%";
                if (typeof speedEl !== 'undefined' && speedEl) speedEl.innerText = "0";
                if (typeof updateRacerPreview === 'function') updateRacerPreview();
                if (typeof initRacers === 'function') initRacers();
                if (typeof generateTrackHazards === 'function') generateTrackHazards();
            }
            break;

        case 'ROSTER_UPDATED':
            if (typeof loadRaceData === 'function') loadRaceData();
            if (typeof initRacers === 'function') initRacers();
            if (typeof generateTrackHazards === 'function') generateTrackHazards();
            if (raceState === RACE_STATE.READY && typeof resolveRiverTrack === 'function' && typeof rebuildTrackLandscape === 'function') {
                const nextTrack = resolveRiverTrack(storedRaces[currentRaceIndex]);
                if (nextTrack && nextTrack.id !== activeTrackId) {
                    rebuildTrackLandscape();
                }
            }
            break;

        case 'OTHER_SETTINGS_UPDATED':
        case 'AUDIO_SETTINGS_UPDATED':
        case 'SETTINGS_UPDATED':
            if (typeof applyAudioSettings === 'function') applyAudioSettings(msg.settings);
            if (typeof applySimulationSettings === 'function') applySimulationSettings(msg.settings);
            if (typeof applySceneSettings === 'function') applySceneSettings(msg.settings);
            break;

        case 'TOGGLE_FULLSCREEN':
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(err => {
                    console.warn('Fullscreen request failed:', err);
                });
            } else {
                document.exitFullscreen().catch(err => console.warn(err));
            }
            break;

        case 'SESSION_RESET':
            window.location.reload();
            break;
    }
};

window.addEventListener('storage', (e) => {
    if (e.key === 'quackySession_v1' || e.key === 'quacky_other_settings' || e.key === 'quacky_audio_settings') {
        if (typeof applyAudioSettings === 'function') applyAudioSettings();
        if (typeof applySimulationSettings === 'function') applySimulationSettings();
        if (typeof applySceneSettings === 'function') applySceneSettings();
        if (typeof updateRacerPreview === 'function') updateRacerPreview();
    }
});

// Web Audio Autoplay Unlock
function unlockAudioOnce() {
    [sfxRace, sfxStart, sfxWinner].forEach(a => {
        try {
            const p = a.play();
            if (p !== undefined) {
                p.then(() => {
                    a.pause();
                    a.currentTime = 0;
                }).catch(() => {});
            }
        } catch (e) {}
    });
    if (typeof raceAudio !== 'undefined') {
        raceAudio.init();
        if (typeof ambientBus !== 'undefined') ambientBus.connect();
    }
}
window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true });

window.addEventListener('beforeunload', (e) => {
    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    if (raceState !== RACE_STATE.READY || (session && Array.isArray(session.history) && session.history.length > 0)) {
        e.preventDefault();
        e.returnValue = '';
    }
});

// Explicit state tracking
let raceState = RACE_STATE.READY;
let isRacing = false;
let isCountingDown = false;
let raceEnded = false;
let firstFinishTriggered = false;
let winnerFinishTime = 0;
let countdownTimerId = null;
let countdownAnimId = null;

// Intro flyby state
let introFlybyTimer = 0;
let introFlybyActive = false;

function setRaceState(nextState) {
    raceState = nextState;
    isCountingDown = (nextState === RACE_STATE.COUNTDOWN);
    isRacing = (nextState === RACE_STATE.RACING || nextState === RACE_STATE.FINISHED);
    raceEnded = (nextState === RACE_STATE.FINISHED);
    if (nextState === RACE_STATE.READY && typeof ThemeManager !== 'undefined' && ThemeManager.hasPending()) {
        ThemeManager.flushPending(); // theme swap queued during the race; onChange rebuilds the course
    }
}

// ============================================
// RIVER & REGATTA AUDIO SETUP
// ============================================
const sfxRace = new Audio('audio/river-loop.ogg');
sfxRace.loop = true;
sfxRace.volume = 0;

const sfxEngine = new Audio('audio/river-loop.ogg');
sfxEngine.loop = true;
sfxEngine.volume = 0.55;

const sfxStart = new Audio('audio/start.ogg');
sfxStart.volume = 1.0;

const sfxWinner = new Audio('audio/winner.ogg');
sfxWinner.volume = 1.0;

let currentEngineVolumeFactor = 1.0;
let currentImpactVolumeFactor = 1.0;
let currentAnnouncerVolumeFactor = 1.0;
let isMasterMuted = false;
let raceAudioTargetVolume = 1.0;

function getAudioSettings() {
    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    let enginePct = session?.settings?.engineVolume;
    let impactPct = session?.settings?.impactVolume;
    let announcerPct = session?.settings?.announcerVolume;
    let masterMute = session?.settings?.masterMute;
    if (typeof enginePct !== 'number' || typeof impactPct !== 'number' || typeof announcerPct !== 'number') {
        try {
            const raw = localStorage.getItem('quacky_other_settings') || localStorage.getItem('quacky_audio_settings');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (typeof enginePct !== 'number' && typeof parsed.engineVolume === 'number') enginePct = parsed.engineVolume;
                if (typeof impactPct !== 'number' && typeof parsed.impactVolume === 'number') impactPct = parsed.impactVolume;
                if (typeof announcerPct !== 'number' && typeof parsed.announcerVolume === 'number') announcerPct = parsed.announcerVolume;
                if (typeof masterMute !== 'boolean' && typeof parsed.masterMute === 'boolean') masterMute = parsed.masterMute;
            }
        } catch (e) {}
    }
    return {
        engineVolume: (typeof enginePct === 'number') ? enginePct : 100,
        impactVolume: (typeof impactPct === 'number') ? impactPct : 100,
        announcerVolume: (typeof announcerPct === 'number') ? announcerPct : 100,
        masterMute: Boolean(masterMute)
    };
}

function applyAudioSettings(customSettings) {
    const s = customSettings || getAudioSettings();
    const engPct = (typeof s.engineVolume === 'number') ? s.engineVolume : 100;
    const impPct = (typeof s.impactVolume === 'number') ? s.impactVolume : 100;
    const annPct = (typeof s.announcerVolume === 'number') ? s.announcerVolume : 100;
    isMasterMuted = Boolean(s.masterMute);

    const muteFactor = isMasterMuted ? 0 : 1;
    currentEngineVolumeFactor = (Math.max(0, Math.min(100, engPct)) / 100) * muteFactor;
    currentImpactVolumeFactor = (Math.max(0, Math.min(100, impPct)) / 100) * muteFactor;
    currentAnnouncerVolumeFactor = (Math.max(0, Math.min(100, annPct)) / 100) * muteFactor;

    if (Array.isArray(thudAudioPool)) {
        thudAudioPool.forEach(a => { a.volume = 0.72 * currentImpactVolumeFactor; });
    }
    if (Array.isArray(rockAudioPool)) {
        rockAudioPool.forEach(a => { a.volume = 0.80 * currentImpactVolumeFactor; });
    }
    if (Array.isArray(slimeAudioPool)) {
        slimeAudioPool.forEach(a => { a.volume = 0.75 * currentImpactVolumeFactor; });
    }
    if (Array.isArray(leafAudioPool)) {
        leafAudioPool.forEach(a => { a.volume = 0.82 * currentImpactVolumeFactor; });
    }
    if (sfxEngine) sfxEngine.volume = 0.55 * currentEngineVolumeFactor * ambientFallbackScale();
    if (sfxStart) sfxStart.volume = 1.0 * currentAnnouncerVolumeFactor;
    if (sfxWinner) sfxWinner.volume = 1.0 * currentAnnouncerVolumeFactor;

    if (sfxRace) {
        if (raceState === RACE_STATE.RACING && !raceEnded) {
            raceAudioTargetVolume = Math.min(raceAudioTargetVolume, currentEngineVolumeFactor);
            sfxRace.volume = Math.min(sfxRace.volume, currentEngineVolumeFactor);
            if (currentEngineVolumeFactor === 0) sfxRace.volume = 0;
        } else if (!isRacing && sfxRace.paused) {
            raceAudioTargetVolume = currentEngineVolumeFactor;
        }
    }
}

function applySimulationSettings(customSettings) {
    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    const s = customSettings || session?.settings || (typeof loadPersistentOtherSettings === 'function' ? loadPersistentOtherSettings() : null);
    if (s && typeof s.simulationSpeed === 'number') {
        gameSpeed = s.simulationSpeed;
    }
    if (isSceneInitialized && raceState === RACE_STATE.READY && typeof generateTrackHazards === 'function') {
        generateTrackHazards(s);
    }
}

/**
 * Scene settings (admin -> OTHER_SETTINGS_UPDATED / quacky_other_settings):
 *  - weather: AtmosphereEngine blends to the preset live (any time, even mid-race; allocation-free).
 *  - theme:   swapped only while READY (disposes the old theme, builds the new one); otherwise queued
 *             and applied when the projector returns to READY, like hazard density.
 */
function applySceneSettings(customSettings) {
    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    const s = customSettings || session?.settings || (typeof loadPersistentOtherSettings === 'function' ? loadPersistentOtherSettings() : null);
    if (!s || typeof AtmosphereEngine === 'undefined' || typeof ThemeManager === 'undefined') return;
    if (typeof isValidWeatherId === 'function' && isValidWeatherId(s.weather)) {
        AtmosphereEngine.setPreset(s.weather);
    }
    if (typeof isValidThemeId === 'function' && isValidThemeId(s.theme)) {
        const activeId = ThemeManager.active ? ThemeManager.active.id : null;
        if (s.theme !== activeId) ThemeManager.requestTheme(s.theme);
    }
}

const THUD_POOL_SIZE = 6;
const thudAudioPool = Array.from({ length: THUD_POOL_SIZE }, () => {
    const a = new Audio('audio/duck-bump.ogg');
    a.volume = 0.72;
    return a;
});
let thudPoolIndex = 0;
let lastThudSoundTime = 0;

function playThudSound(time) {
    if (time !== undefined && time - lastThudSoundTime < 0.08) return;
    if (time !== undefined) lastThudSoundTime = time;
    const audio = thudAudioPool[thudPoolIndex];
    thudPoolIndex = (thudPoolIndex + 1) % THUD_POOL_SIZE;
    audio.currentTime = 0;
    audio.playbackRate = 0.92 + Math.random() * 0.16;
    audio.play().catch(() => {});
    if (typeof raceAudio !== 'undefined') raceAudio.playQuack(0.9 + Math.random() * 0.25);
}

const ROCK_POOL_SIZE = 4;
const rockAudioPool = Array.from({ length: ROCK_POOL_SIZE }, () => {
    const a = new Audio('audio/rock-bump.ogg');
    a.volume = 0.80;
    return a;
});
let rockPoolIndex = 0;
let lastRockSoundTime = 0;

function playRockSound(time) {
    if (time !== undefined && time - lastRockSoundTime < 0.10) return;
    if (time !== undefined) lastRockSoundTime = time;
    const audio = rockAudioPool[rockPoolIndex];
    rockPoolIndex = (rockPoolIndex + 1) % ROCK_POOL_SIZE;
    audio.currentTime = 0;
    audio.playbackRate = 0.93 + Math.random() * 0.14;
    audio.play().catch(() => {});
    if (typeof raceAudio !== 'undefined') {
        raceAudio.playSplash(0.85);
        raceAudio.playQuack(0.84);
    }
}

const SLIME_POOL_SIZE = 5;
const slimeAudioPool = Array.from({ length: SLIME_POOL_SIZE }, () => {
    const a = new Audio('audio/splash.ogg');
    a.volume = 0.75;
    return a;
});
let slimePoolIndex = 0;
let lastSplashSoundTime = 0;

function playSplashSound(time) {
    if (time !== undefined && time - lastSplashSoundTime < 0.10) return;
    if (time !== undefined) lastSplashSoundTime = time;
    const a = slimeAudioPool[slimePoolIndex];
    slimePoolIndex = (slimePoolIndex + 1) % SLIME_POOL_SIZE;
    a.currentTime = 0;
    a.play().catch(() => {});
    if (typeof raceAudio !== 'undefined') {
        raceAudio.playSplash(1.0);
        raceAudio.playQuack(1.12);
    }
}

const LEAF_POOL_SIZE = 4;
const leafAudioPool = Array.from({ length: LEAF_POOL_SIZE }, () => {
    const a = new Audio('audio/reeds.ogg');
    a.volume = 0.82;
    return a;
});
let leafPoolIndex = 0;
let lastReedSoundTime = 0;

function playReedSound(time) {
    if (time !== undefined && time - lastReedSoundTime < 0.10) return;
    if (time !== undefined) lastReedSoundTime = time;
    const a = leafAudioPool[leafPoolIndex];
    leafPoolIndex = (leafPoolIndex + 1) % LEAF_POOL_SIZE;
    a.currentTime = 0;
    a.play().catch(() => {});
    if (typeof raceAudio !== 'undefined') {
        raceAudio.playReedSwish();
        raceAudio.playQuack(0.95);
    }
}

let lastFishSoundTime = 0;
function playFishHitSound(time) {
    if (time !== undefined && time - lastFishSoundTime < 0.12) return;
    if (time !== undefined) lastFishSoundTime = time;
    const splashAudio = slimeAudioPool[slimePoolIndex];
    slimePoolIndex = (slimePoolIndex + 1) % SLIME_POOL_SIZE;
    splashAudio.currentTime = 0;
    splashAudio.play().catch(() => {});
    const bumpAudio = thudAudioPool[thudPoolIndex];
    thudPoolIndex = (thudPoolIndex + 1) % THUD_POOL_SIZE;
    bumpAudio.currentTime = 0;
    bumpAudio.playbackRate = 0.88 + Math.random() * 0.16;
    bumpAudio.play().catch(() => {});
    if (typeof raceAudio !== 'undefined') {
        raceAudio.playSplash(1.15);
        raceAudio.playQuack(1.18);
    }
}

// Web Audio Procedural Duck Quack & River Splash Synthesizer
class RaceAudio {
    constructor() {
        this.ctx = null;
        this.noiseBuffer = null;
    }

    init() {
        try {
            if (!this.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return;
                this.ctx = new AC();
                // Precompute 1s white-noise buffer for splashes and reed rustles
                const sampleRate = this.ctx.sampleRate;
                const buf = this.ctx.createBuffer(1, sampleRate, sampleRate);
                const data = buf.getChannelData(0);
                for (let i = 0; i < sampleRate; i++) {
                    data[i] = Math.random() * 2 - 1;
                }
                this.noiseBuffer = buf;
            }
            if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        } catch (e) {}
    }

    playQuack(pitchMult = 1.0) {
        if (!this.ctx || currentImpactVolumeFactor <= 0) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const filter = this.ctx.createBiquadFilter();
            const gain = this.ctx.createGain();

            osc.type = 'sawtooth';
            const f0 = 380 * pitchMult;
            osc.frequency.setValueAtTime(f0 * 1.25, now);
            osc.frequency.exponentialRampToValueAtTime(f0 * 0.85, now + 0.08);
            osc.frequency.exponentialRampToValueAtTime(f0 * 1.05, now + 0.16);

            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1150 * pitchMult, now);
            filter.Q.setValueAtTime(4.2, now);

            const vol = 0.14 * currentImpactVolumeFactor;
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start(now);
            osc.stop(now + 0.21);
        } catch (e) {}
    }

    playSplash(intensity = 1.0) {
        if (!this.ctx || !this.noiseBuffer || currentImpactVolumeFactor <= 0) return;
        try {
            const now = this.ctx.currentTime;
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(900, now);
            filter.frequency.exponentialRampToValueAtTime(340, now + 0.28);
            filter.Q.setValueAtTime(1.1, now);

            const gain = this.ctx.createGain();
            const vol = Math.min(0.35, 0.22 * intensity * currentImpactVolumeFactor);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

            src.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);
            src.start(now);
            src.stop(now + 0.36);
        } catch (e) {}
    }

    playReedSwish() {
        if (!this.ctx || !this.noiseBuffer || currentImpactVolumeFactor <= 0) return;
        try {
            const now = this.ctx.currentTime;
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.setValueAtTime(1400, now);

            const gain = this.ctx.createGain();
            const vol = 0.16 * currentImpactVolumeFactor;
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

            src.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);
            src.start(now);
            src.stop(now + 0.28);
        } catch (e) {}
    }

    playQuackChorus() {
        this.init();
        [0, 140, 260, 410].forEach((ms, idx) => {
            setTimeout(() => this.playQuack(0.88 + idx * 0.11), ms);
        });
    }
}
const raceAudio = new RaceAudio();

/**
 * Ambient river bed. The two HTMLAudio loops (sfxRace / sfxEngine) are routed through the shared AudioContext:
 *   element -> fade gain -> low-pass (rolls off the hiss) -> trim gain (sits the bed well under SFX/commentary) -> out.
 * Element .volume stays the 0..1 admin-volume factor, so mute / volume / lerp logic elsewhere is unchanged.
 * If Web Audio is unavailable the elements play directly, attenuated by AMBIENT_FALLBACK_VOLUME.
 */
const AMBIENT_TRIM_GAIN = 0.2;          // overall level of the river bed (was effectively 1.0 / 0.55)
const AMBIENT_LOWPASS_HZ = 1500;        // gentle roll-off of harsh highs
const AMBIENT_FALLBACK_VOLUME = 0.2;
function ambientFallbackScale() { return ambientBus.ready ? 1 : AMBIENT_FALLBACK_VOLUME; }
const ambientBus = {
    ready: false,
    failed: false,
    lowpass: null,
    trim: null,
    fades: new Map(),
    connect() {
        if (this.ready || this.failed) return this.ready;
        const ctx = raceAudio.ctx;
        if (!ctx) return false;
        try {
            this.lowpass = ctx.createBiquadFilter();
            this.lowpass.type = 'lowpass';
            this.lowpass.frequency.value = AMBIENT_LOWPASS_HZ;
            this.lowpass.Q.value = 0.6;
            this.trim = ctx.createGain();
            this.trim.gain.value = AMBIENT_TRIM_GAIN;
            this.lowpass.connect(this.trim);
            this.trim.connect(ctx.destination);
            [sfxRace, sfxEngine].forEach(a => {
                const src = ctx.createMediaElementSource(a);
                const fade = ctx.createGain();
                fade.gain.value = 0;
                src.connect(fade);
                fade.connect(this.lowpass);
                this.fades.set(a, fade);
            });
            this.ready = true;
        } catch (e) {
            this.failed = true;
        }
        return this.ready;
    },
    /** Smoothly ramp one loop in (seconds). Without Web Audio the element is simply left at its volume. */
    fadeIn(audio, seconds = 1.6) {
        const fade = this.fades.get(audio);
        const ctx = raceAudio.ctx;
        if (!fade || !ctx) return;
        const g = fade.gain, now = ctx.currentTime;
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
        g.linearRampToValueAtTime(1, now + seconds);
    },
    /** Ramp a loop to silence, then run onDone (pause). */
    fadeOut(audio, seconds = 0.6, onDone) {
        const fade = this.fades.get(audio);
        const ctx = raceAudio.ctx;
        if (!fade || !ctx) { if (onDone) onDone(); return; }
        const g = fade.gain, now = ctx.currentTime;
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
        g.linearRampToValueAtTime(0, now + seconds);
        if (onDone) setTimeout(onDone, seconds * 1000 + 30);
    },
    /** Jump a loop's fade gain to silence immediately (used when a loop is hard-stopped). */
    silence(audio) {
        const fade = this.fades.get(audio);
        if (fade && raceAudio.ctx) {
            fade.gain.cancelScheduledValues(raceAudio.ctx.currentTime);
            fade.gain.setValueAtTime(0, raceAudio.ctx.currentTime);
        }
    }
};
window.onTroutSplash = (wx, wz, intensity) => {
    if (typeof camera !== 'undefined' && camera && currentImpactVolumeFactor > 0) {
        const dx = camera.position.x - wx;
        const dz = camera.position.z - wz;
        if (dx * dx + camera.position.y * camera.position.y + dz * dz < 19600) {
            raceAudio.playSplash(intensity * 0.55);
        }
    }
};

applyAudioSettings();
applySimulationSettings();
raceAudioTargetVolume = currentEngineVolumeFactor;

let fadeInterval = null;

function startRaceAudio() {
    if (fadeInterval) clearInterval(fadeInterval);
    applyAudioSettings();
    raceAudio.init();
    ambientBus.connect();
    sfxRace.currentTime = 0;
    sfxRace.volume = currentEngineVolumeFactor * ambientFallbackScale();
    sfxRace.loop = true;
    raceAudioTargetVolume = currentEngineVolumeFactor;
    if (currentEngineVolumeFactor > 0) {
        ambientBus.silence(sfxRace);
        sfxRace.play().catch(() => {});
        ambientBus.fadeIn(sfxRace, 2.0);
    }
}

function decreaseRaceAudioVolume(percentage = 0.17) {
    const step = currentEngineVolumeFactor * percentage;
    raceAudioTargetVolume = Math.max(0, raceAudioTargetVolume - step);
}

function fadeOutAudio(audio, duration) {
    if (fadeInterval) clearInterval(fadeInterval);
    const startVolume = audio.volume;
    const stepTime = 50;
    const steps = Math.max(1, duration / stepTime);
    const stepAmount = startVolume / steps;

    fadeInterval = setInterval(() => {
        if (audio.volume > stepAmount) {
            audio.volume -= stepAmount;
        } else {
            audio.volume = 0;
            audio.pause();
            clearInterval(fadeInterval);
            fadeInterval = null;
        }
    }, stepTime);
}

// -- STORAGE LOGIC --
function loadRaceData() {
    if (typeof loadStoredRaces === 'function') {
        storedRaces = loadStoredRaces();
    } else if (typeof DEFAULT_RACES !== 'undefined') {
        storedRaces = JSON.parse(JSON.stringify(DEFAULT_RACES));
    } else {
        storedRaces = [];
    }
    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    if (session && typeof session.currentRaceIndex === 'number' && storedRaces.length > 0) {
        currentRaceIndex = Math.max(0, Math.min(session.currentRaceIndex, storedRaces.length - 1));
    } else if (currentRaceIndex >= storedRaces.length) {
        currentRaceIndex = Math.max(0, storedRaces.length - 1);
    }
    populateRaceSelector();
    updateRacerPreview();
}

function saveRaceData() {
    if (typeof saveStoredRaces === 'function') {
        saveStoredRaces(storedRaces);
    } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(storedRaces));
    }
}

function loadAboutInfo() {
    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    const sessionIdEl = document.getElementById('about-session-id');
    if (sessionIdEl && session) {
        sessionIdEl.textContent = session.sessionId;
    }

    const newSessionBtn = document.getElementById('new-session-btn');
    if (newSessionBtn && !newSessionBtn._bound) {
        newSessionBtn._bound = true;
        newSessionBtn.addEventListener('click', () => {
            if (confirm("Start a new session? This will clear all current betting history and reset both screens to Race 1.")) {
                if (typeof resetSessionData === 'function') resetSessionData();
                if (typeof broadcastChannel !== 'undefined') {
                    broadcastChannel.postMessage({ type: 'SESSION_RESET' });
                }
                window.location.reload();
            }
        });
    }

    const container = document.getElementById('about-content-container');
    if (container && typeof APP_INFO !== 'undefined') {
        const creditsHtml = (Array.isArray(APP_INFO.credits) && APP_INFO.credits.length > 0)
            ? `<div class="about-credits" style="margin: 12px 0; font-size: 0.88rem; color: #c7dfef;">
                <p style="font-weight: 700; color: #eef6ff; margin-bottom: 6px;">3D Asset Attributions:</p>
                <ul style="margin: 0; padding-left: 18px; line-height: 1.45;">
                    ${APP_INFO.credits.map(c => `<li>"<a href="${c.url}" target="_blank" rel="noopener noreferrer" style="color: #66d9ff;">${c.title}</a>" by ${c.author} is licensed under <a href="${c.licenseUrl}" target="_blank" rel="noopener noreferrer" style="color: #66d9ff;">${c.license}</a>.</li>`).join('')}
                </ul>
               </div>`
            : '';
        container.innerHTML = `
            <p><strong>${APP_INFO.title}</strong></p>
            <p>${APP_INFO.version}</p>
            <br>
            <p>${APP_INFO.description}</p>
            ${creditsHtml}
            <br>
            <p style="color:#8cb8d8; font-size: 0.9rem;">${APP_INFO.copyright}</p>
        `;
    }
}

/**
 * THREE.JS SCENE, DAYLIGHT RIVER LIGHTING & RIVER WORLD INITIALISATION
 */
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 3600);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

// Light rig. Colours, intensities, fog (FogExp2), background and exposure are driven by
// AtmosphereEngine (js/atmosphere-engine.js) from the selected Weather preset; the values below
// are only the sunny defaults it takes over in RiverWorld.init().
const ambientLight = new THREE.AmbientLight(0xdff2ff, 0.52);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0x8ad6ff, 0x467f2e, 1.45);
scene.add(hemiLight);

// One shadow-casting light (sun by day / moon by night): 1024px map, frustum sized around the duck pack
const sunLight = new THREE.DirectionalLight(0xfff1cc, 2.95);
sunLight.position.set(135, 210, 115);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 760;
sunLight.shadow.camera.left = -170;
sunLight.shadow.camera.right = 170;
sunLight.shadow.camera.top = 170;
sunLight.shadow.camera.bottom = -170;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.08;
scene.add(sunLight);
scene.add(sunLight.target);

const fillLight = new THREE.DirectionalLight(0xaad8ff, 0.68);
fillLight.position.set(-70, 50, -40);
scene.add(fillLight);
scene.add(fillLight.target);

const landscapeGroup = new THREE.Group();
scene.add(landscapeGroup);

// Initialise WebGL River World
RiverWorld.init(scene, renderer, landscapeGroup, {
    ambientLight,
    hemiLight,
    sunLight,
    fillLight
});

// Theme switches are applied only while the projector is idle (READY); mid-race requests are queued.
ThemeManager.isBusy = () => raceState !== RACE_STATE.READY;
// After a theme swap (not the first activation) rebuild the course with the new scenery.
ThemeManager.onChange((active, prev) => {
    if (prev && isSceneInitialized && typeof rebuildTrackLandscape === 'function') rebuildTrackLandscape();
});

// Compatibility group references for diagnostic & test tooling
const forestGroup = RiverWorld.sceneryGroup;
const distantHillsGroup = RiverWorld.cloudsGroup;
const gravesGroup = RiverWorld.bridgesGroup;
const rocksGroup = RiverWorld.sidingsGroup;
const propsGroup = RiverWorld.finishGateGroup;
const hazardsGroup = new THREE.Group();
landscapeGroup.add(hazardsGroup);

window.spookyScenery = { group: RiverWorld.sceneryGroup };

let activeTrackProfile = createRiverProfile(RIVER_TRACKS[0]);
let activeTrackId = null;

function createScratchTrackPoint() {
    return {
        x: 0, y: 0, z: 0, dx: 0, d2x: 0, heading: 0, curvature: 0,
        tangent: new THREE.Vector3(),
        right: new THREE.Vector3(),
        normal: new THREE.Vector3()
    };
}
const _racerPtPre = createScratchTrackPoint();
const _racerPtPost = createScratchTrackPoint();
const _camLeadPt = createScratchTrackPoint();
const _camGuardPt = createScratchTrackPoint();
const _pigeonCamDir = new THREE.Vector3();
const _pigeonCamRight = new THREE.Vector3();
const _pigeonCamUp = new THREE.Vector3();

function getActiveTrackPoint(z, out) {
    return activeTrackProfile.getPoint(z, out);
}

function rebuildTrackLandscape() {
    const raceConfig = storedRaces[currentRaceIndex] || (typeof DEFAULT_RACES !== 'undefined' ? DEFAULT_RACES[0] : null);
    const track = resolveRiverTrack(raceConfig);
    activeTrackProfile = createRiverProfile(track);
    activeTrackId = track.id;

    RiverWorld.applyTrackTheme(track);
    RiverWorld.buildRiverAndTerrain(activeTrackProfile, CONFIG.raceDistance, track);
    RiverWorld.buildVillageAndProps(track, activeTrackProfile, CONFIG.raceDistance);
    generateTrackHazards();
    if (typeof updateCoursePreview === 'function' && raceConfig) {
        updateCoursePreview(raceConfig);
    }
}

function updateTrackForCurrentRace() {
    const raceConfig = storedRaces[currentRaceIndex] || (typeof DEFAULT_RACES !== 'undefined' ? DEFAULT_RACES[0] : null);
    const track = resolveRiverTrack(raceConfig);
    if (typeof updateCoursePreview === 'function' && raceConfig) {
        updateCoursePreview(raceConfig);
    }
    if (activeTrackId !== track.id) {
        rebuildTrackLandscape();
    }
}

let activeHazards = [];
window.activeHazards = activeHazards;
isSceneInitialized = true;

// Build initial sunlit British river village immediately so the start screen backdrop is alive!
rebuildTrackLandscape();
applySceneSettings();

if (typeof broadcastChannel !== 'undefined') {
    broadcastChannel.postMessage({
        type: 'PROJECTOR_STATUS',
        ready: Boolean(typeof DuckModelManager !== 'undefined' && DuckModelManager.ready),
        raceState: raceState,
        currentRaceIndex: currentRaceIndex
    });
}

// ============================================
// RIVER HAZARDS (RIVER ROCKS, LILY PADS & REEDS)
// ============================================
function generateTrackHazards(customSettings) {
    if (!isSceneInitialized || !hazardsGroup) return;
    for (let i = 0; i < activeHazards.length; i++) {
        if (activeHazards[i].collar && activeHazards[i].collar.material) {
            activeHazards[i].collar.material.dispose();
        }
    }
    hazardsGroup.clear();
    activeHazards = [];
    window.activeHazards = activeHazards;
    if (RiverWorld && RiverWorld.setWaterObstacles) RiverWorld.setWaterObstacles(activeHazards); // water foam/ripples (same array is filled below)

    if (!RiverWorld || (!RiverWorld.lilyPadTemplate && !RiverWorld.reedTemplate)) return;

    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    const density = customSettings?.hazardDensity || session?.settings?.hazardDensity || (typeof loadPersistentOtherSettings === 'function' ? loadPersistentOtherSettings().hazardDensity : 'normal');

    if (density === 'disabled') return;

    const minZ = 0.08 * CONFIG.raceDistance;
    const maxZ = 0.91 * CONFIG.raceDistance;

    let rockCount = 16;
    let lilyCount = 12 + Math.floor(Math.random() * 5);
    let reedCount = 24 + Math.floor(Math.random() * 7);

    if (density === 'low') {
        rockCount = 8;
        lilyCount = 6 + Math.floor(Math.random() * 3);
        reedCount = 12 + Math.floor(Math.random() * 5);
    } else if (density === 'high') {
        rockCount = 24;
        lilyCount = 18 + Math.floor(Math.random() * 7);
        reedCount = 36 + Math.floor(Math.random() * 9);
    }

    // Counts above were tuned for the original course length; keep the same hazards-per-metre on the shorter course
    const hazardLenScale = CONFIG.raceDistance / ((typeof COURSE_BASE_LENGTH_M !== 'undefined') ? COURSE_BASE_LENGTH_M : 4200);
    const scaleCount = (n) => Math.max(2, Math.round(n * hazardLenScale));
    rockCount = scaleCount(rockCount);
    lilyCount = scaleCount(lilyCount);
    reedCount = scaleCount(reedCount);

    const placedHazards = [];
    const laneSpacing = 13.0;
    const leftBound = -((CONFIG.racerCount - 1) * laneSpacing) / 2;

    // 1. Fairly Distributed Impenetrable River Rocks (2 per lane in Normal mode)
    const minRockZ = 0.09 * CONFIG.raceDistance;
    const maxRockZ = 0.90 * CONFIG.raceDistance;
    const bandWidth = (maxRockZ - minRockZ) / Math.max(1, rockCount);
    const bridges = (typeof RiverWorld.getBridgePositions === 'function') ? RiverWorld.getBridgePositions() : [575, 1275, 2210];
    let rockLanePool = [];
    let lastRockLane = -1;

    for (let i = 0; i < rockCount; i++) {
        if (rockLanePool.length === 0) {
            rockLanePool = Array.from({ length: CONFIG.racerCount }, (_, idx) => idx).sort(() => Math.random() - 0.5);
            if (rockLanePool.length > 1 && rockLanePool[rockLanePool.length - 1] === lastRockLane) {
                const tmp = rockLanePool[0];
                rockLanePool[0] = rockLanePool[rockLanePool.length - 1];
                rockLanePool[rockLanePool.length - 1] = tmp;
            }
        }
        const laneIdx = rockLanePool.pop();
        lastRockLane = laneIdx;
        const x = THREE.MathUtils.clamp(
            leftBound + (laneIdx * laneSpacing) + (Math.random() - 0.5) * 2.8,
            -45.5, 45.5
        );
        let z = minRockZ + (i + 0.22 + Math.random() * 0.56) * bandWidth;
        for (let b = 0; b < bridges.length; b++) {
            if (Math.abs(z - bridges[b]) < 26) {
                z = THREE.MathUtils.clamp(z + (z >= bridges[b] ? 28 : -28), minRockZ, maxRockZ);
            }
        }
        placedHazards.push({ x, z, isRock: true });

        const pt = getActiveTrackPoint(z);
        const worldX = pt.x + x * pt.right.x;
        const worldZ = pt.z + x * pt.right.z;

        const rockGroup = RiverWorld.cloneRockHazard(i);
        const rockScale = 3.6 + Math.random() * 0.8;
        rockGroup.scale.setScalar(rockScale);
        rockGroup.position.set(worldX, -0.35, worldZ);
        rockGroup.rotation.y = pt.heading + Math.random() * Math.PI * 2;
        hazardsGroup.add(rockGroup);

        const physRadius = 4.4 + (rockScale - 3.6) * 0.8;
        activeHazards.push({
            type: 'rock',
            id: 'rock_' + i + '_' + Math.random().toString(36).substr(2, 4),
            mesh: rockGroup,
            collar: rockGroup.userData.collar || null,
            laneIdx,
            laneX: x,
            z,
            worldX,
            worldZ,
            radius: physRadius,
            hitTime: -10
        });
    }

    let lanePool = [];
    function pickLaneX() {
        if (lanePool.length === 0) {
            lanePool = Array.from({ length: CONFIG.racerCount }, (_, idx) => idx).sort(() => Math.random() - 0.5);
        }
        const laneIdx = lanePool.pop();
        return leftBound + (laneIdx * laneSpacing) + (Math.random() - 0.5) * 4.5;
    }

    function pickValidPlacement() {
        const x = pickLaneX();
        for (const sepScale of [1.0, 0.85, 0.70, 0.55]) {
            for (let attempts = 0; attempts < 300; attempts++) {
                const candidateZ = minZ + Math.random() * (maxZ - minZ);
                const tooClose = placedHazards.some(h => {
                    const dx = Math.abs(x - h.x);
                    const dz = Math.abs(candidateZ - h.z);
                    if (h.isRock) {
                        if (dx < 22.0) return dz < 58.0 * sepScale;
                        return dz < 18.0;
                    }
                    if (dx < 16.0) return dz < 95.0 * sepScale;
                    if (dx < 26.0) return dz < 26.0 * sepScale;
                    return dz < 10.0;
                });
                if (!tooClose) {
                    placedHazards.push({ x, z: candidateZ });
                    return { x, z: candidateZ };
                }
            }
        }
        // Hard 2D non-overlap fallback
        for (let attempts = 0; attempts < 200; attempts++) {
            const candidateZ = minZ + Math.random() * (maxZ - minZ);
            const overlaps = placedHazards.some(h => Math.hypot(x - h.x, candidateZ - h.z) < (h.isRock ? 22.0 : 16.0));
            if (!overlaps) {
                placedHazards.push({ x, z: candidateZ });
                return { x, z: candidateZ };
            }
        }
        const candidateZ = minZ + Math.random() * (maxZ - minZ);
        placedHazards.push({ x, z: candidateZ });
        return { x, z: candidateZ };
    }

    // 2. Lily Pad Clusters
    for (let i = 0; i < lilyCount; i++) {
        const placement = pickValidPlacement();
        const pt = getActiveTrackPoint(placement.z);
        const worldX = pt.x + placement.x * pt.right.x;
        const worldZ = pt.z + placement.x * pt.right.z;

        const padMesh = RiverWorld.lilyPadTemplate.clone(true);
        const scale = 1.35 + Math.random() * 0.35;
        padMesh.scale.setScalar(scale);
        padMesh.position.set(worldX, 0.12, worldZ);
        padMesh.rotation.y = pt.heading + Math.random() * Math.PI * 2;
        hazardsGroup.add(padMesh);

        activeHazards.push({
            type: 'lilypad',
            id: 'lily_' + i + '_' + Math.random().toString(36).substr(2, 4),
            mesh: padMesh,
            baseScale: scale,
            laneX: placement.x,
            z: placement.z,
            worldX,
            worldZ,
            radius: 4.5 * scale,
            hitBounce: 0,
            hitRacers: new Set()
        });
    }

    // 3. River Reed / Bulrush Clusters
    for (let i = 0; i < reedCount; i++) {
        const placement = pickValidPlacement();
        const pt = getActiveTrackPoint(placement.z);
        const worldX = pt.x + placement.x * pt.right.x;
        const worldZ = pt.z + placement.x * pt.right.z;

        const reedGroup = RiverWorld.cloneReedCluster();
        const scale = 1.15 + Math.random() * 0.30;
        reedGroup.scale.setScalar(scale);
        reedGroup.position.set(worldX, 0.0, worldZ);
        reedGroup.rotation.y = pt.heading + Math.random() * Math.PI * 2;
        hazardsGroup.add(reedGroup);

        activeHazards.push({
            type: 'reed',
            id: 'reed_' + i + '_' + Math.random().toString(36).substr(2, 4),
            mesh: reedGroup,
            stalks: reedGroup.userData.stalks || [],
            laneX: placement.x,
            z: placement.z,
            worldX,
            worldZ,
            radius: 5.0 * scale,
            hitRacers: new Set(),
            scattered: false,
            squashPhase: 'idle',
            squashTimer: 0,
            bendFactor: 0,
            settledBend: 0.52 + Math.random() * 0.16
        });
    }
}

function resolveRockObstacleForDuck(duck, prevLaneX, prevZ, delta, time) {
    if (raceState !== RACE_STATE.RACING || !activeHazards || activeHazards.length === 0) return;

    const duckR = 4.9;
    for (let h = 0; h < activeHazards.length; h++) {
        const hazard = activeHazards[h];
        if (hazard.type !== 'rock') continue;

        const minDist = hazard.radius + duckR;
        if (Math.min(prevZ, duck.position.z) > hazard.z + minDist + 4 || Math.max(prevZ, duck.position.z) < hazard.z - minDist - 4) {
            continue;
        }

        const segX = duck.laneX - prevLaneX;
        const segZ = duck.position.z - prevZ;
        const segLenSq = segX * segX + segZ * segZ;
        let tSeg = 1.0;
        if (segLenSq > 1e-6) {
            tSeg = THREE.MathUtils.clamp(((hazard.laneX - prevLaneX) * segX + (hazard.z - prevZ) * segZ) / segLenSq, 0, 1);
        }
        const cx = prevLaneX + segX * tSeg;
        const cz = prevZ + segZ * tSeg;
        let dx = cx - hazard.laneX;
        let dz = cz - hazard.z;
        const distSq = dx * dx + dz * dz;

        const endDx = duck.laneX - hazard.laneX;
        const endDz = duck.position.z - hazard.z;
        const endDistSq = endDx * endDx + endDz * endDz;

        if (distSq < minDist * minDist || endDistSq < minDist * minDist) {
            if (endDistSq < distSq) {
                dx = endDx;
                dz = endDz;
            }
            let side = Math.abs(dx) > 0.65
                ? Math.sign(dx)
                : (hazard.laneX > 0 ? -1 : (hazard.laneX < 0 ? 1 : (duck.id % 2 === 0 ? 1 : -1)));
            if (Math.abs(hazard.laneX + side * (minDist + 1.5)) > 50.0) {
                side = -Math.sign(hazard.laneX || 1);
            }

            const tunneledPast = (prevZ <= hazard.z + 0.5 && duck.position.z >= hazard.z - 0.5 && Math.abs(prevLaneX - hazard.laneX) < minDist);
            if (tunneledPast) {
                duck.laneX = THREE.MathUtils.clamp(hazard.laneX + side * (minDist + 0.65), -50, 50);
            } else {
                if (side * dx < 1.8) dx = side * 1.8;
                const norm = Math.hypot(dx, dz) || 1.0;
                const nx = dx / norm;
                const nz = dz / norm;
                duck.laneX = THREE.MathUtils.clamp(hazard.laneX + nx * (minDist + 0.25), -50, 50);
                duck.position.z = Math.max(0, hazard.z + nz * (minDist + 0.25));
            }

            // Hard non-penetration safeguard
            const fdx = duck.laneX - hazard.laneX;
            const fdz = duck.position.z - hazard.z;
            if (fdx * fdx + fdz * fdz < (minDist + 0.15) * (minDist + 0.15)) {
                duck.laneX = THREE.MathUtils.clamp(hazard.laneX + side * (minDist + 0.45), -50, 50);
            }

            duck.lateralVel = side * Math.max(Math.abs(duck.lateralVel || 0), 9.5 + Math.random() * 2.5);
            duck.preferredX = THREE.MathUtils.clamp(hazard.laneX + side * (minDist + 2.8), -47, 47);

            if (time - duck.lastRockHitTime > 0.42) {
                duck.lastRockHitTime = time;
                duck.applySlowdown(0.56, 4.2);
                duck.bounceVelZ = -(duck.baseSpeed * 0.22);
                duck.triggerRubberBounce(1.0, side);
                playRockSound(time);
                if (RiverWorld.waterFX) {
                    const hitPt = getActiveTrackPoint(duck.position.z);
                    const hitWX = hitPt.x + duck.laneX * hitPt.right.x;
                    const hitWZ = hitPt.z + duck.laneX * hitPt.right.z;
                    RiverWorld.waterFX.spawnSplashBurst(hitWX, hitWZ, 14, 1.15);
                }
            }
            prevLaneX = duck.laneX;
            prevZ = duck.position.z;
        }
    }
}

function checkHazardCollisions(time) {
    if (raceState !== RACE_STATE.RACING) return;

    for (let h = 0; h < activeHazards.length; h++) {
        const hazard = activeHazards[h];

        if (hazard.type === 'lilypad') {
            if (RiverWorld && RiverWorld.syncDuckWakes) {
        RiverWorld.syncDuckWakes(racers);
    }

    for (let i = 0; i < racers.length; i++) {
                const racer = racers[i];
                if (racer.finished || hazard.hitRacers.has(racer.id)) continue;

                const dx = racer.laneX - hazard.laneX;
                const dz = racer.position.z - hazard.z;
                const hitDist = hazard.radius + 4.4;
                if (dx * dx + dz * dz < hitDist * hitDist) {
                    hazard.hitRacers.add(racer.id);
                    hazard.hitBounce = 1.0;
                    racer.applySlowdown(0.70, 6.5);
                    playSplashSound(time);
                    if (RiverWorld.waterFX) {
                        RiverWorld.waterFX.spawnSplashBurst(racer.position.x, racer.mesh.position.z, 14, 1.15);
                    }
                }
            }
        } else if (hazard.type === 'reed') {
            for (let i = 0; i < racers.length; i++) {
                const racer = racers[i];
                if (racer.finished || hazard.hitRacers.has(racer.id)) continue;

                const dx = racer.laneX - hazard.laneX;
                const dz = racer.position.z - hazard.z;
                const hitDist = hazard.radius + 4.8;
                if (dx * dx + dz * dz < hitDist * hitDist) {
                    hazard.hitRacers.add(racer.id);
                    hazard.scattered = true;
                    hazard.squashPhase = 'squashing';
                    hazard.squashTimer = 0;
                    racer.applySlowdown(0.85, 6.0);
                    playReedSound(time);
                    if (RiverWorld.waterFX) {
                        RiverWorld.waterFX.spawnSplashBurst(racer.position.x, racer.mesh.position.z, 10, 0.95);
                    }

                    // Directional bow-wake parting in reed-local XZ coordinates
                    const pt = getActiveTrackPoint(racer.position.z, _racerPtPost);
                    const fwdWX = pt.tangent.x;
                    const fwdWZ = pt.tangent.z;
                    const relWX = racer.mesh.position.x - hazard.worldX;
                    const relWZ = racer.mesh.position.z - hazard.worldZ;

                    const rotY = hazard.mesh.rotation.y || 0;
                    const cosR = Math.cos(rotY);
                    const sinR = Math.sin(rotY);
                    const invScale = 1.0 / (hazard.mesh.scale.x || 1.0);

                    const fwdLX = fwdWX * cosR - fwdWZ * sinR;
                    const fwdLZ = fwdWX * sinR + fwdWZ * cosR;
                    const rightLX = -fwdLZ;
                    const rightLZ = fwdLX;
                    const duckLX = (relWX * cosR - relWZ * sinR) * invScale;
                    const duckLZ = (relWX * sinR + relWZ * cosR) * invScale;
                    const spd = Math.max(12, racer.currentSpeed || racer.baseSpeed || 22);

                    for (let s = 0; s < hazard.stalks.length; s++) {
                        const st = hazard.stalks[s];
                        const p = st.pivot.position;
                        const vx = p.x - duckLX;
                        const vz = p.z - duckLZ;
                        const along = vx * fwdLX + vz * fwdLZ;
                        const side = vx * rightLX + vz * rightLZ;

                        const proximity = Math.exp(-(side * side) / 7.5);
                        const sideSign = (Math.abs(side) > 0.25) ? Math.sign(side) : ((s % 2 === 0) ? 1 : -1);
                        const fwdWeight = 0.72 * proximity + 0.18;
                        const sideWeight = (0.65 * proximity + 0.15) * sideSign * Math.min(1.0, Math.abs(side) * 0.45 + 0.35);

                        const pushX = fwdLX * fwdWeight + rightLX * sideWeight;
                        const pushZ = fwdLZ * fwdWeight + rightLZ * sideWeight;

                        let rotX = pushZ * 0.65;
                        let rotZ = -pushX * 0.65;
                        const mag = Math.hypot(rotX, rotZ);
                        if (mag > 0.68) {
                            const clampScale = 0.68 / mag;
                            rotX *= clampScale;
                            rotZ *= clampScale;
                        }

                        st.targetX = (st.targetX || 0) * 0.35 + rotX;
                        st.targetZ = (st.targetZ || 0) * 0.35 + rotZ;
                        st.bendX = st.targetX;
                        st.bendZ = st.targetZ;
                        st.impactDelay = THREE.MathUtils.clamp((along + 3.2) / (spd * 0.65), 0, 0.22);
                        const kick = 4.2 + (s % 3) * 0.5;
                        st.pendingVelX = rotX * kick;
                        st.pendingVelZ = rotZ * kick;
                    }
                }
            }
        }
    }
    checkFishCollisions(time);
}

function checkFishCollisions(time) {
    if (raceState !== RACE_STATE.RACING || !RiverWorld || !Array.isArray(RiverWorld.troutItems) || RiverWorld.troutItems.length === 0) return;

    for (let f = 0; f < RiverWorld.troutItems.length; f++) {
        const tr = RiverWorld.troutItems[f];
        if (!tr || tr.state !== 'jump' || !tr.group) continue;
        if (!tr.hitRacers) tr.hitRacers = new Set();

        const cx = tr.group.position.x;
        const cy = tr.group.position.y;
        const cz = tr.group.position.z;
        const halfLen = (tr.scale || 16.5) * 0.36;
        if (cy + halfLen < -2.2 || cy - halfLen > 12.0) continue;

        const fx = tr.fwdX || 0;
        const fy = tr.fwdY || 0;
        const fz = tr.fwdZ || 1;

    for (let i = 0; i < racers.length; i++) {
            const racer = racers[i];
            if (racer.finished || tr.hitRacers.has(racer.id)) continue;
            if (time - (racer.lastFishHitTime || -10) < 0.65) continue;
            if (Math.abs(racer.position.z - tr.s) > 26.0) continue;

            const dPt = getActiveTrackPoint(racer.position.z);
            const duckWX = dPt.x + racer.laneX * dPt.right.x;
            const duckWZ = dPt.z + racer.laneX * dPt.right.z;
            const duckWY = 3.6 + (racer.hopY || 0);

            const dx = duckWX - cx;
            const dy = duckWY - cy;
            const dz = duckWZ - cz;
            const proj = THREE.MathUtils.clamp(dx * fx + dy * fy + dz * fz, -halfLen, halfLen);
            const closestY = cy + proj * fy;
            if (closestY < -1.8) continue;

            const rx = dx - proj * fx;
            const ry = dy - proj * fy;
            const rz = dz - proj * fz;
            const horizNormSq = (rx * rx + rz * rz) / (6.8 * 6.8);
            const vertNormSq = (ry * ry) / (5.8 * 5.8);

            if (horizNormSq + vertNormSq < 1.0) {
                tr.hitRacers.add(racer.id);
                racer.lastFishHitTime = time;

                const latDiff = racer.laneX - tr.lat;
                let side;
                if (Math.abs(latDiff) > 0.75) {
                    side = Math.sign(latDiff);
                } else {
                    const jumpLatDelta = (tr.jumpEndLat || 0) - (tr.jumpStartLat || 0);
                    side = Math.abs(jumpLatDelta) > 0.5
                        ? Math.sign(jumpLatDelta)
                        : (racer.laneX >= 0 ? -1 : 1);
                }
                if (Math.abs(racer.laneX + side * 11.0) > 48.5) {
                    side = -Math.sign(racer.laneX || side || 1);
                }

                racer.lateralVel = (racer.lateralVel || 0) + side * (11.5 + Math.random() * 2.5);
                racer.swerveVelX = side * (6.5 + Math.random() * 2.0);
                racer.preferredX = THREE.MathUtils.clamp(racer.laneX + side * 10.5, -47.0, 47.0);
                racer.bounceVelZ = -(racer.baseSpeed * 0.28);
                racer.triggerRubberBounce(1.2, side);
                racer.hopVelY = Math.max(racer.hopVelY, 3.4);
                racer.applySlowdown(0.60, 4.5);

                playFishHitSound(time);
                if (RiverWorld.waterFX) {
                    RiverWorld.waterFX.spawnSplashBurst(duckWX, duckWZ, 18, 1.35);
                    RiverWorld.waterFX.spawnRipple(duckWX, duckWZ, 3.2);
                }
            }
        }
    }
}

function updateHazardAnimations(delta, time) {
    for (let h = 0; h < activeHazards.length; h++) {
        const hazard = activeHazards[h];
        if (hazard.type === 'rock' && hazard.collar) {
            const s = 1.0 + Math.sin(time * 3.4 + h) * 0.08;
            hazard.collar.scale.setScalar(s);
            hazard.collar.material.opacity = 0.42 + Math.sin(time * 3.4 + h) * 0.10;
        } else if (hazard.type === 'lilypad') {
            const waveBob = Math.sin(time * 2.6 + h) * 0.14;
            let dip = 0;
            if (hazard.hitBounce > 0) {
                hazard.hitBounce = Math.max(0, hazard.hitBounce - delta * 1.4);
                dip = -Math.sin(hazard.hitBounce * Math.PI * 3) * hazard.hitBounce * 0.65;
                hazard.mesh.rotation.z = Math.sin(hazard.hitBounce * 14) * hazard.hitBounce * 0.22;
            } else {
                hazard.mesh.rotation.z = Math.sin(time * 1.8 + h) * 0.04;
            }
            hazard.mesh.position.y = 0.12 + waveBob + dip;
        } else if (hazard.type === 'reed') {
            if (hazard.squashPhase === 'squashing') {
                hazard.squashTimer += delta;
                hazard.bendFactor = Math.min(1.0, hazard.bendFactor + delta * 5.0);
                if (hazard.squashTimer >= 0.55) {
                    hazard.squashPhase = 'recovering';
                }
            } else if (hazard.squashPhase === 'recovering') {
                const recAlpha = 1.0 - Math.exp(-0.70 * delta);
                hazard.bendFactor = THREE.MathUtils.lerp(hazard.bendFactor, hazard.settledBend, recAlpha);
            }

            const dt = Math.min(delta, 0.05);
            const wind = (typeof AtmosphereEngine !== 'undefined' && AtmosphereEngine.weatherState)
                ? (0.45 + AtmosphereEngine.weatherState.wind * 1.15)
                : 1.0;
            const breezeAmp = 0.065 * wind * (1.0 - 0.45 * hazard.bendFactor);
            const isIdleZero = (hazard.squashPhase === 'idle' && hazard.bendFactor === 0);

            for (let s = 0; s < hazard.stalks.length; s++) {
                const st = hazard.stalks[s];
                if (isIdleZero) {
                    st.targetX = 0; st.targetZ = 0;
                    st.curX = 0; st.curZ = 0;
                    st.velX = 0; st.velZ = 0;
                    st.impactDelay = 0;
                    st.pendingVelX = 0; st.pendingVelZ = 0;
                } else {
                    if (st.impactDelay > 0) {
                        st.impactDelay -= dt;
                        if (st.impactDelay <= 0) {
                            st.impactDelay = 0;
                            st.velX += st.pendingVelX || 0;
                            st.velZ += st.pendingVelZ || 0;
                            st.pendingVelX = 0;
                            st.pendingVelZ = 0;
                        }
                    }
                    const restX = (st.targetX || st.bendX || 0) * hazard.bendFactor;
                    const restZ = (st.targetZ || st.bendZ || 0) * hazard.bendFactor;
                    const k = st.stiffness || 28;
                    const c = st.damping || 4.2;
                    const ax = (restX - st.curX) * k - st.velX * c;
                    const az = (restZ - st.curZ) * k - st.velZ * c;
                    st.velX += ax * dt;
                    st.velZ += az * dt;
                    st.curX += st.velX * dt;
                    st.curZ += st.velZ * dt;
                }

                const breezeX = Math.sin(time * 1.85 + h * 0.9 + st.phase) * breezeAmp;
                const breezeZ = Math.cos(time * 1.45 + h * 0.7 + st.phase * 1.3) * breezeAmp;

                st.pivot.rotation.x = st.baseLeanX + st.curX + breezeX;
                st.pivot.rotation.z = st.baseLeanZ + st.curZ + breezeZ;
                st.pivot.scale.y = 1.0;

                if (st.upperPivot) {
                    st.upperPivot.rotation.x = st.upperBaseX + st.curX * 0.82 - st.velX * 0.042 + breezeX * 1.6;
                    st.upperPivot.rotation.z = st.upperBaseZ + st.curZ * 0.82 - st.velZ * 0.042 + breezeZ * 1.6;
                }
            }
        }
    }
}

// ============================================
// AMBIENT BRITISH PIGEONS FLYING PAST CAMERA
// ============================================
const pigeonsGroup = new THREE.Group();
scene.add(pigeonsGroup);

let activePigeons = [];
let nextPigeonFlightTime = 4.0;

function spawnPigeonFlock(time) {
    if (!RiverWorld || !RiverWorld.pigeonTemplate || !camera) return;
    if (activePigeons.length >= 8) return;

    const count = 3 + Math.floor(Math.random() * 3);
    const pattern = Math.floor(Math.random() * 3);

    let baseRelP0, baseRelP1, baseRelP2;
    if (pattern === 0) {
        baseRelP0 = new THREE.Vector3(-4, 17, 102);
        baseRelP1 = new THREE.Vector3(2, 6.5, 22);
        baseRelP2 = new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 24, 1, -40);
    } else if (pattern === 1) {
        baseRelP0 = new THREE.Vector3(-36, 18, 96);
        baseRelP1 = new THREE.Vector3(-4, 7.0, 22);
        baseRelP2 = new THREE.Vector3(38, 1, -40);
    } else {
        baseRelP0 = new THREE.Vector3(36, 18, 96);
        baseRelP1 = new THREE.Vector3(4, 7.0, 22);
        baseRelP2 = new THREE.Vector3(-38, 1, -40);
    }

    for (let i = 0; i < count; i++) {
        const cloned = RiverWorld.clonePigeon();
        const wrapper = new THREE.Group();
        wrapper.add(cloned.group);

        const scale = 0.85 + Math.random() * 0.35;
        wrapper.scale.setScalar(scale);

        const pigeonMats = [];
        cloned.group.traverse(c => {
            if (c.isMesh && c.material) {
                c.material = c.material.clone();
                c.material.transparent = true;
                c.material.opacity = 0.0;
                pigeonMats.push(c.material);
            }
        });

        const relP0 = baseRelP0.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 14));
        const relP1 = baseRelP1.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 6));
        const relP2 = baseRelP2.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 12));

        wrapper.visible = false;
        pigeonsGroup.add(wrapper);

        activePigeons.push({
            group: wrapper,
            leftWing: cloned.leftWing,
            rightWing: cloned.rightWing,
            materials: pigeonMats,
            relP0, relP1, relP2,
            delay: i * (0.10 + Math.random() * 0.12),
            elapsed: 0,
            duration: 2.5 + Math.random() * 0.6,
            seed: Math.random() * 20,
            flapSpeed: 18 + Math.random() * 5
        });
    }
}

function updateAmbientPigeons(delta, time) {
    if (!RiverWorld || !RiverWorld.pigeonTemplate || !camera) return;

    if (activePigeons.length === 0 && time >= nextPigeonFlightTime) {
        nextPigeonFlightTime = time + 12 + Math.random() * 8;
        spawnPigeonFlock(time);
    }

    if (activePigeons.length === 0) return;

    const camPos = camera.position;
    camera.getWorldDirection(_pigeonCamDir);
    _pigeonCamRight.crossVectors(_pigeonCamDir, camera.up).normalize();
    _pigeonCamUp.crossVectors(_pigeonCamRight, _pigeonCamDir).normalize();
    const camDir = _pigeonCamDir;
    const camRight = _pigeonCamRight;
    const camUp = _pigeonCamUp;

    for (let i = activePigeons.length - 1; i >= 0; i--) {
        const bird = activePigeons[i];
        if (bird.delay > 0) {
            bird.delay -= delta;
            continue;
        }

        bird.group.visible = true;
        bird.elapsed += delta;

        const t = Math.min(1.0, bird.elapsed / bird.duration);
        const oneMinusT = 1.0 - t;
        const b0 = oneMinusT * oneMinusT;
        const b1 = 2.0 * oneMinusT * t;
        const b2 = t * t;

        const relX = b0 * bird.relP0.x + b1 * bird.relP1.x + b2 * bird.relP2.x;
        const relY = b0 * bird.relP0.y + b1 * bird.relP1.y + b2 * bird.relP2.y;
        const relZ = b0 * bird.relP0.z + b1 * bird.relP1.z + b2 * bird.relP2.z;

        // Articulated pigeon wingbeats with brief mid-flight glide
        const glideMask = (Math.sin(bird.elapsed * 3.1 + bird.seed) > 0.65) ? 0.15 : 1.0;
        const flapAngle = Math.sin(bird.elapsed * bird.flapSpeed + bird.seed) * 0.78 * glideMask;
        if (bird.leftWing) bird.leftWing.rotation.z = -flapAngle;
        if (bird.rightWing) bird.rightWing.rotation.z = flapAngle;

        const flutter = Math.sin(bird.elapsed * 14 + bird.seed) * 0.65;
        const sway = Math.cos(bird.elapsed * 11 + bird.seed) * 0.70;

        const posX = camPos.x + camRight.x * (relX + sway) + camUp.x * (relY + flutter) + camDir.x * relZ;
        const posY = camPos.y + camRight.y * (relX + sway) + camUp.y * (relY + flutter) + camDir.y * relZ;
        const posZ = camPos.z + camRight.z * (relX + sway) + camUp.z * (relY + flutter) + camDir.z * relZ;
        bird.group.position.set(posX, posY, posZ);

        const tanRelX = 2 * oneMinusT * (bird.relP1.x - bird.relP0.x) + 2 * t * (bird.relP2.x - bird.relP1.x);
        const tanRelY = 2 * oneMinusT * (bird.relP1.y - bird.relP0.y) + 2 * t * (bird.relP2.y - bird.relP1.y);
        const tanRelZ = 2 * oneMinusT * (bird.relP1.z - bird.relP0.z) + 2 * t * (bird.relP2.z - bird.relP1.z);

        const tanWX = camRight.x * tanRelX + camUp.x * tanRelY + camDir.x * tanRelZ;
        const tanWY = camRight.y * tanRelX + camUp.y * tanRelY + camDir.y * tanRelZ;
        const tanWZ = camRight.z * tanRelX + camUp.z * tanRelY + camDir.z * tanRelZ;

        bird.group.lookAt(posX + tanWX, posY + tanWY, posZ + tanWZ);
        bird.group.rotation.z += sway * 0.20;

        let opacity = 1.0;
        if (t < 0.12) opacity = t / 0.12;
        else if (t > 0.86) opacity = (1.0 - t) / 0.14;
        for (let m = 0; m < bird.materials.length; m++) {
            bird.materials[m].opacity = opacity;
        }

        if (t >= 1.0) {
            pigeonsGroup.remove(bird.group);
            for (let m = 0; m < bird.materials.length; m++) {
                bird.materials[m].dispose();
            }
            activePigeons.splice(i, 1);
        }
    }
}

if (typeof window !== 'undefined') {
    window.spawnPigeons = () => spawnPigeonFlock(clock.getElapsedTime());
    window.spawnBats = window.spawnPigeons;
}

// ============================================
// GLTF & DRACO PRELOADER FOR 8 RACING DUCKS
// ============================================
const loader = new THREE.GLTFLoader();
const dracoLoader = new THREE.DRACOLoader();
dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/draco/gltf/');
if (typeof dracoLoader.setWorkerLimit === 'function') {
    dracoLoader.setWorkerLimit(4);
}
loader.setDRACOLoader(dracoLoader);

const DUCK_MANIFEST = [
    { id: 0, name: 'red',    file: 'models/red-duck.glb',    rotY: 0 },
    { id: 1, name: 'orange', file: 'models/orange-duck.glb', rotY: 0 },
    { id: 2, name: 'yellow', file: 'models/yellow-duck.glb', rotY: 0 },
    { id: 3, name: 'green',  file: 'models/green-duck.glb',  rotY: 0 },
    { id: 4, name: 'blue',   file: 'models/blue-duck.glb',   rotY: 0 },
    { id: 5, name: 'purple', file: 'models/purple-duck.glb', rotY: 0 },
    { id: 6, name: 'grey',   file: 'models/grey-duck.glb',   rotY: 0 },
    { id: 7, name: 'white',  file: 'models/white-duck.glb',  rotY: 0 }
];

// Duck GLB atlases are padded: every UV island sits in its own rectangle with an 8 px gutter of its own edge colour (2048x1024),
// so mip levels 0-3 never blend neighbouring islands. Standard trilinear sampling is used; there is no shader patching.
// Anisotropy is set before first upload (no needsUpdate: it would re-upload and skew GPU memory counts).
function applyDuckTextureFiltering(mat) {
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    for (const slot of ['map', 'normalMap', 'metalnessMap', 'roughnessMap']) {
        const t = mat[slot];
        if (t && t.anisotropy !== maxAniso) t.anisotropy = maxAniso;
    }
}

// Eye blinking. Each duck GLB carries two skin-coloured eyelid meshes (Eyelid_L / Eyelid_R) with 8 morph targets that sweep the lid
// down over the painted eye (influence 0 = hidden inside the head). Blinks are scheduled independently per duck.
const BLINK_CLOSE_S = 0.07, BLINK_HOLD_S = 0.04, BLINK_OPEN_S = 0.12;
const BLINK_FRONT = 0.25;      // softness of the lid's leading edge (fraction of the sweep)
class DuckBlinker {
    constructor(model, seedId) {
        this.lids = [];
        model.traverse(c => { if (c.isMesh && /^Eyelid_/.test(c.name) && c.morphTargetInfluences) this.lids.push(c); });
        this.enabled = this.lids.length > 0;
        this.speed = 0.85 + Math.random() * 0.3;          // some ducks blink a little quicker
        this.blinkStart = -1;                               // < 0: not blinking
        this.doubleBlinkPending = false;
        this.nextBlink = 0.4 + Math.random() * 4.6 + seedId * 0.23;   // staggered first blink so the field never blinks in unison
        this.amount = 0;
        this.lids.forEach(l => { l.visible = false; });
    }
    schedule(now) {
        this.nextBlink = now + 2.2 + Math.random() * 4.3;   // 2.2-6.5 s between blinks
    }
    update(now) {
        if (!this.enabled) return;
        if (this.blinkStart < 0) {
            if (now < this.nextBlink) return;
            this.blinkStart = now;
            this.doubleBlinkPending = Math.random() < 0.18;
        }
        const k = this.speed;
        const tc = BLINK_CLOSE_S / k, th = BLINK_HOLD_S / k, to = BLINK_OPEN_S / k;
        const e = now - this.blinkStart;
        let amount;
        if (e < tc) { const x = e / tc; amount = x * x; }                              // ease-in: lid accelerates down
        else if (e < tc + th) amount = 1;
        else if (e < tc + th + to) { const x = (e - tc - th) / to; amount = 1 - x * (2 - x); }   // ease-out: lid eases back up
        else {
            amount = 0;
            this.blinkStart = -1;
            if (this.doubleBlinkPending) { this.doubleBlinkPending = false; this.nextBlink = now + 0.12 + Math.random() * 0.1; }
            else this.schedule(now);
        }
        if (amount === this.amount) return;
        this.amount = amount;
        const vis = amount > 0.001;
        for (let li = 0; li < this.lids.length; li++) {
            const lid = this.lids[li], inf = lid.morphTargetInfluences, n = inf.length;
            lid.visible = vis;
            if (!vis) continue;
            for (let m = 0; m < n; m++) {
                const v = (amount * (1 + BLINK_FRONT) - m / (n - 1)) / BLINK_FRONT;
                inf[m] = v < 0 ? 0 : (v > 1 ? 1 : v);
            }
        }
    }
}

var DuckModelManager = {
    _cache: new Array(8).fill(null),
    _failed: new Array(8).fill(false),
    ready: false,

    preloadAll() {
        const startBtn = document.getElementById('start-btn');
        const statusPill = document.getElementById('status-pill');
        const statusText = document.getElementById('status-text');
        if (statusPill) statusPill.className = 'status-pill status-amber';
        if (statusText) statusText.textContent = 'LOADING 0%';
        if (startBtn) { startBtn.disabled = true; startBtn.style.cursor = 'not-allowed'; }

        let loadedCount = 0;
        const totalItems = 9; // 8 duck GLBs + Fredoka font

        const updateLoadingProgress = () => {
            loadedCount++;
            const pct = Math.min(100, Math.round((loadedCount / totalItems) * 100));
            if (statusText) statusText.textContent = `LOADING ${pct}%`;
        };

        const racerPromises = DUCK_MANIFEST.map(entry => new Promise((resolve) => {
            loader.load(
                entry.file,
                (gltf) => {
                    const model = gltf.scene;
                    if (entry.rotY) model.rotation.y = entry.rotY;
                    model.updateMatrixWorld(true);

                    const box = new THREE.Box3().setFromObject(model);
                    const size = new THREE.Vector3();
                    const center = new THREE.Vector3();
                    box.getSize(size);
                    box.getCenter(center);

                    // Center X/Z and submerge ~14% of hull into river water
                    model.position.x = -center.x;
                    model.position.z = -center.z;
                    model.position.y = -box.min.y - (size.y * 0.14);

                    model.traverse(child => {
                        if (child.isMesh) {
                            child.castShadow = false; // Contact shadow disc handles water shadow efficiently
                            child.receiveShadow = true;
                            if (child.material) {
                                child.material.envMapIntensity = 0.95;
                                if (!child.material.roughnessMap && child.material.name !== 'DuckEyelid') {
                                    child.material.roughness = 0.28;
                                }
                                applyDuckTextureFiltering(child.material);
                                child.material.needsUpdate = true;
                            }
                        }
                    });

                    const templateGroup = new THREE.Group();
                    templateGroup.scale.setScalar(CONFIG.racerScale);
                    templateGroup.add(model);

                    this._cache[entry.id] = templateGroup;
                    updateLoadingProgress();
                    resolve();
                },
                undefined,
                (err) => {
                    console.warn(`[DuckModelManager] Failed to load ${entry.file}:`, err);
                    this._failed[entry.id] = true;
                    updateLoadingProgress();
                    resolve();
                }
            );
        }));

        const fontPromise = (typeof document !== 'undefined' && document.fonts && document.fonts.load)
            ? document.fonts.load("200px 'Fredoka'").then(() => updateLoadingProgress()).catch(() => updateLoadingProgress())
            : Promise.resolve().then(() => updateLoadingProgress());

        const worldAssetsPromise = (typeof RiverWorld !== 'undefined' && RiverWorld.assetsReadyPromise)
            ? RiverWorld.assetsReadyPromise
            : Promise.resolve();

        return Promise.all([...racerPromises, fontPromise, worldAssetsPromise]).then(() => {
            this.ready = true;
            generateTrackHazards();
            activateStartButton();
            updateStatusPill();
            setTimeout(() => {
                spawnPigeonFlock(clock.getElapsedTime());
            }, 900);
        });
    },

    cloneFor(duckId) {
        const source = this._cache[duckId];
        if (!source) return null;
        return { group: source.clone(true) };
    },

    disposeCache() {
        for (let i = 0; i < 8; i++) {
            if (this._cache[i]) {
                this._cache[i].traverse(child => {
                    if (child.isMesh) {
                        child.geometry?.dispose();
                        if (Array.isArray(child.material)) {
                            child.material.forEach(m => m.dispose());
                        } else {
                            child.material?.dispose();
                        }
                    }
                });
                this._cache[i] = null;
            }
            this._failed[i] = false;
        }
        this.ready = false;
    }
};
var MonsterModelManager = DuckModelManager;

DuckModelManager.preloadAll();

function activateStartButton() {
    const btn = document.getElementById('start-btn');
    if (btn) {
        btn.disabled = false;
        btn.style.cursor = 'pointer';
    }
    initRacers();
}

// Shared underwater soft shadow disc for ducks
const duckShadowTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(7, 42, 64, 0.55)');
    g.addColorStop(0.6, 'rgba(10, 62, 88, 0.25)');
    g.addColorStop(1, 'rgba(10, 62, 88, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
})();
const duckShadowGeo = new THREE.PlaneGeometry(13.8, 16.8);
const duckShadowMat = new THREE.MeshBasicMaterial({
    map: duckShadowTex,
    transparent: true,
    depthWrite: false
});

const _duckWaterSample = { height: 0, dx: 0, dz: 0, pushX: 0, pushZ: 0 };

/**
 * 3D FLOATING RACING DUCK CLASS
 */
class Duck {
    constructor(id, name, startX) {
        this.id = id;
        this.name = name;
        this.color = LANE_HEX_COLORS[id % LANE_HEX_COLORS.length];
        this.startX = startX;
        this.laneX = startX;
        this.mesh = new THREE.Group();
        const pt = getActiveTrackPoint(0);
        this.position = new THREE.Vector3(pt.x + this.laneX * pt.right.x, 0, pt.z + this.laneX * pt.right.z);
        this.baseSpeed = CONFIG.raceDistance / CONFIG.targetDuration;
        this.currentSpeed = 0;
        this.finished = false;
        this.finishTime = 0;
        this.aggressiveness = 0.45 + Math.random() * 0.55;
        this.energyCycle = Math.random() * 10;
        this.wakeTimer = 0;
        this.wakeStep = 0;
        this.rippleTimer = 0;
        this.splashDropTimer = 0;
        this.lastIdleRippleTime = -1.25 + this.id * 0.16;
        this.usingGLB = false;

        this.hexColor = '#' + this.color.toString(16).padStart(6, '0');
        const r = (this.color >> 16) & 255, g = (this.color >> 8) & 255, b = this.color & 255;
        this.txtColor = (((r * 299) + (g * 587) + (b * 114)) / 1000) >= 128 ? '#000' : '#fff';
        this.lightenedColor = lightenColor(this.color, 0.4);
        this.idPlus1 = String(this.id + 1);

        this.currentTilt = 0;
        this.currentHeading = 0;
        this.targetX = startX;
        this.preferredX = startX;
        this.lateralVel = 0;
        this.bounceVelZ = 0;
        this.hopY = 0;
        this.hopVelY = 0;
        this.bounceSquash = 0;
        this.bouncePhase = 0;
        this.baseDuckY = 0;
        this.waveRoll = 0;
        this.wavePitch = 0;
        this.waveLift = 0;

        this.swerveRoll = 0;
        this.swerveYaw = 0;
        this.swerveVelX = 0;
        this.swerveDuration = 0;
        this.lastCollisionTime = -10;
        this.lastRockHitTime = -10;
        this.lastFishHitTime = -10;

        this.slowdownMultiplier = 1.0;
        this.slowdownBaseMultiplier = 1.0;
        this.slowdownTimer = 0;
        this.slowdownDuration = 8.0;

        this.kartTiltGroup = new THREE.Group();
        this.mesh.add(this.kartTiltGroup);

        // Grounded underwater contact shadow
        this.contactShadow = new THREE.Mesh(duckShadowGeo, duckShadowMat);
        this.contactShadow.rotation.x = -Math.PI / 2;
        this.contactShadow.position.y = 0.08;
        this.mesh.add(this.contactShadow);

        const glbResult = DuckModelManager.cloneFor(id);
        if (glbResult) {
            this.usingGLB = true;
            this.kartTiltGroup.add(glbResult.group);
            this.characterModel = glbResult.group;
            this.blinker = new DuckBlinker(glbResult.group, id);
        } else {
            this.blinker = null;
            this.buildProceduralDuckModel();
        }

        // Compatibility dummy rig
        this.rig = {
            bodyGroup: this.kartTiltGroup,
            headGroup: this.kartTiltGroup,
            leftArm: new THREE.Group(),
            rightArm: new THREE.Group(),
            leftLeg: new THREE.Group(),
            rightLeg: new THREE.Group(),
            extra: null
        };

        this.addNameLabel();
        this.resetToStartLine();
        scene.add(this.mesh);
    }

    applySlowdown(multiplier, duration = 8.0) {
        if (this.slowdownTimer > 0) {
            this.slowdownBaseMultiplier = Math.min(this.slowdownBaseMultiplier, multiplier);
        } else {
            this.slowdownBaseMultiplier = multiplier;
        }
        this.slowdownDuration = duration;
        this.slowdownTimer = duration;
        this.slowdownMultiplier = this.slowdownBaseMultiplier;
    }

    triggerRubberBounce(intensity = 1.0, side = 1) {
        this.bounceSquash = Math.min(0.14, Math.max(this.bounceSquash, 0.10 * intensity));
        this.bouncePhase = 0;
        this.hopVelY = Math.max(this.hopVelY, 2.2 * intensity);
        this.swerveRoll = -side * (0.14 + Math.random() * 0.04);
        this.swerveYaw = side * (0.10 + Math.random() * 0.04);
        this.swerveDuration = 0.78;
    }

    triggerCollisionSwerve(otherRacer, time, nx) {
        if (time - this.lastCollisionTime < 0.65) return false;
        this.lastCollisionTime = time;

        const side = (nx !== undefined && Math.abs(nx) > 0.01)
            ? Math.sign(nx)
            : (this.laneX >= otherRacer.laneX ? 1 : -1);

        this.lateralVel += side * (4.5 + Math.random() * 1.8);
        this.swerveVelX = side * (3.2 + Math.random() * 1.4);
        this.preferredX = THREE.MathUtils.clamp(this.preferredX + side * 3.2, -47.5, 47.5);
        this.triggerRubberBounce(0.75, side);

        const contactX = (this.mesh.position.x + otherRacer.mesh.position.x) / 2;
        const contactZ = (this.mesh.position.z + otherRacer.mesh.position.z) / 2;
        if (RiverWorld.waterFX) {
            RiverWorld.waterFX.spawnSplashBurst(contactX, contactZ, 10, 0.95);
        }
        return true;
    }

    buildProceduralDuckModel() {
        const bodyMat = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.32 });
        const beakMat = new THREE.MeshStandardMaterial({ color: 0xffa018, roughness: 0.4 });
        const s = CONFIG.racerScale / 2.4;
        const body = new THREE.Mesh(new THREE.SphereGeometry(1.1 * s, 14, 12), bodyMat);
        body.scale.set(0.95, 0.85, 1.3);
        body.position.y = 0.8 * s;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.75 * s, 12, 10), bodyMat);
        head.position.set(0, 1.9 * s, 0.65 * s);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.35 * s, 0.8 * s, 8), beakMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 1.85 * s, 1.45 * s);
        this.kartTiltGroup.add(body, head, beak);
    }

    resetToStartLine() {
        this.laneX = this.startX;
        const pt = getActiveTrackPoint(0);
        this.position.set(pt.x + this.laneX * pt.right.x, 0, pt.z + this.laneX * pt.right.z);
        this.currentSpeed = 0;
        this.finished = false;
        this.finishTime = 0;
        this.wakeTimer = 0;
        this.wakeStep = 0;
        this.rippleTimer = 0;
        this.splashDropTimer = 0;
        this.lastIdleRippleTime = -1.25 + this.id * 0.16;
        this.currentTilt = 0;
        this.currentHeading = 0;
        this.targetX = this.startX;
        this.preferredX = this.startX;
        this.lateralVel = 0;
        this.bounceVelZ = 0;
        this.hopY = 0;
        this.hopVelY = 0;
        this.bounceSquash = 0;
        this.bouncePhase = 0;
        this.paddlePhase = this.id * 1.7;
        this.bobPhase = this.id * 2.3;
        this.waveRoll = 0;
        this.wavePitch = 0;
        this.waveLift = 0;

        this.swerveRoll = 0;
        this.swerveYaw = 0;
        this.swerveVelX = 0;
        this.swerveDuration = 0;
        this.lastCollisionTime = -10;
        this.lastRockHitTime = -10;
        this.lastFishHitTime = -10;

        this.slowdownMultiplier = 1.0;
        this.slowdownBaseMultiplier = 1.0;
        this.slowdownTimer = 0;
        this.slowdownDuration = 8.0;

        this.mesh.position.copy(this.position);
        this.mesh.rotation.set(0, 0, 0);
        this.kartTiltGroup.position.set(0, this.baseDuckY, 0);
        this.kartTiltGroup.rotation.set(0, 0, 0);
        this.kartTiltGroup.scale.set(1, 1, 1);
    }

    addNameLabel() {
        const w = 160, h = 128;
        const cvs = document.createElement('canvas');
        cvs.width = w;
        cvs.height = h;
        const ctx = cvs.getContext('2d');
        const mainColor = '#' + this.color.toString(16).padStart(6, '0');

        ctx.beginPath();
        ctx.moveTo(28, 0); ctx.lineTo(w, 0); ctx.lineTo(w - 28, h); ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = "rgba(8, 28, 48, 0.94)";
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(28, 0); ctx.lineTo(68, 0); ctx.lineTo(40, h); ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = mainColor;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, h - 4); ctx.lineTo(w - 28, h - 4);
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 7;
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(0,0,0,0.85)";
        ctx.shadowBlur = 5;
        ctx.font = "italic bold 84px 'Rajdhani', sans-serif";
        ctx.fillText(`${this.id + 1}`, 102, h / 2 + 1);

        const tex = new THREE.CanvasTexture(cvs);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({
                map: tex,
                toneMapped: false,
                depthWrite: false,
                depthTest: true
            })
        );
        sprite.position.set(0, 15.2, 0);
        sprite.scale.set(6.4, 5.0, 1);
        sprite.frustumCulled = false;
        sprite.renderOrder = 100;
        this.mesh.add(sprite);
    }

    updateReadyPose(time) {
        this.laneX = this.startX;
        const pt = getActiveTrackPoint(0);
        this.position.set(pt.x + this.laneX * pt.right.x, 0, pt.z + this.laneX * pt.right.z);
        this.mesh.position.copy(this.position);
        this.mesh.position.y = 0;
        this.mesh.rotation.set(0, 0, 0);
        this.currentSpeed = 0;
        this.currentTilt = 0;
        this.currentHeading = 0;

        // Gentle buoyant floating bob and side-to-side rocking on the water
        let waveLift = 0, waveRoll = 0, wavePitch = 0;
        if (RiverWorld && RiverWorld.sampleWaterSurface) {
            RiverWorld.sampleWaterSurface(this.position.x, this.position.z, time, this.id, _duckWaterSample);
            waveLift = THREE.MathUtils.clamp(_duckWaterSample.height * 0.85, -0.45, 0.55);
            wavePitch = THREE.MathUtils.clamp(-_duckWaterSample.dz * 1.05, -0.18, 0.18);
            waveRoll = THREE.MathUtils.clamp(_duckWaterSample.dx * 1.05, -0.18, 0.18);
        }
        const bob = Math.sin(time * 2.4 + this.id * 1.4) * 0.11;
        const rockZ = Math.sin(time * 1.9 + this.id * 1.9) * 0.024 + waveRoll;
        const rockX = Math.cos(time * 2.1 + this.id * 1.1) * 0.018 + wavePitch;
        this.kartTiltGroup.position.y = this.baseDuckY + bob + waveLift;
        this.kartTiltGroup.rotation.set(rockX, 0, rockZ);

        if (time - this.lastIdleRippleTime >= 1.25 && RiverWorld.waterFX) {
            this.lastIdleRippleTime = time;
            RiverWorld.waterFX.spawnRipple(this.position.x, this.position.z, 1.55);
        }
    }

    updateRacingMovement(delta, time) {
        const prevLaneX = this.laneX;
        const prevZ = this.position.z;

        let recoveryProgress = 1.0;
        if (this.slowdownTimer > 0) {
            this.slowdownTimer = Math.max(0, this.slowdownTimer - delta);
            recoveryProgress = 1.0 - (this.slowdownTimer / this.slowdownDuration);
            this.slowdownMultiplier = this.slowdownBaseMultiplier + (1.0 - this.slowdownBaseMultiplier) * Math.pow(recoveryProgress, 1.25);
            if (this.slowdownTimer === 0) {
                this.slowdownMultiplier = 1.0;
                this.slowdownBaseMultiplier = 1.0;
            }
        } else {
            this.slowdownMultiplier = 1.0;
            this.slowdownBaseMultiplier = 1.0;
        }

        const energy = Math.sin(time * 0.5 + this.energyCycle);
        let targetSpeed = this.baseSpeed;

        if (energy > 0.4) {
            const surgeFactor = (this.slowdownTimer > 0) ? (recoveryProgress * 0.4) : 1.0;
            targetSpeed *= 1.0 + (0.15 + (this.aggressiveness * 0.2)) * surgeFactor;
        } else if (energy < -0.4) {
            targetSpeed *= 0.88;
        }
        const paceWave = Math.sin(time * 0.65 + this.id * 3.7) * 0.03 + Math.cos(time * 1.15 + this.id * 1.9) * 0.02;
        targetSpeed *= (1.0 + paceWave);

        const distRemaining = CONFIG.raceDistance - this.position.z;
        if (distRemaining < 320 && distRemaining > 0) {
            const sprintFactor = (this.slowdownTimer > 0) ? recoveryProgress : 1.0;
            targetSpeed *= 1.0 + 0.12 * sprintFactor;
        }

        targetSpeed *= this.slowdownMultiplier;
        if (this.slowdownTimer > 0) {
            const maxPermittedSpeed = this.baseSpeed * (this.slowdownBaseMultiplier + (1.0 - this.slowdownBaseMultiplier) * recoveryProgress);
            targetSpeed = Math.min(targetSpeed, maxPermittedSpeed);
        }

        const speedLerp = 1.0 - Math.exp(-3.2 * delta);
        this.currentSpeed = (this.currentSpeed <= 0.01)
            ? targetSpeed
            : THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, speedLerp);
        this.position.z = Math.max(0, this.position.z + (this.currentSpeed + this.bounceVelZ) * delta);
        this.bounceVelZ *= Math.exp(-3.6 * delta);

        // Fluid lane-free river drift, curve current, soft bank cushion & anti-bunching pressure
        const ptPre = getActiveTrackPoint(prevZ, _racerPtPre);
        const eddy = Math.sin(this.position.z * 0.011 + time * 0.45 + this.id * 1.3) * 2.2
                   + Math.cos(this.position.z * 0.006 - time * 0.32 + this.id * 2.1) * 1.8;
        const curveDrift = -ptPre.curvature * 95.0;
        this.preferredX += (curveDrift * 0.55 + Math.sin(time * 0.38 + this.id * 2.3) * 0.75) * delta;

        if (RiverWorld && RiverWorld.sampleWaterSurface) {
            RiverWorld.sampleWaterSurface(this.mesh.position.x, this.mesh.position.z, time, this.id, _duckWaterSample);
            const wakePushLat = THREE.MathUtils.clamp(
                _duckWaterSample.pushX * ptPre.right.x + _duckWaterSample.pushZ * ptPre.right.z,
                -3.5, 3.5
            );
            this.lateralVel += wakePushLat * delta;
        }

        for (let oi = 0; oi < racers.length; oi++) {
            const other = racers[oi];
            if (other === this || other.finished) continue;
            const dzOther = Math.abs(this.position.z - other.position.z);
            if (dzOther < 24.0) {
                const dxOther = this.laneX - other.laneX;
                const absDx = Math.abs(dxOther);
                if (absDx < 17.5) {
                    const away = (absDx > 0.1) ? Math.sign(dxOther) : (this.id % 2 === 0 ? 1 : -1);
                    const sepPush = away * 3.6 * (1.0 - absDx / 17.5);
                    this.lateralVel += sepPush * delta;
                    this.preferredX += sepPush * 0.35 * delta;
                }
            }
        }

        if (this.preferredX > 44.0) this.preferredX -= (this.preferredX - 44.0) * 1.4 * delta;
        else if (this.preferredX < -44.0) this.preferredX -= (this.preferredX + 44.0) * 1.4 * delta;
        this.preferredX = THREE.MathUtils.clamp(this.preferredX, -48.5, 48.5);

        const targetX = THREE.MathUtils.clamp(this.preferredX + eddy, -48.5, 48.5);
        const steerAccel = THREE.MathUtils.clamp((targetX - this.laneX) * 1.45, -8.0, 8.0);
        this.lateralVel += steerAccel * delta;
        this.lateralVel *= Math.exp(-2.3 * delta);
        this.laneX = THREE.MathUtils.clamp(this.laneX + this.lateralVel * delta, -49.5, 49.5);

        if (this.swerveDuration > 0) {
            this.swerveDuration -= delta;
            this.laneX = THREE.MathUtils.clamp(this.laneX + this.swerveVelX * delta, -49.5, 49.5);
            this.swerveVelX *= Math.exp(-4.2 * delta);
            this.swerveRoll = THREE.MathUtils.lerp(this.swerveRoll, 0, 1.0 - Math.exp(-4.5 * delta));
            this.swerveYaw = THREE.MathUtils.lerp(this.swerveYaw, 0, 1.0 - Math.exp(-4.0 * delta));
        } else {
            this.swerveVelX = 0;
            this.swerveRoll = 0;
            this.swerveYaw = 0;
        }

        // Solid impenetrable river rocks force ducks cleanly around them and slow them down
        resolveRockObstacleForDuck(this, prevLaneX, prevZ, delta, time);

        const pt = getActiveTrackPoint(this.position.z, _racerPtPost);
        this.position.x = pt.x + this.laneX * pt.right.x;
        const worldZ = pt.z + this.laneX * pt.right.z;
        this.mesh.position.set(this.position.x, 0, worldZ);

        // Soft rubbery squash-and-stretch + buoyant hop upon bouncing
        if (this.bounceSquash > 0.002) {
            this.bouncePhase += delta * 10.5;
            const sq = this.bounceSquash * Math.sin(this.bouncePhase);
            const sx = 1.0 + sq;
            const sy = Math.max(0.84, 1.0 - sq * 0.85);
            const sz = 1.0 + sq * 0.45;
            this.kartTiltGroup.scale.set(sx, sy, sz);
            this.bounceSquash *= Math.exp(-3.8 * delta);
        } else {
            this.bounceSquash = 0;
            this.kartTiltGroup.scale.set(1, 1, 1);
        }

        if (this.hopY > 0 || this.hopVelY > 0.01) {
            this.hopVelY -= 16.0 * delta;
            this.hopY += this.hopVelY * delta;
            if (this.hopY < 0) {
                if (this.hopVelY < -1.8 && RiverWorld.waterFX) {
                    RiverWorld.waterFX.spawnRipple(this.position.x, worldZ, 1.9);
                    if (RiverWorld.addWaveImpulse) RiverWorld.addWaveImpulse(this.position.x, worldZ, 0.85);
                }
                this.hopY = 0;
                this.hopVelY = (Math.abs(this.hopVelY) > 1.2) ? (-this.hopVelY * 0.32) : 0;
            }
        } else {
            this.hopY = 0;
            this.hopVelY = 0;
        }

        // Smooth buoyant paddling waddle & river cornering bank (phase-integrated so speed changes never cause spikes)
        const speedRatio = THREE.MathUtils.clamp(this.currentSpeed / (this.baseSpeed || 1), 0.3, 1.5);
        const lateralSpeed = this.lateralVel + this.swerveVelX;
        this.paddlePhase += delta * (3.6 + speedRatio * 1.5);
        this.bobPhase += delta * 2.5;

        const waddleRoll = Math.sin(this.paddlePhase) * 0.028;
        const normalTilt = THREE.MathUtils.clamp(-lateralSpeed * 0.014, -0.18, 0.18);
        this.currentTilt = THREE.MathUtils.lerp(this.currentTilt, normalTilt, 1.0 - Math.exp(-4.5 * delta));
        const curveBank = THREE.MathUtils.clamp(-pt.curvature * 55.0, -0.14, 0.14);

        const normalHeading = THREE.MathUtils.clamp(Math.atan2(lateralSpeed, Math.max(4.0, this.currentSpeed)) * 0.35, -0.35, 0.35);
        this.currentHeading = THREE.MathUtils.lerp(this.currentHeading, normalHeading, 1.0 - Math.exp(-4.2 * delta));
        this.kartTiltGroup.rotation.y = pt.heading + this.currentHeading + this.swerveYaw;

        const h = pt.heading + this.currentHeading;
        const cosH = Math.cos(h), sinH = Math.sin(h);

        // Couple buoyancy & pitch/roll to real river waves, other ducks' wakes, and obstacle chop
        if (RiverWorld && RiverWorld.sampleWaterSurface) {
            RiverWorld.sampleWaterSurface(this.position.x, worldZ, time, this.id, _duckWaterSample);
            const slopeFwd = _duckWaterSample.dx * sinH + _duckWaterSample.dz * cosH;
            const slopeRight = _duckWaterSample.dx * cosH - _duckWaterSample.dz * sinH;
            const wAlpha = 1.0 - Math.exp(-7.5 * delta);
            this.waveLift = THREE.MathUtils.lerp(this.waveLift, THREE.MathUtils.clamp(_duckWaterSample.height * 0.95, -0.55, 0.65), wAlpha);
            this.wavePitch = THREE.MathUtils.lerp(this.wavePitch, THREE.MathUtils.clamp(-slopeFwd * 1.15, -0.22, 0.22), wAlpha);
            this.waveRoll = THREE.MathUtils.lerp(this.waveRoll, THREE.MathUtils.clamp(slopeRight * 1.15, -0.22, 0.22), wAlpha);
        }

        // Gentle buoyant wave bobbing + calm paddling pitch
        const waveBob = Math.sin(this.bobPhase) * (0.14 + speedRatio * 0.05);
        this.kartTiltGroup.rotation.z = this.currentTilt + curveBank + waddleRoll + this.swerveRoll + this.waveRoll;
        this.kartTiltGroup.position.y = this.baseDuckY + waveBob * 0.55 + this.waveLift + this.hopY;
        this.kartTiltGroup.rotation.x = Math.sin(this.paddlePhase * 0.75) * 0.018 - 0.02 + this.wavePitch;

        // Hydrodynamic trailing V-chevron wake, expanding rings & paddling droplets
        const sternZ = -4.6;
        const sternX = this.position.x + sternZ * sinH;
        const sternWorldZ = worldZ + sternZ * cosH;

        this.wakeTimer += delta * this.currentSpeed;
        if (this.wakeTimer >= 2.8 && RiverWorld.waterFX) {
            RiverWorld.waterFX.spawnWake(sternX, sternWorldZ, h, 1.65);
            const footSide = (this.wakeStep++ % 2 === 0) ? -2.2 : 2.2;
            const fx = this.position.x + (footSide * cosH + sternZ * sinH);
            const fz = worldZ + (-footSide * sinH + sternZ * cosH);
            RiverWorld.waterFX.spawnRipple(fx, fz, 1.35);
            this.wakeTimer = 0;
        }
        this.rippleTimer += delta;
        if (this.rippleTimer >= 0.28 && RiverWorld.waterFX) {
            RiverWorld.waterFX.spawnRipple(this.position.x, worldZ, 1.95);
            this.rippleTimer = 0;
        }
        this.splashDropTimer += delta;
        if (this.splashDropTimer >= 0.13 && RiverWorld.waterFX) {
            RiverWorld.waterFX.spawnPaddleSplash(sternX, sternWorldZ, h, 0.72 + speedRatio * 0.35);
            this.splashDropTimer = 0;
        }
    }

    updateCelebrationPose(time) {
        const pt = getActiveTrackPoint(this.position.z, _racerPtPost);
        this.position.x = pt.x + this.laneX * pt.right.x;
        const worldZ = pt.z + this.laneX * pt.right.z;
        this.mesh.position.set(this.position.x, 0, worldZ);
        this.currentSpeed = 0;
        this.swerveRoll = 0;
        this.swerveYaw = 0;
        this.swerveVelX = 0;
        this.swerveDuration = 0;

        const isWinner = (racers[0] === this);
        if (isWinner) {
            this.kartTiltGroup.position.y = this.baseDuckY + Math.abs(Math.sin(time * 6.5)) * 1.3;
            this.kartTiltGroup.rotation.y += 0.06;
            this.kartTiltGroup.rotation.z = Math.sin(time * 6) * 0.12;
        } else {
            this.kartTiltGroup.position.y = this.baseDuckY + Math.sin(time * 3.5 + this.id) * 0.22;
            this.kartTiltGroup.rotation.set(0, pt.heading, Math.sin(time * 2.5 + this.id) * 0.04);
        }
    }

    update(delta, time) {
        if (this.blinker) this.blinker.update(time);
        if (raceState === RACE_STATE.READY || raceState === RACE_STATE.INTRO || raceState === RACE_STATE.COUNTDOWN) {
            this.updateReadyPose(time);
            return;
        }
        if (this.finished || raceState === RACE_STATE.FINISHED) {
            this.updateCelebrationPose(time);
            return;
        }
        if (raceState === RACE_STATE.RACING) {
            this.updateRacingMovement(delta, time);
        }
    }

    dispose() {
        this.mesh.traverse(child => {
            if (!this.usingGLB && child.isMesh && child.material && child !== this.contactShadow) {
                if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                else child.material.dispose();
            }
            if (child.isSprite && child.material) {
                child.material.map?.dispose();
                child.material.dispose();
            }
        });
    }
}
const Zoombie = Duck;

/**
 * GAME STATE & DOM CACHING
 */
let racers = [];
let ducks = racers;
let lbRowsCache = [];

function initRacers() {
    updateTrackForCurrentRace();
    racers.forEach(d => { scene.remove(d.mesh); d.dispose(); });
    racers = [];
    ducks = racers;
    if (RiverWorld.waterFX) RiverWorld.waterFX.reset();

    const raceConfig = storedRaces[currentRaceIndex] || (typeof DEFAULT_RACES !== 'undefined' ? DEFAULT_RACES[0] : null);
    if (!raceConfig) return;

    const names = raceConfig.racers || raceConfig.ducks || [];
    const headerTitle = document.getElementById('header-race-name');
    if (headerTitle) headerTitle.innerText = raceConfig.name.toUpperCase();

    const spacing = 13.0;
    const leftBound = -((CONFIG.racerCount - 1) * spacing) / 2;

    for (let i = 0; i < CONFIG.racerCount; i++) {
        const x = leftBound + (i * spacing);
        const name = names[i % names.length] || `Duck ${i + 1}`;
        racers.push(new Duck(i, name, x));
    }
    initLeaderboardDOM();
}
const initDucks = initRacers;

function resetRacersToStartGrid() {
    if (racers.length !== CONFIG.racerCount) {
        initRacers();
        return;
    }
    const spacing = 13.0;
    const leftBound = -((CONFIG.racerCount - 1) * spacing) / 2;
    racers.sort((a, b) => a.id - b.id);
    if (RiverWorld && RiverWorld.syncDuckWakes) {
        RiverWorld.syncDuckWakes(racers);
    }

    for (let i = 0; i < racers.length; i++) {
        racers[i].startX = leftBound + (i * spacing);
        racers[i].laneX = racers[i].startX;
        racers[i].resetToStartLine();
    }
    if (RiverWorld.waterFX) RiverWorld.waterFX.reset();
}

function initLeaderboardDOM() {
    const lbContent = document.getElementById('lb-content');
    if (!lbContent) return;
    lbContent.innerHTML = '';
    lbRowsCache = [];

    for (let i = 0; i < CONFIG.racerCount; i++) {
        const row = document.createElement('div');
        row.className = i === 0 ? 'lb-row leader' : 'lb-row';

        const rank = document.createElement('div');
        rank.className = 'lb-rank';

        const info = document.createElement('div');
        info.className = 'lb-info-container';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'lb-name';

        info.appendChild(nameSpan);
        row.appendChild(rank);
        row.appendChild(info);
        lbContent.appendChild(row);

        lbRowsCache.push({ row, rank, nameSpan, _racerId: -1, _isLeader: (i === 0) });
    }
}

/**
 * DAYTIME REGATTA CONFETTI & SUNBURST FIREWORKS
 */
const fxCanvas = document.getElementById('fireworks-canvas');
const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
if (fxCanvas) fxCanvas.style.zIndex = "9999";

let fireworks = [];
let particles = [];
let confetti = [];
let doFireworks = false;
let winnerColor = '#ffd426';

function resizeCanvas() {
    if (fxCanvas) {
        fxCanvas.width = window.innerWidth;
        fxCanvas.height = window.innerHeight;
    }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Firework {
    constructor(targetY, color) {
        this.x = Math.random() * fxCanvas.width;
        this.y = fxCanvas.height;
        this.targetY = targetY;
        this.color = color;
        this.speed = 11 + Math.random() * 5;
        this.angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.45;
        this.vx = Math.cos(this.angle) * this.speed;
        this.vy = Math.sin(this.angle) * this.speed;
        this.dead = false;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.06;
        if (this.vy >= 0 || this.y <= this.targetY) {
            this.dead = true;
            explode(this.x, this.y, this.color);
        }
    }
    draw() {
        fxCtx.beginPath();
        fxCtx.arc(this.x, this.y, 3.5, 0, Math.PI * 2);
        fxCtx.fillStyle = this.color;
        fxCtx.fill();
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.0 + Math.random() * 6.0;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.alpha = 1;
        this.decay = 0.015 + Math.random() * 0.016;
        this.size = 2.8 + Math.random() * 2.0;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.11;
        this.vx *= 0.98;
        this.alpha -= this.decay;
    }
}

class ConfettiRibbon {
    constructor(color) {
        this.x = Math.random() * fxCanvas.width;
        this.y = -20 - Math.random() * 60;
        this.vx = (Math.random() - 0.5) * 2.5;
        this.vy = 2.8 + Math.random() * 3.5;
        this.w = 7 + Math.random() * 6;
        this.h = 12 + Math.random() * 8;
        this.rot = Math.random() * Math.PI * 2;
        this.vRot = (Math.random() - 0.5) * 0.14;
        this.color = color;
    }
    update() {
        this.x += this.vx + Math.sin(this.y * 0.04) * 0.7;
        this.y += this.vy;
        this.rot += this.vRot;
    }
}

function explode(x, y, color) {
    const palette = [color, '#ffd426', '#ffffff'];
    for (let i = 0; i < 48; i++) {
        particles.push(new Particle(x, y, palette[i % palette.length]));
    }
}

function updateFireworks() {
    if (!fxCtx) return;
    if (!doFireworks && fireworks.length === 0 && particles.length === 0 && confetti.length === 0) return;

    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);

    if (doFireworks) {
        if (Math.random() < 0.16) {
            fireworks.push(new Firework(80 + Math.random() * (fxCanvas.height * 0.42), winnerColor));
        }
        if (confetti.length < 110 && Math.random() < 0.6) {
            const pal = [winnerColor, '#ffd426', '#00c2e0', '#ffffff', '#ff4d94'];
            confetti.push(new ConfettiRibbon(pal[Math.floor(Math.random() * pal.length)]));
        }
    }

    for (let i = fireworks.length - 1; i >= 0; i--) {
        const fw = fireworks[i];
        fw.update();
        fw.draw();
        if (fw.dead) fireworks.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        if (p.alpha <= 0) {
            particles.splice(i, 1);
        } else {
            fxCtx.globalAlpha = Math.max(0, p.alpha);
            fxCtx.fillStyle = p.color;
            fxCtx.beginPath();
            fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            fxCtx.fill();
        }
    }

    for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.update();
        if (c.y > fxCanvas.height + 30) {
            confetti.splice(i, 1);
        } else {
            fxCtx.save();
            fxCtx.globalAlpha = 0.92;
            fxCtx.translate(c.x, c.y);
            fxCtx.rotate(c.rot);
            fxCtx.fillStyle = c.color;
            fxCtx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
            fxCtx.restore();
        }
    }
    fxCtx.globalAlpha = 1.0;
}

function startFireworks(hexColor) {
    winnerColor = '#' + hexColor.toString(16).padStart(6, '0');
    doFireworks = true;
}

function stopFireworks() {
    doFireworks = false;
    fireworks = [];
    particles = [];
    confetti = [];
    if (fxCtx) {
        fxCtx.globalAlpha = 1.0;
        fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    }
}

/**
 * UI & INTERACTION
 */
const cdDiv = document.createElement('div');
cdDiv.id = 'countdown-overlay';
cdDiv.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    display: none; align-items: center; justify-content: center;
    z-index: 9000; pointer-events: none;
`;
document.body.appendChild(cdDiv);

const startScreen = document.getElementById('start-screen');
const endScreen = document.getElementById('end-screen');
const winnerText = document.getElementById('winner-text');
const progressFill = document.getElementById('progress-fill');
const speedEl = document.getElementById('speed-stat');
const raceSelect = document.getElementById('race-select');
const racerPreview = document.getElementById('racer-preview') || document.getElementById('duck-preview');
const duckPreview = racerPreview;

const aboutBtn = document.getElementById('about-btn');
const aboutModal = document.getElementById('about-modal');
const closeAboutBtn = document.getElementById('close-about-btn');

function populateRaceSelector() {
    raceSelect.innerHTML = '';
    storedRaces.forEach((race, index) => {
        const opt = document.createElement('option');
        opt.value = index;
        opt.innerText = race.name;
        if (index === currentRaceIndex) opt.selected = true;
        raceSelect.appendChild(opt);
    });
}

function updateRacerPreview() {
    const raceConfig = storedRaces[currentRaceIndex] || (typeof DEFAULT_RACES !== 'undefined' ? DEFAULT_RACES[0] : null);
    if (!raceConfig) return;

    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    const isBetsSubmitted = Boolean(session && session.betsSubmitted);

    const names = raceConfig.racers || raceConfig.ducks || [];
    const types = (typeof DUCK_TYPES !== 'undefined') ? DUCK_TYPES : [];
    let html = '';
    for (let i = 0; i < 8; i++) {
        const color = LANE_HEX_COLORS[i];
        const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
        const txtCol = (((r * 299) + (g * 587) + (b * 114)) / 1000) >= 128 ? '#000' : '#fff';
        const hex = '#' + color.toString(16).padStart(6, '0');
        const name = names[i] || `Duck ${i + 1}`;
        const dType = types[i] || '';

        let badgeHtml = '';
        if (isBetsSubmitted && session) {
            const t = session.currentBets ? parseInt(session.currentBets[i], 10) || 0 : 0;
            const div = session.currentDividends ? Number(session.currentDividends[i]) || 0 : 0;
            if (t > 0 && div > 0) {
                badgeHtml = `<div class="preview-payout">£${div.toFixed(2)}</div>`;
            } else {
                badgeHtml = `<div class="preview-payout no-bets">NO BETS</div>`;
            }
        } else {
            badgeHtml = `<div class="preview-type">${dType}</div>`;
        }

        html += `
            <div class="preview-item">
                <div class="preview-num" style="background:${hex}; color:${txtCol};">${i + 1}</div>
                <div class="preview-name">${name}</div>
                ${badgeHtml}
            </div>`;
    }
    if (racerPreview) racerPreview.innerHTML = html;
}
const updateDuckPreview = updateRacerPreview;

raceSelect.addEventListener('change', (e) => {
    currentRaceIndex = parseInt(e.target.value, 10);
    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    if (session) {
        session.currentRaceIndex = currentRaceIndex;
        const nextStartTickets = session.currentNextTickets ? [...session.currentNextTickets] : [1, 1, 1, 1, 1, 1, 1, 1];
        session.currentStartTickets = nextStartTickets;
        session.currentNextTickets = [...nextStartTickets];
        session.currentOverrides = [false, false, false, false, false, false, false, false];
        session.currentBets = [0, 0, 0, 0, 0, 0, 0, 0];
        session.currentDividends = [0, 0, 0, 0, 0, 0, 0, 0];
        session.betsSubmitted = false;
        session.toteState = 'BETTING';
        saveSessionData(session);
        if (typeof broadcastChannel !== 'undefined') {
            broadcastChannel.postMessage({ type: 'PROJECTOR_RACE_CHANGED', raceIndex: currentRaceIndex });
        }
    }
    setRaceState(RACE_STATE.READY);
    firstFinishTriggered = false;
    progressFill.style.width = "0%";
    if (speedEl) speedEl.innerText = "0";
    updateRacerPreview();
    initRacers();
    generateTrackHazards();
});

if (aboutBtn && aboutModal && closeAboutBtn) {
    aboutBtn.addEventListener('click', () => aboutModal.classList.remove('hidden'));
    closeAboutBtn.addEventListener('click', () => aboutModal.classList.add('hidden'));
}

document.getElementById('start-btn').addEventListener('click', async () => {
    if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
        try {
            await document.fonts.load("200px 'Fredoka'");
            if (document.fonts.ready) await document.fonts.ready;
        } catch (e) {}
    }

    startScreen.classList.add('hidden');
    resetRacersToStartGrid();
    generateTrackHazards();
    firstFinishTriggered = false;

    introFlybyTimer = 0;
    introFlybyActive = true;
    setRaceState(RACE_STATE.INTRO);

    spawnPigeonFlock(clock.getElapsedTime());
    raceAudio.playQuackChorus();

    applyAudioSettings();
    raceAudio.init();
    ambientBus.connect();
    sfxEngine.currentTime = 0;
    sfxEngine.loop = true;
    sfxEngine.volume = 0.55 * currentEngineVolumeFactor * ambientFallbackScale();
    if (currentEngineVolumeFactor > 0) {
        ambientBus.silence(sfxEngine);
        sfxEngine.play().catch(() => {});
        ambientBus.fadeIn(sfxEngine, 2.5);
    }
});

function runCountdownSequence() {
    if (countdownTimerId) {
        clearInterval(countdownTimerId);
        countdownTimerId = null;
    }
    if (countdownAnimId) {
        cancelAnimationFrame(countdownAnimId);
        countdownAnimId = null;
    }

    const cd = document.getElementById('countdown-overlay');
    cd.innerHTML = '';
    cd.style.display = 'flex';
    cd.style.opacity = '1';
    cd.style.transform = 'scale(1)';
    cd.style.transition = '';

    sfxStart.currentTime = 0;
    sfxStart.volume = 1.0 * currentAnnouncerVolumeFactor;
    if (currentAnnouncerVolumeFactor > 0) {
        sfxStart.play().catch(() => {});
    }

    const canvas = document.createElement('canvas');
    canvas.id = 'countdown-led-canvas';
    cd.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pitch = Math.max(14, Math.round(Math.min(w, h) / 42));
    const cols = Math.ceil(w / pitch);
    const rows = Math.ceil(h / pitch);
    const offsetX = (w - cols * pitch) * 0.5 + pitch * 0.5;
    const offsetY = (h - rows * pitch) * 0.5 + pitch * 0.5;
    const dotR = pitch * 0.37;

    const rasterCanvas = document.createElement('canvas');
    rasterCanvas.width = cols;
    rasterCanvas.height = rows;
    const rCtx = rasterCanvas.getContext('2d', { willReadFrequently: true });

    const totalCells = cols * rows;
    const coreGrid = new Float32Array(totalCells);
    const tmpBlur = new Float32Array(totalCells);
    const haloGrid = new Float32Array(totalCells);

    const palettes = {
        3: { core: [255, 242, 251], rim: [255, 107, 230], halo: [128, 38, 240] },
        2: { core: [255, 251, 235], rim: [255, 212, 38], halo: [255, 136, 20] },
        1: { core: [236, 255, 248], rim: [46, 229, 157], halo: [0, 212, 180] }
    };

    let activeDigit = 3;
    let digitShownAt = performance.now();
    let exitStartAt = 0;

    function rasterizeDigit(num) {
        rCtx.clearRect(0, 0, cols, rows);
        rCtx.fillStyle = '#ffffff';
        rCtx.textAlign = 'center';
        rCtx.textBaseline = 'middle';
        const fontPx = Math.max(8, Math.round(rows * 0.62));
        rCtx.font = `700 ${fontPx}px 'Fredoka', 'Rajdhani', sans-serif`;
        rCtx.fillText(String(num), cols * 0.5, rows * 0.52);

        const img = rCtx.getImageData(0, 0, cols, rows).data;
        for (let i = 0; i < totalCells; i++) {
            coreGrid[i] = img[i * 4 + 3] / 255;
        }

        // 2-pass separable glow halo (radius 2) for authentic LED bleed
        for (let y = 0; y < rows; y++) {
            const rowOff = y * cols;
            for (let x = 0; x < cols; x++) {
                let sum = 0, wSum = 0;
                for (let dx = -2; dx <= 2; dx++) {
                    const nx = x + dx;
                    if (nx >= 0 && nx < cols) {
                        const weight = 3 - Math.abs(dx);
                        sum += coreGrid[rowOff + nx] * weight;
                        wSum += weight;
                    }
                }
                tmpBlur[rowOff + x] = wSum ? sum / wSum : 0;
            }
        }
        for (let y = 0; y < rows; y++) {
            const rowOff = y * cols;
            for (let x = 0; x < cols; x++) {
                let sum = 0, wSum = 0;
                for (let dy = -2; dy <= 2; dy++) {
                    const ny = y + dy;
                    if (ny >= 0 && ny < rows) {
                        const weight = 3 - Math.abs(dy);
                        sum += tmpBlur[ny * cols + x] * weight;
                        wSum += weight;
                    }
                }
                haloGrid[rowOff + x] = wSum ? sum / wSum : 0;
            }
        }
    }

    rasterizeDigit(3);

    const cxMid = w * 0.5;
    const cyMid = h * 0.5;
    const maxDist = Math.hypot(cxMid, cyMid);

    function drawFrame(now) {
        if (!canvas.isConnected || cd.style.display === 'none') {
            countdownAnimId = null;
            return;
        }

        const exitProgress = exitStartAt ? Math.min(1, (now - exitStartAt) / 360) : 0;
        const popAge = Math.min(1, (now - digitShownAt) / 160);
        const pulse = 1.0 + (1.0 - popAge) * 0.14;
        const pal = palettes[activeDigit] || palettes[3];

        ctx.clearRect(0, 0, w, h);

        // Semi-opaque LED panel backdrop
        const bgAlpha = 0.58 * (1 - exitProgress);
        ctx.fillStyle = `rgba(5, 8, 22, ${bgAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);

        // Base unlit LED matrix dots
        const unlitAlpha = 0.44 * (1 - exitProgress);
        ctx.fillStyle = `rgba(22, 28, 68, ${unlitAlpha.toFixed(3)})`;
        ctx.beginPath();
        for (let y = 0; y < rows; y++) {
            const py = offsetY + y * pitch;
            for (let x = 0; x < cols; x++) {
                const px = offsetX + x * pitch;
                ctx.moveTo(px + dotR, py);
                ctx.arc(px, py, dotR, 0, Math.PI * 2);
            }
        }
        ctx.fill();

        // Lit digit LEDs + halo bleed
        const shockR = exitProgress * maxDist * 1.15;
        for (let y = 0; y < rows; y++) {
            const py = offsetY + y * pitch;
            const rowOff = y * cols;
            for (let x = 0; x < cols; x++) {
                const idx = rowOff + x;
                const core = coreGrid[idx];
                const halo = haloGrid[idx];
                if (core < 0.04 && halo < 0.03) continue;

                const px = offsetX + x * pitch;
                if (exitProgress > 0) {
                    const dist = Math.hypot(px - cxMid, py - cyMid);
                    if (dist < shockR) continue;
                }

                if (core > 0.28) {
                    const mix = Math.min(1, (core - 0.28) / 0.65);
                    const r = Math.round(pal.rim[0] + (pal.core[0] - pal.rim[0]) * mix);
                    const g = Math.round(pal.rim[1] + (pal.core[1] - pal.rim[1]) * mix);
                    const b = Math.round(pal.rim[2] + (pal.core[2] - pal.rim[2]) * mix);
                    const a = Math.min(1, (0.85 + 0.15 * mix) * (1 - exitProgress));
                    ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
                    ctx.beginPath();
                    ctx.arc(px, py, dotR * Math.min(1.12, pulse), 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    const glow = Math.min(1, halo * 2.1);
                    const a = glow * 0.85 * (1 - exitProgress);
                    if (a < 0.02) continue;
                    ctx.fillStyle = `rgba(${pal.halo[0]},${pal.halo[1]},${pal.halo[2]},${a.toFixed(3)})`;
                    ctx.beginPath();
                    ctx.arc(px, py, dotR * (0.82 + glow * 0.18), 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        if (exitProgress >= 1) {
            cd.innerHTML = '';
            cd.style.display = 'none';
            cd.style.opacity = '1';
            cd.style.transform = 'scale(1)';
            cd.style.transition = '';
            countdownAnimId = null;
            return;
        }

        countdownAnimId = requestAnimationFrame(drawFrame);
    }

    countdownAnimId = requestAnimationFrame(drawFrame);

    let count = 2;
    countdownTimerId = setInterval(() => {
        if (count > 0) {
            activeDigit = count;
            digitShownAt = performance.now();
            rasterizeDigit(count);
            count--;
        } else {
            clearInterval(countdownTimerId);
            countdownTimerId = null;

            setRaceState(RACE_STATE.RACING);
            raceAudio.playQuackChorus();
            startRaceAudio();

            exitStartAt = performance.now();
            cd.style.transition = 'opacity 0.34s ease-out, transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
            cd.style.opacity = '0';
            cd.style.transform = 'scale(1.06)';
        }
    }, 1000);
}

document.getElementById('restart-btn').addEventListener('click', () => {
    endScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');

    const restartBtn = document.getElementById('restart-btn');
    if (restartBtn) {
        restartBtn.style.removeProperty('--winner-color');
        restartBtn.style.removeProperty('--winner-text-color');
        restartBtn.style.removeProperty('--winner-border');
        restartBtn.style.removeProperty('--winner-glow');
    }

    const placementsList = document.getElementById('placements-list');
    if (placementsList) placementsList.innerHTML = '';

    if (countdownTimerId) {
        clearInterval(countdownTimerId);
        countdownTimerId = null;
    }
    if (countdownAnimId) {
        cancelAnimationFrame(countdownAnimId);
        countdownAnimId = null;
    }
    const cdOverlay = document.getElementById('countdown-overlay');
    if (cdOverlay) {
        cdOverlay.innerHTML = '';
        cdOverlay.style.display = 'none';
        cdOverlay.style.opacity = '1';
        cdOverlay.style.transform = 'scale(1)';
        cdOverlay.style.transition = '';
    }
    if (fadeInterval) {
        clearInterval(fadeInterval);
        fadeInterval = null;
    }
    sfxRace.pause(); sfxRace.currentTime = 0; sfxRace.volume = 0; ambientBus.silence(sfxRace);
    if (!sfxEngine.paused && ambientBus.ready) {
        // intro flyby bed: ease out instead of cutting
        ambientBus.fadeOut(sfxEngine, 0.8, () => { sfxEngine.pause(); sfxEngine.currentTime = 0; });
    } else {
        sfxEngine.pause(); sfxEngine.currentTime = 0; ambientBus.silence(sfxEngine);
    }
    sfxStart.pause(); sfxStart.currentTime = 0;
    sfxWinner.pause(); sfxWinner.currentTime = 0;

    introFlybyActive = false;
    introFlybyTimer = 0;
    raceAudioTargetVolume = currentEngineVolumeFactor;

    stopFireworks();

    const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
    if (session && typeof session.currentRaceIndex === 'number' && session.currentRaceIndex !== currentRaceIndex) {
        currentRaceIndex = session.currentRaceIndex;
    } else {
        currentRaceIndex = (currentRaceIndex + 1) % storedRaces.length;
    }

    if (session) {
        session.currentRaceIndex = currentRaceIndex;
        const nextStartTickets = session.currentNextTickets ? [...session.currentNextTickets] : [1, 1, 1, 1, 1, 1, 1, 1];
        session.currentStartTickets = nextStartTickets;
        session.currentNextTickets = [...nextStartTickets];
        session.currentOverrides = [false, false, false, false, false, false, false, false];
        session.currentBets = [0, 0, 0, 0, 0, 0, 0, 0];
        session.currentDividends = [0, 0, 0, 0, 0, 0, 0, 0];
        session.betsSubmitted = false;
        session.toteState = 'BETTING';
        saveSessionData(session);
        if (typeof broadcastChannel !== 'undefined') {
            broadcastChannel.postMessage({ type: 'PROJECTOR_RACE_CHANGED', raceIndex: currentRaceIndex });
        }
    }

    populateRaceSelector();
    updateRacerPreview();

    setRaceState(RACE_STATE.READY);
    firstFinishTriggered = false;

    progressFill.style.width = "0%";
    if (speedEl) speedEl.innerText = "0";
    initRacers();
    generateTrackHazards();
    camera.position.set(0, 18, 54);
    cameraLookAt.set(0, 6.0, 0);
    camera.lookAt(cameraLookAt);
});

loadRaceData();
loadAboutInfo();

/**
 * CAMERA SYSTEM, BRIDGE CLEARANCE & DYNAMIC SUN TRACKING
 */
const clock = new THREE.Clock();
let camAngle = 0, camTimer = 0;
let cameraLookAt = new THREE.Vector3(0, 6.0, 0);
let cinematicTarget = new THREE.Vector3();
let cinematicLook = new THREE.Vector3();

const LB_SCREEN_FRACTION = 0.185;
const RACER_PADDING = 6.6;
const DUCK_PADDING = RACER_PADDING;
const MIN_CAM_DIST_Z = 36;

const cachedBounds = {
    centerX: 0, centerZ: 0,
    spreadX: 0, spreadZ: 0,
    minX: 0, maxX: 0, minZ: 0, maxZ: 0
};

function getRacerBounds() {
    let minX = Infinity, maxX = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i < racers.length; i++) {
        const p = racers[i].mesh.position;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
    }

    cachedBounds.centerX = (minX + maxX) * 0.5;
    cachedBounds.centerZ = (minZ + maxZ) * 0.5;
    cachedBounds.spreadX = (maxX - minX) + RACER_PADDING * 2;
    cachedBounds.spreadZ = (maxZ - minZ) + RACER_PADDING * 2;
    cachedBounds.minX = minX;
    cachedBounds.maxX = maxX;
    cachedBounds.minZ = minZ;
    cachedBounds.maxZ = maxZ;

    return cachedBounds;
}
const getDuckBounds = getRacerBounds;

const _fitXs = [0, 0];
const _fitYs = [0.0, 12.2];
const _fitZs = [0, 0];

function calcFitDistanceForAngle(bounds, unitDir, lookPoint, safeFracX = 0.80, safeFracY = 0.82) {
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const tanHalfFovY = Math.tan(fovRad / 2);
    const tanHalfFovX = tanHalfFovY * camera.aspect;

    const tanSafeX = tanHalfFovX * safeFracX;
    const tanSafeY = tanHalfFovY * safeFracY;

    const vx = -unitDir.x, vy = -unitDir.y, vz = -unitDir.z;
    let rx = -vz, ry = 0, rz = vx;
    const rLen = Math.hypot(rx, rz);
    if (rLen < 0.0001) { rx = 1; ry = 0; rz = 0; } else { rx /= rLen; rz /= rLen; }

    const upX = ry * vz - rz * vy;
    const upY = rz * vx - rx * vz;
    const upZ = rx * vy - ry * vx;

    const padX = 9.0;
    const padZ = 10.2;
    _fitXs[0] = bounds.minX - padX;
    _fitXs[1] = bounds.maxX + padX;
    _fitZs[0] = bounds.minZ - padZ;
    _fitZs[1] = bounds.maxZ + padZ;

    let maxDist = 38.0;
    for (let i = 0; i < 2; i++) {
        const qx = _fitXs[i] - lookPoint.x;
        for (let j = 0; j < 2; j++) {
            const qy = _fitYs[j] - lookPoint.y;
            for (let k = 0; k < 2; k++) {
                const qz = _fitZs[k] - lookPoint.z;
                const distAlongV = qx * vx + qy * vy + qz * vz;
                const distAlongR = Math.abs(qx * rx + qy * ry + qz * rz);
                const distAlongUp = Math.abs(qx * upX + qy * upY + qz * upZ);
                const req = Math.max((distAlongR / tanSafeX) - distAlongV, (distAlongUp / tanSafeY) - distAlongV);
                if (req > maxDist) maxDist = req;
            }
        }
    }
    return maxDist;
}

function applyViewOffset() {
    const fullW = window.innerWidth;
    const fullH = window.innerHeight;
    const shiftPixels = -fullW * (LB_SCREEN_FRACTION / 2);
    camera.setViewOffset(fullW, fullH, shiftPixels, 0, fullW, fullH);
}

const winnerCamOffset = new THREE.Vector3(0, 6.0, 0);
const _camLookPt = new THREE.Vector3();
const _camUnitDir = new THREE.Vector3();
const _camShowcaseTarget = new THREE.Vector3();
const _camTempA = new THREE.Vector3();
const _camTempB = new THREE.Vector3();
const _WORLD_UP = new THREE.Vector3(0, 1, 0);

function updateCamera(time, delta, leadRacer) {
    if (time > camTimer + 10) { camTimer = time; camAngle = (camAngle + 1) % 3; }
    const target = cinematicTarget, look = cinematicLook;
    const bounds = getRacerBounds();

    // Track sun shadow frustum and fill lights along with the duck pack
    const sunOff = AtmosphereEngine.sunOffset;
    sunLight.position.set(bounds.centerX + sunOff.x, sunOff.y, bounds.centerZ + sunOff.z);
    sunLight.target.position.set(bounds.centerX, 0, bounds.centerZ);
    sunLight.target.updateMatrixWorld();

    fillLight.position.set(bounds.centerX - 70, 50, -40 + bounds.centerZ);
    fillLight.target.position.set(bounds.centerX, 3.5, bounds.centerZ);
    fillLight.target.updateMatrixWorld();

    if (firstFinishTriggered) {
        const winner = racers[0];
        const t = time - winnerFinishTime;
        const dist = 24 + (t * 2.4);
        const height = 11.5 + (t * 1.5);
        const angle = -0.25 + (t * 0.18);

        target.set(
            winner.mesh.position.x + Math.sin(angle) * dist,
            height,
            winner.mesh.position.z + Math.cos(angle) * dist
        );
        look.copy(winner.mesh.position).add(winnerCamOffset);

    } else if (raceState === RACE_STATE.INTRO) {
        introFlybyTimer += delta;
        const flybyDuration = 4.2;
        const p = Math.min(1.0, introFlybyTimer / flybyDuration);

        _camLookPt.set(bounds.centerX, 4.0, bounds.centerZ);
        _camUnitDir.set(0, 0.30, 0.95).normalize();
        const fitDist = calcFitDistanceForAngle(bounds, _camUnitDir, _camLookPt, 0.80, 0.82);
        _camShowcaseTarget.copy(_camLookPt).addScaledVector(_camUnitDir, fitDist);

        const leftX = bounds.minX - 9.0;
        const rightX = bounds.maxX + 9.0;

        if (p < 0.28) {
            const u = p / 0.28;
            const ease = u * u * (3 - 2 * u);
            _camTempA.set(leftX, 6.0, 17.5);
            _camTempB.set(bounds.minX + 4.0, 3.2, 0.0);
            target.lerpVectors(_camShowcaseTarget, _camTempA, ease);
            look.lerpVectors(_camLookPt, _camTempB, ease);
        } else if (p < 0.72) {
            const u = (p - 0.28) / (0.72 - 0.28);
            const ease = u * u * (3 - 2 * u);
            const curX = THREE.MathUtils.lerp(leftX, rightX, ease);
            target.set(curX, 5.6 + Math.sin(ease * Math.PI) * 0.9, 17.0);
            look.set(curX + 5.0, 3.2, 0.0);
        } else {
            const u = (p - 0.72) / (1.0 - 0.72);
            const ease = u * u * (3 - 2 * u);
            _camTempA.set(rightX, 6.2, 17.5);
            _camTempB.set(bounds.maxX, 3.2, 0.0);
            target.lerpVectors(_camTempA, _camShowcaseTarget, ease);
            look.lerpVectors(_camTempB, _camLookPt, ease);
        }

        if (p >= 1.0) {
            introFlybyActive = false;
            setRaceState(RACE_STATE.COUNTDOWN);
            runCountdownSequence();
        }

    } else if (raceState === RACE_STATE.READY || raceState === RACE_STATE.COUNTDOWN) {
        _camLookPt.set(bounds.centerX, 4.0, bounds.centerZ);
        _camUnitDir.set(0, 0.30, 0.95).normalize();
        const fitDist = calcFitDistanceForAngle(bounds, _camUnitDir, _camLookPt, 0.80, 0.82);
        target.copy(_camLookPt).addScaledVector(_camUnitDir, fitDist);
        look.copy(_camLookPt);

    } else {
        const distRemaining = CONFIG.raceDistance - leadRacer.position.z;
        const finishApproachDist = CONFIG.raceDistance * 0.05;

        if (distRemaining <= finishApproachDist) {
            const birdsEyeHeight = Math.min(82.0, Math.max(56.0, bounds.spreadZ * 0.32 + 36.0));
            const birdsEyeDistZ = Math.min(88.0, Math.max(50.0, bounds.spreadZ * 0.35 + 26.0));
            target.set(bounds.centerX, birdsEyeHeight, bounds.centerZ - birdsEyeDistZ);
            look.set(bounds.centerX, 2.5, Math.min(CONFIG.raceDistance + 10, bounds.centerZ + 35));
        } else {
            const leadPt = getActiveTrackPoint(leadRacer.position.z, _camLeadPt);
            const T = leadPt.tangent;
            const R = leadPt.right;

            if (camAngle === 0) {
                _camLookPt.set(
                    bounds.centerX,
                    4.0,
                    bounds.centerZ * 0.70 + leadRacer.mesh.position.z * 0.30
                );
                _camUnitDir.set(0, 0, 0).addScaledVector(_WORLD_UP, 0.28).addScaledVector(T, 0.96).normalize();
            } else if (camAngle === 1) {
                _camLookPt.set(bounds.centerX, 3.5, bounds.centerZ);
                _camUnitDir.set(0, 0, 0).addScaledVector(_WORLD_UP, 0.62).addScaledVector(T, 0.78).normalize();
            } else {
                _camLookPt.set(bounds.centerX - 2.0 * R.x, 4.0, bounds.centerZ - 2.0 * R.z);
                _camUnitDir.set(0, 0, 0).addScaledVector(R, 0.44).addScaledVector(_WORLD_UP, 0.38).addScaledVector(T, 0.81).normalize();
            }
            const fitDist = calcFitDistanceForAngle(bounds, _camUnitDir, _camLookPt, 0.80, 0.82);
            target.copy(_camLookPt).addScaledVector(_camUnitDir, fitDist);
            look.copy(_camLookPt);
        }
    }

    // Riverbank siding clearance guard: ensure side-pan camera clears taller 17.4m sidings & 28m bunting
    const camTrackPt = getActiveTrackPoint(target.z, _camGuardPt);
    const camLatOffset = Math.abs((target.x - camTrackPt.x) * camTrackPt.right.x + (target.z - camTrackPt.z) * camTrackPt.right.z);
    if (camLatOffset > 54 && target.y < 32.0) {
        target.y = 32.0;
    }

    // Bridge clearance guard: ensure camera cleanly clears stone bridges above or beneath the arch
    if (RiverWorld && typeof RiverWorld.getBridgePositions === 'function') {
        const bridges = RiverWorld.getBridgePositions();
        for (let i = 0; i < bridges.length; i++) {
            const bz = bridges[i];
            if (Math.abs(target.z - bz) < 58) {
                if (target.y >= 30 && target.y <= 48) {
                    target.y = (target.y < 39) ? 26.0 : 50.0;
                }
            }
        }
    }

    camera.position.lerp(target, Math.min(1.0, 4.5 * delta));
    cameraLookAt.lerp(look, Math.min(1.0, 4.5 * delta));
    camera.lookAt(cameraLookAt);
}

function lightenColor(hex, amount) {
    let r = (hex >> 16) & 255;
    let g = (hex >> 8) & 255;
    let b = hex & 255;
    r = Math.min(255, Math.round(r + (255 - r) * amount));
    g = Math.min(255, Math.round(g + (255 - g) * amount));
    b = Math.min(255, Math.round(b + (255 - b) * amount));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

let lastSpeedDisplay = -1;
let lastProgressPct = -1;

function updateUI(leadRacer, sortedRacers, time) {
    if (speedEl) {
        let curSpeed = 0;
        if (raceState === RACE_STATE.RACING) {
            const ratio = leadRacer.currentSpeed / (leadRacer.baseSpeed || 22.8);
            const speedValue = Math.round(16 * ratio + Math.sin(time * 4.5 + leadRacer.id) * 0.8);
            curSpeed = Math.min(36, Math.max(0, speedValue));
        }
        if (lastSpeedDisplay !== curSpeed) {
            speedEl.textContent = curSpeed;
            lastSpeedDisplay = curSpeed;
        }
    }

    for (let i = 0; i < sortedRacers.length; i++) {
        const d = sortedRacers[i];
        const cache = lbRowsCache[i];
        if (!cache) continue;

        if (cache._racerId !== d.id) {
            cache.rank.style.background = d.hexColor;
            cache.rank.style.color = d.txtColor;
            cache.rank.textContent = d.idPlus1;
            cache.nameSpan.style.color = d.lightenedColor;
            cache.nameSpan.textContent = d.name;
            cache._racerId = d.id;
        }

        const isLeader = (i === 0);
        if (cache._isLeader !== isLeader) {
            cache.row.className = isLeader ? 'lb-row leader' : 'lb-row';
            cache._isLeader = isLeader;
        }
    }

    const pct = Math.min((leadRacer.position.z / CONFIG.raceDistance) * 100, 100);
    if (Math.abs(lastProgressPct - pct) > 0.05) {
        progressFill.style.width = pct.toFixed(1) + '%';
        lastProgressPct = pct;
    }
}

function animate() {
    requestAnimationFrame(animate);
    const deltaReal = Math.min(clock.getDelta(), 0.1);
    const delta = deltaReal * gameSpeed;
    const time = clock.getElapsedTime();

    if (RiverWorld) {
        RiverWorld.update(deltaReal, delta, time, camera);
    }
    if (raceState === RACE_STATE.RACING) {
        checkHazardCollisions(time);
    }
    updateHazardAnimations(delta, time);
    updateFireworks();
    updateAmbientPigeons(deltaReal, time);

    for (let i = 0; i < racers.length; i++) {
        const d = racers[i];
        d.update(delta, time);
        if (raceState === RACE_STATE.RACING && !d.finished && d.position.z >= CONFIG.raceDistance) {
            d.finished = true;
            d.finishTime = time;
            decreaseRaceAudioVolume(0.17);
        }
    }

    if (sfxRace && !sfxRace.paused) {
        if (Math.abs(sfxRace.volume - raceAudioTargetVolume * ambientFallbackScale()) > 0.005) {
            sfxRace.volume = THREE.MathUtils.lerp(sfxRace.volume, raceAudioTargetVolume * ambientFallbackScale(), Math.min(1.0, deltaReal * 4.0));
        } else {
            sfxRace.volume = raceAudioTargetVolume * ambientFallbackScale();
        }
    }

    if (raceState === RACE_STATE.RACING) {
        const sepX = 11.4;
        const sepZ = 14.0;

    for (let i = 0; i < racers.length; i++) {
            for (let j = i + 1; j < racers.length; j++) {
                const d1 = racers[i], d2 = racers[j];
                const dx = d1.laneX - d2.laneX;
                const dz = d1.position.z - d2.position.z;
                const ex = dx / sepX;
                const ez = dz / sepZ;
                const eDistSq = ex * ex + ez * ez;
                if (eDistSq < 1.0) {
                    const eDist = Math.sqrt(eDistSq);
                    if (eDist < 0.001) { d1.laneX += 0.2; continue; }
                    const scaleOut = ((1.0 - eDist) / eDist) * 0.34;
                    d1.laneX = THREE.MathUtils.clamp(d1.laneX + dx * scaleOut, -49.5, 49.5);
                    d1.position.z = Math.max(0, d1.position.z + dz * scaleOut);
                    d2.laneX = THREE.MathUtils.clamp(d2.laneX - dx * scaleOut, -49.5, 49.5);
                    d2.position.z = Math.max(0, d2.position.z - dz * scaleOut);

                    const rawDist = Math.hypot(dx, dz) || 1.0;
                    const nx = dx / rawDist, nz = dz / rawDist;
                    if (Math.abs(nz) > 0.3) {
                        const sideZ = Math.sign(nz);
                        d1.bounceVelZ = sideZ * 1.8;
                        d2.bounceVelZ = -sideZ * 1.8;
                    }

                    const c1 = d1.triggerCollisionSwerve(d2, time, nx);
                    const c2 = d2.triggerCollisionSwerve(d1, time, -nx);
                    if (c1 || c2) {
                        playThudSound(time);
                    }
                }
            }
        }

        racers.sort((a, b) => (a.finished && b.finished)
            ? a.finishTime - b.finishTime
            : (a.finished ? -1 : (b.finished ? 1 : b.position.z - a.position.z))
        );

        let anyFinished = false;
        let allFinished = true;
        let trueWinner = racers[0];

    for (let i = 0; i < racers.length; i++) {
            const d = racers[i];
            if (d.finished) {
                anyFinished = true;
                if (d.finishTime < trueWinner.finishTime) {
                    trueWinner = d;
                }
            } else {
                allFinished = false;
            }
        }

        if (!firstFinishTriggered && anyFinished) {
            firstFinishTriggered = true;
            winnerFinishTime = time;

            sfxWinner.currentTime = 0;
            sfxWinner.volume = 1.0 * currentAnnouncerVolumeFactor;
            if (currentAnnouncerVolumeFactor > 0) {
                sfxWinner.play().catch(() => {});
            }

            raceAudio.playQuackChorus();
            startFireworks(racers[0].color);
            spawnPigeonFlock(time);
        }

        if (firstFinishTriggered && (allFinished || (time - winnerFinishTime >= 2.0)) && raceState !== RACE_STATE.FINISHED) {
            setRaceState(RACE_STATE.FINISHED);

            winnerText.innerText = `WINNER: #${trueWinner.id + 1} ${trueWinner.name.toUpperCase()}!`;
            winnerText.style.color = trueWinner.lightenedColor || lightenColor(trueWinner.color, 0.4);

            const restartBtn = document.getElementById('restart-btn');
            if (restartBtn) {
                restartBtn.style.setProperty('--winner-color', trueWinner.hexColor);
                restartBtn.style.setProperty('--winner-text-color', trueWinner.txtColor);
                restartBtn.style.setProperty('--winner-border', trueWinner.lightenedColor || trueWinner.hexColor);
                restartBtn.style.setProperty('--winner-glow', `${trueWinner.hexColor}88`);
            }

            const placementsList = document.getElementById('placements-list');
            if (placementsList) {
                placementsList.innerHTML = '';
                const ordinals = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
                for (let i = 1; i < racers.length; i++) {
                    const r = racers[i];
                    const row = document.createElement('div');
                    row.className = 'placement-row';

                    const rank = document.createElement('div');
                    rank.className = 'placement-rank';
                    rank.textContent = ordinals[i] || `${i + 1}th`;

                    const badge = document.createElement('div');
                    badge.className = 'placement-badge';
                    badge.style.backgroundColor = r.hexColor;
                    badge.style.color = r.txtColor;
                    const badgeSpan = document.createElement('span');
                    badgeSpan.textContent = r.idPlus1;
                    badge.appendChild(badgeSpan);

                    const nameBar = document.createElement('div');
                    nameBar.className = 'placement-name-bar';
                    const nameSpan = document.createElement('span');
                    nameSpan.className = 'placement-name';
                    nameSpan.style.color = r.lightenedColor || lightenColor(r.color, 0.4);
                    nameSpan.textContent = r.name.toUpperCase();
                    nameBar.appendChild(nameSpan);

                    row.appendChild(rank);
                    row.appendChild(badge);
                    row.appendChild(nameBar);
                    placementsList.appendChild(row);
                }
            }

            const session = (typeof loadSessionData === 'function') ? loadSessionData() : null;
            const winnerPayoutEl = document.getElementById('winner-payout-text');

            if (session) {
                const totalTickets = (session.currentBets || []).reduce((sum, n) => sum + (parseInt(n, 10) || 0), 0);
                const winningTickets = (session.currentBets && session.currentBets[trueWinner.id]) ? parseInt(session.currentBets[trueWinner.id], 10) : 0;
                const dividend = (session.currentDividends && session.currentDividends[trueWinner.id]) ? Number(session.currentDividends[trueWinner.id]) : 0;

                if (winnerPayoutEl) {
                    if (session.betsSubmitted || totalTickets > 0) {
                        if (winningTickets > 0) {
                            winnerPayoutEl.innerText = `WINNING TICKETS PAY £${dividend.toFixed(2)} EACH`;
                            winnerPayoutEl.style.display = 'block';
                        } else if (totalTickets > 0) {
                            winnerPayoutEl.innerText = `NO WINNING TICKETS - ROLLOVER / CLUB POT!`;
                            winnerPayoutEl.style.display = 'block';
                        } else {
                            winnerPayoutEl.innerText = '';
                            winnerPayoutEl.style.display = 'none';
                        }
                    } else {
                        winnerPayoutEl.innerText = '';
                        winnerPayoutEl.style.display = 'none';
                    }
                }

                const s = session.settings || DEFAULT_TOTE_SETTINGS;
                const tPrice = Number(s.ticketPrice) || 1.00;
                const splitPct = Number(s.prizeSplitPct) || 50;
                const roundStep = Number(s.roundingStep) || 0.50;
                const grossPot = totalTickets * tPrice;
                const initialPrizePool = grossPot * (splitPct / 100);
                const totalPaidOut = winningTickets * dividend;
                const clubRetained = grossPot - totalPaidOut;

                const raceConfig = storedRaces[currentRaceIndex] || (typeof DEFAULT_RACES !== 'undefined' ? DEFAULT_RACES[currentRaceIndex] : null) || { id: `race_${currentRaceIndex + 1}`, name: `Race ${currentRaceIndex + 1}` };

                const historyItem = {
                    raceNumber: (session.history ? session.history.length : 0) + 1,
                    raceId: raceConfig.id || `race_${currentRaceIndex + 1}`,
                    raceName: raceConfig.name || `Race ${currentRaceIndex + 1}`,
                    timestamp: new Date().toISOString(),
                    ticketPrice: tPrice,
                    prizeSplitPct: splitPct,
                    roundingStep: roundStep,
                    ticketsByRacer: Array.isArray(session.currentBets) ? [...session.currentBets] : [0, 0, 0, 0, 0, 0, 0, 0],
                    startTicketsByRacer: Array.isArray(session.currentStartTickets) ? [...session.currentStartTickets] : [1, 1, 1, 1, 1, 1, 1, 1],
                    nextTicketsByRacer: Array.isArray(session.currentNextTickets) ? [...session.currentNextTickets] : [1, 1, 1, 1, 1, 1, 1, 1],
                    overridesByRacer: Array.isArray(session.currentOverrides) ? [...session.currentOverrides] : [false, false, false, false, false, false, false, false],
                    totalTickets: totalTickets,
                    grossPot: grossPot,
                    initialPrizePool: initialPrizePool,
                    winnerId: trueWinner.id,
                    winnerName: trueWinner.name,
                    winningTickets: winningTickets,
                    dividendPerTicket: dividend,
                    totalPaidOut: totalPaidOut,
                    clubRetained: clubRetained
                };

                if (!Array.isArray(session.history)) session.history = [];
                session.history.push(historyItem);
                session.toteState = 'FINISHED';
                saveSessionData(session);
                if (typeof broadcastChannel !== 'undefined') {
                    broadcastChannel.postMessage({ type: 'RACE_FINISHED', payload: session });
                }
            }

            setTimeout(() => { endScreen.classList.remove('hidden'); }, 400);
            fadeOutAudio(sfxRace, 3000);
        }
    }

    if (RiverWorld && RiverWorld.syncDuckWakes) {
        RiverWorld.syncDuckWakes(racers);
    }

    const leadRacer = racers[0];
    if (leadRacer) {
        updateCamera(time, deltaReal, leadRacer);
        updateUI(leadRacer, racers, time);
    }

    if (RiverWorld && RiverWorld.renderReflections) {
        RiverWorld.renderReflections(camera);
    }
    renderer.render(scene, camera);
    if (window.PerfStats) window.PerfStats.frame(renderer);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    applyViewOffset();
    camera.fov = 46;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (RiverWorld && RiverWorld.resizeReflections) RiverWorld.resizeReflections(window.innerWidth, window.innerHeight);
    resizeCanvas();
});

applyViewOffset();
animate();
