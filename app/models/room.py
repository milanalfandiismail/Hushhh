from datetime import datetime, timezone
from app.extensions import db

class Room(db.Model):
    __tablename__ = 'rooms'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(64), unique=True, nullable=False)
    description = db.Column(db.Text, nullable=True)
    floor = db.Column(db.Integer, default=1, nullable=False)
    
    # Sound thresholds (dBA)
    threshold_normal = db.Column(db.Float, default=45.0, nullable=False)
    threshold_warning = db.Column(db.Float, default=55.0, nullable=False)
    threshold_noisy = db.Column(db.Float, default=65.0, nullable=False)
    threshold_peak = db.Column(db.Float, default=85.0, nullable=False)
    cooldown_seconds = db.Column(db.Integer, default=30, nullable=False)
    
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    devices = db.relationship('Device', back_populates='room', lazy='dynamic')
    readings = db.relationship('Reading', back_populates='room', lazy='dynamic')
    alerts = db.relationship('AlertEvent', back_populates='room', lazy='dynamic')

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'description': self.description,
            'floor': self.floor,
            'thresholds': {
                'normal': self.threshold_normal,
                'warning': self.threshold_warning,
                'noisy': self.threshold_noisy,
                'peak': self.threshold_peak,
                'cooldown_seconds': self.cooldown_seconds
            }
        }
