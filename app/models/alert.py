from datetime import datetime, timezone
from app.extensions import db

class AlertEvent(db.Model):
    __tablename__ = 'alert_events'

    id = db.Column(db.Integer, primary_key=True)
    room_id = db.Column(db.Integer, db.ForeignKey('rooms.id'), nullable=False, index=True)
    status = db.Column(db.String(16), default='OPEN', nullable=False)  # 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'
    level = db.Column(db.String(16), nullable=False)  # 'WASPADA', 'RIBUT'
    trigger_db = db.Column(db.Float, nullable=False)
    
    started_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    acknowledged_at = db.Column(db.DateTime, nullable=True)
    acknowledged_by = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    resolved_at = db.Column(db.DateTime, nullable=True)
    telegram_sent = db.Column(db.Boolean, default=False, nullable=False)

    room = db.relationship('Room', back_populates='alerts')
    acknowledger = db.relationship('User', foreign_keys=[acknowledged_by])

class AuditLog(db.Model):
    __tablename__ = 'audit_logs'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    action = db.Column(db.String(64), nullable=False, index=True)
    target_type = db.Column(db.String(32), nullable=True)
    target_id = db.Column(db.String(64), nullable=True)
    ip_address = db.Column(db.String(45), nullable=True)
    details = db.Column(db.Text, nullable=True)
    timestamp = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)

    user = db.relationship('User')
