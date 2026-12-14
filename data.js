// data.js - Quacky Races Shared Data, Rosters & Tote Session State

const APP_INFO = {
    title: "Quacky Races",
    version: "Version 2.0 – British River Regatta Edition",
    description: "Developed for Picket Piece Social Club. A real-time 3D WebGL British village river duck racing simulation powered by Three.js. Features include 8 custom racing ducks, animated faceted river water, British riverside cottages & countryside, live telemetry tracking, and dual-screen tote betting.",
    credits: [
        {
            title: "Low-Poly Wooden Bench",
            url: "https://skfb.ly/orW89",
            author: "nick.3dartist",
            license: "Creative Commons Attribution",
            licenseUrl: "http://creativecommons.org/licenses/by/4.0/"
        },
        {
            title: "Stylized Fish",
            url: "https://skfb.ly/ooUDD",
            author: "Batuhan13",
            license: "Creative Commons Attribution",
            licenseUrl: "http://creativecommons.org/licenses/by/4.0/"
        },
        {
            title: "Low poly Rocks",
            url: "https://skfb.ly/pwJCw",
            author: "Logan S.",
            license: "Creative Commons Attribution",
            licenseUrl: "http://creativecommons.org/licenses/by/4.0/"
        }
    ],
    copyright: `© ${new Date().getFullYear()} Shaun Daubney. All rights reserved.`
};

// Colours for the 8 racing lanes (matching the 8 duck models)
const COLORS = [
    0xF42941, // 0: Red Duck
    0xE9862A, // 1: Orange Duck
    0xF0F136, // 2: Yellow Duck
    0x50C878, // 3: Green Duck
    0x00A8FF, // 4: Blue Duck
    0x9C27B0, // 5: Purple Duck
    0x607D8B, // 6: Grey Duck
    0xF3F5F7  // 7: White Duck
];

const DUCK_TYPES = [
    "Red Duck",
    "Orange Duck",
    "Yellow Duck",
    "Green Duck",
    "Blue Duck",
    "Purple Duck",
    "Grey Duck",
    "White Duck"
];
// Backward-compatible alias
const MONSTER_TYPES = DUCK_TYPES;

const RACER_ASSETS = [
    { id: 0, name: "Red Duck",    file: "models/red-duck.glb" },
    { id: 1, name: "Orange Duck", file: "models/orange-duck.glb" },
    { id: 2, name: "Yellow Duck", file: "models/yellow-duck.glb" },
    { id: 3, name: "Green Duck",  file: "models/green-duck.glb" },
    { id: 4, name: "Blue Duck",   file: "models/blue-duck.glb" },
    { id: 5, name: "Purple Duck", file: "models/purple-duck.glb" },
    { id: 6, name: "Grey Duck",   file: "models/grey-duck.glb" },
    { id: 7, name: "White Duck",  file: "models/white-duck.glb" }
];

const DEFAULT_RACES = [
    {
        id: "race_1",
        name: "Picket Piece Paddle",
        trackCurve: "picket_piece",
        racers: ["Sir Quacks-a-Lot", "Marmalade Waddle", "Sunny Side Up", "Puddle Jumper", "Admiral Nelson", "Plum Pudding", "Earl Grey Feather", "Duchess of Down"]
    },
    {
        id: "race_2",
        name: "River Anton Regatta",
        trackCurve: "river_anton",
        racers: ["Ruby Beak", "Clementine Splash", "Daffodil Dash", "Minty Mallard", "Bluebell Drift", "Lavender Lagoon", "Silver Mist", "Chalky Stream"]
    },
    {
        id: "race_3",
        name: "Locksbridge Lock-Down",
        trackCurve: "locksbridge",
        racers: ["Baron Von Quack", "Tangerine Dream", "Buttercup Flyer", "Emerald Tide", "Captain Indigo", "Heather Feather", "Pewter Paddle", "Snowdrop Swimmer"]
    },
    {
        id: "race_4",
        name: "Walworth Waterside Dash",
        trackCurve: "walworth",
        racers: ["Scarlet Wake", "Jaffa Cake", "Custard Cream", "Clover Leaf", "Oxford Blue", "Damson Plume", "Granite Glide", "Cream Tea"]
    },
    {
        id: "race_5",
        name: "Finkley Mill Stream",
        trackCurve: "finkley",
        racers: ["Crimson Crest", "Apricot Ripple", "Canary Current", "Willow Wader", "Thames Turbo", "Amethyst Wing", "Slate Skimmer", "Swan Song"]
    },
    {
        id: "race_6",
        name: "Harroway Rapids",
        trackCurve: "harroway",
        racers: ["Robin Hood Duck", "Ginger Biscuit", "Lemon Drizzle", "Sherwood Splash", "River Kingfisher", "Mulberry Rush", "Stormy Petrel", "Dover Cliff"]
    },
    {
        id: "race_7",
        name: "Test Valley Splash",
        trackCurve: "test_valley",
        racers: ["Red Admiral", "Satsuma Surge", "Honeycomb Bill", "Hampshire Hop", "Sapphire Surge", "Violet Vortex", "Cobble Runner", "Pearl Diver"]
    },
    {
        id: "race_8",
        name: "Picket Piece Quack Cup",
        trackCurve: "quack_cup",
        racers: ["Picket Rocket", "Seville Speedster", "Gold Medal Duck", "Village Green", "Royal Regatta", "Crown Jewel", "Andover Ace", "Social Club Star"]
    }
];

// ============================================
// SHARED TOTE BETTING & SESSION MANAGEMENT
// ============================================
const SESSION_STORAGE_KEY = 'quackySession_v1';
// Course geometry shared by the projector, track profile and tests. The course was originally 4200 m / 184 s;
// halving the length while halving the target time keeps duck speed (baseSpeed = length / time) identical.
const COURSE_LENGTH_M = 2100;
const COURSE_TARGET_DURATION_S = 92;
const COURSE_BASE_LENGTH_M = 4200; // original length: hazard counts scale by COURSE_LENGTH_M / COURSE_BASE_LENGTH_M

const BROADCAST_CHANNEL_NAME = 'quacky_race_channel';

// ============================================
// SCENE THEMES & WEATHER (plain data: shared by admin + projector, no Three.js)
// ============================================
// To add a theme: write js/themes/<name>-theme.js (see js/themes/theme-manager.js for the
// interface contract), have it call ThemeManager.register(...), then add ONE entry below.
// `factory` is the global the script defines; `script` is loaded by the projector on demand.
const THEME_REGISTRY = [
    { id: 'village', label: 'British Village', script: 'js/themes/village-theme.js', factory: 'VillageTheme' },
    { id: 'egypt', label: 'Ancient Egypt', script: 'js/themes/egypt-theme.js', factory: 'EgyptTheme' },
    { id: 'tokyo', label: 'Tokyo', script: 'js/themes/tokyo-theme.js', factory: 'TokyoTheme' }
];
const DEFAULT_THEME_ID = THEME_REGISTRY[0].id;

// Presets themselves live in js/atmosphere-engine.js; admin only needs ids + labels.
const WEATHER_PRESETS_META = [
    { id: 'sunny',    label: 'Sunny (Midday)' },
    { id: 'sunset',   label: 'Sunset (Golden Hour)' },
    { id: 'stormy',   label: 'Stormy (Rain & Lightning)' },
    { id: 'midnight', label: 'Midnight (Moonlit)' }
];
const DEFAULT_WEATHER_ID = 'sunny';

function isValidThemeId(id) {
    return typeof id === 'string' && THEME_REGISTRY.some(t => t.id === id);
}
function isValidWeatherId(id) {
    return typeof id === 'string' && WEATHER_PRESETS_META.some(w => w.id === id);
}

const DEFAULT_TOTE_SETTINGS = {
    ticketPrice: 1.00,
    prizeSplitPct: 50,
    roundingStep: 0.50,
    startingFloat: 0.00,
    engineVolume: 100,
    impactVolume: 100,
    announcerVolume: 100,
    masterMute: false,
    hazardDensity: 'normal',
    simulationSpeed: 1.0,
    theme: DEFAULT_THEME_ID,
    weather: DEFAULT_WEATHER_ID
};

function ensureCustomSceneryMap(race) {
    if (!race || race.sceneryMap) return false;
    const pool = (typeof RIVER_TRACKS !== 'undefined' && Array.isArray(RIVER_TRACKS) && RIVER_TRACKS.length > 0)
        ? RIVER_TRACKS.map(t => t.id)
        : ['picket_piece', 'river_anton', 'locksbridge', 'walworth', 'finkley', 'harroway', 'test_valley', 'quack_cup'];
    const keyStr = String(race.id || race.name || '');
    let hash = 0;
    for (let i = 0; i < keyStr.length; i++) {
        hash = ((hash << 5) - hash + keyStr.charCodeAt(i)) | 0;
    }
    race.sceneryMap = pool[Math.abs(hash) % pool.length];
    return true;
}

/**
 * Helper to load persistent other settings (audio, hazard density, pace) across sessions
 */
function loadPersistentOtherSettings() {
    try {
        const raw = localStorage.getItem('quacky_other_settings') || localStorage.getItem('quacky_audio_settings');
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                engineVolume: typeof parsed.engineVolume === 'number' ? parsed.engineVolume : 100,
                impactVolume: typeof parsed.impactVolume === 'number' ? parsed.impactVolume : 100,
                announcerVolume: typeof parsed.announcerVolume === 'number' ? parsed.announcerVolume : 100,
                masterMute: Boolean(parsed.masterMute),
                hazardDensity: ['high', 'normal', 'low', 'disabled'].includes(parsed.hazardDensity) ? parsed.hazardDensity : 'normal',
                simulationSpeed: typeof parsed.simulationSpeed === 'number' ? parsed.simulationSpeed : 1.0,
                theme: isValidThemeId(parsed.theme) ? parsed.theme : DEFAULT_THEME_ID,
                weather: isValidWeatherId(parsed.weather) ? parsed.weather : DEFAULT_WEATHER_ID
            };
        }
    } catch (e) {}
    return {
        engineVolume: 100,
        impactVolume: 100,
        announcerVolume: 100,
        masterMute: false,
        hazardDensity: 'normal',
        simulationSpeed: 1.0,
        theme: DEFAULT_THEME_ID,
        weather: DEFAULT_WEATHER_ID
    };
}

const loadPersistentAudioSettings = loadPersistentOtherSettings;

/**
 * Helper to save persistent other settings
 */
function savePersistentOtherSettings(settings) {
    try {
        const payload = {
            engineVolume: typeof settings?.engineVolume === 'number' ? settings.engineVolume : 100,
            impactVolume: typeof settings?.impactVolume === 'number' ? settings.impactVolume : 100,
            announcerVolume: typeof settings?.announcerVolume === 'number' ? settings.announcerVolume : 100,
            masterMute: Boolean(settings?.masterMute),
            hazardDensity: ['high', 'normal', 'low', 'disabled'].includes(settings?.hazardDensity) ? settings.hazardDensity : 'normal',
            simulationSpeed: typeof settings?.simulationSpeed === 'number' ? settings.simulationSpeed : 1.0,
            theme: isValidThemeId(settings?.theme) ? settings.theme : DEFAULT_THEME_ID,
            weather: isValidWeatherId(settings?.weather) ? settings.weather : DEFAULT_WEATHER_ID
        };
        localStorage.setItem('quacky_other_settings', JSON.stringify(payload));
        localStorage.setItem('quacky_audio_settings', JSON.stringify({
            engineVolume: payload.engineVolume,
            impactVolume: payload.impactVolume,
            announcerVolume: payload.announcerVolume,
            masterMute: payload.masterMute
        }));
    } catch (e) {}
}

function savePersistentAudioSettings(engineVolume, impactVolume) {
    const existing = loadPersistentOtherSettings();
    existing.engineVolume = typeof engineVolume === 'number' ? engineVolume : existing.engineVolume;
    existing.impactVolume = typeof impactVolume === 'number' ? impactVolume : existing.impactVolume;
    savePersistentOtherSettings(existing);
}

/**
 * Generate a 6-digit session ID formatted as xxx-xxx (e.g. "482-919")
 */
function generateSessionId() {
    const part1 = Math.floor(100 + Math.random() * 900);
    const part2 = Math.floor(100 + Math.random() * 900);
    return `${part1}-${part2}`;
}

/**
 * Pure calculation helper for tote dividends.
 */
function calculateToteDividends(tickets, settings) {
    const s = settings || DEFAULT_TOTE_SETTINGS;
    const ticketPrice = (typeof s.ticketPrice === 'number' && s.ticketPrice > 0) ? s.ticketPrice : 1.00;
    const prizeSplitPct = (typeof s.prizeSplitPct === 'number' && s.prizeSplitPct >= 0) ? s.prizeSplitPct : 50;
    const roundingStep = (typeof s.roundingStep === 'number' && s.roundingStep >= 0) ? s.roundingStep : 0.50;

    const ticketsArr = Array.isArray(tickets) ? tickets : [0, 0, 0, 0, 0, 0, 0, 0];
    const totalTickets = ticketsArr.reduce((sum, n) => sum + (parseInt(n, 10) || 0), 0);
    const grossPot = totalTickets * ticketPrice;
    const prizePool = grossPot * (prizeSplitPct / 100);

    const dividends = [];
    for (let i = 0; i < 8; i++) {
        const t = parseInt(ticketsArr[i], 10) || 0;
        if (t <= 0 || prizePool <= 0) {
            dividends.push(0);
        } else {
            const rawDividend = prizePool / t;
            let div;
            if (roundingStep > 0) {
                div = Math.floor((rawDividend + 1e-9) / roundingStep) * roundingStep;
            } else {
                div = Math.floor(rawDividend * 100) / 100;
            }
            dividends.push(Math.max(0, div));
        }
    }

    return {
        totalTickets,
        grossPot,
        prizePool,
        dividends
    };
}

/**
 * Load or initialise the active event session state from localStorage ('quackySession_v1').
 */
function loadSessionData() {
    try {
        const raw = localStorage.getItem(SESSION_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.sessionId) {
                if (!Array.isArray(parsed.currentBets) || parsed.currentBets.length !== 8) {
                    parsed.currentBets = [0, 0, 0, 0, 0, 0, 0, 0];
                }
                if (!Array.isArray(parsed.currentStartTickets) || parsed.currentStartTickets.length !== 8) {
                    parsed.currentStartTickets = [1, 1, 1, 1, 1, 1, 1, 1];
                }
                if (!Array.isArray(parsed.currentNextTickets) || parsed.currentNextTickets.length !== 8) {
                    parsed.currentNextTickets = [1, 1, 1, 1, 1, 1, 1, 1];
                }
                if (!Array.isArray(parsed.currentOverrides) || parsed.currentOverrides.length !== 8) {
                    parsed.currentOverrides = [false, false, false, false, false, false, false, false];
                }
                if (!Array.isArray(parsed.currentDividends) || parsed.currentDividends.length !== 8) {
                    parsed.currentDividends = [0, 0, 0, 0, 0, 0, 0, 0];
                }
                if (!Array.isArray(parsed.history)) {
                    parsed.history = [];
                }
                if (!parsed.settings) {
                    parsed.settings = { ...DEFAULT_TOTE_SETTINGS };
                } else {
                    if (typeof parsed.settings.startingFloat !== 'number') {
                        parsed.settings.startingFloat = 0.00;
                    }
                    const persistentOther = loadPersistentOtherSettings();
                    if (typeof parsed.settings.engineVolume !== 'number') {
                        parsed.settings.engineVolume = persistentOther.engineVolume;
                    }
                    if (typeof parsed.settings.impactVolume !== 'number') {
                        parsed.settings.impactVolume = persistentOther.impactVolume;
                    }
                    if (typeof parsed.settings.announcerVolume !== 'number') {
                        parsed.settings.announcerVolume = persistentOther.announcerVolume;
                    }
                    if (typeof parsed.settings.masterMute !== 'boolean') {
                        parsed.settings.masterMute = persistentOther.masterMute;
                    }
                    if (!['high', 'normal', 'low', 'disabled'].includes(parsed.settings.hazardDensity)) {
                        parsed.settings.hazardDensity = persistentOther.hazardDensity;
                    }
                    if (typeof parsed.settings.simulationSpeed !== 'number') {
                        parsed.settings.simulationSpeed = persistentOther.simulationSpeed;
                    }
                    if (!isValidThemeId(parsed.settings.theme)) {
                        parsed.settings.theme = persistentOther.theme;
                    }
                    if (!isValidWeatherId(parsed.settings.weather)) {
                        parsed.settings.weather = persistentOther.weather;
                    }
                }
                return parsed;
            }
        }
    } catch (e) {
        console.warn('Error reading quackySession_v1:', e);
    }

    const persistentOther = loadPersistentOtherSettings();
    const freshSession = {
        sessionId: generateSessionId(),
        currentRaceIndex: 0,
        toteState: "BETTING",
        settings: {
            ...DEFAULT_TOTE_SETTINGS,
            engineVolume: persistentOther.engineVolume,
            impactVolume: persistentOther.impactVolume,
            announcerVolume: persistentOther.announcerVolume,
            masterMute: persistentOther.masterMute,
            hazardDensity: persistentOther.hazardDensity,
            simulationSpeed: persistentOther.simulationSpeed,
            theme: persistentOther.theme,
            weather: persistentOther.weather
        },
        currentBets: [0, 0, 0, 0, 0, 0, 0, 0],
        currentStartTickets: [1, 1, 1, 1, 1, 1, 1, 1],
        currentNextTickets: [1, 1, 1, 1, 1, 1, 1, 1],
        currentOverrides: [false, false, false, false, false, false, false, false],
        currentDividends: [0, 0, 0, 0, 0, 0, 0, 0],
        betsSubmitted: false,
        history: []
    };
    saveSessionData(freshSession);
    return freshSession;
}

function saveSessionData(session) {
    try {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch (e) {
        console.warn('Error saving quackySession_v1:', e);
    }
}

function resetSessionData() {
    const existing = loadSessionData();
    const persistentOther = loadPersistentOtherSettings();
    const preservedSettings = existing?.settings ? { ...existing.settings } : { ...DEFAULT_TOTE_SETTINGS };
    if (typeof preservedSettings.engineVolume !== 'number') {
        preservedSettings.engineVolume = persistentOther.engineVolume;
    }
    if (typeof preservedSettings.impactVolume !== 'number') {
        preservedSettings.impactVolume = persistentOther.impactVolume;
    }
    if (typeof preservedSettings.announcerVolume !== 'number') {
        preservedSettings.announcerVolume = persistentOther.announcerVolume;
    }
    if (typeof preservedSettings.masterMute !== 'boolean') {
        preservedSettings.masterMute = persistentOther.masterMute;
    }
    if (!['high', 'normal', 'low', 'disabled'].includes(preservedSettings.hazardDensity)) {
        preservedSettings.hazardDensity = persistentOther.hazardDensity;
    }
    if (typeof preservedSettings.simulationSpeed !== 'number') {
        preservedSettings.simulationSpeed = persistentOther.simulationSpeed;
    }
    if (!isValidThemeId(preservedSettings.theme)) {
        preservedSettings.theme = persistentOther.theme;
    }
    if (!isValidWeatherId(preservedSettings.weather)) {
        preservedSettings.weather = persistentOther.weather;
    }
    const freshSession = {
        sessionId: generateSessionId(),
        currentRaceIndex: 0,
        toteState: "BETTING",
        settings: preservedSettings,
        currentBets: [0, 0, 0, 0, 0, 0, 0, 0],
        currentStartTickets: [1, 1, 1, 1, 1, 1, 1, 1],
        currentNextTickets: [1, 1, 1, 1, 1, 1, 1, 1],
        currentOverrides: [false, false, false, false, false, false, false, false],
        currentDividends: [0, 0, 0, 0, 0, 0, 0, 0],
        betsSubmitted: false,
        history: []
    };
    saveSessionData(freshSession);
    return freshSession;
}
