import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

class Config:
    """Base Configuration with Security Hardening"""
    SECRET_KEY = os.environ.get('SECRET_KEY', 'hushhh-dev-insecure-key-change-in-prod-8f92b7c41e')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # SQLite WAL Database configuration
    DB_PATH = os.environ.get('DATABASE_PATH', str(BASE_DIR / 'instance' / 'hushhh.sqlite'))
    SQLALCHEMY_DATABASE_URI = f"sqlite:///{DB_PATH}"
    
    # Deployment mode: 'offline', 'online', 'hybrid'
    DEPLOY_MODE = os.environ.get('DEPLOY_MODE', 'hybrid').lower()
    
    # Network bindings
    PUBLIC_BASE_URL = os.environ.get('PUBLIC_BASE_URL', '')
    LOCAL_BASE_URL = os.environ.get('LOCAL_BASE_URL', 'http://127.0.0.1:5000')
    TRUSTED_PROXIES = {'127.0.0.1', '::1'}
    
    # Session cookie hardening defaults
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    SESSION_COOKIE_NAME = 'hushhh_session'
    PERMANENT_SESSION_LIFETIME = 86400  # 24 hours

    # Rate limiting thresholds
    RATE_LIMIT_INGEST = 10  # req/sec per token
    RATE_LIMIT_HEARTBEAT = 1 # req/sec per token
    RATE_LIMIT_TIME = 5     # req/sec per IP

    # Telemetry ingestion validation
    TIMESTAMP_DRIFT_TOLERANCE_SEC = 30
    NONCE_CACHE_TTL_SEC = 600 # 10 minutes

    # Telegram Alerting
    TELEGRAM_BOT_TOKEN = os.environ.get('TELEGRAM_BOT_TOKEN', '')
    TELEGRAM_CHAT_ID = os.environ.get('TELEGRAM_CHAT_ID', '')
