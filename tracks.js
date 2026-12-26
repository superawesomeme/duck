// tracks.js - 8 Sunny British River Courses & Analytic Meander Profiles

const RIVER_TRACKS = [
    {
        id: 'picket_piece',
        name: 'Picket Piece Paddle',
        timeLabel: 'SUNNY VILLAGE REGATTA',
        waves: [[56, 1750, 0.0], [16, 760, 0.4]],
        skyTop: 0x1b7be0,
        skyMid: 0x5ab8ff,
        skyHorizon: 0xbde8ff,
        fogColor: 0xaedfff,
        sunColor: 0xfff3d6,
        sunIntensity: 2.95,
        waterShallow: 0x3bd8d8,
        waterDeep: 0x1384b6,
        hillNear: 0x56a82e,
        hillFar: 0x62ab5b,
        accentHex: '#00d4ff'
    },
    {
        id: 'river_anton',
        name: 'River Anton Regatta',
        timeLabel: 'CRISP CHALK STREAM',
        waves: [[66, 2150, 0.7], [18, 920, 0.1]],
        skyTop: 0x1874d8,
        skyMid: 0x62c2ff,
        skyHorizon: 0xc5edff,
        fogColor: 0xb6e6ff,
        sunColor: 0xfff7e2,
        sunIntensity: 3.00,
        waterShallow: 0x45e2d5,
        waterDeep: 0x168ebf,
        hillNear: 0x50a32a,
        hillFar: 0x5ea858,
        accentHex: '#2ee59d'
    },
    {
        id: 'locksbridge',
        name: 'Locksbridge Lock-Down',
        timeLabel: 'MORNING MEANDER',
        waves: [[44, 1320, 0.25], [22, 680, 1.1]],
        skyTop: 0x2080e5,
        skyMid: 0x70c7ff,
        skyHorizon: 0xcff0ff,
        fogColor: 0xc0eaff,
        sunColor: 0xfff5db,
        sunIntensity: 2.85,
        waterShallow: 0x3ed4dc,
        waterDeep: 0x157db2,
        hillNear: 0x5db034,
        hillFar: 0x6ab363,
        accentHex: '#ffd426'
    },
    {
        id: 'walworth',
        name: 'Walworth Waterside Dash',
        timeLabel: 'SWEEPING HAMPSHIRE BENDS',
        waves: [[76, 2500, 0.1], [15, 1050, 1.3]],
        skyTop: 0x1a72d4,
        skyMid: 0x5bb6ff,
        skyHorizon: 0xbfe7ff,
        fogColor: 0xb2e1ff,
        sunColor: 0xfff1d0,
        sunIntensity: 2.95,
        waterShallow: 0x3ad2cf,
        waterDeep: 0x1179ad,
        hillNear: 0x54a52d,
        hillFar: 0x61a858,
        accentHex: '#ff9f1c'
    },
    {
        id: 'finkley',
        name: 'Finkley Mill Stream',
        timeLabel: 'MEADOW MILL CHICANE',
        waves: [[58, 1850, 1.3], [20, 740, 0.0]],
        skyTop: 0x1e83e2,
        skyMid: 0x67c4ff,
        skyHorizon: 0xc4ecff,
        fogColor: 0xb4e3ff,
        sunColor: 0xfff6dd,
        sunIntensity: 3.00,
        waterShallow: 0x47dfd6,
        waterDeep: 0x178ab8,
        hillNear: 0x59ac31,
        hillFar: 0x65ad60,
        accentHex: '#38e8ff'
    },
    {
        id: 'harroway',
        name: 'Harroway Rapids',
        timeLabel: 'FAST COUNTRY S-CURVES',
        waves: [[48, 1450, 0.6], [24, 620, 0.35]],
        skyTop: 0x1770d2,
        skyMid: 0x55b2fc,
        skyHorizon: 0xb8e3ff,
        fogColor: 0xaad9fc,
        sunColor: 0xfff3d4,
        sunIntensity: 2.95,
        waterShallow: 0x3ad7d2,
        waterDeep: 0x127fb3,
        hillNear: 0x51a42c,
        hillFar: 0x5da757,
        accentHex: '#ff4d94'
    },
    {
        id: 'test_valley',
        name: 'Test Valley Splash',
        timeLabel: 'GOLDEN AFTERNOON GLOW',
        waves: [[68, 2050, 2.0], [22, 880, 0.5]],
        skyTop: 0x2574cc,
        skyMid: 0x6cb8f5,
        skyHorizon: 0xffe4bd,
        fogColor: 0xe6e4da,
        sunColor: 0xffdf9e,
        sunIntensity: 3.05,
        waterShallow: 0x46d8ca,
        waterDeep: 0x1a84a8,
        hillNear: 0x64ad32,
        hillFar: 0x7cb55c,
        accentHex: '#ffb703'
    },
    {
        id: 'quack_cup',
        name: 'Picket Piece Quack Cup',
        timeLabel: 'GRAND VILLAGE FINALE',
        waves: [[60, 1650, 1.0], [25, 980, 2.1]],
        skyTop: 0x1878e6,
        skyMid: 0x5dc0ff,
        skyHorizon: 0xc7ebff,
        fogColor: 0xb5e4ff,
        sunColor: 0xfff5d8,
        sunIntensity: 3.00,
        waterShallow: 0x42e0da,
        waterDeep: 0x1482bc,
        hillNear: 0x56aa2e,
        hillFar: 0x63ad5d,
        accentHex: '#ffd426'
    }
];

// Compatibility alias
const SPOOKY_TRACKS = RIVER_TRACKS;

// Quintic entrance/exit envelope keeps the start grid (z in [-40, 180]) and finish straight (z >= COURSE_LENGTH_M - 120) exact with C2 derivatives,
// while sweeping the rear river (z < -40) dramatically off behind the countryside hills and bridges.
function createRiverProfile(track) {
    const trackIdx = Math.max(0, RIVER_TRACKS.indexOf(track));
    const rearDir = (trackIdx % 2 === 0) ? 1 : -1;
    // Finish straight starts 120 m before the line; the 330 m exit blend ends there (was 4080 / 3750 on the 4200 m course)
    const finishStraightZ = ((typeof COURSE_LENGTH_M !== 'undefined') ? COURSE_LENGTH_M : 2100) - 120;
    const exitBlendLen = 330;
    const exitBlendStartZ = finishStraightZ - exitBlendLen;
    return {
        id: track.id,
        name: track.name,
        getPoint(z, out) {
            if (z < -40) {
                const s = -40 - z;
                const L = 740;
                const maxSlope = 1.45;
                let xMag, dxMag, d2xMag;
                if (s <= L) {
                    const u = s / L;
                    const u2 = u * u;
                    const u3 = u2 * u;
                    xMag = L * maxSlope * u3 * u * (2.5 - 3.0 * u + u2);
                    dxMag = maxSlope * u3 * (10.0 - 15.0 * u + 6.0 * u2);
                    d2xMag = (maxSlope / L) * 30.0 * u2 * (1.0 - u) * (1.0 - u);
                } else {
                    xMag = 0.5 * L * maxSlope + maxSlope * (s - L);
                    dxMag = maxSlope;
                    d2xMag = 0;
                }
                const rxPos = rearDir * xMag;
                const slope = -rearDir * dxMag;
                const d2x = rearDir * d2xMag;
                const norm = Math.hypot(slope, 1);
                const heading = Math.atan(slope);
                const curvature = d2x / Math.pow(norm, 3);
                if (out) {
                    out.x = rxPos;
                    out.y = 0;
                    out.z = z;
                    out.dx = slope;
                    out.d2x = d2x;
                    out.heading = heading;
                    out.curvature = curvature;
                    out.tangent.set(slope / norm, 0, 1 / norm);
                    out.right.set(1 / norm, 0, -slope / norm);
                    out.normal.set(-1 / norm, 0, slope / norm);
                    return out;
                }
                return {
                    x: rxPos,
                    y: 0,
                    z,
                    dx: slope,
                    d2x,
                    heading,
                    tangent: new THREE.Vector3(slope / norm, 0, 1 / norm),
                    right: new THREE.Vector3(1 / norm, 0, -slope / norm),
                    normal: new THREE.Vector3(-1 / norm, 0, slope / norm),
                    curvature
                };
            }
            let e = 1, de = 0, dde = 0;
            const edge = z < 520 ? (z - 180) / 340 : (finishStraightZ - z) / exitBlendLen;
            if (z < 520 || z > exitBlendStartZ) {
                const u = Math.max(0, Math.min(1, edge));
                const rate = z < 520 ? 1 / 340 : -1 / exitBlendLen;
                e = u * u * u * (10 + u * (-15 + 6 * u));
                de = 30 * u * u * (1 - u) * (1 - u) * rate;
                dde = 60 * u * (1 - u) * (1 - 2 * u) * rate * rate;
            }
            let x = 0, dx = 0, ddx = 0;
            for (const [amplitude, wavelength, phase] of track.waves) {
                const k = (2 * Math.PI) / wavelength;
                const a = (z - 200) * k + phase;
                x += amplitude * Math.sin(a);
                dx += amplitude * k * Math.cos(a);
                ddx -= amplitude * k * k * Math.sin(a);
            }
            const slope = de * x + e * dx;
            const norm = Math.hypot(slope, 1);
            const curvature = dde * x + 2 * de * dx + e * ddx;
            const heading = Math.atan(slope);
            if (out) {
                out.x = e * x;
                out.y = 0;
                out.z = z;
                out.dx = slope;
                out.d2x = curvature;
                out.heading = heading;
                out.curvature = curvature;
                out.tangent.set(slope / norm, 0, 1 / norm);
                out.right.set(1 / norm, 0, -slope / norm);
                out.normal.set(-1 / norm, 0, slope / norm);
                return out;
            }
            return {
                x: e * x,
                y: 0,
                z,
                dx: slope,
                d2x: curvature,
                heading,
                tangent: new THREE.Vector3(slope / norm, 0, 1 / norm),
                right: new THREE.Vector3(1 / norm, 0, -slope / norm),
                normal: new THREE.Vector3(-1 / norm, 0, slope / norm),
                curvature
            };
        }
    };
}
const createSpookyProfile = createRiverProfile;

function resolveRiverTrack(race) {
    const builtIn = /^race_([1-8])$/.exec((race && race.id) || '');
    if (builtIn) return RIVER_TRACKS[Number(builtIn[1]) - 1];
    let track = RIVER_TRACKS.find(t => t.id === (race && (race.sceneryMap || race.trackCurve)));
    if (!track) {
        if (race && typeof ensureCustomSceneryMap === 'function' && ensureCustomSceneryMap(race)) {
            if (typeof saveRaceData === 'function') saveRaceData();
        }
        track = RIVER_TRACKS.find(t => t.id === (race && (race.sceneryMap || race.trackCurve))) || RIVER_TRACKS[0];
    }
    return track;
}
const resolveSpookyTrack = resolveRiverTrack;

// Render miniature SVG river map once on race selection
function updateCoursePreview(race) {
    const host = document.getElementById('course-preview');
    if (!host) return;
    const track = resolveRiverTrack(race);
    const profile = createRiverProfile(track);
    const points = [];
    const courseLen = (typeof COURSE_LENGTH_M !== 'undefined') ? COURSE_LENGTH_M : 2100;
    for (let i = 0; i <= 84; i++) {
        points.push(`${12 + i * 2.8},${30 - profile.getPoint(i * courseLen / 84).x * 0.22}`);
    }
    const line = points.join(' ');
    const tint = track.accentHex || '#00d4ff';
    host.innerHTML = `<svg viewBox="0 0 260 60" role="img" aria-label="River course from start to finish"><polyline points="${line}" fill="none" stroke="${tint}" stroke-opacity=".22" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${line}" fill="none" stroke="${tint}" stroke-width="3.5" stroke-linecap="round"/><circle cx="12" cy="30" r="4.5" fill="#ffd426" stroke="#081b2e" stroke-width="1.5"/><circle cx="247.2" cy="30" r="4.5" fill="#ffffff" stroke="#081b2e" stroke-width="1.5"/></svg><div><span class="course-eyebrow">${(courseLen / 1000).toFixed(1)} KM • ${track.timeLabel || 'RIVER COURSE'}</span><strong></strong></div>`;
    host.querySelector('strong').textContent = track.name;
}
