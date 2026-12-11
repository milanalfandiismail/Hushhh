import pytest
import time
import secrets
from datetime import datetime, timezone
from app import create_app
from app.config import Config
from app.extensions import db
from app.models.user import User
from app.models.room import Room
from app.models.device import Device
from app.models.alert import AlertEvent
from app.models.reading import Reading

class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    DB_PATH = ':memory:'
    WTF_CSRF_ENABLED = False
    TELEGRAM_BOT_TOKEN = None
    TELEGRAM_CHAT_ID = None

@pytest.fixture
def client():
    app = create_app(TestConfig)
    with app.test_client() as client:
        with app.app_context():
            db.create_all()

            # Seed Admin
            admin = User(username='admin', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)

            # Seed Room
            room = Room(
                name='Ruang Baca Utama',
                floor=1,
                threshold_normal=45.0,
                threshold_warning=55.0,
                threshold_noisy=65.0,
                threshold_peak=85.0,
                cooldown_seconds=60
            )
            db.session.add(room)
            db.session.flush()

            # Seed Device
            device = Device(
                device_code='ESP32-TEST',
                name='Node Sensor 01',
                room_id=room.id,
                status='ONLINE'
            )
            db.session.add(device)
            db.session.flush()
            token = device.generate_token()
            db.session.commit()

            client.token = token
            client.room_id = room.id
            client.device_id = device.id

        yield client

def test_classifier_and_ingest(client):
    # Ingest Normal Noise
    payload_normal = {
        "device_id": "ESP32-TEST",
        "room_id": client.room_id,
        "timestamp": int(time.time()),
        "seq_number": 1,
        "nonce": secrets.token_hex(4),
        "db_avg": 42.0,
        "db_peak": 44.5
    }
    res = client.post('/api/v1/ingest', json=payload_normal, headers={"Authorization": f"Bearer {client.token}"})
    assert res.status_code == 201
    assert res.json['room_status'] == 'TENANG'

    # Ingest Loud Noise (Noisy Trigger)
    payload_loud = {
        "device_id": "ESP32-TEST",
        "room_id": client.room_id,
        "timestamp": int(time.time()),
        "seq_number": 2,
        "nonce": secrets.token_hex(4),
        "db_avg": 70.0,
        "db_peak": 75.0
    }
    res2 = client.post('/api/v1/ingest', json=payload_loud, headers={"Authorization": f"Bearer {client.token}"})
    assert res2.status_code == 201
    assert res2.json['room_status'] == 'RIBUT'

    # Check alert was created
    with client.application.app_context():
        alert = AlertEvent.query.filter_by(room_id=client.room_id, status='OPEN').first()
        assert alert is not None
        assert alert.level == 'RIBUT'

def test_api_rooms_and_readings(client):
    # Login staff
    login_res = client.post('/login', json={'username': 'admin', 'password': 'admin123'})
    assert login_res.status_code == 200

    res = client.get('/api/v1/rooms')
    assert res.status_code == 200
    assert len(res.json['rooms']) == 1
    assert res.json['rooms'][0]['name'] == 'Ruang Baca Utama'

    res_readings = client.get(f'/api/v1/rooms/{client.room_id}/readings')
    assert res_readings.status_code == 200
    assert 'readings' in res_readings.json

def test_api_alert_ack(client):
    client.post('/login', json={'username': 'admin', 'password': 'admin123'})

    # Create dummy alert
    with client.application.app_context():
        alert = AlertEvent(room_id=client.room_id, status='OPEN', level='RIBUT', trigger_db=72.0)
        db.session.add(alert)
        db.session.commit()
        alert_id = alert.id

    res = client.post(f'/api/v1/alerts/{alert_id}/ack')
    assert res.status_code == 200
    assert res.json['status'] == 'acknowledged'

def test_api_devices_and_rotate(client):
    client.post('/login', json={'username': 'admin', 'password': 'admin123'})

    # Create new device
    new_dev = {
        'device_code': 'ESP32-NEW',
        'name': 'Sensor Ruang Baca 2',
        'room_id': client.room_id
    }
    res = client.post('/api/v1/devices', json=new_dev)
    assert res.status_code == 201
    assert 'raw_token' in res.json
    dev_id = res.json['id']

    # Rotate token
    res_rot = client.post(f'/api/v1/devices/{dev_id}/rotate')
    assert res_rot.status_code == 200
    assert 'new_raw_token' in res_rot.json

def test_api_system_and_export(client):
    client.post('/login', json={'username': 'admin', 'password': 'admin123'})

    res_sys = client.get('/api/v1/system/status')
    assert res_sys.status_code == 200
    assert res_sys.json['mode'] == 'HYBRID'

    res_exp = client.get('/api/v1/export/readings')
    assert res_exp.status_code == 200
    assert 'text/csv' in res_exp.headers['Content-Type']
    assert 'reading_id,device_id,room_id' in res_exp.text

def test_web_dashboard_pages(client):
    client.post('/login', json={'username': 'admin', 'password': 'admin123'})

    pages = ['/dashboard', f'/rooms/{client.room_id}', '/alerts', '/devices', '/settings', '/system']
    for p in pages:
        res = client.get(p)
        assert res.status_code == 200, f"Page {p} returned status {res.status_code}"
