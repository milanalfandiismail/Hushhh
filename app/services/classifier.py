import math
import time
from datetime import datetime, timezone, timedelta
from app.models.room import Room
from app.models.reading import Reading
from app.models.alert import AlertEvent, AppSetting
from app.extensions import db

AMBANG_DEADBAND = 2.0  # 2.0 dB Hysteresis to prevent flapping

class RuleBasedClassifier:
    """Acoustic Threshold Classifier matching UAS Hushhh Specification Section 11."""

    @staticmethod
    def get_window_seconds() -> int:
        try:
            val = int(float(AppSetting.get_val('leq_window_seconds', '5')))
        except (TypeError, ValueError):
            val = 5
        return max(1, min(60, val))

    @staticmethod
    def get_hysteresis_db() -> float:
        try:
            val = float(AppSetting.get_val('hysteresis_db', str(AMBANG_DEADBAND)))
        except (TypeError, ValueError):
            val = AMBANG_DEADBAND
        return max(0.0, min(10.0, val))

    @staticmethod
    def calculate_leq_30s(room_id: int) -> float:
        """Calculate continuous equivalent sound level (Leq) over configurable sliding window (default 5s)."""
        cutoff = datetime.now(timezone.utc) - timedelta(seconds=RuleBasedClassifier.get_window_seconds())
        recent_readings = Reading.query.filter(
            Reading.room_id == room_id,
            Reading.measured_at >= cutoff
        ).all()

        if not recent_readings:
            return 35.0  # Ambient library baseline

        # Leq energy average formula: 10 * log10( (1/N) * sum(10^(dB/10)) )
        sum_energy = sum(math.pow(10, r.db_avg / 10.0) for r in recent_readings)
        mean_energy = sum_energy / len(recent_readings)
        return round(10.0 * math.log10(max(mean_energy, 1e-4)), 1)

    @staticmethod
    def calculate_peak_30s(room_id: int) -> float:
        """Return highest dB reading over configurable sliding window (default 5s)."""
        cutoff = datetime.now(timezone.utc) - timedelta(seconds=RuleBasedClassifier.get_window_seconds())
        recent_readings = Reading.query.filter(
            Reading.room_id == room_id,
            Reading.measured_at >= cutoff
        ).all()
        if not recent_readings:
            latest = Reading.query.filter_by(room_id=room_id).order_by(Reading.measured_at.desc()).first()
            return round(float(latest.db_peak), 1) if latest else 35.0
        return round(max(float(r.db_peak) for r in recent_readings), 1)

    @classmethod
    def evaluate(cls, room: Room, current_avg: float, current_peak: float, device_id: int | None = None) -> dict:
        """Evaluates current status, handles hysteresis, instant peak trigger, and alert lifecycles."""
        leq_30s = cls.calculate_leq_30s(room.id)
        
        # Determine previous status from most recent open alert or default to TENANG
        latest_alert = AlertEvent.query.filter_by(room_id=room.id, status='OPEN').order_by(AlertEvent.started_at.desc()).first()
        prev_status = latest_alert.level if latest_alert else 'TENANG'

        # 1. Instant Peak Trigger (e.g. >= 85 dB emergency alert)
        if current_peak >= room.threshold_peak:
            status = 'RIBUT'
            is_peak_trigger = True
        else:
            is_peak_trigger = False
            # 2. Standard Leq threshold evaluation
            if leq_30s >= room.threshold_noisy:
                status = 'RIBUT'
            elif leq_30s >= room.threshold_warning:
                status = 'WASPADA'
            elif leq_30s >= room.threshold_normal:
                status = 'NORMAL'
            else:
                status = 'TENANG'

            # 3. Hysteresis Deadband on downgrades
            deadband = cls.get_hysteresis_db()
            if prev_status == 'RIBUT' and status != 'RIBUT':
                if leq_30s >= (room.threshold_noisy - deadband):
                    status = 'RIBUT'

            if prev_status == 'WASPADA' and status == 'NORMAL':
                if leq_30s >= (room.threshold_warning - deadband):
                    status = 'WASPADA'

        # 4. Manage AlertEvent lifecycle
        new_alert_created = False
        escalated_to_ribut = False
        active_alert = None
        resolved_alert_id = None

        if status in ('WASPADA', 'RIBUT'):
            if not latest_alert:
                # Check cooldown: don't create new alert if last resolved was recent
                last_resolved = AlertEvent.query.filter_by(room_id=room.id, status='RESOLVED').order_by(AlertEvent.resolved_at.desc()).first()
                in_cooldown = False
                if last_resolved and last_resolved.resolved_at:
                    resolved_dt = last_resolved.resolved_at if last_resolved.resolved_at.tzinfo else last_resolved.resolved_at.replace(tzinfo=timezone.utc)
                    elapsed = (datetime.now(timezone.utc) - resolved_dt).total_seconds()
                    cooldown_sec = max(0, int(getattr(room, 'cooldown_seconds', 30) or 0))
                    if elapsed < cooldown_sec:
                        in_cooldown = True

                if not in_cooldown:
                    active_alert = AlertEvent(
                        room_id=room.id,
                        device_id=device_id,
                        status='OPEN',
                        level=status,
                        trigger_db=current_peak if is_peak_trigger else leq_30s,
                        started_at=datetime.now(timezone.utc),
                        telegram_sent=False
                    )
                    db.session.add(active_alert)
                    db.session.flush()
                    new_alert_created = True
            else:
                active_alert = latest_alert
                candidate_db = current_peak if is_peak_trigger else leq_30s
                if status == 'RIBUT' and latest_alert.level == 'WASPADA':
                    latest_alert.level = 'RIBUT'
                    escalated_to_ribut = True
                if candidate_db >= latest_alert.trigger_db:
                    latest_alert.trigger_db = candidate_db
                    if device_id is not None:
                        latest_alert.device_id = device_id
                elif latest_alert.device_id is None and device_id is not None:
                    latest_alert.device_id = device_id
        elif status in ('TENANG', 'NORMAL') and latest_alert:
            # Auto-resolve alert when noise returns to acceptable levels
            latest_alert.status = 'RESOLVED'
            latest_alert.resolved_at = datetime.now(timezone.utc)
            resolved_alert_id = latest_alert.id

        return {
            'room_id': room.id,
            'status': status,
            'leq_30s': leq_30s,
            'peak': current_peak,
            'is_peak_trigger': is_peak_trigger,
            'new_alert_created': new_alert_created,
            'escalated_to_ribut': escalated_to_ribut,
            'alert_id': active_alert.id if active_alert else None,
            'resolved_alert_id': resolved_alert_id
        }
