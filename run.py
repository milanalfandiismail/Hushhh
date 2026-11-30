import os
from app import create_app
from app.extensions import db
from app.models.user import User
from app.models.room import Room
from app.models.device import Device

app = create_app()

@app.cli.command('init-db')
def init_db():
    """Initialize database tables and seed baseline data for UAS Hushhh."""
    db.create_all()
    
    # Seed default admin if none exists
    if not User.query.filter_by(username='admin').first():
        admin = User(username='admin', role='admin')
        admin.set_password('admin123')
        db.session.add(admin)

    if not User.query.filter_by(username='petugas1').first():
        staff = User(username='petugas1', role='petugas')
        staff.set_password('petugas123')
        db.session.add(staff)

    # Seed 4 baseline library rooms matching FigCraft
    rooms_seed = [
        {'id': 1, 'name': 'Ruang Baca Utama (Lantai 1)', 'floor': 1, 'normal': 45.0, 'warning': 55.0, 'noisy': 65.0, 'peak': 85.0},
        {'id': 2, 'name': 'Ruang Referensi & Jurnal (Lantai 2)', 'floor': 2, 'normal': 40.0, 'warning': 50.0, 'noisy': 60.0, 'peak': 80.0},
        {'id': 3, 'name': 'Ruang Diskusi Kolaboratif A (Lantai 2)', 'floor': 2, 'normal': 50.0, 'warning': 60.0, 'noisy': 70.0, 'peak': 90.0},
        {'id': 4, 'name': 'Area Koleksi Khusus / Skripsi (Lantai 3)', 'floor': 3, 'normal': 40.0, 'warning': 48.0, 'noisy': 58.0, 'peak': 78.0},
    ]

    for r_data in rooms_seed:
        if not Room.query.get(r_data['id']):
            r = Room(
                id=r_data['id'],
                name=r_data['name'],
                floor=r_data['floor'],
                threshold_normal=r_data['normal'],
                threshold_warning=r_data['warning'],
                threshold_noisy=r_data['noisy'],
                threshold_peak=r_data['peak']
            )
            db.session.add(r)

    # Seed baseline ESP32 nodes
    if not Device.query.filter_by(device_code='ESP32-R01').first():
        d1 = Device(
            device_code='ESP32-R01',
            name='Sensor Mikrofon R. Baca Lt.1',
            mac_address='48:55:19:C2:A1:01',
            sensor_type='INMP441_I2S',
            room_id=1,
            status='ONLINE'
        )
        db.session.add(d1)
        db.session.flush()
        token1 = d1.generate_token()
        print(f"[SEED] Device ESP32-R01 Token Generated: {token1}")

    if not Device.query.filter_by(device_code='ESP32-R02').first():
        d2 = Device(
            device_code='ESP32-R02',
            name='Sensor Mikrofon R. Referensi Lt.2',
            mac_address='48:55:19:C2:A1:02',
            sensor_type='INMP441_I2S',
            room_id=2,
            status='ONLINE'
        )
        db.session.add(d2)
        db.session.flush()
        token2 = d2.generate_token()
        print(f"[SEED] Device ESP32-R02 Token Generated: {token2}")

    db.session.commit()
    print("Database initialization and seed complete!")

if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == 'init-db':
        with app.app_context():
            init_db()
        sys.exit(0)

    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
