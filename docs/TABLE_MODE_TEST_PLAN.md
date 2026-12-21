# Table Mode live compatibility test plan

Status: **not run in a live Tabletop Simulator session**. This is a test worksheet, not a report of passing results.

## Test build

- Companion: same checkout and branch as the Lua helper.
- Lua protocol: 3.
- TTS: record the exact game version shown by the client.
- Test host: one local TTS instance; connect the touchscreen browser over the trusted LAN.
- Preserve a copy of each Workshop save before testing. Do not edit Workshop scripts for the compatibility tests.

## Gate 0 — connection and recovery

| Test | Procedure | Pass condition |
|---|---|---|
| Helper handshake | Load the protocol-v3 helper and start the companion | Companion reports the helper ready and protocol-compatible |
| Wrong helper version | Load an older helper | Table Mode refuses scene interaction; existing mobile functionality is not silently treated as compatible |
| Host authorization | Open /table without the host QR, then with the QR | First attempt is denied; authorized host can join |
| Server restart | Restart companion while the browser remains open | Old session cannot issue commands; new host QR/session is required |
| Gate close | Disable the scene map during an idle session | Scene inventory is withheld and Lua transform gate is closed |

## Gate 1 — vanilla table, no hidden information

Use a fresh vanilla table with one unlocked Block, one Custom Token, one Custom Tile, one locked Block, and one card.

| Test | Procedure | Pass condition |
|---|---|---|
| Snapshot | Enable map and refresh | Public scene objects appear with plausible X/Z positions and bounds |
| Selection | Tap each marker | Selected GUID and type remain stable; no HTML injection from object labels |
| Move | Move supported pieces one step in each direction | Piece reaches expected target; no duplicate command is issued |
| Rotate | Rotate supported pieces both directions | Yaw changes by 90 degrees modulo 360 |
| Locked object | Select locked Block | Transform controls remain disabled; server and Lua reject forged request |
| Unsupported object | Attempt transform on card/deck/container/zone | Request is rejected without changing the object |
| Stale state | Move a piece in TTS after snapshot, then issue old command | Command is rejected and map refresh is requested |
| Held/hand object | Pick up a piece or place it in a hand, then refresh/forge command | It is absent from the shared map and cannot be transformed |
| Physics | Move a piece into/against another piece | Observe collision, settling, and whether it causes unintended movement |
| Save/reload | Save, reload, and repeat | No persistent Workshop save corruption or unexpected script mutation |

## Gate 2 — unmodified Workshop compatibility

Choose at least two representative Workshop saves: one with ordinary scripted pieces and one with custom snap points or zones. Do not modify their scripts or objects.

| Test | Procedure | Pass condition |
|---|---|---|
| Additive helper | Add the helper without editing game content | Existing game loads and its original scripts remain unchanged |
| Scripted pickup/drop | Use native TTS mouse input to pick up and drop pieces before and after enabling Table Mode | Existing callbacks and game rules continue to behave normally |
| Snap behavior | Use the game's normal snap points, then compare with a Table Mode transform | Any behavioral difference is recorded; Table Mode transform is not assumed equivalent to player drop |
| Zone behavior | Move pieces into/out of scripted zones | Existing zone callbacks and game state remain correct |
| Event-heavy game | Exercise scripted buttons, counters, states, and containers | No helper errors, missed game actions, or unexpected state changes |
| Existing mobile UI | Use per-color phone hand actions during the test | Private hand contents and actions remain isolated and functional |

A transform accepted by `setPositionSmooth` or `setRotationSmooth` is **not** proof that TTS fired the same player-pickup/player-drop callbacks as native interaction. If a game relies on those callbacks for rules or snapping, record the transform path as incompatible for that interaction.

## Gate 3 — hidden information (negative test)

Use a game that relies on Fog of War, hidden zones, `setHiddenFrom`, or `setInvisibleTo`.

- Keep the shared scene map disabled.
- Confirm no scene-object inventory is emitted to the browser.
- Do not enable the map as a workaround for missing visibility metadata.
- Record whether the game exposes any safe, explicit per-player public representation through its own supported UI.

The current map is a host-level object inventory, not a per-player visibility-filtered view. Passing the negative test means the disabled gate withholds data; it does not mean hidden-information support exists.

## Results record

For each run, record:

- Date and exact TTS version.
- Workshop save name and Steam Workshop ID (if applicable).
- Whether the helper was added without changing existing game content.
- Test rows passed, failed, or not attempted.
- TTS Lua console errors and companion logs.
- Whether native pickup/drop behavior differed from Table Mode transforms.
- Any object types or game-specific scripts that caused incompatibility.

## Release criteria for the first practical prototype

Do not call the prototype Workshop-compatible until:

1. Gate 0 passes.
2. Gate 1 passes on a vanilla table, including collision and save/reload checks.
3. Gate 2 passes on at least two unmodified scripted Workshop saves, or limitations are explicitly narrowed to the tested subset.
4. Gate 3 confirms that disabled mode withholds scene inventory.
5. Existing player-private hand interfaces remain functional throughout.

Native physics dragging and simultaneous multitouch are separate future milestones; they are not prerequisites for this constrained discrete-transform proof of concept.
