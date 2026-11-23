// Low-precision ephemeris for the Sun, Moon and planets (accurate to a few arcminutes, ample for a sky map).
// Planets: JPL "Keplerian Elements for Approximate Positions of the Major Planets" (E. M. Standish), valid 1800–2050.
// Moon: Paul Schlyter's method with the main perturbation terms. Coordinates are precessed to the date.
(function (root) {
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const norm360 = (x) => ((x % 360) + 360) % 360;

  const julianDay = (date) => date.getTime() / 86400000 + 2440587.5;
  const centuries = (jd) => (jd - 2451545.0) / 36525;

  // [a (AU), e, I, L, longitude of perihelion, longitude of node] and their rates per Julian century
  const ELEMENTS = {
    Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
    Venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
    Earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
    Mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
    Jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
    Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
    Uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
    Neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
  };

  function solveKepler(M, e) {
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    return E;
  }

  // Osculating-style mean elements at T (degrees, AU); "Earth" is the Earth–Moon barycentre.
  function elements(name, T) {
    const [el, rate] = ELEMENTS[name];
    const [a, e, I, L, wbar, node] = el.map((v, i) => v + rate[i] * T);
    return { a, e, I, L, wbar, node };
  }

  // Heliocentric ecliptic J2000 coordinates (AU)
  function helio(name, T) {
    const [el, rate] = ELEMENTS[name];
    const [a, e, I, L, wbar, node] = el.map((v, i) => v + rate[i] * T);
    const w = wbar - node;
    const M = norm360(L - wbar) * D2R;
    const E = solveKepler(M, e);
    const xp = a * (Math.cos(E) - e);
    const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(w * D2R), sw = Math.sin(w * D2R);
    const cO = Math.cos(node * D2R), sO = Math.sin(node * D2R);
    const cI = Math.cos(I * D2R), sI = Math.sin(I * D2R);
    return [
      (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      sw * sI * xp + cw * sI * yp,
    ];
  }

  const OBLIQUITY_J2000 = 23.43928 * D2R;
  const eclToEq = ([x, y, z], eps = OBLIQUITY_J2000) => [x, y * Math.cos(eps) - z * Math.sin(eps), y * Math.sin(eps) + z * Math.cos(eps)];
  const toRaDec = ([x, y, z]) => {
    const r = Math.hypot(x, y, z);
    return { ra: norm360(Math.atan2(y, x) * R2D), dec: Math.asin(z / r) * R2D, dist: r };
  };

  // IAU 1976 precession matrix from J2000 to the epoch T (Julian centuries)
  function precessionMatrix(T) {
    const as = D2R / 3600;
    const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as;
    const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as;
    const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as;
    const cz = Math.cos(zeta), sz = Math.sin(zeta), cZ = Math.cos(z), sZ = Math.sin(z), ct = Math.cos(th), st = Math.sin(th);
    return [
      [cz * cZ * ct - sz * sZ, -sz * cZ * ct - cz * sZ, -cZ * st],
      [cz * sZ * ct + sz * cZ, -sz * sZ * ct + cz * cZ, -sZ * st],
      [cz * st, -sz * st, ct],
    ];
  }
  const mul = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
  const mulT = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
  const unit = (ra, dec) => [Math.cos(dec * D2R) * Math.cos(ra * D2R), Math.cos(dec * D2R) * Math.sin(ra * D2R), Math.sin(dec * D2R)];

  // Geocentric equatorial position of a planet, of date
  function planet(name, date) {
    const jd = julianDay(date);
    let T = centuries(jd);
    const earth = helio("Earth", T);
    let p = helio(name, T);
    // correct for light travel time (one iteration is plenty)
    const d0 = Math.hypot(p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]);
    p = helio(name, T - (d0 * 0.0057755183) / 36525);
    const geo = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
    const eq = mul(precessionMatrix(T), eclToEq(geo));
    const out = toRaDec(eq);
    out.sunDist = Math.hypot(...p);
    // phase angle (Sun–planet–Earth), for illuminated fraction
    const cosPhase = (p[0] * geo[0] + p[1] * geo[1] + p[2] * geo[2]) / (out.sunDist * out.dist);
    out.phaseAngle = Math.acos(Math.max(-1, Math.min(1, cosPhase))) * R2D;
    return out;
  }

  function sun(date) {
    const T = centuries(julianDay(date));
    const e = helio("Earth", T);
    return toRaDec(mul(precessionMatrix(T), eclToEq([-e[0], -e[1], -e[2]])));
  }

  // Moon (geocentric; distance in Earth radii), Schlyter's elements with main perturbations
  function moon(date) {
    const jd = julianDay(date);
    const d = jd - 2451543.5;
    const N = norm360(125.1228 - 0.0529538083 * d);
    const i = 5.1454;
    const w = norm360(318.0634 + 0.1643573223 * d);
    const a = 60.2666, e = 0.0549;
    const M = norm360(115.3654 + 13.0649929509 * d);
    const Ms = norm360(356.047 + 0.9856002585 * d);
    const ws = norm360(282.9404 + 4.70935e-5 * d);
    const E = solveKepler(M * D2R, e);
    const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const v = Math.atan2(yv, xv) * R2D;
    let r = Math.hypot(xv, yv);
    const cN = Math.cos(N * D2R), sN = Math.sin(N * D2R), cvw = Math.cos((v + w) * D2R), svw = Math.sin((v + w) * D2R), ci = Math.cos(i * D2R), si = Math.sin(i * D2R);
    const xh = r * (cN * cvw - sN * svw * ci), yh = r * (sN * cvw + cN * svw * ci), zh = r * (svw * si);
    let lon = Math.atan2(yh, xh) * R2D;
    let lat = Math.atan2(zh, Math.hypot(xh, yh)) * R2D;
    const Ls = Ms + ws, Lm = M + w + N, D = Lm - Ls, F = Lm - N;
    const s = (deg) => Math.sin(deg * D2R), c = (deg) => Math.cos(deg * D2R);
    lon += -1.274 * s(M - 2 * D) + 0.658 * s(2 * D) - 0.186 * s(Ms) - 0.059 * s(2 * M - 2 * D) - 0.057 * s(M - 2 * D + Ms)
      + 0.053 * s(M + 2 * D) + 0.046 * s(2 * D - Ms) + 0.041 * s(M - Ms) - 0.035 * s(D) - 0.031 * s(M + Ms)
      - 0.015 * s(2 * F - 2 * D) + 0.011 * s(M - 4 * D);
    lat += -0.173 * s(F - 2 * D) - 0.055 * s(M - F - 2 * D) - 0.046 * s(M + F - 2 * D) + 0.033 * s(F + 2 * D) + 0.017 * s(2 * M + F);
    r += -0.58 * c(M - 2 * D) - 0.46 * c(2 * D);
    // these are ecliptic coordinates of date: convert with the obliquity of date
    const T = centuries(jd);
    const eps = (23.43929111 - 0.0130042 * T) * D2R;
    const vec = eclToEq([Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R)], eps);
    const out = toRaDec(vec);
    out.dist = r;
    // elongation from the Sun gives the phase
    const sn = sun(date);
    const cosElong = Math.sin(out.dec * D2R) * Math.sin(sn.dec * D2R) + Math.cos(out.dec * D2R) * Math.cos(sn.dec * D2R) * Math.cos((out.ra - sn.ra) * D2R);
    const elong = Math.acos(Math.max(-1, Math.min(1, cosElong)));
    out.illum = (1 - Math.cos(elong)) / 2;
    // waxing if the Moon is east of the Sun (ahead in RA, modulo 360)
    out.waxing = norm360(out.ra - sn.ra) < 180;
    return out;
  }

  // Greenwich mean sidereal time (degrees)
  function gmst(date) {
    const jd = julianDay(date);
    const T = centuries(jd);
    return norm360(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000);
  }

  // Equatorial (of date) → horizontal. lst in degrees, lat in degrees. Azimuth from north through east.
  function altAz(ra, dec, lst, lat) {
    const H = (lst - ra) * D2R, d = dec * D2R, p = lat * D2R;
    const sinAlt = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H);
    const alt = Math.asin(sinAlt);
    const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(H));
    return { alt: alt * R2D, az: norm360(az * R2D) };
  }
  function raDecFromAltAz(alt, az, lst, lat) {
    const a = alt * D2R, A = az * D2R, p = lat * D2R;
    const dec = Math.asin(Math.sin(p) * Math.sin(a) + Math.cos(p) * Math.cos(a) * Math.cos(A));
    const H = Math.atan2(-Math.sin(A) * Math.cos(a), Math.cos(p) * Math.sin(a) - Math.sin(p) * Math.cos(a) * Math.cos(A));
    return { ra: norm360(lst - H * R2D), dec: dec * R2D };
  }

  // Standard atmospheric refraction (Bennett), degrees to add to the true altitude
  const refraction = (alt) => (alt < -1.5 ? 0 : 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * D2R) / 60);

  root.Ephem = {
    PLANETS: ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"],
    julianDay, centuries, elements, helio, planet, sun, moon, gmst, altAz, raDecFromAltAz, refraction, precessionMatrix, mul, mulT, unit, toRaDec,
  };
})(typeof window !== "undefined" ? window : globalThis);
