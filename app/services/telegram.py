import os
import requests
from flask import current_app
from app.models.alert import AlertEvent
from app.models.room import Room
from app.extensions import db

class TelegramNotifier:
    """Telegram Bot Alerting Service with Graceful Offline Fallback."""

    @staticmethod
    def send_alert(alert_event: AlertEvent, room: Room) -> bool:
        bot_token = current_app.config.get('TELEGRAM_BOT_TOKEN')
        chat_id = current_app.config.get('TELEGRAM_CHAT_ID')

        if not bot_token or not chat_id:
            # Offline or unconfigured mode: gracefully retain telegram_sent = False
            return False

        message = (
            f"*{alert_event.level} ALERT: KEBISINGAN MELEBIHI BATAS*\n"
            f"Ruangan: *{room.name}* (Lt. {room.floor})\n"
            f"Intensitas: *{alert_event.trigger_db:.1f} dBA*\n"
            f"Ambang Batas: *{room.threshold_noisy if alert_event.level == 'RIBUT' else room.threshold_warning:.1f} dBA*\n"
            f"Waktu: {alert_event.started_at.strftime('%Y-%m-%d %H:%M:%S UTC')}\n"
            f"Status Insiden: *{alert_event.status}*\n"
            f"Pantau Sistem: {current_app.config.get('PUBLIC_BASE_URL') or current_app.config.get('LOCAL_BASE_URL')}"
        )

        url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
        payload = {
            'chat_id': chat_id,
            'text': message,
            'parse_mode': 'Markdown'
        }

        try:
            resp = requests.post(url, json=payload, timeout=3.0)
            if resp.status_code == 200:
                alert_event.telegram_sent = True
                db.session.commit()
                return True
        except Exception as e:
            current_app.logger.warning(f"[TELEGRAM_OFFLINE] Gagal mengirim pesan Telegram: {str(e)}")

        return False
