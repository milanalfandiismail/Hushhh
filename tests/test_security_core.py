import unittest
import time
import secrets
from app import create_app
from app.config import Config
from app.extensions import db
from app.models.user import User
from app.models.room import Room
from app.models.device import Device, DeviceToken
from app.models.reading import Reading

class TestConfig(Config):
    TESTING = True
    DB_PATH = ':memory:'
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    SECRET_KEY = 'test-secret-key'
    DEPLOY_MODE = 'hybrid'

class SecurityCoreTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_app(TestConfig)
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()

        # Seed baseline room
        self.room = Room(id=1, name='Ruang Baca Utama', floor=1, threshold_normal=45.0, threshold_warning=55.0, threshold_noisy=65.0, threshold_peak=85.0)
        db.session.add(self.room)

        # Seed device and token
        self.device = Device(id=1, device_code='ESP32-R01', name='Node 1', room_id=1, status='OFFLINE')
        db.session.add(self.device)
        db.session.commit()
        self.raw_token = self.device.generate_token()
        db.session.commit()

        # Seed admin user
        self.admin = User(id=1, username='admin', role='admin')
        self.admin.set_password('adminpass')
        db.session.add(self.admin)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def test_health_and_time_endpoint(self):
        """Verify liveness probe and offline time sync."""
        res = self.client.get('/health')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['status'], 'ok')

        res_time = self.client.get('/api/v1/time')
        self.assertEqual(res_time.status_code, 200)
        self.assertIn('server_time_utc', res_time.json)
        self.assertIn('ingress_path', res_time.json)

    def test_device_token_sha256_verification(self):
        """Verify raw token is NOT in database, only SHA-256 hash."""
        token_record = DeviceToken.query.filter_by(device_id=self.device.id, status='ACTIVE').first()
        self.assertIsNotNone(token_record)
        self.assertNotEqual(token_record.token_hash, self.raw_token)
        self.assertEqual(len(token_record.token_hash), 64)

        # Verify raw token verifies device
        dev = DeviceToken.verify(self.raw_token)
        self.assertIsNotNone(dev)
        self.assertEqual(dev.device_code, 'ESP32-R01')

        # Invalid token fails
        self.assertIsNone(DeviceToken.verify('invalid-token-1234567890'))

    def test_ingest_telemetry_valid(self):
        """Verify valid telemetry ingest with Bearer auth."""
        now = int(time.time())
        nonce = secrets.token_hex(4)
        payload = {
            'device_id': 'ESP32-R01',
            'room_id': 1,
            'timestamp': now,
            'seq_number': 1,
            'nonce': nonce,
            'db_avg': 52.4,
            'db_peak': 61.2
        }
        res = self.client.post(
            '/api/v1/ingest',
            json=payload,
            headers={'Authorization': f'Bearer {self.raw_token}'}
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json['saved_readings'], 1)

        # Verify reading stored in DB
        r = Reading.query.filter_by(nonce=nonce).first()
        self.assertIsNotNone(r)
        self.assertAlmostEqual(r.db_avg, 52.4)

    def test_ingest_anti_replay_rejection(self):
        """Verify exact same nonce and timestamp within window is rejected."""
        now = int(time.time())
        nonce = 'testreplay123'
        payload = {
            'device_id': 'ESP32-R01',
            'room_id': 1,
            'timestamp': now,
            'seq_number': 100,
            'nonce': nonce,
            'db_avg': 50.0,
            'db_peak': 55.0
        }
        # First ingest succeeds
        res1 = self.client.post('/api/v1/ingest', json=payload, headers={'Authorization': f'Bearer {self.raw_token}'})
        self.assertEqual(res1.status_code, 201)
        self.assertEqual(res1.json['saved_readings'], 1)

        # Second identical ingest is rejected by anti-replay
        res2 = self.client.post('/api/v1/ingest', json=payload, headers={'Authorization': f'Bearer {self.raw_token}'})
        self.assertEqual(res2.status_code, 201)
        self.assertEqual(res2.json['saved_readings'], 0) # Replay filtered

    def test_ingest_unauthorized_token(self):
        """Verify invalid or missing Bearer token is rejected."""
        payload = {'device_id': 'ESP32-R01', 'room_id': 1, 'timestamp': int(time.time()), 'seq_number': 2, 'nonce': 'abc', 'db_avg': 50.0}
        
        # Missing header
        res1 = self.client.post('/api/v1/ingest', json=payload)
        self.assertEqual(res1.status_code, 401)

        # Fake token
        res2 = self.client.post('/api/v1/ingest', json=payload, headers={'Authorization': 'Bearer fake_token_xyz'})
        self.assertEqual(res2.status_code, 403)

    def test_security_headers_and_csp(self):
        """Verify strict CSP and security response headers."""
        res = self.client.get('/health')
        self.assertIn('Content-Security-Policy', res.headers)
        self.assertIn("default-src 'self'", res.headers['Content-Security-Policy'])
        self.assertEqual(res.headers.get('X-Content-Type-Options'), 'nosniff')
        self.assertEqual(res.headers.get('X-Frame-Options'), 'DENY')

    def test_user_password_hashing(self):
        """Verify PBKDF2/scrypt password hashing."""
        self.assertTrue(self.admin.check_password('adminpass'))
        self.assertFalse(self.admin.check_password('wrongpass'))
        self.assertTrue(self.admin.is_admin())

if __name__ == '__main__':
    unittest.main()
