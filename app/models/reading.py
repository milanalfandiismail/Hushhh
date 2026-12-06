from datetime import datetime, timezone
from app.extensions import db

class Reading(db.Model):
    __tablename__ = 'readings'

    id = db.Column(db.Integer, primary_key=True)
    device_id = db.Column(db.Integer, db.ForeignKey('devices.id'), nullable=False, index=True)
    room_id = db.Column(db.Integer, db.ForeignKey('rooms.id'), nullable=False, index=True)
    
    db_avg = db.Column(db.Float, nullable=False)
    db_peak = db.Column(db.Float, nullable=False)
    seq_number = db.Column(db.Integer, nullable=False)
    nonce = db.Column(db.String(16), nullable=False)
    
    measured_at = db.Column(db.DateTime, nullable=False, index=True)
    received_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    ingress_path = db.Column(db.String(16), default='LAN', nullable=False) # 'LAN' or 'TUNNEL'
    sensors_json = db.Column(db.Text, nullable=True)

    device = db.relationship('Device', back_populates='readings')
    room = db.relationship('Room', back_populates='readings')

class ReadingHourly(db.Model):
    __tablename__ = 'readings_hourly'

    id = db.Column(db.Integer, primary_key=True)
    room_id = db.Column(db.Integer, db.ForeignKey('rooms.id'), nullable=False, index=True)
    hour_bucket = db.Column(db.DateTime, nullable=False, index=True)
    
    db_min = db.Column(db.Float, nullable=False)
    db_max = db.Column(db.Float, nullable=False)
    db_avg = db.Column(db.Float, nullable=False)
    db_leq = db.Column(db.Float, nullable=False)
    total_samples = db.Column(db.Integer, nullable=False)
