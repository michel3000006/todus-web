"""Ejecuta el gateway con ``python -m todus_gateway``."""
from __future__ import annotations

import os

import uvicorn


def main() -> None:
    uvicorn.run(
        "todus_gateway.main:app",
        host=os.getenv("TODUS_HOST", "127.0.0.1"),
        port=int(os.getenv("TODUS_PORT", "8000")),
        reload=os.getenv("TODUS_RELOAD", "").lower() in {"1", "true", "yes", "on"},
    )


if __name__ == "__main__":
    main()
