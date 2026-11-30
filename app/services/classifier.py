import math
import time
from datetime import datetime, timezone, timedelta
from app.models.room import Room
from app.models.reading import Reading
from app.models.alert import AlertEvent
from app.extensions import db

AMBANG_DEADBAND = 2.0  # 2.0 dB Hysteresis to prevent flapping

class RuleBasedClassifier:
    """Acoustic Threshold Classifier matching UAS Hushhh Specification Section 11."""

    @staticmethod
    def calculate_leq_30s(room_id: int) -> float:
        """Calculate continuous equivalent sound level (Leq) over sliding 30-second window."""
        cutoff = datetime.now(timezone.utc) - timedelta(seconds=30)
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

    @classmethod
    def evaluate(cls, room: Room, current_avg: float, current_peak: float) -> dict:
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

            # 3. 2 dB Hysteresis Deadband on downgrades
            if prev_status == 'RIBUT' and status != 'RIBUT':
                if leq_30s >= (room.threshold_noisy - AMBANG_DEADBAND):
                    status = 'RIBUT'

            if prev_status == 'WASPADA' and status == 'NORMAL':
                if leq_30s >= (room.threshold_warning - AMBANG_DEADBAND):
                    status = 'WASPADA'

        # 4. Manage AlertEvent lifecycle
        new_alert_created = False
        active_alert = None

        if status in ('WASPADA', 'RIBUT'):
            if not latest_alert:
                # Check cooldown: don't create new alert if last resolved was recent
                last_resolved = AlertEvent.query.filter_by(room_id=room.id, status='RESOLVED').order_by(AlertEvent.resolved_at.desc()).first()
                in_cooldown = False
                if last_resolved and last_resolved.resolved_at:
                    elapsed = (datetime.now(timezone.utc) - last_resolved.resolved_at).total_seconds()
                    if elapsed < (room.cooldown_minutes * 60):
                        in_cooldown = True

                if not in_cooldown:
                    active_alert = AlertEvent(
                        room_id=room.id,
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
                if status == 'RIBUT' and latest_alert.level == 'WASPADA':
                    latest_alert.level = 'RIBUT'
                    latest_alert.trigger_db = max(latest_alert.trigger_db, current_peak if is_peak_trigger else leq_30s)
        elif status in ('TENANG', 'NORMAL') and latest_alert:
            # Auto-resolve alert when noise returns to acceptable levels
            latest_alert.status = 'RESOLVED'
            latest_alert.resolved_at = datetime.now(timezone.utc)

        return {
            'room_id': room.id,
            'status': status,
            'leq_30s': leq_30s,
            'peak': current_peak,
            'is_peak_trigger': is_peak_trigger,
            'new_alert_created': new_alert_created,
            'alert_id': active_alert.id if active_alert else None
        }
