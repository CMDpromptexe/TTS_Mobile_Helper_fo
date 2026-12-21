(() => {
  const connection = document.getElementById('connection');
  const feedback = document.getElementById('feedback');
  const colorSelect = document.getElementById('target-color');
  const buttons = [...document.querySelectorAll('[data-preset]')];
  const transformButtons = [...document.querySelectorAll('[data-transform]')];
  const objectMap = document.getElementById('object-map');
  const objectCount = document.getElementById('object-count');
  const objectDetail = document.getElementById('object-detail');
  const refreshButton = document.getElementById('refresh-objects');
  const mapVisibilityConfirm = document.getElementById('map-visibility-confirm');
  const sceneMapContent = document.getElementById('scene-map-content');
  const clientKey = 'tts_table_mode_admin_client_id';
  let clientId = localStorage.getItem(clientKey);
  if (!clientId) {
    clientId = 'table-' + Date.now() + '-' + Math.random().toString(16).slice(2);
    localStorage.setItem(clientKey, clientId);
  }

  const socket = io();
  let joined = false;
  let mapEnabled = false;

  function setConnection(state, label) {
    connection.dataset.state = state;
    connection.querySelector('b').textContent = label;
  }

  function setFeedback(message, state = 'info') {
    feedback.textContent = message;
    feedback.dataset.state = state;
  }

  function setBusy(busy) {
    buttons.forEach(button => button.disabled = busy);
  }

  let currentObjects = [];
  let selectedGuid = null;
  let transformPending = false;
  let pendingTransformActionId = null;
  const movableKinds = new Set(['Block', 'Custom_Token', 'Custom_Tile']);

  function updateTransformControls(object = currentObjects.find(item => item.guid === selectedGuid)) {
    const enabled = joined && mapEnabled && !!object && movableKinds.has(object.kind)
      && !object.locked && !object.moving && !transformPending;
    transformButtons.forEach(button => { button.disabled = !enabled; });
  }

  function selectObject(object) {
    selectedGuid = object.guid;
    objectDetail.replaceChildren();
    const title = document.createElement('b');
    title.textContent = object.label;
    const line = document.createElement('span');
    line.textContent = ` · ${object.kind} · X ${object.x.toFixed(1)} / Z ${object.z.toFixed(1)} · ${object.locked ? 'locked' : 'unlocked'}`;
    objectDetail.append(title, line);
    objectMap.querySelectorAll('.map-marker').forEach(marker => {
      marker.setAttribute('aria-pressed', String(marker.dataset.guid === selectedGuid));
    });
    updateTransformControls(object);
  }

  function renderObjects(objects, enabled = mapEnabled) {
    mapEnabled = enabled === true;
    currentObjects = mapEnabled && Array.isArray(objects) ? objects : [];
    mapVisibilityConfirm.checked = mapEnabled;
    mapVisibilityConfirm.disabled = !joined;
    refreshButton.disabled = !joined || !mapEnabled;
    if (!mapEnabled) {
      sceneMapContent.hidden = true;
      objectCount.textContent = 'Map hidden until you confirm this is a public-information table.';
      objectMap.replaceChildren();
      const gated = document.createElement('div');
      gated.className = 'map-empty';
      gated.textContent = 'Confirm that this game has no hidden-information rules to reveal the scene map.';
      objectMap.append(gated);
      objectDetail.textContent = 'The map is hidden by default to reduce accidental disclosure.';
      selectedGuid = null;
      transformPending = false;
      updateTransformControls(null);
      return;
    }
    sceneMapContent.hidden = false;
    objectCount.textContent = `${currentObjects.length} scene objects · updated from TTS`;
    objectMap.replaceChildren();
    if (!currentObjects.length) {
      const empty = document.createElement('div');
      empty.className = 'map-empty';
      empty.textContent = 'No scene objects were reported. Private hand and currently held objects are intentionally omitted.';
      objectMap.append(empty);
      objectDetail.textContent = 'No object selected.';
      selectedGuid = null;
      updateTransformControls(null);
      return;
    }

    const minX = Math.min(...currentObjects.map(item => item.x));
    const maxX = Math.max(...currentObjects.map(item => item.x));
    const minZ = Math.min(...currentObjects.map(item => item.z));
    const maxZ = Math.max(...currentObjects.map(item => item.z));
    const rangeX = Math.max(maxX - minX, 8);
    const rangeZ = Math.max(maxZ - minZ, 8);
    const mapMinX = (minX + maxX) / 2 - rangeX / 2;
    const mapMinZ = (minZ + maxZ) / 2 - rangeZ / 2;
    const pad = 10;

    currentObjects.forEach((object, index) => {
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'map-marker';
      marker.dataset.guid = object.guid;
      marker.dataset.kind = object.kind;
      marker.dataset.locked = String(object.locked);
      marker.style.left = `${pad + ((object.x - mapMinX) / rangeX) * (100 - pad * 2)}%`;
      marker.style.top = `${pad + ((object.z - mapMinZ) / rangeZ) * (100 - pad * 2)}%`;
      marker.textContent = object.kind === 'Card' ? 'C' : object.kind === 'Deck' ? 'D' : String(index + 1);
      marker.title = object.label;
      marker.setAttribute('aria-label', `${object.label}, ${object.kind}`);
      marker.setAttribute('aria-pressed', String(object.guid === selectedGuid));
      marker.addEventListener('click', () => selectObject(object));
      objectMap.append(marker);
    });

    const selected = currentObjects.find(item => item.guid === selectedGuid);
    if (selected) selectObject(selected);
    else objectDetail.textContent = 'Tap a marker to inspect its public name and position.';
  }

  socket.on('connect', () => {
    joined = false;
    setConnection('connecting', 'Joining admin session');
    socket.emit('join', {
      color: 'White',
      client_id: clientId,
      is_admin: true,
      is_table_mode: true,
      language: 'en'
    });
  });

  socket.on('join_success', () => {
    joined = true;
    mapVisibilityConfirm.disabled = false;
    updateTransformControls();
    refreshButton.disabled = !mapEnabled;
    setConnection('connected', 'Connected');
    setFeedback('Connected. The scene map remains disabled until you explicitly enable it.');
  });

  socket.on('join_error', data => {
    joined = false;
    setConnection('disconnected', 'Join failed');
    setFeedback(data?.error || 'Could not join the companion server.', 'error');
  });

  socket.on('lua_status', status => {
    if (!status?.ready) {
      setFeedback('TTS helper is not ready. Load the Mobile Helper object in your table.', 'error');
    } else {
      setFeedback('TTS helper ready. Choose a player camera and a view.');
    }
  });

  socket.on('table_camera_result', result => {
    setBusy(false);
    if (result?.ok) {
      setFeedback(result.message || 'Camera command sent to TTS.', 'success');
    } else {
      setFeedback(result?.message || 'Camera command failed.', 'error');
    }
  });

  socket.on('table_objects_update', data => {
    if (transformPending && data?.enabled === true) {
      transformPending = false;
    }
    renderObjects(data?.objects, data?.enabled === true);
  });

  socket.on('table_transform_pending', pending => {
    if (!pending?.action_id || !/^[0-9a-f]{32}$/.test(pending.action_id)) return;
    pendingTransformActionId = pending.action_id;
  });

  socket.on('table_transform_result', result => {
    if (result?.action_id && pendingTransformActionId && result.action_id !== pendingTransformActionId) return;
    pendingTransformActionId = null;
    if (!result?.ok) {
      transformPending = false;
      updateTransformControls();
      setFeedback(result?.message || 'TTS rejected the transform.', 'error');
      return;
    }
    setFeedback(result.message || 'TTS accepted the transform; refreshing the scene map.', 'success');
    window.setTimeout(() => {
      if (joined && mapEnabled) socket.emit('table_request_objects');
    }, 1400);
    window.setTimeout(() => {
      if (transformPending) {
        transformPending = false;
        updateTransformControls();
        setFeedback('The object transform was acknowledged, but the scene map did not refresh. Request a manual refresh.', 'error');
      }
    }, 6000);
  });

  socket.on('table_map_visibility_result', result => {
    mapVisibilityConfirm.disabled = !joined;
    if (!result?.ok) {
      mapVisibilityConfirm.checked = mapEnabled;
      setFeedback(result?.message || 'Could not change scene-map visibility.', 'error');
    } else {
      setFeedback(result.message || 'Scene-map visibility updated.', result.enabled ? 'success' : 'info');
    }
  });

  mapVisibilityConfirm.addEventListener('change', () => {
    if (!joined) {
      mapVisibilityConfirm.checked = false;
      return;
    }
    mapVisibilityConfirm.disabled = true;
    setFeedback(
      mapVisibilityConfirm.checked ? 'Enabling the scene map on the companion…' : 'Disabling the scene map…'
    );
    socket.emit('table_map_visibility', {enabled: mapVisibilityConfirm.checked});
  });

  socket.on('table_objects_request_result', result => {
    refreshButton.disabled = false;
    setFeedback(result?.message || 'Object refresh request completed.', result?.ok ? 'success' : 'error');
  });

  refreshButton.addEventListener('click', () => {
    if (!joined || !mapEnabled) {
      setFeedback('Enable the scene map before requesting an object refresh.', 'error');
      return;
    }
    refreshButton.disabled = true;
    setFeedback('Requesting a fresh scene snapshot from TTS…');
    socket.emit('table_request_objects');
    window.setTimeout(() => {
      if (refreshButton.disabled) {
        refreshButton.disabled = false;
        setFeedback('No refresh response. Check the TTS helper connection.', 'error');
      }
    }, 5000);
  });

  transformButtons.forEach(button => {
    button.addEventListener('click', () => {
      const object = currentObjects.find(item => item.guid === selectedGuid);
      if (!joined || !mapEnabled || !object || !movableKinds.has(object.kind)
        || object.locked || object.moving || transformPending) {
        setFeedback('Select an unlocked, stationary block, custom token, or custom tile first.', 'error');
        updateTransformControls(object);
        return;
      }
      transformPending = true;
      pendingTransformActionId = null;
      updateTransformControls(object);
      setFeedback('Checking the current TTS object state and applying one transform step…');
      socket.emit('table_transform', {
        guid: object.guid,
        direction: button.dataset.transform,
        expected: {x: object.x, z: object.z, yaw: object.yaw}
      });
      window.setTimeout(() => {
        if (transformPending) {
          transformPending = false;
          updateTransformControls();
          setFeedback('No TTS transform acknowledgement. Refresh the scene map and try again.', 'error');
        }
      }, 11000);
    });
  });

  socket.on('disconnect', () => {
    joined = false;
    mapEnabled = false;
    transformPending = false;
    pendingTransformActionId = null;
    mapVisibilityConfirm.checked = false;
    mapVisibilityConfirm.disabled = true;
    renderObjects([], false);
    setConnection('disconnected', 'Disconnected');
    setFeedback('Connection lost. Reconnecting…', 'error');
    setBusy(false);
    refreshButton.disabled = true;
  });

  buttons.forEach(button => {
    button.addEventListener('click', () => {
      if (!joined) {
        setFeedback('Connect to the companion server before sending camera commands.', 'error');
        return;
      }
      setBusy(true);
      setFeedback('Sending camera command…');
      socket.emit('table_camera', {
        target_color: colorSelect.value,
        preset: button.dataset.preset
      });
      window.setTimeout(() => {
        if (buttons.some(item => item.disabled)) {
          setBusy(false);
          setFeedback('No response from the server. Check the TTS helper connection.', 'error');
        }
      }, 5000);
    });
  });
})();
