from app import create_app
from app.config import Config
from app.extensions import db
from app.models.user import User
from app.models.room import Room
from app.models.device import Device
from app.models.alert import AlertEvent


class TestUIConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    DB_PATH = ':memory:'
    CSRF_ENABLED = False


def test_ui_modal_and_routes_wiring():
    app = create_app(TestUIConfig)

    with app.app_context():
        db.create_all()
        user = User(username='petugas_ui', role='STAFF')
        user.set_password('secret123')
        room = Room(name='Ruang Uji UI', floor=1)
        db.session.add_all([user, room])
        db.session.commit()

        alert = AlertEvent(room_id=room.id, level='RIBUT', trigger_db=72.0, status='OPEN')
        db.session.add(alert)
        db.session.commit()
        alert_id = alert.id
        room_id = room.id

    client = app.test_client()
    client.post('/login', data={'username': 'petugas_ui', 'password': 'secret123'})

    dev_page = client.get('/devices')
    assert b'data-modal-open="modal-register-device"' in dev_page.data
    reg = client.post('/devices/register', data={
        'device_id': 'ESP32-UI-01',
        'mac_address': 'AA:BB:CC:DD:EE:01',
        'room_id': str(room_id),
        'sensor_type': 'INMP441_I2S',
    }, follow_redirects=True)
    assert reg.status_code == 200
    assert b'ESP32-UI-01' in reg.data

    detail = client.get(f'/rooms/{room_id}')
    assert b'id="roomNoiseChart"' in detail.data

    ack = client.post('/alerts/acknowledge', data={
        'alert_id': str(alert_id),
        'action_notes': 'Sudah ditegur petugas',
    }, follow_redirects=True)
    assert ack.status_code == 200
    assert b'Telah Ditinjau' in ack.data

def test_no_inline_scripts_or_handlers():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        user = User(username='csp_check', role='admin')
        user.set_password('secret123')
        db.session.add(user)
        db.session.commit()

    client = app.test_client()
    login_page = client.get('/login')
    assert b'<script>' not in login_page.data
    assert b'onclick=' not in login_page.data

    client.post('/login', data={'username': 'csp_check', 'password': 'secret123'})
    for route in ['/dashboard', '/devices', '/alerts', '/settings', '/system']:
        resp = client.get(route)
        assert resp.status_code == 200
        assert b'<script>' not in resp.data
        assert b'onclick=' not in resp.data

def test_login_renders_form_and_logout_works():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    res = client.get('/login')
    assert res.status_code == 200
    assert b'name="username"' in res.data
    assert b'name="password"' in res.data
    assert b'id="theme-toggle"' in res.data

    login_res = client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    assert login_res.status_code == 302
    assert '/dashboard' in login_res.headers['Location']

    logout_res = client.get('/logout')
    assert logout_res.status_code == 302
    assert '/login' in logout_res.headers['Location']

def test_plan_requirements_crud_and_clean_ui():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    # Empty state & sidebar checks
    dash = client.get('/dashboard')
    assert dash.status_code == 200
    assert b'Status Sistem & Tunnel' not in dash.data
    assert b'Manajemen User' in dash.data
    assert b'dark:bg-zinc-950' in dash.data

    # Room CRUD
    client.post('/rooms/create', data={'name': 'Ruang Uji', 'floor': '2', 'threshold_normal': '45', 'threshold_warning': '55', 'threshold_noisy': '65', 'threshold_peak': '85'})
    with app.app_context():
        r = Room.query.filter_by(name='Ruang Uji').first()
        assert r is not None
        rid = r.id

    # Room detail switcher
    detail = client.get(f'/rooms/{rid}')
    assert detail.status_code == 200
    assert b'id="room-switcher"' in detail.data

    # Devices page & modal checks (no mac_address, no ingress_path)
    devs = client.get('/devices')
    assert devs.status_code == 200
    assert b'name="mac_address"' not in devs.data
    assert b'name="ingress_path"' not in devs.data
    assert b'name="sensor_types[]"' in devs.data

    client.post('/devices/register', data={'device_id': 'ESP32-TEST-1', 'device_name': 'Node 1', 'room_id': str(rid), 'sensor_type': 'KY-037'})
    with app.app_context():
        d = Device.query.filter_by(device_code='ESP32-TEST-1').first()
        assert d is not None and d.sensor_type == 'KY-037'
        did = d.id

    client.post(f'/devices/{did}/edit', data={'device_name': 'Node Updated', 'room_id': str(rid), 'sensor_type': 'INMP441'})
    client.post(f'/devices/{did}/delete')

    # User CRUD
    users_page = client.get('/users')
    assert users_page.status_code == 200
    client.post('/users/create', data={'username': 'petugas_baru', 'password': 'secret', 'role': 'petugas'})
    with app.app_context():
        u = User.query.filter_by(username='petugas_baru').first()
        assert u is not None
        uid = u.id
    client.post(f'/users/{uid}/edit', data={'role': 'admin', 'is_active': '1'})
    client.post(f'/users/{uid}/delete')
    client.post(f'/rooms/{rid}/delete')

def test_notifications_logs_and_latency():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    notif = client.get('/notifications')
    assert notif.status_code == 200
    assert b'Hushhh v0.0.1' in notif.data
    assert b'name="message_template"' in notif.data

    save_notif = client.post('/notifications', data={
        'telegram_enabled': '1',
        'bot_token': '123:abc',
        'chat_id': '-1001',
        'message_template': 'TEST {room} {db}',
    })
    assert save_notif.status_code == 302

    logs_page = client.get('/logs')
    assert logs_page.status_code == 200
    assert b'UPDATE_NOTIFICATION_CONFIG' in logs_page.data

def test_login_flash_isolation_and_prg_reset():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    # Non-auth flash (e.g. token) must NOT appear on /login
    with client.session_transaction() as sess:
        sess['_flashes'] = [('success', 'Token baru ESP32-R01: SECRET_TOKEN')]
    login_page = client.get('/login')
    assert b'Token baru ESP32-R01' not in login_page.data

    # Failed POST /login uses PRG redirect and resets error on refresh
    bad = client.post('/login', data={'username': 'admin', 'password': 'wrong'})
    assert bad.status_code == 302
    first_get = client.get('/login')
    assert b'Username atau password tidak valid.' in first_get.data
    refresh_get = client.get('/login')
    assert b'Username atau password tidak valid.' not in refresh_get.data

def test_logs_timezone_switch():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    resp = client.post('/logs', data={'timezone': 'WITA'}, follow_redirects=True)
    assert resp.status_code == 200
    assert b'Waktu (WITA)' in resp.data

def test_admin_only_users_tab_and_username_edit():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        petugas = User(username='petugas1', role='petugas')
        petugas.set_password('petugas123')
        db.session.add_all([admin, petugas])
        db.session.commit()
        petugas_id = petugas.id

    client = app.test_client()
    # Petugas must not see Manajemen User tab or access /users
    client.post('/login', data={'username': 'petugas1', 'password': 'petugas123'})
    dash_p = client.get('/dashboard')
    assert b'/users' not in dash_p.data
    assert client.get('/users').status_code == 403
    client.get('/logout')

    # Admin sees /users tab and can edit username
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    dash_a = client.get('/dashboard')
    assert b'/users' in dash_a.data
    edit_resp = client.post(f'/users/{petugas_id}/edit', data={
        'username': 'petugas_baru',
        'role': 'petugas',
        'is_active': '1',
    }, follow_redirects=True)
    assert edit_resp.status_code == 200
    assert b'petugas_baru' in edit_resp.data


def test_admin_cannot_self_downgrade_or_deactivate():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()
        admin_id = admin.id

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    r1 = client.post(f'/users/{admin_id}/edit', data={
        'username': 'admin',
        'role': 'petugas',
        'is_active': '1',
    }, follow_redirects=True)
    assert b'Tidak dapat mengubah role akun yang sedang login' in r1.data

    r2 = client.post(f'/users/{admin_id}/edit', data={
        'username': 'admin',
        'role': 'admin',
        'is_active': '0',
    }, follow_redirects=True)
    assert b'Tidak dapat menonaktifkan akun yang sedang login' in r2.data

    with app.app_context():
        a = db.session.get(User, admin_id)
        assert a.role == 'admin'
        assert a.is_active is True

def test_audit_logs_and_device_token_and_integer_thresholds():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    # Create room with whole thresholds
    client.post('/rooms/create', data={
        'name': 'Ruang Tes Audit',
        'floor': '1',
        'threshold_normal': '48.7',
        'threshold_warning': '58',
        'threshold_noisy': '68',
        'threshold_peak': '88',
    }, follow_redirects=True)

    # Register device and verify masked token + reveal attribute
    client.post('/devices/register', data={
        'device_id': 'ESP32-TOK-01',
        'device_name': 'Node Token',
        'sensor_type': 'INMP441',
    }, follow_redirects=True)
    dev_page = client.get('/devices')
    assert b'data-toggle-token' in dev_page.data
    assert b'data-token-value=' in dev_page.data

    # Verify AuditLogs recorded in /logs
    logs_page = client.get('/logs')
    assert b'ROOM_CREATE' in logs_page.data
    assert b'DEVICE_REGISTER' in logs_page.data

    # Verify Telegram guide exists in /notifications
    notif_page = client.get('/notifications')
    assert b'@BotFather' in notif_page.data
    assert b'getUpdates' in notif_page.data

    with app.app_context():
        from app.models.room import Room
        r = Room.query.filter_by(name='Ruang Tes Audit').first()
        assert r is not None
        assert r.threshold_normal == 48.0


def test_ingest_optional_ids_and_remote_actuator_control():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin_act', role='ADMIN')
        admin.set_password('secret123')
        room = Room(name='Ruang Aktuator', floor=1)
        db.session.add_all([admin, room])
        db.session.commit()

        dev = Device(device_code='ESP32-ACT1', name='Node KY', room_id=room.id, sensor_type='KY-037_DUAL')
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()
        dev_id = dev.id

    client = app.test_client()
    client.post('/login', data={'username': 'admin_act', 'password': 'secret123'})

    res = client.post(f'/devices/{dev_id}/actuator', data={'mode': 'ON'}, follow_redirects=True)
    assert res.status_code == 200
    assert b'Mode LED ESP32-ACT1 diubah ke ON' in res.data

    ingest_res = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={
            'timestamp': int(__import__('time').time()),
            'seq_number': 901,
            'nonce': 'n-opt-901',
            'db_avg': 52.0,
            'db_peak': 58.0,
        },
    )
    assert ingest_res.status_code == 201
    data = ingest_res.get_json()
    assert data['actuator_mode'] == 'ON'
    assert data['warning_db'] is not None

def test_raw_samples_ingest_server_db_and_led_on():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin_raw', role='ADMIN')
        admin.set_password('secret123')
        r = Room(name='Ruang Raw', floor=1, threshold_warning=55.0)
        db.session.add_all([admin, r])
        db.session.commit()

        dev = Device(device_code='ESP32-RAW1', name='Node Raw', room_id=r.id, sensor_type='KY-037_DUAL', actuator_mode='AUTO', db_offset=95.0)
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()
        dev_id = dev.id

    client = app.test_client()
    t_res = client.get('/api/v1/time')
    srv_ts = t_res.get_json()['server_time_utc']

    # Out-of-range ADC sample (>4095) must be rejected (saved=0)
    bad = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'raw-bad-1', 'samples1': [2048, 5000], 'samples2': [2048, 2048]},
    )
    assert bad.status_code == 201
    assert bad.get_json()['saved_readings'] == 0

    # Loud raw samples -> server computes dB >= threshold_warning -> led_on=True
    loud1 = [2048 + (900 if i % 2 == 0 else -900) for i in range(64)]
    loud2 = [2048 + (850 if i % 2 == 0 else -850) for i in range(64)]
    ok = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 2, 'nonce': 'raw-ok-1', 'samples1': loud1, 'samples2': loud2},
    )
    assert ok.status_code == 201
    data = ok.get_json()
    assert data['saved_readings'] == 1
    assert data['led_on'] is True

    # Update db_offset via web UI
    client.post('/login', data={'username': 'admin_raw', 'password': 'secret123'})
    off_res = client.post(f'/devices/{dev_id}/offset', data={'db_offset': '88.5'}, follow_redirects=True)
    assert off_res.status_code == 200
    with app.app_context():
        assert db.session.get(Device, dev_id).db_offset == 88.5


def test_dynamic_channels_ingest_1_and_3_pins():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        r = Room(name='Ruang Dinamis', floor=2, threshold_warning=55.0)
        db.session.add(r)
        db.session.commit()

        dev = Device(device_code='ESP32-DYN1', name='Node Dyn', room_id=r.id, sensor_type='KY-037_3CH', actuator_mode='AUTO', db_offset=95.0)
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()

    client = app.test_client()
    srv_ts = client.get('/api/v1/time').get_json()['server_time_utc']

    # 0 channels -> rejected (saved_readings == 0)
    empty = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'dyn-0', 'channels': []},
    )
    assert empty.status_code == 201
    assert empty.get_json()['saved_readings'] == 0

    # 1 pin channel -> accepted
    ch1 = [2048 + (900 if i % 2 == 0 else -900) for i in range(64)]
    one = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 2, 'nonce': 'dyn-1', 'channels': [ch1]},
    )
    assert one.status_code == 201
    assert one.get_json()['saved_readings'] == 1
    assert one.get_json()['led_on'] is True

    # 3 pin channels -> accepted
    ch2 = [2048 + (800 if i % 2 == 0 else -800) for i in range(64)]
    ch3 = [2048 + (750 if i % 2 == 0 else -750) for i in range(64)]
    three = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {token}'},
        json={'timestamp': srv_ts, 'seq_number': 3, 'nonce': 'dyn-3', 'channels': [ch1, ch2, ch3]},
    )
    assert three.status_code == 201
    assert three.get_json()['saved_readings'] == 1
    assert three.get_json()['led_on'] is True


def test_room_detail_cards_and_readings_api():
    from datetime import datetime, timezone
    from app.models.alert import AlertEvent, AppSetting
    from app.models.alert import AlertEvent, AppSetting
    from app.models.reading import Reading
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        u = User(username='viewer1', role='admin', is_active=True)
        u.set_password('secret123')
        r = Room(name='Ruang Baca Utama', floor=1)
        db.session.add_all([u, r])
        db.session.commit()
        dev = Device(device_code='ESP32-TST1', name='Node 1', room_id=r.id, sensor_type='KY-037')
        db.session.add(dev)
        db.session.flush()
        dev.generate_token()
        db.session.add(Reading(device_id=dev.id, room_id=r.id, db_avg=52.3, db_peak=61.4, seq_number=1, nonce='n-room-1', measured_at=datetime.now(timezone.utc), ingress_path='LAN'))
        db.session.commit()
        room_id = r.id

    client = app.test_client()
    client.post('/login', data={'username': 'viewer1', 'password': 'secret123'})

    page = client.get(f'/rooms/{room_id}')
    assert page.status_code == 200
    html = page.get_data(as_text=True)
    assert 'id="room-avg-db"' in html
    assert 'id="room-peak-db"' in html
    assert 'Data Terkirim (dB)' in html
    assert 'Puncak (dB)' not in html

    api = client.get(f'/api/v1/rooms/{room_id}/readings')
    assert api.status_code == 200
    data = api.get_json()
    assert 'leq_30s' in data and 'db_peak' in data
    assert data['readings'][0]['time_str']


def test_ingest_single_db_and_server_computes_avg_peak():
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        u = User(username='adm_db', role='admin', is_active=True)
        u.set_password('secret123')
        r = Room(name='Ruang Diskusi', floor=2, threshold_warning=60.0)
        db.session.add_all([u, r])
        db.session.commit()
        dev = Device(device_code='ESP32-DB1', name='Node DB', room_id=r.id, sensor_type='KY-037')
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()
        room_id = r.id

    client = app.test_client()
    srv_ts = client.get('/api/v1/time').get_json()['server_time_utc']
    r1 = client.post('/api/v1/ingest', headers={'Authorization': f'Bearer {token}'}, json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'db-1', 'db': 72.5})
    r2 = client.post('/api/v1/ingest', headers={'Authorization': f'Bearer {token}'}, json={'timestamp': srv_ts, 'seq_number': 2, 'nonce': 'db-2', 'db': 45.0})
    assert r1.status_code == 201 and r1.get_json()['saved_readings'] == 1
    assert r2.status_code == 201 and r2.get_json()['saved_readings'] == 1

    client.post('/login', data={'username': 'adm_db', 'password': 'secret123'})
    api = client.get(f'/api/v1/rooms/{room_id}/readings')
    assert api.status_code == 200
    data = api.get_json()
    assert data['db_peak'] == 72.5
    assert data['leq_30s'] > 45.0


def test_timezone_utc_conversion_and_esp32_no_vrms():
    from datetime import datetime, timezone
    from app.models.alert import AppSetting, format_dt_tz

    app = create_app(TestUIConfig)
    dt_utc = datetime(2026, 12, 5, 1, 2, 3, tzinfo=timezone.utc)
    with app.app_context():
        db.create_all()
        assert format_dt_tz(dt_utc, 'UTC') == '2026-12-05 01:02:03 UTC'
        assert format_dt_tz(dt_utc, 'WIB') == '2026-12-05 08:02:03 WIB'
        assert format_dt_tz(dt_utc, 'WITA') == '2026-12-05 09:02:03 WITA'
        assert format_dt_tz(dt_utc, 'WIT') == '2026-12-05 10:02:03 WIT'
        AppSetting.set_val('display_timezone', 'WITA')
        db.session.commit()
        rendered = app.jinja_env.filters['format_tz'](dt_utc)
        assert rendered == '2026-12-05 09:02:03 WITA'

    with open('firmware/esp32_hushhh/esp32_hushhh.ino', 'r', encoding='utf-8') as f:
        ino = f.read().lower()
    assert 'vrms' not in ino


def test_per_device_db_and_display_timezone_and_sidebar_polling():
    from app.models.alert import AppSetting
    app = create_app(TestUIConfig)
    client = app.test_client()
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        room = Room(name='Ruang Baca 1', floor=1)
        db.session.add_all([admin, room])
        db.session.flush()
        dev1 = Device(device_code='ESP32-R01', name='Node Ruang 1A', room_id=room.id, sensor_type='KY-037', status='ONLINE')
        dev2 = Device(device_code='ESP32-R01B', name='Node Ruang 1B', room_id=room.id, sensor_type='KY-037', status='ONLINE')
        db.session.add_all([dev1, dev2])
        db.session.flush()
        tok1 = dev1.generate_token()
        tok2 = dev2.generate_token()
        AppSetting.set_val('display_timezone', 'WITA')
        db.session.commit()
        room_id = room.id

    srv_ts = client.get('/api/v1/time').get_json()['server_time_utc']
    r1 = client.post('/api/v1/ingest', json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'n1', 'db': 52.4}, headers={'Authorization': f'Bearer {tok1}'})
    r2 = client.post('/api/v1/ingest', json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'n2', 'db': 61.8}, headers={'Authorization': f'Bearer {tok2}'})
    assert r1.status_code == 201 and r2.status_code == 201

    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    res_api = client.get(f'/api/v1/rooms/{room_id}/readings')
    assert res_api.status_code == 200
    payload = res_api.get_json()
    assert any(d['device_code'] == 'ESP32-R01' and d['latest_db'] == 52.4 for d in payload['devices'])
    assert any(d['device_code'] == 'ESP32-R01B' and d['latest_db'] == 61.8 for d in payload['devices'])
    assert all('device_code' in item for item in payload['readings'])

    res_room = client.get(f'/rooms/{room_id}')
    assert res_room.status_code == 200
    html_room = res_room.get_data(as_text=True)
    assert 'ESP32-R01' in html_room and '52.4 dB' in html_room
    assert 'ESP32-R01B' in html_room and '61.8 dB' in html_room

    res_dev = client.get('/devices')
    assert res_dev.status_code == 200
    html_dev = res_dev.get_data(as_text=True)
    assert '52.4 dB' in html_dev and 'WITA' in html_dev

    with open('frontend/js/telemetry.js', 'r', encoding='utf-8') as f:
        js = f.read()
    assert 'res.finalUrl' in js
    assert "'/settings'" in js and "'/notifications'" in js and "'/users'" in js
    assert 'flash-messages' in js and '5000' in js


def test_resolved_alert_naive_datetime_cooldown_no_500():
    from datetime import datetime, timezone, timedelta
    from app.models.alert import AlertEvent
    app = create_app(TestUIConfig)
    client = app.test_client()
    with app.app_context():
        db.create_all()
        r = Room(name='Ruang Cooldown', floor=1, threshold_warning=55.0, threshold_noisy=65.0, cooldown_seconds=60)
        db.session.add(r)
        db.session.flush()
        dev = Device(device_code='ESP32-CD1', name='Node CD', room_id=r.id, sensor_type='KY-037')
        db.session.add(dev)
        db.session.flush()
        tok = dev.generate_token()
        ev = AlertEvent(
            room_id=r.id,
            status='RESOLVED',
            level='RIBUT',
            trigger_db=70.0,
            started_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=5),
            resolved_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=2),
        )
        db.session.add(ev)
        db.session.commit()

    srv_ts = client.get('/api/v1/time').get_json()['server_time_utc']
    res = client.post('/api/v1/ingest', json={'timestamp': srv_ts, 'seq_number': 1, 'nonce': 'cd-1', 'db': 69.8}, headers={'Authorization': f'Bearer {tok}'})
    assert res.status_code == 201


def test_rule_engine_window_5s_and_settings_form():
    from app.services.classifier import RuleBasedClassifier
    app = create_app(TestUIConfig)
    client = app.test_client()
    with app.app_context():
        db.create_all()
        u = User(username='admin', role='admin')
        u.set_password('admin123')
        r = Room(name='Ruang Rule', floor=1, threshold_warning=55.0, threshold_noisy=65.0)
        db.session.add_all([u, r])
        db.session.commit()
        assert RuleBasedClassifier.get_window_seconds() == 5

    client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    res = client.post('/settings', data={'action': 'save_rule', 'leq_window_seconds': '8', 'hysteresis_db': '3'}, follow_redirects=True)
    assert res.status_code == 200
    html = res.get_data(as_text=True)
    assert 'Jendela Leq 8 detik' in html
    with app.app_context():
        assert RuleBasedClassifier.get_window_seconds() == 8
        assert RuleBasedClassifier.get_hysteresis_db() == 3.0


def test_alert_tracks_triggering_device_name():
    from datetime import datetime, timezone
    app = create_app(TestUIConfig)
    client = app.test_client()
    with app.app_context():
        db.create_all()
        u = User(username='admin', role='admin')
        u.set_password('admin123')
        r = Room(name='Ruang Baca', floor=2, threshold_warning=55.0, threshold_noisy=65.0, threshold_peak=80.0)
        db.session.add_all([u, r])
        db.session.commit()
        d1 = Device(device_code='ESP32-A', name='Node Pojok Kiri', room_id=r.id)
        d2 = Device(device_code='ESP32-B', name='Node Meja Tengah', room_id=r.id)
        db.session.add_all([d1, d2])
        db.session.flush()
        tok1 = d1.generate_token()
        tok2 = d2.generate_token()
        db.session.commit()

    now_ts = int(datetime.now(timezone.utc).timestamp())
    res1 = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {tok1}'},
        json={'db': 60.0, 'timestamp': now_ts, 'seq_number': 1, 'nonce': f'dev1-{now_ts}'},
    )
    assert res1.status_code == 201
    res2 = client.post(
        '/api/v1/ingest',
        headers={'Authorization': f'Bearer {tok2}'},
        json={'db': 72.0, 'timestamp': now_ts + 1, 'seq_number': 2, 'nonce': f'dev2-{now_ts}'},
    )
    assert res2.status_code == 201

    client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    alerts_html = client.get('/alerts').get_data(as_text=True)
    assert 'Node Meja Tengah' in alerts_html
    assert 'Lantai 2' in alerts_html


def test_auto_resolve_sends_telegram_notification(monkeypatch):
    from datetime import datetime, timedelta, timezone
    from app.models.alert import AlertEvent, AppSetting
    from app.models.reading import Reading
    from app.services.telegram import TelegramNotifier

    app = create_app(TestUIConfig)
    sent_messages = []
    monkeypatch.setattr(TelegramNotifier, 'send_raw', staticmethod(lambda token, chat_id, text: sent_messages.append(text) or True))

    with app.app_context():
        db.create_all()
        AppSetting.set_val('telegram_enabled', '1')
        AppSetting.set_val('telegram_bot_token', 'dummy-bot-token')
        AppSetting.set_val('telegram_chat_id', '123456')
        room = Room(name='Ruang Resolve TG', floor=1, threshold_normal=45.0, threshold_warning=55.0, threshold_noisy=65.0, threshold_peak=80.0, cooldown_seconds=0)
        db.session.add(room)
        db.session.flush()
        dev = Device(device_code='ESP32-RS1', name='Node Resolve', room_id=room.id, status='ONLINE')
        db.session.add(dev)
        db.session.flush()
        raw_tok = dev.generate_token()
        db.session.commit()
        room_id = room.id

    client = app.test_client()
    headers = {'Authorization': f'Bearer {raw_tok}'}
    now_ts = int(datetime.now(timezone.utc).timestamp())
    r1 = client.post('/api/v1/ingest', json={'db': 72.0, 'timestamp': now_ts, 'seq_number': 1, 'nonce': f'rs1-{now_ts}'}, headers=headers)
    assert r1.status_code == 201

    with app.app_context():
        for r in Reading.query.filter_by(room_id=room_id).all():
            r.measured_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        db.session.commit()

    r2 = client.post('/api/v1/ingest', json={'db': 40.0, 'timestamp': now_ts + 1, 'seq_number': 2, 'nonce': f'rs2-{now_ts}'}, headers=headers)
    assert r2.status_code == 201

    with app.app_context():
        ev = AlertEvent.query.filter_by(room_id=room_id).first()
        assert ev is not None
        assert ev.status == 'RESOLVED'

    assert any('RESOLVED: KEBISINGAN KEMBALI NORMAL' in m for m in sent_messages)


def test_delete_device_with_alert_events_does_not_fail_fk():
    from datetime import datetime, timezone
    from app.models.alert import AlertEvent

    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        room = Room(name='Ruang Del Dev', floor=1)
        db.session.add(room)
        db.session.flush()
        dev = Device(device_code='ESP32-DEL1', name='Node Del', room_id=room.id, status='ONLINE')
        db.session.add(dev)
        db.session.flush()
        raw_tok = dev.generate_token()
        db.session.commit()
        dev_id = dev.id
        room_id = room.id

    client = app.test_client()
    now_ts = int(datetime.now(timezone.utc).timestamp())
    r1 = client.post('/api/v1/ingest', json={'db': 75.0, 'timestamp': now_ts, 'seq_number': 1, 'nonce': f'del-{now_ts}'}, headers={'Authorization': f'Bearer {raw_tok}'})
    assert r1.status_code == 201

    client.post('/login', data={'username': 'admin', 'password': 'admin123'})
    resp = client.post(f'/devices/{dev_id}/delete')
    assert resp.status_code == 302

    with app.app_context():
        assert db.session.get(Device, dev_id) is None
        ev = AlertEvent.query.filter_by(room_id=room_id).first()
        assert ev is not None
        assert ev.device_id is None


def test_notifications_resolved_template_editable(monkeypatch):
    from app.models.alert import AlertEvent, AppSetting
    from app.services.telegram import TelegramNotifier

    app = create_app(TestUIConfig)
    sent_messages = []
    monkeypatch.setattr(TelegramNotifier, 'send_raw', staticmethod(lambda token, chat_id, text: sent_messages.append(text) or True))

    with app.app_context():
        db.create_all()
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)
        room = Room(name='Ruang Tenang', floor=2)
        db.session.add(room)
        db.session.commit()
        room_id = room.id

    client = app.test_client()
    client.post('/login', data={'username': 'admin', 'password': 'admin123'})

    get_resp = client.get('/notifications')
    assert get_resp.status_code == 200
    assert 'resolved_template' in get_resp.get_data(as_text=True)

    post_resp = client.post('/notifications', data={
        'telegram_enabled': '1',
        'bot_token': 'tok-123',
        'chat_id': '999',
        'message_template': 'ALERT {room} {db}',
        'resolved_template': 'AMAN: {room} kini {db} dBA ({status})',
    })
    assert post_resp.status_code == 302

    with app.app_context():
        assert AppSetting.get_val('telegram_resolved_template') == 'AMAN: {room} kini {db} dBA ({status})'
        room_obj = db.session.get(Room, room_id)
        ev = AlertEvent(room_id=room_obj.id, level='WASPADA', trigger_db=58.0, status='RESOLVED')
        db.session.add(ev)
        db.session.flush()
        ok = TelegramNotifier.send_resolved(ev, room_obj, current_db=42.5)
        assert ok is True

    assert sent_messages == ['AMAN: Ruang Tenang kini 42.5 dBA (RESOLVED)']


def test_waspada_escalation_to_ribut_sends_telegram_notification(monkeypatch):
    import time
    from app.models.alert import AppSetting
    from app.services.telegram import TelegramNotifier

    app = create_app(TestUIConfig)
    sent_messages = []
    monkeypatch.setattr(TelegramNotifier, 'send_raw', staticmethod(lambda token, chat_id, text: sent_messages.append(text) or True))

    with app.app_context():
        db.create_all()
        AppSetting.set_val('telegram_enabled', '1')
        AppSetting.set_val('telegram_bot_token', 'tok-123')
        AppSetting.set_val('telegram_chat_id', '999')
        room = Room(name='Ruang Eskalasi', floor=1, threshold_normal=45.0, threshold_warning=55.0, threshold_noisy=65.0, threshold_peak=80.0, cooldown_seconds=0)
        db.session.add(room)
        db.session.flush()
        dev = Device(device_code='ESP-ESC-1', name='Node Escalate', room_id=room.id, status='ONLINE')
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()
        room_id = room.id

    client = app.test_client()
    now_ts = int(time.time())

    # 1. Trigger WASPADA (58 dB)
    r1 = client.post('/api/v1/ingest', headers={'Authorization': f'Bearer {token}'}, json={
        'device_id': 'ESP-ESC-1', 'room_id': room_id, 'timestamp': now_ts, 'seq_number': 1, 'nonce': 'esc-n1', 'db_avg': 58.0, 'db_peak': 60.0
    })
    assert r1.status_code == 201
    assert r1.get_json()['room_status'] == 'WASPADA'
    assert len(sent_messages) == 1
    assert 'WASPADA' in sent_messages[0]

    # 2. Escalate to RIBUT via peak trigger (82 dB >= 80 dB)
    r2 = client.post('/api/v1/ingest', headers={'Authorization': f'Bearer {token}'}, json={
        'device_id': 'ESP-ESC-1', 'room_id': room_id, 'timestamp': now_ts + 1, 'seq_number': 2, 'nonce': 'esc-n2', 'db_avg': 72.0, 'db_peak': 82.0
    })
    assert r2.status_code == 201
    assert r2.get_json()['room_status'] == 'RIBUT'
    assert len(sent_messages) == 2
    assert 'RIBUT' in sent_messages[1]


def test_auto_init_seeds_only_admin_user(tmp_path):
    """ensure_database_ready membuat tabel & hanya seed 1 user admin/admin123."""
    from app import create_app, ensure_database_ready
    from app.config import Config
    from app.models.user import User
    from app.models.room import Room
    from app.models.device import Device

    db_file = tmp_path / 'auto_init.sqlite'
    class TestAutoCfg(Config):
        TESTING = True
        DB_PATH = str(db_file)
        SQLALCHEMY_DATABASE_URI = f'sqlite:///{db_file}'
        WTF_CSRF_ENABLED = False
        CSRF_ENABLED = False

    app = create_app(TestAutoCfg)
    ensure_database_ready(app)
    with app.app_context():
        users = User.query.all()
        assert len(users) == 1
        assert users[0].username == 'admin'
        assert users[0].check_password('admin123')
        assert Room.query.count() == 0
        assert Device.query.count() == 0


def test_multisensor_ingest_unlimited_and_remote_calibration():
    """Multi-sensor (10 sensor tanpa batas) dirata-ratakan di server & kalibrasi remote Opsi A."""
    import time
    from app.models.reading import Reading

    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User.query.filter_by(username='admin').first()
        if not admin:
            admin = User(username='admin', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)
        room = Room(name='Ruang Multi', floor=2, threshold_normal=45, threshold_warning=55, threshold_noisy=65, threshold_peak=80)
        db.session.add(room)
        db.session.flush()
        dev = Device(device_code='ESP-MULTI-1', name='Multi Node', sensor_type='KY-037', room_id=room.id)
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()
        dev_id = dev.id
        room_id = room.id

        client = app.test_client()
        client.post('/login', data={'username': 'admin', 'password': 'admin123'})
        cal_res = client.post(f'/devices/{dev_id}/calibrate', data={'target_db': '46.5'}, follow_redirects=True)
        assert cal_res.status_code == 200

        sensors = [{'pin': 30 + i, 'label': f'S{i+1}', 'db': 40.0 + i} for i in range(10)]
        res = client.post('/api/v1/ingest', json={
            'timestamp': int(time.time()),
            'seq_number': 1,
            'nonce': 'multi10calnonce1',
            'db': 40.0,
            'sensors': sensors,
        }, headers={'Authorization': f'Bearer {token}'})
        assert res.status_code == 201
        body = res.get_json()
        assert body.get('cal_target_db') == 46.5

        r_row = Reading.query.filter_by(device_id=dev_id).first()
        assert r_row.db_avg == 44.5
        assert r_row.db_peak == 49.0
        dev_refreshed = db.session.get(Device, dev_id)
        assert dev_refreshed.pending_cal_db is None
        assert dev_refreshed.last_cal_db == 46.5
        assert len(dev_refreshed.last_sensors) == 10

        room_api = client.get(f'/api/v1/rooms/{room_id}/readings')
        assert room_api.status_code == 200
        assert len(room_api.get_json()['devices'][0]['sensors']) == 10


def test_multiple_sensor_types_button_and_calibration_minmax_ui():
    """Form sensor_types[] menyimpan multi-tipe, /devices tampilkan Min/Max kalibrasi, & validasi range."""
    import time
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User.query.filter_by(username='admin').first()
        if not admin:
            admin = User(username='admin', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)
        room = Room(name='Ruang Tipe', floor=1, threshold_normal=45, threshold_warning=55, threshold_noisy=65, threshold_peak=80)
        db.session.add(room)
        db.session.commit()
        room_id = room.id

        client = app.test_client()
        client.post('/login', data={'username': 'admin', 'password': 'admin123'})
        res_reg = client.post('/devices/register', data={
            'device_id': 'ESP-MIX-1',
            'device_name': 'Mixed Node',
            'room_id': str(room_id),
            'sensor_types[]': ['KY-037', 'MAX9814'],
        }, follow_redirects=True)
        assert res_reg.status_code == 200
        dev = Device.query.filter_by(device_code='ESP-MIX-1').first()
        assert dev.sensor_type == 'KY-037, MAX9814'
        token = dev.generate_token()
        db.session.commit()

        assert client.post('/api/v1/ingest', json={
            'timestamp': int(time.time()),
            'seq_number': 1,
            'nonce': 'mixtypesnonce01',
            'db': 50.0,
            'sensors': [
                {'pin': 36, 'label': 'S1', 'db': 48.0},
                {'pin': 39, 'label': 'S2', 'db': 52.0},
            ],
        }, headers={'Authorization': f'Bearer {token}'}).status_code == 201

        dev_page = client.get('/devices').get_data(as_text=True)
        assert 'Min 30.0 - Max 120.0 dB' in dev_page
        assert 'S1 (GPIO 36) • KY-037: 48.0 dB' in dev_page
        assert 'S2 (GPIO 39) • MAX9814: 52.0 dB' in dev_page

        bad_cal = client.post(f'/devices/{dev.id}/calibrate', data={'target_db': '150.0'}, follow_redirects=True)
        assert '30.0 - 120.0 dB' in bad_cal.get_data(as_text=True)
        db.session.refresh(dev)
        assert dev.pending_cal_db is None


def test_dark_mode_no_flash_head_script():
    """Pastikan theme-init.js dimuat di <head> sebelum CSS pada dashboard & login agar tidak flash putih."""
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User.query.filter_by(username='admin').first()
        if not admin:
            admin = User(username='admin', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)
            db.session.commit()
        client = app.test_client()
        login_html = client.get('/login').get_data(as_text=True)
        assert login_html.index('js/theme-init.js') < login_html.index('css/main.css')
        assert client.get('/frontend/js/theme-init.js').status_code == 200
        client.post('/login', data={'username': 'admin', 'password': 'admin123'})
        dash_html = client.get('/dashboard').get_data(as_text=True)
        assert dash_html.index('js/theme-init.js') < dash_html.index('css/main.css')


def test_polling_preserves_dirty_inputs_across_forms():
    """Pastikan polling refreshMainPartial menyimpan dan mengembalikan input dirty di semua halaman form."""
    app = create_app(TestUIConfig)
    with app.app_context():
        db.create_all()
        admin = User.query.filter_by(username='admin').first()
        if not admin:
            admin = User(username='admin', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)
        if not Room.query.first():
            db.session.add(Room(name='Ruang Tes Input', floor='1'))
        db.session.commit()

        client = app.test_client()
        client.post('/login', data={'username': 'admin', 'password': 'admin123'})

        js = client.get('/frontend/js/telemetry.js').get_data(as_text=True)
        for marker in ('getFieldKey', 'captureDirtyInputs', 'restoreDirtyInputs', 'data-dirty', 'scrollTop'):
            assert marker in js

        settings_html = client.get('/settings').get_data(as_text=True)
        assert 'name="action" value="save_rule"' in settings_html
        assert 'name="room_id"' in settings_html

        notif_html = client.get('/notifications').get_data(as_text=True)
        assert 'id="telegram_enabled"' in notif_html
        assert 'id="message_template"' in notif_html
        assert 'id="resolved_template"' in notif_html

        logs_html = client.get('/logs').get_data(as_text=True)
        assert 'id="timezone"' in logs_html
