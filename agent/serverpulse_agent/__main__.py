"""CLI entrypoint for running the ServerPulse local or remote monitoring agent."""

from __future__ import annotations

import argparse
import logging
import os
import sys

from agent.serverpulse_agent.client import ServerPulseAgentClient


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ServerPulse Host Monitoring Agent")
    parser.add_argument(
        "--server",
        default=os.getenv("SERVERPULSE_SERVER_URL", "http://127.0.0.1:8000"),
        help="Central ServerPulse backend base URL",
    )
    parser.add_argument(
        "--token",
        default=os.getenv("SERVERPULSE_AGENT_TOKEN", ""),
        help="Device agent token (sp_agent_...)",
    )
    parser.add_argument(
        "--enroll-key",
        default=os.getenv("SERVERPULSE_ENROLLMENT_KEY", ""),
        help="Enrollment key for automatic registration when token is not yet issued",
    )
    parser.add_argument(
        "--name",
        default=os.getenv("SERVERPULSE_DEVICE_NAME", ""),
        help="Optional friendly device display name",
    )
    parser.add_argument(
        "--mode",
        choices=["standalone", "agent", "hybrid"],
        default=os.getenv("SERVERPULSE_AGENT_MODE", "agent"),
    )
    parser.add_argument(
        "--interval",
        type=float,
        default=float(os.getenv("SERVERPULSE_HEARTBEAT_INTERVAL", "5")),
        help="Seconds between metric snapshots",
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Collect and submit a single real snapshot then exit",
    )
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    client = ServerPulseAgentClient(
        server_url=args.server,
        agent_token=args.token or None,
        enrollment_key=args.enroll_key or None,
        device_name=args.name or None,
        mode=args.mode,
    )

    if args.once:
        res = client.send_heartbeat_once()
        logging.info("Single heartbeat completed: %s", res)
        return 0

    client.run_forever(interval_seconds=args.interval)
    return 0


if __name__ == "__main__":
    sys.exit(main())
