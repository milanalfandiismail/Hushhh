import json
import secrets
import hashlib
from datetime import datetime, timezone
from app.extensions import db

class Device(db.Model):
    __tablename__ = 'devices'

    id = db.Column(db.Integer, primary_key=True)
    device_code = db.Column(db.String(32), unique=True, nullable=False, index=True)
    name = db.Column(db.String(64), nullable=False)
    mac_address = db.Column(db.String(32), nullable=True)
    sensor_type = db.Column(db.String(32), default='INMP441_I2S', nullable=False)
    room_id = db.Column(db.Integer, db.ForeignKey('rooms.id'), nullable=True)
    status = db.Column(db.String(16), default='OFFLINE', nullable=False)
    actuator_mode = db.Column(db.String(8), default='AUTO', nullable=False)
    db_offset = db.Column(db.Float, default=95.0, nullable=False)  # 'ONLINE', 'OFFLINE', 'ANOMALY'
    pending_cal_db = db.Column(db.Float, nullable=True)
    last_cal_db = db.Column(db.Float, nullable=True)
    speaker_enabled = db.Column(db.Boolean, default=True, nullable=False)
    pending_tts_text = db.Column(db.Text, nullable=True)
    pending_tts_id = db.Column(db.String(64), nullable=True)
    last_tts_at = db.Column(db.DateTime, nullable=True)
    last_sensors_json = db.Column(db.Text, nullable=True)
    last_seen = db.Column(db.DateTime, nullable=True)
    last_latency_ms = db.Column(db.Integer, nullable=True)
    firmware_version = db.Column(db.String(16), default='1.0.0', nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    room = db.relationship('Room', back_populates='devices')
    tokens = db.relationship('DeviceToken', back_populates='device', lazy='dynamic', cascade='all, delete-orphan')
    readings = db.relationship('Reading', back_populates='device', lazy='dynamic')

    @property
    def last_sensors(self):
        if not self.last_sensors_json:
            return []
        try:
            data = json.loads(self.last_sensors_json)
            return data if isinstance(data, list) else []
        except Exception:
            return []

    @property
    def active_token(self):
        tok = self.tokens.filter_by(status='ACTIVE').order_by(DeviceToken.id.desc()).first()
        return tok.raw_token if tok else None

    def generate_token(self) -> str:
        """Generate a cryptographically secure raw token, store only SHA-256 hash."""
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode('utf-8')).hexdigest()
        
        # Revoke previous tokens
        for old in self.tokens.filter_by(status='ACTIVE').all():
            old.status = 'REVOKED'
            old.revoked_at = datetime.now(timezone.utc)
            
        new_token = DeviceToken(
            device_id=self.id,
            token_hash=token_hash,
            raw_token=raw_token,
            status='ACTIVE'
        )
        db.session.add(new_token)
        return raw_token

class DeviceToken(db.Model):
    __tablename__ = 'device_tokens'

    id = db.Column(db.Integer, primary_key=True)
    device_id = db.Column(db.Integer, db.ForeignKey('devices.id'), nullable=False)
    token_hash = db.Column(db.String(64), nullable=False, index=True)
    raw_token = db.Column(db.String(128), nullable=True)
    status = db.Column(db.String(16), default='ACTIVE', nullable=False) # 'ACTIVE', 'REVOKED'
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    revoked_at = db.Column(db.DateTime, nullable=True)

    device = db.relationship('Device', back_populates='tokens')

    @classmethod
    def verify(cls, raw_token: str):
        if not raw_token or len(raw_token) < 16:
            return None
        token_hash = hashlib.sha256(raw_token.encode('utf-8')).hexdigest()
        record = cls.query.filter_by(token_hash=token_hash, status='ACTIVE').first()
        return record.device if record else None
