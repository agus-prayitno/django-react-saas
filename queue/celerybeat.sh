#!/usr/bin/env bash

PIDFILE=/opt/celerybeat.pid

cd /app/server/app
if [[ -f $PIDFILE ]];
then
  rm $PIDFILE
fi

exec celery -A o3 beat  -l info --pidfile=PIDFILE