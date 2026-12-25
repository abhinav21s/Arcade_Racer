# Neon Arcade Racer — Final Implementation Prompt
## Underground Illegal Night Racing (Complete Pass)

Update the existing game into a finished **Underground Illegal Night Racing** experience.  
Keep the current high-quality car models and overall tech, but transform theme, systems, physics, and flow as specified below.

---

## 1. Core Identity (Must Feel Different)

**Theme:** Underground illegal street racing at night  
**Tone:** Dark, risky, rebellious, tense  
**Fantasy:** You take illegal jobs, build heat, outrun police, and earn dirty money and reputation

**Unique Selling Point (must be central):**
1. **Heat & Escape system**
2. **Illegal Contract Races**

Normal “just finish first” racing is secondary. Risk, heat, and contracts define the game.

---

## 2. Heat & Escape System (Core Loop)

Implement a full Heat system:

- Heat meter: 0–100, always visible on race HUD
- Heat increases from:
  - Drifting
  - Near-misses
  - Nitro / boost
  - Hitting traffic
  - Aggressive high-speed driving
  - Sidewalk / wrong-way driving
- Heat decays slowly when driving clean
- Thresholds:
  - **40+** → Police begin appearing in the area
  - **70+** → Active chase starts
  - **90+** → Heavy pressure, roadblock risk
- Player outcomes:
  - **Finish race** → Max cash + reputation (high risk if heat is high)
  - **Escape police** (break line of sight, alleys, tunnels) → Keep most rewards
  - **Caught** → Lose large % of earnings + car takes damage
- Caught or heavy crash → temporary performance damage until repaired in hideout

Heat must create constant tension every race.

---

## 3. Illegal Contract Races (Unique Feature)

Replace or expand plain races with **Contracts**:

Example contracts:
- Finish without being caught
- Escape with at least X cash
- Eliminate / overtake a marked rival before a checkpoint
- Drift through police sightlines
- Deliver the car with minimal damage
- Survive high heat for a set time

Each contract shows:
- Objective
- Risk level
- Cash reward
- Reputation reward

Contracts make every run feel like a mission.

---

## 4. Deep Physics & Traction (Critical)

Current handling is too light / generic. Implement real driving depth:

### Traction
- Grip changes with speed (high speed = less lateral grip)
- Wet roads reduce traction significantly
- Separate grip for accel, brake, and cornering

### Weight Transfer
- Nose dives under braking
- Rear squats under acceleration
- Body roll in turns
- Weight shift visibly affects available grip

### Skidding / Sliding
- Loss of traction produces visible slide
- Player can counter-steer to control the skid
- Skid marks on road
- Tire smoke + screech when sliding
- Slide must feel readable and controllable

### Drifting
- Clear initiation → hold → exit
- Good drifts retain more speed
- Neon trails only while actually sliding
- Drift quality affects style score and heat gain

### Feel
- Steering heavier at high speed
- Car planted at low speed, looser at high speed
- Momentum and weight in accel/brake
- Collisions feel physical

### Car Differences
Each car needs distinct handling (drift bias, accel bias, grip bias).

The car must feel alive. Player should clearly feel traction loss and weight transfer.

---

## 5. Atmosphere & World

- All races at night
- Rain / wet roads with strong reflections
- Neon alleys, industrial zones, underpasses, docks, elevated roads
- Environment reacts: water spray, neon flicker, light trails
- Police vehicles look realistic and threatening
- City feels hostile and alive

---

## 6. Hideout (Replace Clean Garage)

Convert garage into an **underground hideout**:
- Dark, industrial, neon-lit
- Car preview (rotate / inspect) stays high quality
- Customization: paint, underglow, trail color, street mods
- Repair station for damage
- Spend Cash on cars and illegal mods
- Locked/unlocked states clearly shown

Cars should look street-modified, not showroom clean.

---

## 7. Progression

**Currencies**
- Cash (dirty money)
- Reputation

**Unlocks**
- Cars
- City routes
- Illegal mods
- Higher-tier contracts

**Illegal Mods (examples)**
- Upgraded Nitro
- Heat Reducer
- Oil Slick
- EMP
- Reinforced Bumper
- Handling packs

Stronger mods generally increase heat generation (risk vs reward).

**Damage**
- Crashes / getting caught reduce performance
- Repair costs cash in hideout

---

## 8. Full Player Flow

1. Cinematic intro (illegal tone)
2. Main menu
3. Hideout → select/customize/repair car
4. Contract + route selection
5. Music selection
6. Controls / settings
7. Race start (tense countdown)
8. Race with deep physics, heat, police, traffic, contract objectives
9. Finish / Escape / Caught resolution
10. Results (cash, rep, heat outcome, damage)
11. Return to hideout

---

## 9. HUD & Feedback

Always show during race:
- Speed
- Position
- Nitro
- **Heat meter**
- Contract objective
- Cash / multiplier
- Mini-map

Strong feedback for:
- Traction loss
- Drift
- Near-miss
- Heat spikes
- Police detection

---

## 10. Audio

- Underground / night electronic soundtrack
- Music select before race
- Engine, tire, drift sounds tied to traction and slide
- Police scanner lines at high heat
- Heat warning sounds
- Rain + city ambience

---

## 11. Visual Quality Rules (Do Not Break)

- Keep realistic, high-quality cars (Asphalt/Forza level)
- No basic geometric / placeholder cars
- Opponents, police, traffic, and environment stay realistic
- Lighting, reflections, and atmosphere stay cinematic

---

## 12. Final Touches (Polish Pass)

- Smooth transitions between all screens
- Clear onboarding of Heat and Contracts (short tutorial or first-run tips)
- Readable Heat danger states (color + audio)
- Satisfying reward feedback on escape / contract complete
- Consistent underground UI language (no clean “sports club” feel)
- Performance pass so frame rate stays stable in rain + traffic + police
- Results screen that tells a story (what you risked, what you kept, damage taken)

---

## 13. Success Criteria

The game is done when:
- It feels like illegal night racing, not a normal circuit racer
- Heat & Escape create real tension every run
- Contracts give a reason to play beyond “finish first”
- Car physics show clear traction, weight transfer, and controllable skids
- Hideout, cash, reputation, damage, and mods form a simple progression loop
- Visuals stay high quality while atmosphere stays dark and rainy

Implement all of the above on top of the current project. Prioritize Heat system, Contract races, and deep physics first, then atmosphere and progression polish.