export const routes = [
  { name: 'Miami Bay', km: 2, bends: [0,1,0,-1.4,0,1.6,-1,0], span: 74, hill: .35, sky: 0x992388, sun: 0xff4677, edge: 0xff289a },
  { name: 'Glacier Pass', km: 3, bends: [0,-2,1.8,-1,0,2.2,1,-2,0], span: 58, hill: 1.6, sky: 0x1568ac, sun: 0x59cbff, edge: 0x67faff },
  { name: 'Ember Ridge', km: 4, bends: [0,2.4,0,-2.5,2,-2.3,0,1.8,-1], span: 48, hill: 1, sky: 0xd34432, sun: 0xff8040, edge: 0xff932e },
];
export const settings = {
  track: 0, sprint: true, auto: true, far: false, expert: false, music: true, effects: true,
  ...JSON.parse(localStorage.getItem('nightshift-options') || '{}')
};
export function route() {
  return routes[settings.track] ?? routes[0];
}

export const soundtrack = new Audio('/night.wav');
soundtrack.loop = true;
soundtrack.volume = .32;
export function playMusic() {
  if (settings.music) soundtrack.play().catch(() => {});
  else soundtrack.pause();
}

export function options(panel: HTMLElement) {
  const toggles = {
    auto: ['Throttle','Manual','Auto'], far: ['Camera','Chase','Wide'],
    expert: ['Traffic','Normal','Heavy'], music: ['Music','Off','On'], effects: ['Effects','Off','On']
  };
  for (const key of Object.keys(toggles) as (keyof typeof toggles)[]) {
    const button = document.createElement('button');
    const [title,off,on] = toggles[key];
    const refresh = () => button.textContent = title + ' · ' + (settings[key] ? on : off);
    button.onclick = () => {
      settings[key] = !settings[key];
      refresh();
      if (key === 'music' && !panel.closest('.paused')) playMusic();
      saveOptions();
    };
    refresh();
    panel.append(button);
  }
}
export function saveOptions() {
  localStorage.setItem('nightshift-options', JSON.stringify(settings));
}
