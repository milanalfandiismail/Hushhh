from datetime import datetime, timezone, timedelta
from app.extensions import db

class AlertEvent(db.Model):
    __tablename__ = 'alert_events'

    id = db.Column(db.Integer, primary_key=True)
    room_id = db.Column(db.Integer, db.ForeignKey('rooms.id'), nullable=False, index=True)
    device_id = db.Column(db.Integer, db.ForeignKey('devices.id'), nullable=True)
    status = db.Column(db.String(16), default='OPEN', nullable=False)  # 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'
    level = db.Column(db.String(16), nullable=False)  # 'WASPADA', 'RIBUT'
    trigger_db = db.Column(db.Float, nullable=False)
    
    started_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    acknowledged_at = db.Column(db.DateTime, nullable=True)
    acknowledged_by = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    resolved_at = db.Column(db.DateTime, nullable=True)
    telegram_sent = db.Column(db.Boolean, default=False, nullable=False)

    room = db.relationship('Room', back_populates='alerts')
    device = db.relationship('Device', foreign_keys=[device_id])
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


class AppSetting(db.Model):
    __tablename__ = 'app_settings'

    key = db.Column(db.String(64), primary_key=True)
    value = db.Column(db.Text, nullable=True)

    @staticmethod
    def get_val(key: str, default: str = '') -> str:
        row = db.session.get(AppSetting, key)
        return row.value if row and row.value is not None else default

    @staticmethod
    def set_val(key: str, value: str) -> None:
        row = db.session.get(AppSetting, key)
        if row:
            row.value = value
        else:
            db.session.add(AppSetting(key=key, value=value))


TZ_OFFSETS = {'UTC': 0, 'WIB': 7, 'WITA': 8, 'WIT': 9}


def format_dt_tz(dt: datetime, tz_name: str = 'UTC') -> str:
    if dt is None:
        return '-'
    offset = TZ_OFFSETS.get(tz_name, 0)
    aware = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    local_dt = aware.astimezone(timezone(timedelta(hours=offset)))
    return f"{local_dt.strftime('%Y-%m-%d %H:%M:%S')} {tz_name}"
