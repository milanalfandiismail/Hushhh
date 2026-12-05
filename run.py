import os
import click
from dotenv import load_dotenv

load_dotenv()

from app import create_app
from app.extensions import db
from app.models.user import User
from app.models.room import Room
from app.models.device import Device
from app.models.alert import AppSetting

app = create_app()

@app.cli.command("init-db")
def init_db():
    """Initialize database tables and seed default users, room, device, and settings."""
    db.create_all()

    if not User.query.filter_by(username='admin').first():
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)

    if not User.query.filter_by(username='petugas1').first():
        petugas = User(username='petugas1', role='petugas')
        petugas.set_password('petugas123')
        db.session.add(petugas)

    room = Room.query.filter_by(name='Ruang Baca Utama').first()
    if not room and Room.query.count() == 0:
        room = Room(
            name='Ruang Baca Utama',
            floor=1,
            description='Area baca tenang lantai 1',
            threshold_normal=45.0,
            threshold_warning=55.0,
            threshold_noisy=65.0,
            threshold_peak=80.0,
            cooldown_minutes=1,
        )
        db.session.add(room)
        db.session.flush()

    if room and not Device.query.filter_by(device_code='ESP32-R01').first() and Device.query.count() == 0:
        dev = Device(
            device_code='ESP32-R01',
            name='Node Pojok Baca',
            sensor_type='KY-037',
            room_id=room.id,
            status='OFFLINE',
            actuator_mode='AUTO',
        )
        db.session.add(dev)
        db.session.flush()
        dev.generate_token()

    defaults = {
        'leq_window_seconds': '5',
        'hysteresis_db': '2',
        'display_timezone': 'WIB',
    }
    for k, v in defaults.items():
        if not db.session.get(AppSetting, k):
            db.session.add(AppSetting(key=k, value=v))

    db.session.commit()
    click.echo("Database initialization and seed complete!")

if __name__ == '__main__':
    is_debug = os.environ.get('FLASK_DEBUG', '').lower() in ('1', 'true', 'yes') or (
        os.environ.get('FLASK_ENV', 'development').lower() != 'production'
    )
    app.run(host='0.0.0.0', port=5000, debug=is_debug)
