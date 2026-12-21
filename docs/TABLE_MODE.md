# Table Mode prototype

Table Mode is an experimental touchscreen-first control surface served by the existing TTS Mobile Helper companion at `/table`. It keeps TTS as the renderer, physics engine, Workshop loader, save format, and Lua runtime.

## Current proof of concept

- Responsive shared-screen UI with large touch targets.
- The overhead preset uses `Player[color].setCameraMode("TopDown")`; the four angled presets use `Player[color].lookAt(...)`.
- Top-down scene map built from a Lua snapshot of table objects; it is currently a host-level view, not a per-player visibility-filtered view.
- Discrete one-unit X/Z moves and 90-degree yaw rotations for unlocked, stationary Blocks, Custom Tokens, and Custom Tiles. These are smooth-transform commands, not native physics dragging.
- Object snapshot includes GUID, display-safe label, type, X/Z position, yaw, bounds footprint, lock state, and whether a smooth transform is already in progress.
- Objects in player hands and actively held by a player are filtered out before the snapshot is sent; face-down cards receive a generic label. Fog of War, hidden zones, and arbitrary per-player invisible hiders are not filtered.
- Object snapshots are sent after initial sync and after pick-up/drop, spawn/destroy, rotate, state, zone, and container events; actively held objects and private hand objects are omitted. The UI can request a manual refresh.
- The existing phone-based player interface remains separate and continues to own private hand display and hand actions.

## Run

1. Use the matching Python companion server and `helper_object_mobile_actions.lua` from this branch. The helper protocol is version 3; older helper builds are rejected with a version mismatch rather than silently ignoring transform commands.
2. Start TTS and additively load a helper object containing the matching protocol-v3 script from this branch. The existing Workshop item may be older; replace its helper script or paste this checkout's script into a scripted helper object.
3. Start the Python companion server on the TTS PC.
4. Scan the **Table Mode (Host Surface)** QR code printed in the companion console. The token is generated for that server process, exchanged for an HttpOnly cookie, and changes on restart. Do not distribute it outside the trusted play group.
5. Choose a player camera. The scene map and transform controls remain disabled until the host explicitly enables the map; use Refresh map only after enabling it.

The four angled camera presets currently center on world origin. The TopDown preset uses the native camera mode. The labels North/East/South/West are provisional world-axis labels and need visual confirmation in TTS. The scene map is a 2D X/Z projection, not a live 3D render; movement is limited to the guarded discrete controls described below.

## Architecture and compatibility

- **TTS engine:** remains authoritative for object identity, transforms, physics, collisions, scripts, and rendering.
- **Network boundary:** the companion's LAN connection serves browser interfaces to the host PC; it does not create LAN multiplayer for TTS itself. The TTS session remains one local hot-seat instance or uses TTS's normal Steam peer-to-peer multiplayer.
- **Lua helper:** uses documented `getAllObjects()`, `Object.getGUID()`, `getPosition()`, `getRotation()`, `getBounds()`, and `Player.getHandObjects()` APIs to collect a sanitized scene snapshot. It uses TTS object events to refresh the snapshot.
- **Python companion:** validates loopback-only Lua updates, bounds the snapshot size and field ranges, stores the host-level scene snapshot, and emits it only to a Table Mode session authorized by the startup token cookie. The scene inventory is withheld server-side until the host enables the map.
- **Touchscreen UI:** renders a 2D map, camera controls, and guarded discrete transforms; it does not inject mouse events or simulate native TTS dragging.
- **Private player interfaces:** player hands remain on the existing per-color mobile UI. Hand-object GUIDs are removed from the shared scene snapshot, and face-down cards are labelled generically.
- **Workshop compatibility:** the helper is additive; no existing Workshop object or script is modified. Compatibility still needs live testing because some games use custom hand logic, unusual objects, fog-of-war, or large scripted tables.

## Verified API facts

- The External Editor API is a localhost TCP protocol. TTS listens on port 39999; an editor sends a JSON message with `messageID: 2` and a table-valued `customMessage`, which TTS forwards to the loaded game's `onExternalMessage(data)` handler. This direction is distinct from Lua's `sendExternalMessage()`, which sends a custom message from TTS back to the attached editor on message ID 4.
- `Player.setCameraMode("TopDown")` selects TTS's native TopDown camera mode. `Player.lookAt(parameters)` accepts a center position, pitch, yaw, and distance, and forces third-person camera mode.
- TTS's Lua implementation is based on Lua 5.2. CI runs `luac5.2 -p` against the helper for syntax validation; this does not execute TTS API calls or prove runtime compatibility.
- `getAllObjects()` returns the game's objects except hand zones; `getObjects()` includes hand zones.
- Object APIs expose world position, rotation, and bounds suitable for a 2D scene projection. Player APIs expose both hand objects and objects currently being held, allowing the helper to omit them from the shared map.
- The TTS custom UI attributes API supports `onClick`, `onMouseDown`, `onMouseUp`, `onBeginDrag`, `onDrag`, and `onEndDrag`; click-button values include `1` for single touch, `2` for double touch, and `3` for triple touch. This applies to custom UI elements, not arbitrary 3D world objects. `Player.getPointerPosition()` and `getHoverObject()` expose pointer state, while `onObjectPickUp`/`onObjectDrop` are notifications of native interactions rather than APIs to initiate them.
- Current official v14.2 patch notes (October 2, 2026) document the Unity 6.3 engine update and hotseat overhaul, but do not describe a general multi-contact world-input API. The scripting API exposes pointer queries, custom-UI touch events, object lifecycle/input callbacks, and transforms; it does not document a way for an external browser to synthesize a native world-object pickup or create multiple independent pointers. This is an API-surface finding, not proof that every device's OS-level touch emulation fails.

## What does not require a TTS engine modification

- Companion web UI, LAN communication, camera presets, object snapshots, filtering private hand objects, tap-to-select, and selected-object commands that call supported Lua transforms.
- TTS custom UI elements can receive single-touch clicks and drag callbacks without changing the engine, if a game UI surface is appropriate. The separate browser UI remains the better shared-screen surface for this prototype.

## What likely requires engine-level input support (or a separate input bridge)

- Reliable multi-contact tracking inside the native TTS 3D viewport.
- Two-finger gestures that control the native camera while another finger manipulates a world object.
- Native physics grabbing, hover, context menus, and drag/drop from the browser's touch surface. Lua can call transform methods and observe native pickup/drop events, but the reviewed API has no documented call that starts a native player grab.
- Per-player simultaneous native object grabs with correct ownership and collision behavior. A single-pointer OS input bridge may be worth testing separately, but it would not establish true multi-touch.

Public TTS feedback includes a touchscreen feature request for pinch zoom, two-finger rotation, tap context menus, and long-press dragging, plus a separate archived report of single-touch/offset problems. These reports are evidence of longstanding friction, not a definitive statement about every current device or build.

## Compatibility test matrix

Run the same helper against an unmodified vanilla table and unmodified Workshop saves:

1. Vanilla table with dice, blocks, cards, decks, and tokens.
2. Scripted Workshop game with custom object buttons and snap points.
3. Game with hidden/face-down cards and private player hands.
4. Game with bags/decks, custom models, and a large object count.
5. Game with custom hand zones, fog-of-war, hidden zones, and scripted object movement. Treat this as a negative privacy test until visibility filtering exists.

For each, verify initial snapshot, object spawn/drop/rotate/destroy refresh, no private hand leakage, map accuracy, camera targeting for seated and spectator colors, and that existing Workshop scripts and mobile hand actions still work. Add a scripted case that relies on `onObjectPickUp`/`onObjectDrop` and confirm that the transform controls do not silently substitute for native player interaction.

## Guarded transform proof of concept

The current branch adds discrete one-unit X/Z moves and 90-degree yaw rotations for a deliberately narrow allowlist: built-in Blocks, Custom Tokens, and Custom Tiles. The browser does not submit arbitrary coordinates or Lua code; it submits a GUID, a fixed direction, and the transform values from the last scene snapshot.

The Python companion requires the authorized Table Mode host session, an enabled scene map, an unlocked/stationary object in the current snapshot, and a matching expected transform. It creates a one-use action ID and forwards the fixed command through the External Editor API. Lua independently checks its interaction gate, object GUID, type allowlist, lock state, quantity (to reject stacks/containers), private hands/held objects, smooth-moving state, and current position/yaw before calling `setPositionSmooth` or `setRotationSmooth`. Lua posts an explicit acknowledgement to `/table_transform_result`; the companion correlates it with the pending browser request. The object scan is refreshed after the smooth transform.

This is still **programmatic transform control**, not native pickup/drag. TTS documents `onObjectPickUp` and `onObjectDrop` as callbacks for player input; a call to `setPositionSmooth` or `setRotationSmooth` is not a simulated player pickup/drop and should not be assumed to invoke those callbacks or the same Workshop snap/drop logic. Games that rely on those events need a native input bridge or a game-specific adapter, neither of which is implemented here. It deliberately excludes Cards, Decks, Bags, Boards, zones, arbitrary custom models, locked objects, stacks, and objects in player hands or currently held. The allowlist and one-unit steps are intended to make the first live test reversible and easy to inspect. The companion/Lua protocol is now version 3; use the matching files from this branch.

## Current limitations and next milestones

1. **Current:** host-level object map, camera presets, and guarded one-step transforms for simple blocks/tokens/tiles. It omits hand/held objects and masks face-down card names, but does not respect Fog of War, hidden zones, or custom invisibility rules. Do not use the map for hidden-information games yet. Object updates are event-driven, not frame-by-frame; physics-driven movement between tracked events can leave it temporarily stale.
2. **Next:** live-test the guarded transforms in TTS, including collision behavior, moving-object rejection, and a scripted Workshop save with no helper modifications.
3. Add table bounds and center detection to make camera framing adapt to different Workshop tables.
4. Design a per-player visibility strategy before ever treating the map as safe for hidden-information games; the current host acknowledgement is not a visibility filter.
5. **Next code increment:** correlate browser pending state with the companion's one-use action ID so late acknowledgements cannot be mistaken for a newer transform. Then add a completion phase that verifies the final transform after `isSmoothMoving()` becomes false.
6. Evaluate native multitouch and physics dragging separately; Lua transforms are not equivalent to native TTS grabbing.
7. Test compatibility against a representative set of unmodified Workshop games before adding more controls.

## Visibility limitation

The object map is not yet safe for hidden-information games. TTS exposes object hiding and Fog of War configuration, but the reviewed public API does not provide a general per-player visibility query for arbitrary custom hiders. The map is therefore a host-level inventory of scene objects, not a faithful projection of what each player is allowed to see. The host acknowledgement is now enforced by the companion: while disabled, no scene-object inventory is sent to Table Mode browsers. Enabling it is still an explicit trust decision, not a technical visibility filter. Keep it disabled when a Workshop game relies on Fog of War, hidden zones, or custom `setHiddenFrom`/`setInvisibleTo` behavior.

## Security note

Table Mode has a separate random per-process token distributed through the startup QR code. The browser exchanges it for an HttpOnly, SameSite=Strict cookie; the token is not embedded in the Table Mode JavaScript, and Table Mode socket events require both the cookie-authorized session and the admin flag. The scene-map enable/disable decision is enforced by the server and resets when the helper syncs a new TTS session.

This is a lightweight shared-secret gate for a trusted LAN, not full user authentication: the initial link is delivered over local HTTP, so someone able to observe the LAN traffic could capture it. The original mobile admin interface retains its existing client-declared admin behavior. Do not expose port 5001 to an untrusted network or the public internet.

## References

- [TTS External Editor API](https://api.tabletopsimulator.com/externaleditorapi/) — localhost TCP messaging; editor-to-TTS custom messages use message ID 2, while Lua `sendExternalMessage()` sends TTS-to-editor messages using message ID 4.
- [TTS Events API](https://api.tabletopsimulator.com/events/) — `onExternalMessage` and object lifecycle events.
- [TTS Base API](https://api.tabletopsimulator.com/base/) — `getAllObjects()`, `getObjects()`, and `getObjectFromGUID()`.
- [TTS Object API](https://api.tabletopsimulator.com/object/) — object transforms, bounds, lock state, zones, and object hiding methods.
- [TTS Player Instance API](https://api.tabletopsimulator.com/player/instance/) — hand objects, held objects, pointer state, `setCameraMode()`, and `lookAt()`.
- [TTS UI Attributes API](https://api.tabletopsimulator.com/ui/attributes/) — single/double/triple touch button values and drag callbacks on custom UI elements.
- [TTS v14.2 patch notes](https://tabletopsimulator.com/news/patch-notes) — October 2, 2026 engine and hotseat update.
- [Touchscreen interface request #2172](https://tabletopsimulator.nolt.io/2172) — requested pinch zoom, two-finger rotation, tap context menus, and long-press dragging.
- [Archived single-touch/offset report #2784](https://tabletopsimulator.nolt.io/2784) — user-reported single-touch limitation and pointer offset; not a definitive test of current builds.
- [TouchOSC camera-controller experiment](https://www.reddit.com/r/tabletopsimulator/comments/h80jwb/) — external touch controls mapped through TouchOSC Bridge and OSCulator to TTS camera keybinds.


### Lua callback binding note

The transform handler is forward-declared before the external-message dispatcher and assigned afterward. This ordering is intentional: Lua lexical locals are only visible to function bodies compiled after their declaration. A syntax-only Lua check would not detect an accidental global lookup here, so the Python test suite includes a source-order regression check.
