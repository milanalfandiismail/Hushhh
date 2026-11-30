import time
from collections import defaultdict, deque

class SlidingRateLimiter:
    """Sliding-window in-memory rate limiter per key (IP or Token)."""
    def __init__(self):
        self.history = defaultdict(deque)

    def is_allowed(self, key: str, max_requests: int, window_sec: float = 1.0) -> bool:
        now = time.time()
        q = self.history[key]
        
        # Remove timestamps outside window
        while q and q[0] <= now - window_sec:
            q.popleft()

        if len(q) < max_requests:
            q.append(now)
            return True
        return False

rate_limiter = SlidingRateLimiter()
