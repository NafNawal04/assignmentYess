/* Pip — the AssignmentYess mascot, drawn as inline SVG so every pose is crisp and animatable. */
(function () {
  const INK = '#141414', RED = '#F03B34', LIGHT = '#E1E2E5', DARK = '#B1302B';

  const ARMS = {
    idle:      { l: 'M56 160 L40 200', r: 'M144 160 L160 200' },
    hello:     { l: 'M56 160 L40 200', r: 'M144 158 L178 112', wave: true },
    celebrate: { l: 'M56 158 L22 114', r: 'M144 158 L178 114' },
    oops:      { l: 'M56 160 L28 142', r: 'M144 160 L172 142' },
    thinking:  { l: 'M56 160 L40 200', r: 'M146 170 L118 140', front: true },
    pointing:  { l: 'M56 160 L40 200', r: 'M144 166 L198 166' },
    love:      { l: 'M56 160 L86 180', r: 'M144 160 L114 180', front: true },
    sleeping:  { l: 'M56 162 L44 204', r: 'M144 162 L156 204' },
  };

  const EYES = {
    normal: `<g class="pip-eyes"><g class="pip-pupils">
      <circle cx="80" cy="86" r="10" fill="${INK}"/><circle cx="120" cy="86" r="10" fill="${INK}"/>
      <circle cx="83.5" cy="82.5" r="3.4" fill="#fff"/><circle cx="123.5" cy="82.5" r="3.4" fill="#fff"/></g></g>`,
    up: `<g class="pip-eyes"><g class="pip-pupils">
      <circle cx="80" cy="84" r="10" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="120" cy="84" r="10" fill="#fff" stroke="${INK}" stroke-width="4"/>
      <circle cx="82" cy="80" r="5" fill="${INK}"/><circle cx="122" cy="80" r="5" fill="${INK}"/></g></g>`,
    happy: `<g class="pip-eyes" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round">
      <path d="M70 90 Q80 78 90 90"/><path d="M110 90 Q120 78 130 90"/></g>`,
    closed: `<g fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round">
      <path d="M70 86 Q80 94 90 86"/><path d="M110 86 Q120 94 130 86"/></g>`,
    worried: `<g class="pip-eyes"><g class="pip-pupils">
      <circle cx="80" cy="88" r="8" fill="${INK}"/><circle cx="120" cy="88" r="8" fill="${INK}"/>
      <circle cx="82.5" cy="85.5" r="2.6" fill="#fff"/><circle cx="122.5" cy="85.5" r="2.6" fill="#fff"/></g>
      <g stroke="${INK}" stroke-width="4.5" stroke-linecap="round"><path d="M70 72 L88 76"/><path d="M130 72 L112 76"/></g></g>`,
  };

  const MOUTH = {
    smile:  `<path d="M88 104 Q100 115 112 104" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
    open:   `<path d="M87 102 Q100 122 113 102 Z" fill="${INK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M94 111 Q100 116 106 111" fill="${RED}"/>`,
    o:      `<ellipse cx="100" cy="108" rx="4.5" ry="5.5" fill="${INK}"/>`,
    wobble: `<path d="M86 109 Q93 103 100 109 Q107 115 114 109" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`,
    flat:   `<path d="M93 107 L107 107" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`,
  };

  const POSES = {
    idle:      { eyes: 'normal', mouth: 'smile' },
    hello:     { eyes: 'happy', mouth: 'open' },
    thinking:  { eyes: 'up', mouth: 'o' },
    celebrate: { eyes: 'happy', mouth: 'open', extra: 'sparkles' },
    oops:      { eyes: 'worried', mouth: 'wobble', extra: 'sweat' },
    sleeping:  { eyes: 'closed', mouth: 'flat', extra: 'zzz', tilt: -8 },
    pointing:  { eyes: 'normal', mouth: 'open' },
    love:      { eyes: 'happy', mouth: 'smile', extra: 'heart' },
  };
  // friendly aliases for UI states
  const ALIAS = { done: 'celebrate', success: 'celebrate', wait: 'thinking', loading: 'thinking', error: 'oops', info: 'pointing', tip: 'pointing', thanks: 'love', empty: 'sleeping' };

  function arm(d, cls) {
    return `<g class="${cls}"><path d="${d}" stroke="${INK}" stroke-width="22" stroke-linecap="round" fill="none"/>
      <path d="${d}" stroke="${RED}" stroke-width="11" stroke-linecap="round" fill="none"/></g>`;
  }

  function extras(kind) {
    if (kind === 'sweat') return `<path class="pip-sweat" d="M156 52 Q162 62 162 67 A6 6 0 1 1 150 67 Q150 62 156 52 Z" fill="#7cc4f5" stroke="${INK}" stroke-width="3"/>`;
    if (kind === 'heart') return `<path class="pip-heart" d="M100 194 C78 180 74 166 84 160 C91 156 97 160 100 165 C103 160 109 156 116 160 C126 166 122 180 100 194 Z" fill="${RED}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
    if (kind === 'zzz') return `<g class="pip-zzz" fill="${INK}" font-family="Fredoka, sans-serif" font-weight="700"><text x="158" y="44" font-size="22">z</text><text x="174" y="26" font-size="16">z</text><text x="186" y="12" font-size="12">z</text></g>`;
    if (kind === 'sparkles') return `<g class="pip-sparkles" fill="${RED}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">
      <path d="M18 70 l4 -10 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 Z"/><path d="M176 60 l3 -8 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 Z"/><path d="M186 140 l2.5 -6 l2.5 6 l6 2.5 l-6 2.5 l-2.5 6 l-2.5 -6 l-6 -2.5 Z" fill="#fff"/></g>`;
    return '';
  }

  function svg(pose = 'idle', opts = {}) {
    pose = ALIAS[pose] || pose;
    const p = POSES[pose] || POSES.idle;
    const a = ARMS[pose] || ARMS.idle;
    const label = opts.label || `Pip the robot, ${pose}`;
    const leftArm = arm(a.l, 'pip-arm pip-arm--l');
    const rightArm = arm(a.r, 'pip-arm pip-arm--r' + (a.wave ? ' pip-wave' : ''));
    const body = `
      <rect x="88" y="126" width="24" height="18" rx="4" fill="${LIGHT}" stroke="${INK}" stroke-width="6"/>
      <path d="M62 140 H138 Q153 140 155 155 L161 197 Q163 213 147 213 H53 Q37 213 39 197 L45 155 Q47 140 62 140 Z" fill="${RED}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M58 150 Q60 146 66 146" stroke="${DARK}" stroke-width="0" fill="none"/>
      <rect x="66" y="154" width="68" height="46" rx="13" fill="${LIGHT}" stroke="${INK}" stroke-width="6.5"/>`;
    const head = `
      <g class="pip-head" ${p.tilt ? `transform="rotate(${p.tilt} 100 90)"` : ''}>
        <g class="pip-antennae" stroke="${INK}" stroke-width="6" stroke-linecap="round" fill="none">
          <path d="M82 50 L70 22"/><path d="M118 50 L130 22"/>
        </g>
        <circle class="pip-bulb" cx="68" cy="17" r="8.5" fill="#fff" stroke="${INK}" stroke-width="5.5"/>
        <circle class="pip-bulb" cx="132" cy="17" r="8.5" fill="#fff" stroke="${INK}" stroke-width="5.5"/>
        <rect x="31" y="70" width="18" height="38" rx="8" fill="${LIGHT}" stroke="${INK}" stroke-width="6"/>
        <rect x="151" y="70" width="18" height="38" rx="8" fill="${LIGHT}" stroke="${INK}" stroke-width="6"/>
        <rect x="44" y="44" width="112" height="86" rx="24" fill="${LIGHT}" stroke="${INK}" stroke-width="7"/>
        <circle cx="62" cy="104" r="8" fill="${RED}"/><circle cx="138" cy="104" r="8" fill="${RED}"/>
        ${EYES[p.eyes]}
        ${MOUTH[p.mouth]}
      </g>`;
    return `<svg class="pip pip--${pose}" viewBox="-4 -4 208 224" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">
      ${a.front ? '' : leftArm + rightArm}
      ${body}
      ${a.front ? leftArm + rightArm : ''}
      ${head}
      ${extras(p.extra)}
    </svg>`;
  }

  function mount(root = document) {
    root.querySelectorAll('[data-pip]').forEach(el => { el.innerHTML = svg(el.dataset.pip, { label: el.dataset.label }); });
  }

  window.Pip = { svg, mount, poses: Object.keys(POSES) };
})();
