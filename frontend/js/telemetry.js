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

    var editDev = e.target.closest('[data-edit-device]');
    if (editDev) {
      var dform = document.getElementById('form-edit-device');
      if (dform) {
        dform.action = '/devices/' + editDev.getAttribute('data-edit-device') + '/edit';
        document.getElementById('edit_device_name').value = editDev.getAttribute('data-device-name') || '';
        document.getElementById('edit_device_room').value = editDev.getAttribute('data-device-room') || '';
        document.getElementById('edit_device_sensor').value = editDev.getAttribute('data-device-sensor') || '';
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
        return r.text();
      })
      .then(function (html) {
        if (!html) return;
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var nextMain = doc.getElementById('main-content');
        var curMain = document.getElementById('main-content');
        if (!nextMain || !curMain) {
          window.location.href = url;
          return;
        }
        curMain.innerHTML = nextMain.innerHTML;
        document.title = doc.title || document.title;
        if (push) history.pushState({}, '', url);
        updateSidebarActive(window.location.pathname);
        if (typeof drawRoomChart === 'function') drawRoomChart();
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

  if (window.location.pathname === '/dashboard' || window.location.pathname === '/') {
    setInterval(pollRooms, 3000);
  }

  var chartCanvas = document.getElementById('roomNoiseChart');
  if (chartCanvas && typeof window.Chart === 'function') {
    var roomId = chartCanvas.getAttribute('data-room-id');
    fetch('/api/v1/rooms/' + roomId + '/readings?limit=20', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (payload) {
        if (!payload || !Array.isArray(payload.readings)) return;
        new window.Chart(chartCanvas, {
          type: 'line',
          data: {
            labels: payload.readings.map(function (x) { return x.timestamp; }),
            datasets: [{ label: 'dBA', data: payload.readings.map(function (x) { return x.db_avg; }), borderColor: '#1d4ed8' }]
          }
        });
      })
      .catch(function () {});
  }
})();
