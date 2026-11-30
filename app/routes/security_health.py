import time
from flask import Blueprint, jsonify, current_app
from app.security.ip_resolver import get_client_ip, is_tunnel_ingress
from app.security.rate_limiter import rate_limiter

bp = Blueprint('security_health', __name__)

@bp.route('/health', methods=['GET'])
def health():
    """Liveness probe without sensitive leakage."""
    return jsonify({'status': 'ok'}), 200

@bp.route('/api/v1/time', methods=['GET'])
def server_time():
    """Offline time synchronization endpoint for ESP32 nodes."""
    client_ip = get_client_ip()
    limit = current_app.config.get('RATE_LIMIT_TIME', 5)
    
    if not rate_limiter.is_allowed(f"time:{client_ip}", max_requests=limit, window_sec=1.0):
        return jsonify({'error': 'Rate limit exceeded'}), 429
        
    return jsonify({
        'server_time_utc': int(time.time()),
        'ingress_path': 'TUNNEL' if is_tunnel_ingress() else 'LAN'
    }), 200
