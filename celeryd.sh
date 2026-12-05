#!/usr/bin/env bash

cd /app/server/app
exec celery -A o3 worker -l info