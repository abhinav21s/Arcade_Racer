import { options, settings, route, routes, saveOptions, playMusic } from '../race';
import Phaser from 'phaser';
import { SCENE, CAR_SKINS } from '../constants';
import { getHighScores, getUnlockedSkins, getSelectedSkin, setSelectedSkin } from '../utils/SaveData';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super(SCENE.MENU);
  }

  create() {
    const unlocked = getUnlockedSkins();
    let index = Math.max(0, CAR_SKINS.findIndex(car => car.id === getSelectedSkin() && unlocked.includes(car.id)));
    const menu = document.createElement('main');
    menu.id = 'garage';
    menu.innerHTML = `
      <header><strong><i>///</i> NIGHTSHIFT</strong><span>BEST SCORE &nbsp; <b>${(getHighScores()[0]?.score ?? 0).toLocaleString()}</b></span></header>
      <section>
        <small><button id="mode"></button> <button id="route"></button> <button id="prefs">OPTIONS</button></small>
        <h1>NEON<br><em>RACER</em></h1>
        <button id="launch">START RACE <span>❯❯</span></button>
        <div id="select"><button aria-label="Previous car">‹</button><output></output><button aria-label="Next car">›</button></div>
      </section>
      <footer>WASD / ↑ ← ↓ → &nbsp; DRIVE　 SPACE &nbsp; DRIFT　 E &nbsp; NITRO　 ESC &nbsp; PAUSE</footer>`;
    document.querySelector('#phaser-container')!.append(menu);
    const launch = menu.querySelector<HTMLButtonElement>('#launch')!;
    const mode = menu.querySelector<HTMLButtonElement>('#mode')!;
    const track = menu.querySelector<HTMLButtonElement>('#route')!;
    const render = () => {
      mode.textContent = settings.sprint ? 'Sprint ▾' : 'Endless ▾';
      track.textContent = route().name + (settings.sprint ? ' · ' + route().km + ' km' : '') + ' ›';
      saveOptions();
    };
    mode.onclick = () => { settings.sprint = !settings.sprint; render(); };
    track.onclick = () => { settings.track = (settings.track + 1) % routes.length; render(); };
    render();
    const dialog = document.createElement('dialog');
    dialog.className = 'panel';
    dialog.innerHTML = '<h2>Options</h2>';
    options(dialog);
    const close = document.createElement('button');
    close.textContent = 'Done';
    close.onclick = () => dialog.close();
    dialog.append(close);
    menu.append(dialog);
    menu.querySelector<HTMLButtonElement>('#prefs')!.onclick = () => dialog.showModal();
    const show = (step: number) => {
      index = Phaser.Math.Wrap(index + step, 0, CAR_SKINS.length);
      const car = CAR_SKINS[index];
      launch.disabled = !unlocked.includes(car.id);
      menu.querySelector('output')!.textContent = car.name + '  /  ' +
        (launch.disabled ? car.unlockScore.toLocaleString() + ' PTS' : car.topSpeedKph + ' KM/H · ' + ['GT','4×4','SPORT','SUV','F1'][index]);
    };
    show(0);
    menu.querySelectorAll('#select button').forEach((button, i) => {
      button.addEventListener('click', () => show(i ? 1 : -1));
    });
    launch.onclick = () => {
      if (launch.disabled) return;
      launch.disabled = true;
      const skinId = CAR_SKINS[index].id;
      playMusic();
      setSelectedSkin(skinId);
      this.scene.start(SCENE.GAME, { skinId });
    };
    const keyboard = this.input.keyboard!;
    const handle = (event: KeyboardEvent) => {
      if (dialog.open || event.repeat) return;
      if (event.code === 'ArrowLeft') show(-1);
      if (event.code === 'ArrowRight') show(1);
      if (['Enter','Space'].includes(event.code)) launch.click();
    };
    keyboard.on('keydown', handle);
    this.events.once('shutdown', () => {
      keyboard.off('keydown', handle);
      menu.remove();
    });
  }
}
