import os
import time
from app import create_app
from app.config import Config
from app.extensions import db
from app.models.device import Device
from app.models.room import Room
from app.models.user import User


class TestTTSConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    DB_PATH = ':memory:'
    CSRF_ENABLED = False


def test_tts_send_mute_and_audio_stream(tmp_path):
    app = create_app(TestTTSConfig)
    app.instance_path = str(tmp_path)

    with app.app_context():
        db.create_all()
        admin = User(username='admin_tts', role='admin')
        admin.set_password('secret123')
        room = Room(name='Ruang TTS', floor=1, threshold_warning=60.0, threshold_noisy=70.0)
        db.session.add_all([admin, room])
        db.session.flush()

        dev1 = Device(device_code='ESP32-TTS-1', name='Node 1', room_id=room.id, speaker_enabled=True)
        dev2 = Device(device_code='ESP32-TTS-2', name='Node 2', room_id=room.id, speaker_enabled=False)
        db.session.add_all([dev1, dev2])
        db.session.flush()
        tok1 = dev1.generate_token()
        tok2 = dev2.generate_token()
        db.session.commit()
        dev1_id, dev2_id = dev1.id, dev2.id

    client = app.test_client()
    client.post('/login', data={'username': 'admin_tts', 'password': 'secret123'})

    # Kirim TTS ke semua: hanya dev1 (speaker_enabled=True) yang menerima
    res = client.post('/tts/send', data={'target': 'all', 'tts_text': 'Halo tes'}, follow_redirects=True)
    assert res.status_code == 200

    ts = int(time.time())
    ing1 = client.post('/api/v1/ingest', headers={'Authorization': f'Bearer {tok1}'}, json={
        'timestamp': ts, 'seq_number': 1, 'nonce': 'tts_n1', 'db': 45.0
    })
    assert ing1.status_code == 201
    j1 = ing1.get_json()
    assert j1['speaker_enabled'] is True
    assert 'tts_id' in j1 and j1['tts_url'].startswith('/api/v1/tts/')

    wav = client.get(j1['tts_url'], headers={'Authorization': f'Bearer {tok1}'})
    assert wav.status_code == 200
    assert wav.data[:4] == b'RIFF'

    # Dev2 muted
    ing2 = client.post('/api/v1/ingest', headers={'Authorization': f'Bearer {tok2}'}, json={
        'timestamp': ts, 'seq_number': 1, 'nonce': 'tts_n2', 'db': 45.0
    })
    assert ing2.status_code == 201
    j2 = ing2.get_json()
    assert j2['speaker_enabled'] is False
    assert 'tts_id' not in j2

    # Toggle speaker dev2 ON lalu dev1 OFF
    client.post(f'/devices/{dev2_id}/speaker')
    client.post(f'/devices/{dev1_id}/speaker')
    ing1b = client.post('/api/v1/ingest', headers={'Authorization': f'Bearer {tok1}'}, json={
        'timestamp': ts + 1, 'seq_number': 2, 'nonce': 'tts_n3', 'db': 45.0
    })
    assert ing1b.get_json()['speaker_enabled'] is False


def test_timezone_persists_on_non_log_pages(tmp_path):
    app = create_app(TestTTSConfig)
    app.instance_path = str(tmp_path)
    with app.app_context():
        db.create_all()
        admin = User(username='admin_tz', role='admin')
        admin.set_password('secret123')
        db.session.add(admin)
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin_tz', 'password': 'secret123'})
    r = client.post('/timezone', data={'timezone': 'WITA'}, follow_redirects=True)
    assert r.status_code == 200
    for path in ('/dashboard', '/devices', '/alerts'):
        resp = client.get(path)
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert '<option value="WITA" selected>' in html


def test_latency_ingest_and_badge_render(tmp_path):
    app = create_app(TestTTSConfig)
    app.instance_path = str(tmp_path)
    with app.app_context():
        db.create_all()
        admin = User(username='admin_lat', role='admin')
        admin.set_password('secret123')
        room = Room(name='Ruang Lat', floor=1, threshold_warning=60.0, threshold_noisy=70.0)
        db.session.add_all([admin, room])
        db.session.flush()
        dev = Device(device_code='ESP32-LAT-1', name='Node Lat', room_id=room.id)
        db.session.add(dev)
        db.session.flush()
        token = dev.generate_token()
        db.session.commit()

    client = app.test_client()
    res = client.post(
        '/api/v1/ingest',
        json={'db': 44.0, 'latency_ms': 142, 'timestamp': int(time.time()), 'seq_number': 1, 'nonce': 'latnonce1'},
        headers={'Authorization': f'Bearer {token}'},
    )
    assert res.status_code == 201

    client.post('/login', data={'username': 'admin_lat', 'password': 'secret123'})
    page = client.get('/devices')
    assert page.status_code == 200
    html = page.get_data(as_text=True)
    assert '142 ms' in html
    assert 'bg-amber-50' in html


def test_room_cooldown_seconds_in_settings_and_classifier():
    from datetime import datetime, timedelta, timezone
    from app.models.alert import AlertEvent
    from app.services.classifier import RuleBasedClassifier

    app = create_app(TestTTSConfig)
    with app.app_context():
        db.create_all()
        admin = User(username='admin_cd', role='admin')
        admin.set_password('secret123')
        room = Room(name='Ruang Cooldown', floor=1, threshold_warning=55.0, threshold_noisy=65.0, cooldown_seconds=15)
        db.session.add_all([admin, room])
        db.session.flush()
        room_id = room.id
        db.session.commit()

    client = app.test_client()
    client.post('/login', data={'username': 'admin_cd', 'password': 'secret123'})

    # Update cooldown_seconds via /settings
    res = client.post('/settings', data={
        'room_id': room_id,
        'threshold_normal': 45,
        'threshold_warning': 55,
        'threshold_noisy': 65,
        'threshold_peak': 85,
        'cooldown_seconds': 20,
    }, follow_redirects=True)
    assert res.status_code == 200

    with app.app_context():
        r = db.session.get(Room, room_id)
        assert r.cooldown_seconds == 20

        # Resolved 10s ago (< 20s) -> still in cooldown, no new alert
        resolved_recent = AlertEvent(
            room_id=r.id,
            status='RESOLVED',
            level='WASPADA',
            trigger_db=60.0,
            started_at=datetime.now(timezone.utc) - timedelta(seconds=20),
            resolved_at=datetime.now(timezone.utc) - timedelta(seconds=10),
        )
        db.session.add(resolved_recent)
        db.session.commit()

        eval1 = RuleBasedClassifier.evaluate(r, current_avg=70.0, current_peak=90.0)
        assert eval1['new_alert_created'] is False

        # Resolved 25s ago (>= 20s) -> cooldown passed, new alert created
        resolved_recent.resolved_at = datetime.now(timezone.utc) - timedelta(seconds=25)
        db.session.commit()

        eval2 = RuleBasedClassifier.evaluate(r, current_avg=70.0, current_peak=90.0)
        assert eval2['new_alert_created'] is True


def test_migration_drops_legacy_cooldown_minutes(tmp_path):
    import sqlite3
    from app import ensure_database_ready

    db_file = tmp_path / 'legacy.sqlite'
    conn = sqlite3.connect(str(db_file))
    conn.execute('''
        CREATE TABLE rooms (
            id INTEGER PRIMARY KEY,
            name VARCHAR(64) NOT NULL UNIQUE,
            description TEXT,
            floor INTEGER NOT NULL,
            threshold_normal FLOAT NOT NULL,
            threshold_warning FLOAT NOT NULL,
            threshold_noisy FLOAT NOT NULL,
            threshold_peak FLOAT NOT NULL,
            cooldown_minutes INTEGER NOT NULL,
            created_at DATETIME NOT NULL
        )
    ''')
    conn.execute('''
        INSERT INTO rooms (name, description, floor, threshold_normal, threshold_warning, threshold_noisy, threshold_peak, cooldown_minutes, created_at)
        VALUES ('Ruang Lama', 'Legacy', 1, 45.0, 55.0, 65.0, 85.0, 5, '2026-01-01 00:00:00')
    ''')
    conn.commit()
    conn.close()

    class LegacyConfig(TestTTSConfig):
        DB_PATH = str(db_file)
        SQLALCHEMY_DATABASE_URI = f'sqlite:///{db_file}'

    app = create_app(LegacyConfig)
    ensure_database_ready(app)

    with app.app_context():
        old_room = Room.query.filter_by(name='Ruang Lama').first()
        assert old_room is not None
        assert old_room.cooldown_seconds == 30

        # Creating a new room must succeed without NOT NULL error on cooldown_minutes
        new_room = Room(name='Ruang Baru', floor=2)
        db.session.add(new_room)
        db.session.commit()
        assert new_room.id is not None


