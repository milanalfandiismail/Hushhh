import time
from datetime import datetime, timezone
from collections import OrderedDict
from flask import current_app

class NonceCache:
    """Sliding memory cache for Nonce + Device validation within 10-minute window."""
    def __init__(self, max_size=10000, ttl=600):
        self.cache = OrderedDict()
        self.max_size = max_size
        self.ttl = ttl

    def is_valid_and_store(self, device_id: int, nonce: str, timestamp_epoch: int) -> bool:
        now = time.time()
        
        # 1. Timestamp drift verification (+-30s tolerance)
        drift = abs(now - timestamp_epoch)
        if drift > current_app.config.get('TIMESTAMP_DRIFT_TOLERANCE_SEC', 30):
            return False

        # 2. Purge expired nonces
        cutoff = now - self.ttl
        while self.cache and next(iter(self.cache.values())) < cutoff:
            self.cache.popitem(last=False)

        # 3. Check for replay
        key = f"{device_id}:{nonce}"
        if key in self.cache:
            return False

        # Store fresh nonce
        if len(self.cache) >= self.max_size:
            self.cache.popitem(last=False)
        self.cache[key] = now
        return True

nonce_cache = NonceCache()
