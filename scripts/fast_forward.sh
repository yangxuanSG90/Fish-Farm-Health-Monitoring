#!/usr/bin/env bash
# Restart the simulator with a higher SIM_TIME_FACTOR.
set -euo pipefail
FACTOR=${1:-60}
echo "→ restart simulator at ${FACTOR}× time-factor"
echo "  SIM_TIME_FACTOR=${FACTOR} simulator/.venv/bin/python -m sim.main"
SIM_TIME_FACTOR=${FACTOR} exec simulator/.venv/bin/python -m sim.main
