"""Rate limiting en memoria con ventana deslizante (sin Redis)."""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque


class SlidingWindowLimiter:
    """Cuenta eventos por clave en una ventana deslizante."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float, window: float) -> deque[float]:
        queue = self._hits[key]
        limit = now - window
        while queue and queue[0] <= limit:
            queue.popleft()
        return queue

    def check(self, key: str, *, limit: int, window_seconds: float) -> int:
        """Registra un intento y devuelve 0 si pasa, o los segundos de espera."""
        now = time.monotonic()
        with self._lock:
            queue = self._prune(key, now, window_seconds)
            if len(queue) >= limit:
                retry_after = max(1, int(window_seconds - (now - queue[0])) + 1)
                return retry_after
            queue.append(now)
            return 0

    def is_limited(self, key: str, *, limit: int, window_seconds: float) -> int:
        """Consulta sin registrar."""
        now = time.monotonic()
        with self._lock:
            queue = self._prune(key, now, window_seconds)
            if len(queue) >= limit:
                return max(1, int(window_seconds - (now - queue[0])) + 1)
            return 0

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._hits.clear()
            else:
                self._hits.pop(key, None)


class RateLimits:
    """Conjunto de límites documentados en `06-api-bff.md`."""

    def __init__(self) -> None:
        self.ip_minute = SlidingWindowLimiter()
        self.ip_hour = SlidingWindowLimiter()
        self.phone_minute = SlidingWindowLimiter()
        self.phone_hour = SlidingWindowLimiter()
        self.api = SlidingWindowLimiter()
        self.messages = SlidingWindowLimiter()
        self.media = SlidingWindowLimiter()

    def check_login_ip(self, ip: str) -> int:
        return self.ip_minute.check(ip, limit=5, window_seconds=60) or self.ip_hour.check(
            ip, limit=20, window_seconds=3600
        )

    def check_login_phone(self, phone: str) -> int:
        return self.phone_minute.check(
            phone, limit=5, window_seconds=60
        ) or self.phone_hour.check(phone, limit=20, window_seconds=3600)

    def check_api(self, username: str) -> int:
        return self.api.check(username, limit=120, window_seconds=60)

    def check_messages(self, username: str) -> int:
        return self.messages.check(username, limit=30, window_seconds=60)

    def check_media(self, username: str) -> int:
        return self.media.check(username, limit=30, window_seconds=60)

    def reset(self) -> None:
        for limiter in vars(self).values():
            if isinstance(limiter, SlidingWindowLimiter):
                limiter.reset()


_limits = RateLimits()


def get_rate_limits() -> RateLimits:
    return _limits


__all__ = ["RateLimits", "SlidingWindowLimiter", "get_rate_limits"]
