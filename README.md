# Clutcher Third Person

A third-person camera mod for the Clutcher browser game. It adds a body for your own player, with movement,
weapon and attack animations, a crosshair that stays accurate at any camera height or distance, a custom `.glb`
agent loader and a settings panel that docks beside an existing in-game menu.

> **Status:** experimental. Developed and tested in offline bot matches. Online behavior is untested beyond that.
> Not affiliated with the game or its developers. Use at your own risk.

## Features

- Third-person camera with adjustable distance and height.
- Your own animated body, using the game's own agent model, driven by your movement, crouch, shots, reloads and
  knife swings or stabs.
- Held weapons: guns pick their carry class from what bots hold, and the knife model follows your equipped knife
  or a picker.
- **Exact crosshair:** every frame the camera aims at the point your real shot would hit, found with the game's own
  `physics.raycast`, so the crosshair matches impacts at any height or distance.
- **Custom agents:** upload a rigged `.glb`. It is stored in IndexedDB and reloaded next time.
- Rebindable toggle key; settings are saved in `localStorage`.
- Panel that docks beside a host menu (`#pp-root`), copying its theme. `\` shows the panel on its own.
- Offline by default. An opt-in checkbox allows online use for servers where cheats are explicitly permitted (HvH).

## Install

**Userscript (Tampermonkey or similar)**
1. Create a new userscript and paste `third-person.user.js`.
2. Edit the `@match` line if your game URL differs.

**Console**
1. Open the game, start a match with at least one bot (or open the agent preview).
2. Paste the contents of `third-person.user.js` into the browser console.

**Loader** (replace the placeholders with your own repo path)
```js
fetch("https://raw.githubusercontent.com/<user>/<repo>/main/third-person.user.js").then(r => r.text()).then(t => (0, eval)(t));
```

## Controls

| Input | Action |
|---|---|
| `V` (rebindable) | Toggle third person |
| `[` / `]` | Camera distance |
| `\` | Show the panel on its own |
| Left click | Shoot or knife swing |
| Right click (knife) | Stab |

## Settings

| Setting | Meaning |
|---|---|
| Distance / Height | Camera offset. Height `0` keeps the camera on your aim line. |
| Exact crosshair | Aim the camera at the real hit point each frame. |
| Fallback aim distance | Used when exact crosshair is off or the ray hits nothing. |
| Body height fix | Raises or lowers the body. |
| Agent model | Auto, team model (T/CT) or an uploaded custom `.glb`. |
| Knife model | Auto (equipped knife) or a specific knife. |
| Allow online | Lets third person run in online matches. Off by default. |

## Custom agents

- Upload a rigged `.glb` that contains animation clips.
- Clip names are matched by pattern: `idle|stand`, `walk`, `run|sprint|jog`, `crouch|sneak`, `shoot|fire`,
  `reload`, `swing|slash|attack|punch|stab`. Without an idle clip the first clip is used.
- The model is scaled to about 1.8 m. Use the scale slider and the flip checkbox to adjust.
- Custom agents do not hold a weapon yet.
- Loading uses three.js and `GLTFLoader` from `esm.sh` at runtime. If the page blocks that, the script falls back
  to the default agent.

## Online use

Third person lets you see around corners and over walls, so it is **blocked in online matches by default**. The
`Allow online` checkbox exists for HvH ("hack vs hack") servers where cheats are expected. Do not enable it on
regular or ranked servers. You are responsible for following each server's rules.

## Compatibility

- Hooks `renderer.render` once per renderer and does not re-wrap other scripts' wrappers.
- Keep any other script's own third-person option **off**; two cameras will fight.
- The panel follows `#pp-root` (the host menu) and uses its theme variables.

## Troubleshooting

- **Panel does not show when the menu opens:** run `tp2.debugDock()` with the menu open and open an issue with the
  output. `\` always shows the panel on its own.
- **No body or camera change:** run `tp2.on` in the console to check the toggle, and look for `[tp]` lines.
- **Guns look stiff or a part is on the ground:** run `tp2.debug` is not included; open an issue with the weapon
  name and a screenshot.
- **Crosshair off:** set Height to `0`, or make sure Exact crosshair is ticked.

## Development notes

The script depends on internals of the game at the time of writing (`window.game`, the agent class and its
`setWeapon`/`draw`/`shoot`/`knifeAttack` methods, `physics.raycast`). A game update can break it.

## License

MIT. See `LICENSE`.
