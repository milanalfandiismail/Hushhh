/* Hushhh Client Telemetry & Modal Controller (KISS) */
(function () {

  (function initTheme() {
    var root = document.documentElement;
    if (localStorage.getItem('hushhh_theme') === 'dark') {
      root.classList.add('dark');
    }
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        var isDark = root.classList.toggle('dark');
        localStorage.setItem('hushhh_theme', isDark ? 'dark' : 'light');
      });
    }
  
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'room-switcher' && e.target.value) {
      window.location.href = '/rooms/' + e.target.value;
    }
  });

  var sidebarEl = document.getElementById("app-sidebar");
  var backdropEl = document.getElementById("sidebar-backdrop");
  function setSidebarOpen(open) {
    if (!sidebarEl || !backdropEl) return;
    sidebarEl.classList.toggle("-translate-x-full", !open);
    backdropEl.classList.toggle("hidden", !open);
  }
  var sidebarBtn = document.getElementById("sidebar-toggle");
  if (sidebarBtn) sidebarBtn.addEventListener("click", function () {
    var isClosed = sidebarEl && sidebarEl.classList.contains("-translate-x-full");
    setSidebarOpen(!!isClosed);
  });
  if (backdropEl) backdropEl.addEventListener("click", function () { setSidebarOpen(false); });

  function isPaginatedPath(path) {
    return path === "/alerts" || path === "/logs" || path === "/devices" || path === "/users" || path.indexOf("/rooms/") === 0;
  }
  function calcViewportPerPage(path) {
    var isMob = window.innerWidth < 768;
    if (isMob) {
      if (path === "/alerts" || path === "/devices") return 5;
      return Math.max(5, Math.min(7, Math.floor((window.innerHeight - 240) / 72)));
    }
    var rowH = path === "/alerts" ? 78 : (path === "/devices" ? 140 : 44);
    return Math.max(4, Math.min(30, Math.floor((window.innerHeight - 280) / rowH)));
  }
  function syncViewportPerPage() {
    var path = window.location.pathname;
    if (!isPaginatedPath(path)) return;
    var target = calcViewportPerPage(path);
    document.cookie = "hushhh_per_page=" + target + "; path=/; max-age=86400; SameSite=Lax";
    var params = new URLSearchParams(window.location.search);
    var cur = parseInt(params.get("per_page") || "0", 10);
    if (cur !== target && !sessionStorage.getItem("pp_synced_" + path + "_" + target)) {
      sessionStorage.setItem("pp_synced_" + path + "_" + target, "1");
      params.set("per_page", String(target));
      if (!params.get("page")) params.set("page", "1");
      window.location.replace(path + "?" + params.toString());
    }
  }
  syncViewportPerPage();
  var ppTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(ppTimer);
    ppTimer = setTimeout(function () {
      var path = window.location.pathname;
      if (!isPaginatedPath(path)) return;
      var target = calcViewportPerPage(path);
      document.cookie = "hushhh_per_page=" + target + "; path=/; max-age=86400; SameSite=Lax";
      var params = new URLSearchParams(window.location.search);
      if (parseInt(params.get("per_page") || "0", 10) !== target) {
        params.set("per_page", String(target));
        params.set("page", "1");
        window.location.replace(path + "?" + params.toString());
      }
    }, 250);
  });

  function setTtsScope(sc) {
    var roomList = document.getElementById('tts_room_list');
    var devList = document.getElementById('tts_device_list');
    var valEl = document.getElementById('tts_target_value');
    if (!roomList || !devList || !valEl) return;
    roomList.classList.toggle('hidden', sc !== 'room');
    devList.classList.toggle('hidden', sc !== 'device');
    document.querySelectorAll('[data-tts-scope]').forEach(function (btn) {
      var active = btn.getAttribute('data-tts-scope') === sc;
      btn.className = active
        ? 'px-2.5 py-1.5 text-xs font-semibold rounded border border-blue-600 bg-blue-600 text-white transition-colors'
        : 'px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors';
    });
    if (sc === 'all') { valEl.value = 'all'; return; }
    var box = sc === 'room' ? roomList : devList;
    var checked = box.querySelector('input[data-tts-radio]:checked') || box.querySelector('input[data-tts-radio]');
    if (checked) { checked.checked = true; valEl.value = checked.value; }
    else { valEl.value = ''; }
  }
  document.addEventListener('change', function (e) {
    if (e.target && e.target.matches('[data-tts-radio]')) {
      var valEl = document.getElementById('tts_target_value');
      if (valEl) valEl.value = e.target.value;
    }
  });

  document.addEventListener('click', function (e) {
    var editRoom = e.target.closest('[data-edit-room]');
    if (editRoom) {
      var form = document.getElementById('form-room');
      if (form) {
        form.action = '/rooms/' + editRoom.getAttribute('data-edit-room') + '/edit';
        document.getElementById('room_name').value = editRoom.getAttribute('data-room-name') || '';
        document.getElementById('room_floor').value = editRoom.getAttribute('data-room-floor') || '1';
        document.getElementById('room_desc').value = editRoom.getAttribute('data-room-desc') || '';
        document.getElementById('room_normal').value = editRoom.getAttribute('data-room-normal') || '45';
        document.getElementById('room_warning').value = editRoom.getAttribute('data-room-warning') || '55';
        document.getElementById('room_noisy').value = editRoom.getAttribute('data-room-noisy') || '65';
        document.getElementById('room_peak').value = editRoom.getAttribute('data-room-peak') || '85';
        window.openModal('modal-room-create');
      }
      return;
    }

  function buildSensorTypeRow(val, removable) {
    var row = document.createElement('div');
    row.className = 'flex items-center gap-1.5';
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.name = 'sensor_types[]';
    inp.placeholder = 'KY-037';
    inp.required = true;
    inp.value = val || '';
    inp.className = 'w-full px-3 py-2 text-sm border border-slate-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-blue-600';
    row.appendChild(inp);
    if (removable) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-remove-sensor-type', '1');
      btn.className = 'px-2 py-2 text-xs font-bold text-red-600 dark:text-red-400 border border-slate-300 dark:border-zinc-700 rounded hover:bg-red-50 dark:hover:bg-red-950/50';
      btn.textContent = '×';
      row.appendChild(btn);
    }
    return row;
  }

  function setSensorTypeRows(containerId, csv) {
    var box = document.getElementById(containerId);
    if (!box) return;
    var parts = String(csv || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!parts.length) parts = [''];
    box.innerHTML = '';
    parts.forEach(function (val, idx) {
      box.appendChild(buildSensorTypeRow(val, idx > 0));
    });
  }

    var addTypeBtn = e.target.closest('[data-add-sensor-type]');
    if (addTypeBtn) {
      var listEl = document.getElementById(addTypeBtn.getAttribute('data-add-sensor-type'));
      if (listEl) listEl.appendChild(buildSensorTypeRow('', true));
      return;
    }
    var remTypeBtn = e.target.closest('[data-remove-sensor-type]');
    if (remTypeBtn) {
      var listParent = remTypeBtn.closest('#reg-sensor-types-list, #edit-sensor-types-list');
      var rowEl = remTypeBtn.parentElement;
      if (listParent && listParent.children.length > 1 && rowEl) rowEl.remove();
      return;
    }

    var ttsScopeBtn = e.target.closest('[data-tts-scope]');
    if (ttsScopeBtn) {
      setTtsScope(ttsScopeBtn.getAttribute('data-tts-scope') || 'all');
      return;
    }

    var editDev = e.target.closest('[data-edit-device]');
    if (editDev) {
      var dform = document.getElementById('form-edit-device');
      if (dform) {
        dform.action = '/devices/' + editDev.getAttribute('data-edit-device') + '/edit';
        document.getElementById('edit_device_name').value = editDev.getAttribute('data-device-name') || '';
        document.getElementById('edit_device_room').value = editDev.getAttribute('data-device-room') || '';
        setSensorTypeRows('edit-sensor-types-list', editDev.getAttribute('data-device-sensor') || 'KY-037');
        var spkChk = document.getElementById('edit_device_speaker');
        if (spkChk) spkChk.checked = editDev.getAttribute('data-device-speaker') !== '0';
        window.openModal('modal-device-edit');
      }
      return;
    }

    var editUser = e.target.closest('[data-edit-user]');
    if (editUser) {
      var uform = document.getElementById('form-user');
      if (uform) {
        uform.action = '/users/' + editUser.getAttribute('data-edit-user') + '/edit';
        var uname = document.getElementById('user_username');
        uname.value = editUser.getAttribute('data-username') || '';
        var isSelf = editUser.getAttribute('data-is-self') === '1';
        var urole = document.getElementById('user_role');
        var uactive = document.getElementById('user_active');
        urole.value = editUser.getAttribute('data-user-role') || 'petugas';
        uactive.value = editUser.getAttribute('data-user-active') || '1';
        urole.disabled = isSelf;
        uactive.disabled = isSelf;
        var upwd = document.getElementById('user_password');
        upwd.value = '';
        upwd.required = false;
        window.openModal('modal-user-create');
      }
    }
  });


  function updateSidebarActive(pathname) {
    var links = document.querySelectorAll('aside nav a');
    links.forEach(function (a) {
      var href = a.getAttribute('href') || '';
      var active = pathname === href || (href === '/rooms' && pathname.indexOf('/rooms/') === 0);
      a.className = 'flex items-center px-3 py-2 text-xs rounded font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 ' +
        (active
          ? 'bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-white font-semibold'
          : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100');
    });
  }

  function pjaxNavigate(url, push) {
    fetch(url, { headers: { 'X-Requested-With': 'pjax' } })
      .then(function (r) {
        if (!r.ok || (r.headers.get('content-type') || '').indexOf('text/html') === -1) {
          window.location.href = url;
          return null;
        }
        var finalUrl = r.url || url;
        return r.text().then(function (html) { return { html: html, finalUrl: finalUrl }; });
      })
      .then(function (res) {
        if (!res || !res.html) return;
        var doc = new DOMParser().parseFromString(res.html, 'text/html');
        var nextMain = doc.getElementById('main-content');
        var curMain = document.getElementById('main-content');
        if (!nextMain || !curMain) {
          window.location.href = url;
          return;
        }
        curMain.innerHTML = nextMain.innerHTML;
        var nf = curMain.querySelector('#flash-messages');
        if (nf && !nf.dataset.flashTs) nf.dataset.flashTs = String(Date.now());
        document.title = doc.title || document.title;
        if (push) history.pushState({}, '', res.finalUrl);
        updateSidebarActive(window.location.pathname);
        if (typeof window.__hushhhPollNow === 'function') window.__hushhhPollNow(true);
      })
      .catch(function () { window.location.href = url; });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('aside nav a, #main-content a');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) !== '/' || href.indexOf('/logout') === 0 || a.hasAttribute('download')) return;
    e.preventDefault();
    pjaxNavigate(href, true);
  });

  window.addEventListener('popstate', function () {
    pjaxNavigate(window.location.href, false);
  });

})();

  window.openModal = function (id, data) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('hidden');
    if (data && id === 'modal-ack-alert') {
      var idInput = document.getElementById('ack_alert_id');
      var roomEl = document.getElementById('ack_room_label');
      var dbEl = document.getElementById('ack_db_label');
      if (idInput && data.alertId) idInput.value = data.alertId;
      if (roomEl && data.roomName) roomEl.textContent = data.roomName;
      if (dbEl && data.measuredDb) dbEl.textContent = data.measuredDb + ' dB';
    }
  };

  function resetModalState(el) {
    el.querySelectorAll('form').forEach(function (f) {
      f.reset();
      if (f.id === 'form-room') f.action = '/rooms/create';
      if (f.id === 'form-device') f.action = '/devices/register';
      if (f.id === 'form-register-device') setSensorTypeRows('reg-sensor-types-list', '');
      if (f.id === 'form-user') {
        f.action = '/users/create';
        var uname = document.getElementById('user_username');
        var upwd = document.getElementById('user_password');
        var urole = document.getElementById('user_role');
        var uactive = document.getElementById('user_active');
        if (uname) uname.readOnly = false;
        if (upwd) upwd.required = true;
        if (urole) urole.disabled = false;
        if (uactive) uactive.disabled = false;
      }
    });
  }

  window.closeModal = function (id) {
    var el = document.getElementById(id);
    if (el) {
      resetModalState(el);
      el.classList.add('hidden');
    }
  };


  document.addEventListener('click', function (e) {
    var openBtn = e.target.closest('[data-modal-open]');
    if (openBtn) {
      var targetId = openBtn.getAttribute('data-modal-open');
      window.openModal(targetId, {
        alertId: openBtn.getAttribute('data-alert-id'),
        roomName: openBtn.getAttribute('data-room-name'),
        measuredDb: openBtn.getAttribute('data-measured-db')
      });
      return;
    }
    var toggleTok = e.target.closest('[data-toggle-token]');
    if (toggleTok) {
      var codeEl = toggleTok.parentElement && toggleTok.parentElement.querySelector('[data-token-value]');
      if (codeEl) {
        var masked = codeEl.getAttribute('data-token-masked') !== 'false';
        codeEl.textContent = masked ? codeEl.getAttribute('data-token-value') : '••••••••••••••••';
        codeEl.setAttribute('data-token-masked', masked ? 'false' : 'true');
      }
      return;
    }
    var copyTok = e.target.closest('[data-copy-token]');
    if (copyTok) {
      var tokVal = copyTok.getAttribute('data-copy-token');
      if (tokVal && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(tokVal);
        var prevTxt = copyTok.textContent;
        copyTok.textContent = 'Tersalin';
        setTimeout(function () { copyTok.textContent = prevTxt; }, 1200);
      }
      return;
    }
    var closeBtn = e.target.closest('[data-modal-close]');
    if (closeBtn) {
      window.closeModal(closeBtn.getAttribute('data-modal-close'));
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('[role="dialog"]').forEach(function (m) {
        if (!m.classList.contains('hidden')) window.closeModal(m.id);
      });
    }
  });

  function pollRooms() {
    fetch('/api/v1/rooms', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.rooms)) return;
        payload.rooms.forEach(function (room) {
          var card = document.querySelector('[data-room-id="' + room.id + '"]');
          if (!card) return;
          var leq = card.querySelector('[data-field="leq"]');
          var peak = card.querySelector('[data-field="peak"]');
          if (leq) leq.textContent = Number(room.leq_30s).toFixed(1);
          if (peak) peak.textContent = Number(room.db_peak).toFixed(1);
        });
      })
      .catch(function () {});
  }

  function drawRoomChart() {
    var chartCanvas = document.getElementById('roomNoiseChart');
    if (!chartCanvas) return;
    var roomId = chartCanvas.getAttribute('data-room-id');
    fetch('/api/v1/rooms/' + roomId + '/readings?limit=30', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.readings)) return;
        var avgEl = document.getElementById('room-avg-db');
        var peakEl = document.getElementById('room-peak-db');
        if (avgEl && payload.leq_30s !== undefined) avgEl.textContent = Number(payload.leq_30s).toFixed(1);
        if (peakEl && payload.db_peak !== undefined) peakEl.textContent = Number(payload.db_peak).toFixed(1);

        var devGrid = document.getElementById('room-devices-grid');
        if (devGrid && Array.isArray(payload.devices)) {
          if (payload.devices.length === 0) {
            devGrid.innerHTML = '<div class="text-xs text-slate-400 dark:text-zinc-500">Belum ada perangkat terdaftar di ruangan ini.</div>';
          } else {
            devGrid.innerHTML = payload.devices.map(function (d) {
              var dbTxt = d.latest_db !== null && d.latest_db !== undefined ? Number(d.latest_db).toFixed(1) + ' dB' : '--.- dB';
              var sList = Array.isArray(d.sensors) ? d.sensors : [];
              var pills = sList.length ? '<div class="flex flex-wrap gap-1">' + sList.map(function (s) {
                var st = s.type ? ' • ' + s.type : '';
                return '<span class="px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300">' + (s.label || 'S') + st + ': ' + Number(s.db).toFixed(1) + ' dB</span>';
              }).join('') + '</div>' : '';
              return '<div class="p-3 rounded border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 space-y-2">' +
                '<div class="flex items-center justify-between gap-3">' +
                  '<div><div class="font-mono text-xs font-bold text-slate-900 dark:text-zinc-100">' + d.device_code + ' <span class="text-[10px] font-normal text-blue-600 dark:text-blue-400">(' + sList.length + ' sensor)</span></div><div class="text-[11px] text-slate-500 dark:text-zinc-400">' + d.name + ' • ' + d.status + '</div></div>' +
                  '<div class="text-right"><div class="font-mono text-sm font-bold text-blue-700 dark:text-blue-400">' + dbTxt + '</div><div class="font-mono text-[10px] text-slate-400 dark:text-zinc-500">' + (d.time_str || 'N/A') + '</div></div>' +
                '</div>' + pills +
              '</div>';
            }).join('');
          }
        }

        var tbody = document.getElementById('room-readings-body');
        if (tbody) {
          if (payload.readings.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-xs text-slate-400 dark:text-zinc-500">Belum ada data pengukuran.</td></tr>';
          } else {
            tbody.innerHTML = payload.readings.slice().reverse().map(function (x) {
              return '<tr><td class="p-3 font-mono text-xs text-slate-700 dark:text-zinc-300">' + (x.time_str || x.timestamp) + '</td><td class="p-3 font-mono text-xs text-slate-600 dark:text-zinc-400">' + (x.device_code || '-') + '</td><td class="p-3 font-mono font-semibold text-slate-900 dark:text-zinc-100">' + Number(x.db_avg).toFixed(1) + ' dB</td></tr>';
            }).join('');
          }
        }

        if (typeof window.Chart === 'function') {
          new window.Chart(chartCanvas, {
            type: 'line',
            data: {
              labels: payload.readings.map(function (x) { return x.time_str || x.timestamp; }),
              datasets: [{ label: 'dBA', data: payload.readings.map(function (x) { return x.db_avg; }), borderColor: '#1d4ed8' }]
            }
          });
        }
      })
      .catch(function () {});
  }

  function hasOpenModalOrFocus() {
    var openModal = document.querySelector('[role="dialog"]:not(.hidden)');
    if (openModal) return true;
    var active = document.activeElement;
    if (active && active.closest('#main-content') && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) return true;
    if (document.querySelector('[data-token-masked="false"]')) return true;
    return false;
  }

  function stampInitialFlash() {
    var fl = document.getElementById('flash-messages');
    if (fl && !fl.dataset.flashTs) fl.dataset.flashTs = String(Date.now());
  }
  stampInitialFlash();

  function getFieldKey(el) {
    if (!el || (!el.name && !el.id)) return '';
    var form = el.form || el.closest('form');
    var action = form ? (form.getAttribute('action') || '') : '';
    var actInp = form ? form.querySelector('input[name="action"]') : null;
    var roomInp = form ? form.querySelector('input[name="room_id"]') : null;
    var disc = (actInp ? '|a:' + actInp.value : '') + (roomInp ? '|r:' + roomInp.value : '');
    return action + disc + '::' + (el.name || el.id);
  }

  function captureDirtyInputs(container) {
    var saved = [];
    if (!container) return saved;
    container.querySelectorAll('[data-dirty="1"]').forEach(function (el) {
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.type === 'hidden') return;
      var key = getFieldKey(el);
      if (!key) return;
      var isCheck = el.type === 'checkbox' || el.type === 'radio';
      saved.push({
        key: key,
        isCheck: isCheck,
        checked: !!el.checked,
        value: el.value,
        scrollTop: el.tagName === 'TEXTAREA' ? el.scrollTop : 0
      });
    });
    return saved;
  }

  function restoreDirtyInputs(container, saved) {
    if (!container || !saved || !saved.length) return;
    var byKey = {};
    container.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (el.type === 'hidden') return;
      var k = getFieldKey(el);
      if (k) byKey[k] = el;
    });
    saved.forEach(function (item) {
      var target = byKey[item.key];
      if (!target) return;
      if (item.isCheck) target.checked = item.checked;
      else target.value = item.value;
      if (target.tagName === 'TEXTAREA') target.scrollTop = item.scrollTop;
      target.dataset.dirty = '1';
    });
  }

  ['input', 'change'].forEach(function (evtName) {
    document.addEventListener(evtName, function (e) {
      var el = e.target;
      if (!el || !el.closest || !el.closest('#main-content')) return;
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.type === 'hidden') return;
      el.dataset.dirty = '1';
    });
  });

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.closest || !form.closest('#main-content')) return;
    form.querySelectorAll('[data-dirty]').forEach(function (el) {
      delete el.dataset.dirty;
    });
  });

  function refreshMainPartial() {
    if (hasOpenModalOrFocus()) return;
    fetch(window.location.href, { headers: { 'X-Requested-With': 'pjax' }, credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (html) {
        if (!html || hasOpenModalOrFocus()) return;
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var nextMain = doc.getElementById('main-content');
        var curMain = document.getElementById('main-content');
        if (!nextMain || !curMain) return;
        var curFlash = curMain.querySelector('#flash-messages');
        var nextFlash = nextMain.querySelector('#flash-messages');
        var dirtyDrafts = captureDirtyInputs(curMain);
        curMain.innerHTML = nextMain.innerHTML;
        restoreDirtyInputs(curMain, dirtyDrafts);
        if (nextFlash) {
          var nf = curMain.querySelector('#flash-messages');
          if (nf) nf.dataset.flashTs = String(Date.now());
        } else if (curFlash) {
          var ts = Number(curFlash.dataset.flashTs || 0);
          if (!ts) {
            curFlash.dataset.flashTs = String(Date.now());
            curMain.prepend(curFlash);
          } else if (Date.now() - ts < 5000) {
            curMain.prepend(curFlash);
          }
        }
      })
      .catch(function () {});
  }

  var isPolling = false;
  function runLivePoll(force) {
    if ((!force && isPolling) || document.hidden) return;
    isPolling = true;
    try {
      var path = window.location.pathname;
      if (path === '/dashboard' || path === '/') {
        pollRooms();
      } else if (path.indexOf('/rooms/') === 0) {
        drawRoomChart();
      } else if (path === '/alerts' || path === '/devices' || path === '/logs' || path === '/settings' || path === '/notifications' || path === '/users') {
        refreshMainPartial();
      }
    } finally {
      setTimeout(function () { isPolling = false; }, 250);
    }
  }

  window.__hushhhPollNow = runLivePoll;
  setInterval(runLivePoll, 1000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) runLivePoll();
  });
  window.addEventListener('focus', runLivePoll);

  runLivePoll();
})();
