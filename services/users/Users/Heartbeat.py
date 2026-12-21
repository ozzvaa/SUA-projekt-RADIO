import asyncio
import os

import httpx

DEFAULT_MONITOR_URLS = "http://heartbeat-users-api:8000,http://heartbeat-ads-api:8000"


def get_monitor_urls() -> list[str]:
    urls = os.getenv("HEARTBEAT_MONITOR_URLS", DEFAULT_MONITOR_URLS)
    print("my urls:", urls)
    return [url.strip().rstrip("/") for url in urls.split(",") if url.strip()]


async def send_heartbeat(client: httpx.AsyncClient, service: str, monitor_urls: list[str]):
    """Send one heartbeat to every monitor. A failing monitor never breaks the service."""
    async def post(url: str):
        try:
            response = await client.post(f"{url}/heartbeats", json={"service": service, "status": "up"})
            response.raise_for_status()
            print(f"Heartbeat sent to {url} ({response.status_code})")
        except httpx.HTTPError as error:
            print(f"Failed to send heartbeat to {url}: {error!r}")

    await asyncio.gather(*(post(url) for url in monitor_urls))


async def heartbeat_loop(service: str):
    monitor_urls = get_monitor_urls()
    interval = int(os.getenv("HEARTBEAT_INTERVAL_SECONDS", "30"))
    async with httpx.AsyncClient(timeout=5.0) as client:
        while True:
            await send_heartbeat(client, service, monitor_urls)
            await asyncio.sleep(interval)
