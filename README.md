# Neon Arcade Racer

A single-player 3D street racer built with Three.js, TypeScript and Vite. Race three rivals through rainy city streets, dodge traffic and choose between a two-lap finish and an early police escape. Six contracts reward different driving styles.

## Quick start

Use Node.js 22, npm and a WebGL 2 browser with hardware acceleration enabled.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. In **Hideout**, choose the starter Ferrari, open **Routes**, select **Pulse District** and **Clean getaway**, then accept the job. Auto throttle starts on. Brake before bends and stay right to cool down.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Steer | A / D or left / right | Left stick |
| Throttle | W or up | RT |
| Brake | S or down | LT |
| Drift | Space | B |
| Nitro | E | A |
| Toggle escape during pursuit | X | |
| Oil slick / EMP | Q / R | |
| Cycle camera | C | |
| Pause or resume | Esc | |

Touch devices show driving buttons. Disable auto throttle in Controls to coast. Music lets you choose separate hideout and race tracks. Settings includes graphics quality, camera, expert rivals, engine sound and street audio.

## Garage and handling

The eight builds share three 3D bodies. The newest car, **004 Clubsport**, uses the Concept chassis with a factory wing, lower mass and the highest grip in the garage. Figures below are in-game ratings.

| Build | Price | Top speed (km/h) | Mass (kg) | Grip | Drift bias |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ferrari 458 Italia | Free | 325 | 1,485 | 12.6 | 0.44 |
| BMW M4 Competition | $4,500 | 290 | 1,725 | 13.9 | 0.56 |
| Ferrari 458 Apex | $11,500 | 340 | 1,380 | 13.4 | 0.38 |
| BMW M4 Drift Club | $3,400 | 275 | 1,550 | 12.1 | 0.73 |
| BMW M4 Time Attack | $9,400 | 313 | 1,480 | 15.6 | 0.34 |
| Ferrari 458 Midnight GT | $15,800 | 357 | 1,420 | 13.6 | 0.41 |
| Concept 004 | $17,200 | 350 | 1,590 | 14.7 | 0.39 |
| Concept 004 Clubsport | $13,600 | 318 | 1,430 | 16.2 | 0.31 |

Drag to rotate the preview and scroll to zoom. Select paint in Hideout and adjust underglow, trails and wing in Mods. Cash buys cars and repairs. Reputation opens routes, contracts and upgrades. Progress saves locally in the current browser and site.

Wet surfaces, speed, braking and body roll affect available cornering grip. Above 40 km/h, hold Space and turn to start a slide. Ease off the handbrake and counter-steer to recover. Balanced drifts preserve speed and earn extra style. Vehicle length determines contact distance and mass determines how much each car moves on impact.

## Routes and contracts

Pulse District opens immediately. Freight Line requires 125 REP and Blackwater requires 400 REP. Each route has two laps. Choose a job on the Routes screen and watch its progress on the HUD.

| Job | REP required | Objective | Cash bonus | REP bonus |
| --- | ---: | --- | ---: | ---: |
| Clean getaway | 0 | Finish both laps in any position | $700 | 35 |
| Cash courier | 0 | Escape with at least $2,000 before the bonus | $1,600 | 70 |
| Glass cargo | 35 | Finish with 15% damage or less | $2,100 | 95 |
| Interception | 90 | Spin out marked rival Vega before lap two | $3,200 | 130 |
| Sideways | 150 | Slide through three red and blue police gates | $4,000 | 165 |
| Most wanted | 260 | Maintain 90 or more Heat for 20 consecutive seconds | $5,500 | 220 |

For Interception, hit Vega from behind while closing at over 32 km/h. Most wanted starts at 72 Heat. After achieving a timed, gate or rival objective, finish or escape to claim the bonus. Capture and crashes forfeit contract bonuses.

## Heat and police

Drifting, near misses, boost, collisions, sustained high speed, shoulder driving and driving in the left lane increase Heat. Clean driving lowers it slowly. Peak Heat sets the payout multiplier.

| Heat | Police response |
| --- | --- |
| 40 | Patrols enter the area |
| 70 | Active pursuit and boxing attempts |
| 90 | Extra interceptors and roadblocks |

During a pursuit, press **X** to choose escape. Keep moving above 18 km/h and break sight for four seconds using the tunnel, right-side alley or distance. Watch the HUD countdown. With escape off, losing police drops Heat to 29 and the race continues. Police can arrest you after three seconds close by below 58 km/h.

| Outcome | Race pot retained | Effect |
| --- | ---: | --- |
| Finished | 100% | Placement bonus and eligible contract rewards |
| Escaped | 82% | Ends the run early |
| Caught | 16% | Adds 40 damage points |
| Crashed | 28% | Triggered by reaching 100% damage |

Damage reduces acceleration and top speed. Repair in the Hideout or on results for $9 per damage point, rounded up. Damage and paint are tracked per car. Purchased mods apply across the fleet.

## Street mods

| Upgrade | Price | REP required | Effect |
| --- | ---: | ---: | --- |
| Nitro injectors | $1,800 | 0 | Longer boost with higher Heat gain |
| Heat reducer | $2,500 | 0 | Reduces continuous Heat gain by 25% |
| Reinforced bumper | $2,700 | 60 | Halves impact damage |
| Brakes & grip | $3,500 | 90 | Stronger braking and cornering |
| Oil slick | $4,200 | 150 | Press Q above 36 km/h to drop oil behind you. 12-second cooldown |
| EMP pulse | $6,400 | 240 | Press R during pursuit to stun interceptors for three seconds. 18-second cooldown |

## Build and deployment

```sh
npm run build
npm run preview
```

The build type-checks TypeScript and generates a static site in `dist`. For Render, choose Static Site, leave the root directory blank, use `npm ci && npm run build` as the build command and publish `dist`. Use the branch containing the latest game changes. Vite copies models, Draco decoders, textures and audio from `race-assets`. Serve the entire output over HTTP or HTTPS.

## Testing

With Microsoft Edge installed, run the following after `npm ci`.

```sh
npm install --no-save playwright-core
node tests/night-race.mjs
```

Set `BROWSER_CHANNEL` to `chrome` for installed Chrome. The test starts a temporary local server, checks contract rules and race outcomes, simulates all routes and checks the garage, upgrades and saved progress. It closes the browser and server afterward. Use manual playtests to assess audio, steering feel and frame pacing. For slower devices, select Eco in Settings.

## Source guide

| File | Responsibility |
| --- | --- |
| [main.ts](src/main.ts) | Menus, save data, input, race loop, HUD and results |
| [motor.ts](src/motor.ts) | Vehicle roster, model loading, paint and wheels |
| [driving.ts](src/driving.ts) | Traction, AI, suspension motion and collisions |
| [streets.ts](src/streets.ts) | Police, Heat, traffic, upgrades and payouts |
| [contracts.ts](src/contracts.ts) | Objectives, progress and bonus eligibility |
| [circuit.ts](src/circuit.ts) and [city.ts](src/city.ts) | Routes, road geometry and scenery |
| [weather.ts](src/weather.ts) and [soundscape.ts](src/soundscape.ts) | Rain, tire effects and reactive audio |

## Model credits

- [Ferrari 458 Italia by vicent091036](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6), via Three.js.
- [BMW M4 by SRT Performance](race-assets/BMW.md).
- [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, based on Unity Fan’s Concept Car 004. Khronos and 3D Commerce logos belong to Khronos Group.

The car models are used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adaptations include paint, lighting, materials, wheel animation, wing options and police equipment.
