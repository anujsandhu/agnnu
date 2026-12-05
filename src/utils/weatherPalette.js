// Each condition has a canvas and an action color for daylight and after dark.
const schemes = {
  clear: { light: ['#fff2d9', '#815014'], dark: ['#15223b', '#f3d299'] },
  cloud: { light: ['#e5eaf0', '#415971'], dark: ['#202937', '#b8d1e8'] },
  rain:  { light: ['#dcece9', '#206258'], dark: ['#142f30', '#91d8c9'] },
  fog:   { light: ['#e7e9df', '#4b6043'], dark: ['#292f29', '#bfd2ad'] },
  snow:  { light: ['#e6f3fa', '#315e82'], dark: ['#1a2d40', '#b1dffa'] },
  storm: { light: ['#eae3f3', '#654586'], dark: ['#292239', '#d6b6fa'] }
};

function mix(a, b, weight) {
  const channels = [1, 3, 5].map(i => {
    const from = parseInt(a.slice(i, i + 2), 16);
    const to = parseInt(b.slice(i, i + 2), 16);
    return Math.round(from + (to - from) * weight).toString(16).padStart(2, '0');
  });
  return '#' + channels.join('');
}

export function weatherPalette(condition, period) {
  const dark = period === 'dark';
  const [canvas, accent] = (schemes[condition] || schemes.clear)[dark ? 'dark' : 'light'];
  const ink = dark ? '#f7f9fd' : '#151a22';
  const card = mix(canvas, '#ffffff', dark ? .045 : .60);
  const well = mix(canvas, accent, dark ? .11 : .06);
  return {
    '--surface-canvas': canvas,
    '--surface-card': card,
    '--surface-card-strong': mix(card, '#ffffff', dark ? .045 : .35),
    '--surface-well': well,
    '--surface-header': mix(canvas, accent, .055),
    '--surface-nav': card,
    '--surface-whisper': 'linear-gradient(155deg, ' + card + ', ' + well + ')',
    '--text-whisper': ink,
    '--text-primary': ink,
    '--text-muted': mix(ink, canvas, .29),
    '--text-subtle': mix(ink, canvas, .32),
    '--border-subtle': mix(canvas, accent, .22),
    '--border-strong': mix(canvas, accent, .44),
    '--accent': accent,
    '--accent-soft': mix(accent, canvas, .12),
    '--accent-tint': mix(canvas, accent, dark ? .14 : .10),
    '--accent-ink': dark ? '#141a20' : '#ffffff',
    '--bubble-in': well,
    '--input-bg': well
  };
}
