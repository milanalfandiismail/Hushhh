import os
from flask import Flask, jsonify
from app.config import Config
from app.extensions import db, login_manager
from app.security.cookies import apply_dynamic_cookie_security
from app.security.csrf import generate_csrf_token, validate_csrf

def create_app(config_class=Config):
    app = Flask(__name__, template_folder='../templates', static_folder='../frontend')
    app.config.from_object(config_class)

    # Ensure instance directory exists if using file DB
    db_path = app.config.get('DB_PATH')
    if db_path and db_path != ':memory:':
        instance_dir = os.path.dirname(db_path)
        if instance_dir:
            os.makedirs(instance_dir, exist_ok=True)

    # Init extensions
    db.init_app(app)
    login_manager.init_app(app)

    # Register Jinja globals
    app.jinja_env.globals['csrf_token'] = generate_csrf_token

    @app.context_processor
    def inject_rule_window():
        try:
            from app.services.classifier import RuleBasedClassifier
            return {'leq_window_seconds': RuleBasedClassifier.get_window_seconds()}
        except Exception:
            return {'leq_window_seconds': 5}

    @app.context_processor
    def inject_tts_targets():
        try:
            from app.models.room import Room
            from app.models.device import Device
            from app.models.alert import AppSetting, TZ_OFFSETS
            return {
                'tts_rooms': Room.query.order_by(Room.name).all(),
                'tts_devices': Device.query.order_by(Device.device_code).all(),
                'current_tz': AppSetting.get_val('display_timezone', 'UTC'),
                'tz_options': list(TZ_OFFSETS.keys()),
            }
        except Exception:
            return {'tts_rooms': [], 'tts_devices': [], 'current_tz': 'UTC', 'tz_options': ['UTC', 'WIB', 'WITA', 'WIT']}

    # Middleware Hooks
    @app.before_request
    def check_csrf():
        validate_csrf()

    @app.after_request
    def apply_security_headers(response):
        return apply_dynamic_cookie_security(response)

    # Register all Blueprints
    from app.routes.security_health import bp as security_bp
    app.register_blueprint(security_bp)

    from app.routes.auth import bp as auth_bp
    app.register_blueprint(auth_bp)

    from app.routes.api_ingest import bp as ingest_bp
    app.register_blueprint(ingest_bp, url_prefix='/api/v1')

    from app.routes.api_rooms import bp as rooms_bp
    app.register_blueprint(rooms_bp)

    from app.routes.api_alerts import bp as alerts_bp
    app.register_blueprint(alerts_bp)

    from app.routes.api_devices import bp as devices_bp
    app.register_blueprint(devices_bp)

    from app.routes.api_system import bp as system_bp
    app.register_blueprint(system_bp)

    from app.routes.api_export import bp as export_bp
    app.register_blueprint(export_bp)

    from app.routes.web_dashboard import bp as web_bp
    app.register_blueprint(web_bp)

    # Error handlers
    @app.errorhandler(400)
    def bad_request(e):
        return jsonify({'error': 'Bad Request', 'message': str(e.description if hasattr(e, 'description') else e)}), 400

    @app.errorhandler(401)
    def unauthorized(e):
        return jsonify({'error': 'Unauthorized'}), 401

    @app.errorhandler(403)
    def forbidden(e):
        return jsonify({'error': 'Forbidden'}), 403

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({'error': 'Not Found'}), 404

    @app.errorhandler(429)
    def too_many_requests(e):
        return jsonify({'error': 'Too Many Requests'}), 429

    from app.models.alert import AppSetting, format_dt_tz

    @app.template_filter('format_tz')
    def format_tz_filter(dt):
        return format_dt_tz(dt, AppSetting.get_val('display_timezone', 'UTC'))

    if not app.config.get('TESTING'):
        ensure_database_ready(app)

    return app

def ensure_database_ready(app):
    """Auto-create SQLite tables and seed only the default admin account if empty."""
    from app.models.user import User
    with app.app_context():
        db.create_all()
        try:
            cols = {r[1] for r in db.session.execute(db.text('PRAGMA table_info(devices)')).fetchall()}
            alters = [
                ('speaker_enabled', 'ALTER TABLE devices ADD COLUMN speaker_enabled BOOLEAN NOT NULL DEFAULT 1'),
                ('pending_tts_text', 'ALTER TABLE devices ADD COLUMN pending_tts_text TEXT'),
                ('pending_tts_id', 'ALTER TABLE devices ADD COLUMN pending_tts_id VARCHAR(64)'),
                ('last_tts_at', 'ALTER TABLE devices ADD COLUMN last_tts_at DATETIME'),
            ]
            for col, sql in alters:
                if col not in cols:
                    db.session.execute(db.text(sql))
            room_cols = {r[1] for r in db.session.execute(db.text('PRAGMA table_info(rooms)')).fetchall()}
            if 'cooldown_seconds' not in room_cols:
                db.session.execute(db.text('ALTER TABLE rooms ADD COLUMN cooldown_seconds INTEGER NOT NULL DEFAULT 30'))
            if 'cooldown_minutes' in room_cols:
                db.session.execute(db.text('ALTER TABLE rooms DROP COLUMN cooldown_minutes'))
            db.session.commit()
        except Exception:
            db.session.rollback()
        if User.query.first() is None:
            admin = User(username='admin', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)
            db.session.commit()

