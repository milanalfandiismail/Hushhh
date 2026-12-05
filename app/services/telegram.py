import threading
import requests
from flask import current_app
from app.models.alert import AlertEvent, AppSetting, format_dt_tz
from app.models.room import Room
from app.extensions import db

DEFAULT_TEMPLATE = (
    "*{level} ALERT: KEBISINGAN MELEBIHI BATAS*\n"
    "Ruangan: *{room}* (Lt. {floor})\n"
    "Intensitas: *{db} dBA* (Batas: {threshold} dBA)\n"
    "Waktu: {time}\n"
    "Status: *{status}*"
)

DEFAULT_RESOLVED_TEMPLATE = (
    "*RESOLVED: KEBISINGAN KEMBALI NORMAL*\n"
    "Ruangan: *{room}* (Lt. {floor})\n"
    "Intensitas Kini: *{db} dBA*\n"
    "Waktu: {time}\n"
    "Status: *{status}*"
)


class _SafeDict(dict):
    def __missing__(self, key):
        return '{' + key + '}'


class TelegramNotifier:
    """Telegram Bot Alerting Service with DB Config + Custom Format."""

    @staticmethod
    def get_config():
        return {
            'enabled': AppSetting.get_val('telegram_enabled', '1') == '1',
            'bot_token': AppSetting.get_val('telegram_bot_token', current_app.config.get('TELEGRAM_BOT_TOKEN') or ''),
            'chat_id': AppSetting.get_val('telegram_chat_id', current_app.config.get('TELEGRAM_CHAT_ID') or ''),
            'template': AppSetting.get_val('telegram_message_template', DEFAULT_TEMPLATE),
            'resolved_template': AppSetting.get_val('telegram_resolved_template', DEFAULT_RESOLVED_TEMPLATE),
        }

    @staticmethod
    def send_raw(bot_token: str, chat_id: str, text: str) -> bool:
        if not bot_token or not chat_id:
            return False
        url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
        try:
            resp = requests.post(url, json={'chat_id': chat_id, 'text': text, 'parse_mode': 'Markdown'}, timeout=3.0)
            return resp.status_code == 200
        except Exception as e:
            current_app.logger.warning(f"[TELEGRAM_OFFLINE] Gagal mengirim pesan Telegram: {e}")
            return False

    @staticmethod
    def send_alert(alert_event: AlertEvent, room: Room) -> bool:
        cfg = TelegramNotifier.get_config()
        if not cfg['enabled'] or not cfg['bot_token'] or not cfg['chat_id']:
            return False

        threshold = room.threshold_noisy if alert_event.level == 'RIBUT' else room.threshold_warning
        message = cfg['template'].format_map(_SafeDict(
            level=alert_event.level,
            room=room.name,
            floor=room.floor,
            db=f"{alert_event.trigger_db:.1f}",
            threshold=f"{threshold:.1f}",
            time=format_dt_tz(alert_event.started_at, AppSetting.get_val('display_timezone', 'UTC')),
            status=alert_event.status,
            url=current_app.config.get('PUBLIC_BASE_URL') or current_app.config.get('LOCAL_BASE_URL') or '',
        ))

        if TelegramNotifier.send_raw(cfg['bot_token'], cfg['chat_id'], message):
            alert_event.telegram_sent = True
            db.session.commit()
            return True
        return False

    @staticmethod
    def send_alert_async(alert_id: int, room_id: int) -> None:
        app = current_app._get_current_object()
        if app.config.get('TESTING'):
            alert_ev = db.session.get(AlertEvent, alert_id)
            room_obj = db.session.get(Room, room_id)
            if alert_ev and room_obj:
                TelegramNotifier.send_alert(alert_ev, room_obj)
            return

        def _worker():
            with app.app_context():
                try:
                    alert_ev = db.session.get(AlertEvent, alert_id)
                    room_obj = db.session.get(Room, room_id)
                    if alert_ev and room_obj:
                        TelegramNotifier.send_alert(alert_ev, room_obj)
                except Exception as e:
                    app.logger.warning(f"[TELEGRAM_ASYNC] Gagal mengirim notifikasi: {e}")

        threading.Thread(target=_worker, daemon=True).start()

    @staticmethod
    def send_resolved(alert_event: AlertEvent, room: Room, current_db: float | None = None) -> bool:
        cfg = TelegramNotifier.get_config()
        if not cfg['enabled'] or not cfg['bot_token'] or not cfg['chat_id']:
            return False

        db_str = f"{current_db:.1f}" if current_db is not None else f"{alert_event.trigger_db:.1f}"
        time_str = format_dt_tz(
            alert_event.resolved_at or alert_event.started_at,
            AppSetting.get_val('display_timezone', 'UTC'),
        )
        threshold = room.threshold_noisy if alert_event.level == 'RIBUT' else room.threshold_warning
        message = cfg['resolved_template'].format_map(_SafeDict(
            level=alert_event.level,
            room=room.name,
            floor=room.floor,
            db=db_str,
            threshold=f"{threshold:.1f}",
            time=time_str,
            status='RESOLVED',
            url=current_app.config.get('PUBLIC_BASE_URL') or current_app.config.get('LOCAL_BASE_URL') or '',
        ))
        return TelegramNotifier.send_raw(cfg['bot_token'], cfg['chat_id'], message)

    @staticmethod
    def send_resolved_async(alert_id: int, room_id: int, current_db: float | None = None) -> None:
        app = current_app._get_current_object()
        if app.config.get('TESTING'):
            alert_ev = db.session.get(AlertEvent, alert_id)
            room_obj = db.session.get(Room, room_id)
            if alert_ev and room_obj:
                TelegramNotifier.send_resolved(alert_ev, room_obj, current_db)
            return

        def _worker():
            with app.app_context():
                try:
                    alert_ev = db.session.get(AlertEvent, alert_id)
                    room_obj = db.session.get(Room, room_id)
                    if alert_ev and room_obj:
                        TelegramNotifier.send_resolved(alert_ev, room_obj, current_db)
                except Exception as e:
                    app.logger.warning(f"[TELEGRAM_ASYNC] Gagal mengirim notifikasi resolved: {e}")

        threading.Thread(target=_worker, daemon=True).start()
