from flask import request, current_app

def get_client_ip() -> str:
    """Anti-Spoofing Client IP Resolver.
    Only trust CF-Connecting-IP / X-Forwarded-For if direct peer is loopback 127.0.0.1 (cloudflared).
    Requests directly hitting LAN interfaces ignore forwarded headers to stop header forgery.
    """
    peer_ip = request.remote_addr or '127.0.0.1'
    trusted_proxies = current_app.config.get('TRUSTED_PROXIES', {'127.0.0.1', '::1'})
    
    if peer_ip in trusted_proxies:
        cf_ip = request.headers.get('CF-Connecting-IP')
        if cf_ip:
            return cf_ip.strip()
        xfwd = request.headers.get('X-Forwarded-For')
        if xfwd:
            return xfwd.split(',')[0].strip()
            
    return peer_ip

def is_tunnel_ingress() -> bool:
    """Detect whether request entered via Cloudflare Tunnel."""
    peer_ip = request.remote_addr or '127.0.0.1'
    trusted_proxies = current_app.config.get('TRUSTED_PROXIES', {'127.0.0.1', '::1'})
    return bool(peer_ip in trusted_proxies and (request.headers.get('CF-Ray') or request.headers.get('CF-Connecting-IP')))
